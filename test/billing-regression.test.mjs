import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { aggregateBilling, resolvePrice } from '../packages/soulmate-core/billing.mjs';
import { createUsageRuntime } from '../packages/soulmate-core/runtime/usage-runtime.mjs';
import { createProviderVendor } from '../packages/soulmate-core/runtime/provider-vendor.mjs';
import { extractLatestAssistantUsage, readUsageRows, normalizeUsage, buildUsageRow, summarizeUsage } from '../packages/soulmate-core/usage.mjs';
import { createHostTurnBilling } from '../packages/soulmate-core/runtime/host-turn-billing.mjs';
import { createBillingSnapshot } from '../packages/soulmate-core/runtime/billing-snapshot.mjs';

const model = 'gpt-4o';
const rule = { pattern: '^gpt-4o$', input: 5, output: 10, currency: 'USD' };
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sm-bill-regression-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const billing = { enabled: true, prices: [] };
  const home = { usagePath: join(dir, 'usage.jsonl') };
  return { home, billing, loadUsageConfig: async () => ({ billing, tzOffsetMinutes: 480 }) };
}

test('total-only calls, including old zero-cost rows, are unpriced but retain token usage', () => {
  const usage = normalizeUsage({ usage: { total_tokens: 1000000 } });
  const row = buildUsageRow({ model, usage, price: resolvePrice({ model }) });
  assert.equal(row.priced, false);
  assert.equal(row.totalTokens, 1000000);
  const old = { ...row, cost: { currency: 'USD', amount: 0 }, priced: true };
  const bill = aggregateBilling([old], { overrides: [rule] });
  assert.deepEqual(bill.totals, {});
  assert.equal(bill.unpricedTokens, 1000000);
  assert.equal(summarizeUsage([old]).unpricedCalls, 1);
  const free = buildUsageRow({ model, usage: normalizeUsage({ usage: { inputTokens: 42 } }),
    price: { ...rule, input: 0 } });
  assert.equal(free.priced, true);
  assert.equal(free.cost.amount, 0);
});

