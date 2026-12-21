import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createWallet, walletCny, tariff, readTurn } from '../packages/soulmate-core/runtime/cost-detail.mjs';

test('sidebar hover follows the bar, respects boundaries, holidays and mouse leave', async () => {
  let minute = null;
  const react = { createElement: (type, props, ...children) => ({type, props, children}),
    useState: () => [minute, value => { minute = value; }] };
  const bind = { module: {}, require: () => react };
  vm.runInNewContext(await readFile(new URL('../browser/cost-detail.mjs', import.meta.url),'utf8'),bind);
  const render = (windows = [[9,12],[14,18]]) => bind.module.exports.Wallet({
    balance:1, tariff:{windows, start:0, next:1, peak:true}
  }).children[1].children;
  const bar = render()[1].props;
  for (const [x, time, label, range] of [
    [0,'00:00','平价','00:00–09:00'], [540,'09:00','峰时','09:00–12:00'],
    [720,'12:00','平价','12:00–14:00'], [865,'14:25','峰时','14:00–18:00'],
    [1440,'23:59','平价','18:00–24:00']
  ]) {
    bar.onMouseMove({clientX: 20 + x/10, currentTarget:{getBoundingClientRect: () => ({left:20,width:144})}});
    assert.equal(render()[0].props.style['--hover-x'], x/10+'px');
    const hint = JSON.stringify(render()[0]);
    for (const s of [time,label,range]) assert.ok(hint.includes(s),s);
  }
  assert.ok(JSON.stringify(render([])[0]).includes('00:00–24:00'));
  bar.onMouseLeave();
  assert.equal(render()[0], false);
});

const t = Date.parse('2026-12-15T10:40:00+08:00');
test('wallet keeps only CNY, shares requests and invalidates on logout', async () => {
  let n = 0;
  const listeners = {};
  const service = { getBalance: async () => {
    n++;
    return { status: 'ready', value: [{ balance: '3.20', currency: 'CNY' },{ balance: '22', currency: 'USD' }],
      bonusWallets: [{ currency: 'CNY', balance: '1.30' }] };
  } };
  const wallet = createWallet({ get: () => service, on: (name, fn) => { listeners[name] = fn; return () => delete listeners[name]; } });
  assert.deepEqual(await Promise.all([wallet.read(),wallet.read()]), [4.5,4.5]);
  assert.equal(n,1);
  wallet.invalidate();
  await wallet.read();
  assert.equal(n,2);
  listeners['deepseek-account/signed-out']();
  service.getBalance = async () => { throw new Error('private'); };
  assert.equal(await wallet.read(),null);
  assert.equal(walletCny({status:'ready',value:[{currency:'CNY',balance:''}]}),null);
  wallet.dispose();
  assert.equal(Object.keys(listeners).length,0);
});

test('tariff switches at noon, during the afternoon and after weekends', () => {
  const noon = Date.parse('2026-12-15T12:00:00+08:00');
  assert.equal(tariff(t).next,noon);
  assert.equal(tariff(noon).peak,false);
  assert.equal(tariff(noon).next,noon + 7200000);
  assert.equal(tariff(Date.parse('2026-12-18T19:00:00+08:00')).next,Date.parse('2026-12-21T09:00:00+08:00'));
});

test('one turn prices every call once at its own time and renders the CNY breakdown', async () => {
  const call = (seq,time,mode) => ({ type:'assistant/message',seq,time,data:{
    billingMode:mode, message:{id:'m'+seq, text:'secret chat content'},
    usage:{ inputTokens:100000,outputTokens:10000,cacheReadTokens:500000,totalTokens:610000 },
  } });
  const records = [call(1,t),{seq:2,type:'turn/start'}, {seq:3,type:'request/header',data:{header:{config:{model:'deepseek-flash',provider:'deepseek-account'}}}},
    call(4,t),call(4,t),{event:call(6,t+7200000,'plan')},call(10,t)];
  const data = await readTurn({from:2,to:8,sessionId:'s'}, {events: async q => {
    assert.equal(q.address.sessionId,'s');assert.equal(q.throughSeq,8);return {records};
  }},{enabled:true,prices:[]},()=> 'deepseek');
  assert.equal(data.calls.length,2);
  assert.equal(data.api,0.3);
  assert.equal(data.plan,0.15);
  assert.deepEqual(data.calls[0].tokens,[100000,10000,500000]);
  assert.ok(!JSON.stringify(data).includes('secret'));
  const bind = { module: {}, require: () => ({createElement:(...args)=>args}) };
  vm.runInNewContext(await readFile(new URL('../browser/cost-detail.mjs',import.meta.url),'utf8'),bind);
  const ui = JSON.stringify(bind.module.exports.detail(data));
  for (const s of ['本轮费用 ≈ ¥0.45','逐次调用明细（2）','缓存读取 500,000','API ≈ ¥0.3','Plan ≈ ¥0.15','模型调用']) assert.ok(ui.includes(s),s);
});
