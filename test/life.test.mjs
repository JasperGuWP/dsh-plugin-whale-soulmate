import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import {createLife,endKind} from '../packages/soulmate-core/runtime/life-runtime.mjs'
import {lifeRoutes} from '../packages/soulmate-core/routes/life-routes.mjs'
import {retainFact,reviewFacts,manageFact,recallMemory,buildNeuralGraph,reflectToWiki} from '../packages/soulmate-core/memory-engine.mjs'
import {recoverDates} from '../packages/soulmate-core/runtime/memory-context.mjs'
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'sm-life-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=resolveSoulmateHome(join(dir,'custom'))
 await mkdir(home.rootDir,{recursive:true})
 const alerts=[]
 return {dir,home,alerts,life:createLife(home,(type,row)=>alerts.push({type,...row}))}
}
test('cross-session activities preserve approval priority and separate cancelled from failed',async t=>{
 const {life,alerts}=await fixture(t)
 const event=(id,type,data)=>life.event({id},{type,data})
 event('a','turn/start');event('a','approval/asked',{id:'1'});event('a','approval/asked',{id:'2'})
 event('b','tool/call',{name:'write_file'})
 assert.deepEqual((await life.snapshot()).tasks.map(x=>x.key),['wait','write'])
 event('a','approval/decided',{id:'1'})
 assert.equal((await life.snapshot()).signal.key,'wait')
 event('a','approval/decided',{id:'2'})
 event('b','turn/end',{reason:{kind:'aborted'}})
 assert.equal((await life.snapshot()).signal.key,'cancel')
 assert.equal(alerts.length,1)
 assert.equal(endKind('error'),'error')
 event('a','turn/end',{reason:'completed'})
 life.jump({id:'a'})
 assert.equal((await life.snapshot()).navigate.id,'a')
 await life.save({quiet:true})
 assert.equal((await life.snapshot()).xp,10)
})
test('daily progress serializes awards, settings survive restart and hooks require opt-in',async t=>{
 const {life,home}=await fixture(t)
 await Promise.all(['touch','touch','game'].map(k=>life.earn(k)))
 await mkdir(join(home.rootDir,'hooks'))
 await writeFile(join(home.rootDir,'hooks','Cursor.json'),'{"status":"search"}')
 assert.equal((await life.snapshot()).tasks.length,0)
 await life.save({external:true,dates:[{title:'初遇',date:'2026-01-01'}],actions:{head:'ski',bad:'oops'}})
 const d=await createLife(home,()=>{}).snapshot()
 assert.equal(d.tasks[0].key,'search');assert.equal(d.xp,20);assert.equal(d.hundred,'2026-04-10')
 assert.deepEqual(d.options.actions,{head:'ski'})
 life.typing();assert.ok(life.quiet())
})
test('actor correction, concept recall and real theme vs dream evidence',async t=>{
 const {home}=await fixture(t)
 const a=await retainFact(home,{topic:'作息',text:'用户最近经常熬夜',actor:'user'})
 assert.equal(a.ok,true)
 const [f]=await reviewFacts(home)
 assert.ok((await manageFact(home,{id:f.id,updatedAt:f.updatedAt,actor:'third'})).ok)
 const result=await recallMemory(home,'睡眠')
 assert.equal(result.facts[0].actor,'third');assert.ok(result.facts[0].routes.includes('语义'))
 await reflectToWiki(home,{title:'梦境',slug:'dream-2026-12-01',content:'睡眠',sourceFactIds:[f.id]})
 const g=await buildNeuralGraph(home,{deriveTopics:true})
 assert.ok(g.synapses.some(s=>s.kind==='dream_source'))
 assert.ok(g.synapses.some(s=>s.kind==='topic_cluster'&&!s.target.includes('dream')))
})
test('dates use matching header and leave missing history untouched',async t=>{
 const {dir,home}=await fixture(t)
 const path=join(dir,'sessions','space','a')
 await mkdir(path,{recursive:true});await writeFile(join(path,'session.v2.jsonl'),'{"id":"a","createdAt":1735689600000}\n')
 const eps=[{sessionId:'transcript:a'},{sessionId:'b'}]
 await recoverDates(home,eps)
 assert.equal(eps[0].createdAt,'2025-01-01T00:00:00.000Z');assert.equal(eps[1].createdAt,undefined)
})
test('voice and image requests require consent and meter only explicit submissions',async t=>{
 const {home,life}=await fixture(t)
 const calls=[]
 const usage={meteredCall:async d=>({out:await d.call()}),oneShotLlm:async d=>{calls.push(d);return {text:'ok'}}}
 const route=lifeRoutes({home,life,usage}).at(-1)
 assert.equal((await route.handler({body:{text:'你好'}})).status,400)
 assert.equal(calls.length,0)
 const r=await route.handler({body:{text:'你好',confirm:true,image:'/9j/AA=='}})
 assert.equal(JSON.parse(r.body).text,'ok');assert.equal(calls[0].kind,'screen')
})