test('host cache, historical price changes, and badge agree with the card', async (t) => {
  const deps = await setup(t);
  let send;
  const host = createHostTurnBilling({ ...deps, ctx: { on(_, cb) { send = cb; } },
    getRoute: () => ({ model, provider: 'route' }), vendorOf: () => '' });
  t.after(host.dispose);
  for (const [id, usage] of Object.entries({
    direct: { inputTokens: 1000000, cacheHitTokens: 800000 },
    nested: { prompt_tokens: 1000000, prompt_tokens_details: { cached_tokens: 800000 } },
    total: { total_tokens: 1000000 },
  })) await send({}, { type: 'assistant/message', data: { message: { id, usage } } });
  const rows = (await readFile(deps.home.usagePath, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.deepEqual(rows.map(r => r.cacheHitTokens), [800000, 800000, 0]);
  assert.equal((await host.getTurnCost('direct')).cost.amount, 1.5);
  const snapshot = createBillingSnapshot(deps);
  assert.equal((await snapshot.getBillingSnapshot()).all.totals.USD, 3);
  deps.billing.prices = [rule];
  assert.equal((await host.getTurnCost('nested')).cost.amount, 5);
  assert.equal((await host.getTurnCost('total')).priced, false);
  assert.equal((await snapshot.getBillingSnapshot()).all.totals.USD, 10);
  deps.billing.prices = [];
  assert.equal((await host.getTurnCost('nested')).cost.amount, 1.5);
});

test('unchanged ledger is reused across polls and ranges, and refreshes on writes, day or tariff changes', async (t) => {
  const deps = await setup(t);
  const path = deps.home.usagePath;
  const row = JSON.stringify({ dateKey: '2026-12-01', at: '2026-12-01T04:00:00Z',
    provider: 'route', model, promptTokens: 1000000, totalTokens: 1000000 }) + '\n';
  let probes = 0;
  const view = createBillingSnapshot({ ...deps, vendorOf() { probes++; return 'openai'; } });
  const nowMs = Date.parse('2026-12-01T04:00:00Z');
  const card = () => view.getBillingSnapshot({ nowMs });
  assert.equal((await card()).all.calls, 0);
  await writeFile(path, row);
  assert.equal((await card()).today.calls, 1);
  const count = probes;
  await card();
  await view.getRangeBill({ provider: 'openai' });
  assert.equal(probes, count);
  assert.equal((await view.getBillingSnapshot({ nowMs: nowMs + 86400000 })).today.calls, 0);
  await appendFile(path, row);
  assert.equal((await card()).all.calls, 2);
  deps.billing.prices = [rule];
  assert.equal((await card()).all.totals.USD, 10);
  await writeFile(path, '');
  assert.equal((await card()).all.calls, 0);
});

async function browserModule(name) {
  const sandbox = { module: { exports: {} }, require: () => ({}) };
  const src = await readFile(new URL('../browser/' + name, import.meta.url), 'utf8');
  vm.runInNewContext(src, sandbox, { filename: name });
  return sandbox.module.exports;
}

test('rank by the selected currency before cutting the result, including low-volume models', async () => {
  const { rankModels } = await browserModule('billing-series.mjs');
  const models = Array.from({ length: 10 }, (_, i) => ({ model: 'm' + i, cost: { CNY: 1 } }));
  models[0].cost.USD = 1;
  models.push({ model: 'last', cost: { USD: 3 } });
  const totals = { CNY: 10, USD: 4 };
  const usd = rankModels(models, totals, 'USD');
  assert.equal(usd.length, 2);
  assert.equal(usd[0].model, 'last');
  assert.equal(usd[0].pct, 75);
  assert.equal(usd[1].pct, 25);
  assert.equal(rankModels(models, totals, 'CNY')[0].pct, 10);
});

test('daily, weekly and monthly trends retain every date and never combine currencies', async () => {
  const { trendSeries } = await browserModule('billing-series.mjs');
  for (const [count, unit] of [[36, '日'], [93, '周'], [400, '月']]) {
    const days = Array.from({ length: count }, (_, i) => ({
      dateKey: new Date(Date.UTC(2025, 11, 1 + i)).toISOString().slice(0, 10),
      cost: { CNY: i === 0 ? 100 : 1, USD: 2 },
    }));
    const cny = trendSeries(days, 'CNY');
    assert.equal(cny.unit, unit);
    const sum = series => series.bars.reduce((n, bar) => n + bar.amount, 0);
    assert.equal(sum(cny), count + 99);
    assert.equal(sum(trendSeries(days, 'USD')), count * 2);
  }
});

test('price form distinguishes free and blank, rejects invalid input and keeps peak settings', async () => {
  const { priceRows } = await browserModule('billing-prices.mjs');
  const base = { pattern: '^model$', input: '0', output: '3', cacheRead: '', peakWindows: [[8, 22]], offPeak: { input: 0, output: 1 } };
  const [row] = priceRows([base]);
  assert.equal(row.input, 0);
  assert.equal(row.cacheRead, undefined);
  assert.deepEqual(row.offPeak, base.offPeak);
  assert.deepEqual(row.peakWindows, base.peakWindows);
  assert.throws(() => priceRows([{ ...base, pattern: '[' }]));
  assert.throws(() => priceRows([{ ...base, output: '' }]));
  assert.throws(() => priceRows([{ ...base, cacheRead: -1 }]));
});

test('the sidebar and daily rows only show CNY, including a genuine zero price', async () => {
  const { totalsLine, fmtMoney } = await browserModule('billing-card.mjs');
  assert.equal(totalsLine({ USD: 4, CNY: 3 }), '¥3.00');
  assert.equal(totalsLine({ USD: 4 }), '—');
  assert.equal(totalsLine({ CNY: 0 }), '¥0.00');
  assert.equal(fmtMoney(5, 'USD'), '—');
  const { priceRows } = await browserModule('billing-prices.mjs');
  assert.equal(priceRows([{ pattern: 'model', input: 1, output: 2 }])[0].currency, 'CNY');
});

test('account channel: exact provider fallback, explicit URL precedence, Beijing breaks and peak boundaries', async (t) => {
  const vendor = createProviderVendor({});
  assert.equal(vendor('deepseek-account'), 'deepseek');
  assert.equal(vendor('custom-deepseek-account'), '');
  const { home } = await setup(t);
  await writeFile(home.usagePath, 'providers:\n  deepseek-account:\n    baseURL: https://dashscope.aliyuncs.com/v1\n');
  assert.equal(createProviderVendor({ getProfileContext: () => ({ patchPath: home.usagePath }) })('deepseek-account'), 'aliyun');
  const priceAt = (time, model = 'deepseek-flash') => resolvePrice({ model, vendor: 'deepseek' }, { atMs: Date.parse(time + '+08:00') });
  assert.equal(priceAt('2026-12-14T09:00').input, 2);
  assert.equal(priceAt('2026-12-14T12:00').input, 1);
  assert.equal(priceAt('2026-12-14T14:00').cacheRead, 0.04);
  assert.equal(priceAt('2026-12-14T18:00').cacheRead, 0.02);
  assert.equal(priceAt('2027-01-01T10:00').output, 4);
  assert.equal(priceAt('2026-12-14T14:00', 'deepseek-v4-pro').output, 27);
  assert.equal(priceAt('2026-12-14T12:00', 'deepseek-v4-flash').currency, 'CNY');
});

test('DSH reports cache separately while inclusive inputs retain their original total', () => {
  const usage = normalizeUsage({ usage: { inputTokens: 5079, outputTokens: 116, cacheReadTokens: 75520, totalTokens: 80715 } });
  assert.equal(usage.promptTokens, 80599);
  assert.equal(usage.cacheHitTokens, 75520);
  const inclusive = normalizeUsage({ usage: { inputTokens: 80599, outputTokens: 116, cacheReadTokens: 75520, totalTokens: 80715 } });
  assert.deepEqual(inclusive, usage);
});

test('host and plugin share one message across arrival orders, with automatic budget and badge preserved', async t => {
  const { home } = await setup(t);
  let send;
  const runtime = createUsageRuntime({
    home: { ...home, configPath: home.usagePath + '.config' }, cfg: {}, warn: () => {}, pushEvent: () => {},
    ctx: { on(_, cb) { send = cb; } }, sessionController: () => null, desktopSelection: { current: () => ({ model: 'other' }) },
  });
  t.after(runtime.dispose);
  const source = { provider: 'deepseek-account', model: 'deepseek-flash' };
  const usage = { inputTokens: 5079, outputTokens: 116, cacheReadTokens: 75520, totalTokens: 80715 };
  for (const id of ['host-first', 'plugin-first', 'concurrent']) {
    const event = { type: 'assistant/message', data: { message: { id, source }, usage } };
    const hit = extractLatestAssistantUsage([event]);
    const plugin = () => runtime.meteredCall({ kind: 'boot', trigger: 'auto',
      call: async () => ({ billingMessageId: hit.billingMessageId, model: hit.model, provider: hit.provider, usage: hit.rawUsage }) });
    if (id === 'host-first') { await send({}, event); await plugin(); }
    if (id === 'plugin-first') { await plugin(); await send({}, event); }
    if (id === 'concurrent') await Promise.all([plugin(), send({}, event), send({}, event)]);
    assert.equal((await runtime.getTurnCost(id)).cost.currency, 'CNY');
  }
  const rows = await readUsageRows(home.usagePath);
  assert.equal(rows.length, 3);
  assert.equal(summarizeUsage(rows).autoTokens, 3 * 80715);
  assert.ok(rows.every(row => row.kind === 'boot' && row.cacheHitTokens === 75520));
  assert.equal((await runtime.getBillingSnapshot()).all.pricedCalls, 3);
});
