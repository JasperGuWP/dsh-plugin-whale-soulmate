import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {createRebuild} from '../packages/soulmate-core/runtime/billing-rebuild.mjs';
import {insights,spending} from '../packages/soulmate-core/runtime/billing-insights.mjs';
import {createBillingSnapshot} from '../packages/soulmate-core/runtime/billing-snapshot.mjs';
import {repriceRow} from '../packages/soulmate-core/billing.mjs';
import {readUsageRows} from '../packages/soulmate-core/usage.mjs';

const bind = {module:{},require:()=>({createElement:(...args)=>args})};
vm.runInNewContext(await readFile(new URL('../browser/billing-insights.mjs',import.meta.url),'utf8'),bind);
const {csv,alerts,changes} = bind.module.exports;
const at='2026-12-21T10:00:00+08:00';
const row = {dateKey:'2026-12-21',at,provider:'deepseek-account',model:'deepseek-flash',vendor:'deepseek',
  promptTokens:1000000,cacheHitTokens:500000,totalTokens:1000000,completionTokens:0};

test('budget excludes plans and blocked requests, savings use cache delta, CSV escapes formulas',()=>{
  const rows=[row,{...row,provider:'qwen-token-plan'}, {...row,blocked:true},
    {...row,model:'=bad,"cell"'}].map(r=>repriceRow(r));
  const d=insights(rows);
  assert.equal(d.api,1.02);
  assert.equal(d.plan,1.02);
  assert.equal(d.saved,1.96);
  assert.equal(d.gaps.length,1);
  assert.equal(d.gaps[0].editable,true);
  assert.equal(insights(rows,'qwen-token-plan').api,0);
  const s=spending(rows,row.dateKey,'2026-12-15',{monthlyBudget:1.25,lowBalance:5});
  assert.equal(s.month.api,1.02);
  assert.equal(s.daily,1.02/7);
  assert.equal(alerts(s,4).length,2);
  assert.equal(alerts({...s,budget:0},null).length,0);
  assert.match(csv(d.lines),/'=bad,""cell""/);
  assert.equal(csv(d.lines).split('\r\n').length,4);
});
test('change notice compares snapshots with effective detection time',()=>{
  const old={peakWindows:[[9,12]],flash:{input:1,offPeak:{}},pro:{offPeak:{}}};
  const rates={...old,flash:{input:2,offPeak:{}},peakWindows:[[8,12]]};
  const rendered=JSON.stringify(changes({rates,history:[{rates:old,until:1}]}));
  assert.match(rendered,/\+100\.0%/);
  assert.match(rendered,/08:00/);
});
test('rebuild preserves plugin calls, scopes missing price, indexes sessions and rolls back invalid input',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sm-rebuild-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const rootDir=join(dir,'soulmate'),usagePath=join(rootDir,'usage.jsonl'),home={rootDir,usagePath};
  await mkdir(rootDir);
  const calls=[{...row,kind:'boot'}];
  await writeFile(usagePath,JSON.stringify(calls[0])+'\n');
  const event={type:'assistant/message',time:Date.parse(at),data:{messageId:'m',provider:'foo',model:'a.b',usage:{inputTokens:1000000}}};
  for(const id of ['a','b']){
    const folder=join(dir,'sessions',id);
    await mkdir(folder,{recursive:true});
    await writeFile(join(folder,'session.jsonl'),[JSON.stringify({id}),JSON.stringify(event)].join('\n'));
  }
  const billing={enabled:true,prices:[]};
  const deps={home,loadUsageConfig:async()=>({billing})};
  const rebuild=createRebuild(deps);
  const [first,second]=await Promise.all([rebuild(),rebuild()]);
  assert.equal(first,second);
  assert.equal(first.added,1);
  assert.equal(first.unpriced,1);
  billing.prices=[{pattern:'^foo/a\\.b$',input:4,output:5,currency:'CNY'}];
  assert.equal((await rebuild()).added,0);
  assert.equal((await readUsageRows(usagePath)).length,2);
  const api=createBillingSnapshot(deps);
  assert.equal((await api.sessionBill('a')).api,4);
  const inherited=await api.sessionBill('b');
  assert.equal(inherited.api,0);
  assert.equal(inherited.inherited,1);
  assert.equal((await api.getRangeBill({provider:'foo'})).insights.api,4);
  assert.ok((await readdir(join(rootDir,'backups'))).length);
  const original=await readFile(usagePath,'utf8');
  await writeFile(join(dir,'sessions','a','session.jsonl'),'{');
  await assert.rejects(rebuild);
  assert.equal(await readFile(usagePath,'utf8'),original);
});