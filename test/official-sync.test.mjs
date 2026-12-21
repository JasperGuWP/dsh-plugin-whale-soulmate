import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parsePrices, parseHolidays } from '../packages/soulmate-core/runtime/official-rules.mjs';
import { createOfficialSync } from '../packages/soulmate-core/runtime/official-sync.mjs';
import { tariff } from '../packages/soulmate-core/runtime/cost-detail.mjs';
import { resolvePrice } from '../packages/soulmate-core/billing.mjs';

const row = (...cells) => '<tr>'+cells.map(c => '<td>'+c+'</td>').join('')+'</tr>';
const html = '<table>'+row('模型版本','DeepSeek-V4-Pro-0813','DeepSeek-V4.1-Flash-1214')+
  ['输入（缓存命中）','输入（缓存未命中）','输出'].map((key,i) =>
    row('百万tokens'+key,'空闲时段','1元','0.1元')+row('高峰时段','8元',(i+2)+'元')).join('')+
  '</table>北京时间周一至周五（不含中国法定节假日）09:15 - 11:30、14:00 - 18:00 为高峰时段';
const calendar = y => '国务院办公厅关于'+y+'年部分节假日安排的通知'+
  ['元旦','春节','清明节','劳动节','端午节','中秋节','国庆节'].map((n,i) =>
    '一、'+n+'：'+(i+1)+'月11日（周一）放假，共1天。').join('');
const date = s => Date.parse('2026-12-15T'+s+':00+08:00');

test('official prices: column order, minute boundaries, holiday and custom priority', () => {
  const official = { rates: parsePrices(html), holidays: {2026: parseHolidays(calendar(2026),2026)} };
  const route = {vendor:'deepseek',model:'deepseek-v4.1-flash-1214'};
  const atMs = date('09:15');
  assert.equal(tariff(atMs-1, official).next, atMs);
  assert.equal(tariff(atMs, official).next, date('11:30'));
  assert.equal(resolvePrice(route, { official, atMs }).input, 3);
  assert.equal(resolvePrice(route, { official, atMs: atMs-1 }).input, 0.1);
  assert.equal(resolvePrice(route, { official, atMs: Date.parse('2026-02-11T10:00:00+08:00') }).peak, false);
  assert.equal(resolvePrice(route, { official, atMs, overrides: [{pattern:'flash',input:7,output:8}] }).input, 7);
  assert.equal(resolvePrice(route, { atMs }).input, 2);
});

test('official rules reject incomplete tables, invalid dates and unexpected schedules', () => {
  assert.throws(() => parsePrices(html.replace('8元','')));
  assert.throws(() => parsePrices(html.replace('09:15','12:15')));
  assert.throws(() => parseHolidays(calendar(2026).replace('2月11','2月30'),2026));
  assert.throws(() => parseHolidays(calendar(2027),2026));
});

test('official sync coalesces, respects expiry, persists last good rules during outages', async t => {
  const home = { rootDir: await mkdtemp(join(tmpdir(), 'soulmate-sync-')) };
  t.after(() => rm(home.rootDir, { recursive:true, force:true }));
  let page = html, calls = 0, offline = false, time = date('10:00');
  const cfg = { priceSyncHours:6, priceFetch: async url => {
    calls++;
    if (offline) throw new Error('offline');
    return new Response(url.includes('deepseek') ? page : calendar(url.includes('202511') ? 2026 : 2027));
  }};
  const create = () => createOfficialSync({ home, cfg, now: () => time });
  const a = create();
  await Promise.all([a.sync(), a.sync()]);
  assert.equal(calls, 3);
  assert.deepEqual(a.status().issues, []);
  await a.sync();
  assert.equal(calls, 3);
  page = html.replace('3元','6元');
  time += 6*3600000;
  await a.sync();
  assert.equal(calls, 4);
  offline = true;
  const b = create();
  await b.sync(true);
  assert.equal(b.status().issues.length, 3);
  assert.deepEqual(b.read(), a.read());
  assert.equal(b.read().rates.flash.input, 6);
  const quote = atMs => resolvePrice({vendor:'deepseek',model:'deepseek-flash'}, { official:b.read(), atMs });
  assert.equal(quote(time-1).input, 3);
  assert.equal(quote(time).input, 6);
  a.dispose();
  b.dispose();
});
