import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  aggregateBilling,
  buildCatalog,
  computeCost,
  formatCost,
  formatTotals,
  isPeakAt,
  matchPriceRule,
  resolvePrice,
  vendorFromBaseUrl,
} from '../packages/soulmate-core/billing.mjs';
import { buildUsageRow, summarizeUsage } from '../packages/soulmate-core/usage.mjs';
import { createUsageRuntime } from '../packages/soulmate-core/runtime/usage-runtime.mjs';
import { createProviderVendor, parseProviderBaseUrls } from '../packages/soulmate-core/runtime/provider-vendor.mjs';
import { createBillingSnapshot } from '../packages/soulmate-core/runtime/billing-snapshot.mjs';
import { createHostTurnBilling } from '../packages/soulmate-core/runtime/host-turn-billing.mjs';
import { apply } from '../index.js';

/**
 * Multi-vendor cost estimation.
 *
 * Two contracts are worth protecting:
 *  1. A model with no matching price rule is reported as *unpriced*, not as free.
 *  2. The vendor comes from the route's baseURL. `deepseek-v4.1-flash` reached through
 *     Alibaba Cloud is billed at Alibaba Cloud's rate, not DeepSeek's — the model name is
 *     not a price source.
 */

const TZ = 480;
/** UTC ms for a Beijing wall-clock time. */
const at = (h, m = 0, day = 11, month = 10) => Date.UTC(2026, month, day, h, m) - TZ * 60_000;

test('vendorFromBaseUrl: the URL, not the model name, names the vendor', () => {
  assert.equal(vendorFromBaseUrl('https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1'), 'aliyun');
  assert.equal(vendorFromBaseUrl('https://dashscope.aliyuncs.com/compatible-mode/v1'), 'aliyun');
  assert.equal(vendorFromBaseUrl('api.deepseek.com'), 'deepseek');
  assert.equal(vendorFromBaseUrl('https://open.bigmodel.cn/api/paas/v4'), 'zhipu');
  assert.equal(vendorFromBaseUrl('https://api.moonshot.cn/v1'), 'moonshot');
  assert.equal(vendorFromBaseUrl('https://api.anthropic.com'), 'anthropic');
  assert.equal(vendorFromBaseUrl('https://openrouter.ai/api/v1'), 'openrouter');
  assert.equal(vendorFromBaseUrl(''), '');
  assert.equal(vendorFromBaseUrl('https://example.com/v1'), '');
});

test('resolvePrice: the same model id prices differently by route vendor', () => {
  const aliyun = resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash-1017' }, { atMs: at(12) });
  assert.equal(aliyun.id, 'aliyun-deepseek-v41-flash');
  assert.equal(aliyun.currency, 'CNY');
  assert.equal(aliyun.input, 2);

  const official = resolvePrice({ vendor: 'deepseek', model: 'deepseek-v4.1-flash' }, { atMs: at(12) });
  assert.equal(official.id, 'deepseek-v41-flash');
  assert.equal(official.currency, 'CNY');
});

test('resolvePrice: a vendor-scoped rule refuses an unknown vendor', () => {
  // Without a baseURL we must not borrow someone's price card.
  assert.equal(resolvePrice({ model: 'deepseek-v4.1-flash' }), null);
  assert.equal(resolvePrice({ model: 'glm-5.3' }), null);
  assert.equal(resolvePrice({ vendor: 'aliyun', model: 'glm-5.3' }), null, 'no Aliyun card for GLM');
  assert.equal(resolvePrice({ vendor: 'zhipu', model: 'glm-5.3' }).input, 1.4);
});

test('resolvePrice: vendor-less rules still cover globally-priced families', () => {
  assert.equal(resolvePrice({ model: 'claude-sonnet-4' }).currency, 'USD');
  assert.equal(resolvePrice({ provider: 'openrouter', model: 'anthropic/claude-sonnet-4' }).id, 'claude-sonnet');
  assert.equal(resolvePrice({ model: 'gpt-4o-mini' }).id, 'gpt-4o-mini');
  assert.equal(resolvePrice({ model: 'gemini-2.5-flash' }).id, 'gemini-flash');
});

test('resolvePrice: Aliyun text models carry their published CNY rates', () => {
  assert.deepEqual(
    (({ input, output }) => ({ input, output }))(resolvePrice({ vendor: 'aliyun', model: 'qwen3.8-flash' })),
    { input: 0.8, output: 2.7 },
  );
  assert.deepEqual(
    (({ input, output }) => ({ input, output }))(resolvePrice({ vendor: 'aliyun', model: 'qwen3.8-max' })),
    { input: 12, output: 36 },
  );
  assert.deepEqual(
    (({ input, output }) => ({ input, output }))(resolvePrice({ vendor: 'aliyun', model: 'qwen4-max' })),
    { input: 10, output: 30 },
  );
  // Non-text SKUs must NOT be priced off the text rate.
  assert.equal(resolvePrice({ vendor: 'aliyun', model: 'qwen-image-3.0-pro' }), null);
  assert.equal(resolvePrice({ vendor: 'aliyun', model: 'qwen-audio-3.0-realtime-plus' }), null);
});

test('peak windows: Aliyun deepseek-v4.1-flash doubles in 08:00–22:00 Beijing', () => {
  const peak = resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash' }, { atMs: at(12) });
  assert.equal(peak.input, 2);
  assert.equal(peak.output, 8);
  assert.equal(peak.peak, true);

  const off = resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash' }, { atMs: at(3) });
  assert.equal(off.input, 1);
  assert.equal(off.output, 4);
  assert.equal(off.peak, false);
});

test('peak windows: DeepSeek official uses Beijing weekday windows with cache rates', () => {
  const monday2am = (() => {
    const d = new Date(Date.UTC(2026, 9, 12, 2, 0));
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
    return d.getTime();
  })();
  const saturday2am = monday2am + 5 * 86_400_000;
  assert.equal(new Date(saturday2am).getUTCDay(), 6);

  const peak = resolvePrice({ vendor: 'deepseek', model: 'deepseek-flash' }, { atMs: monday2am });
  assert.equal(peak.peak, true);
  assert.equal(peak.output, 8);
  assert.equal(peak.cacheRead, 0.04);

  const weekend = resolvePrice({ vendor: 'deepseek', model: 'deepseek-flash' }, { atMs: saturday2am });
  assert.equal(weekend.peak, false);
  assert.equal(weekend.output, 4);
  assert.equal(weekend.cacheRead, 0.02);
});

test('isPeakAt: no timestamp means peak (the conservative direction)', () => {
  const rule = buildCatalog().find((r) => r.id === 'aliyun-deepseek-v41-flash');
  assert.equal(isPeakAt(rule, NaN), true);
  assert.equal(isPeakAt(rule, at(23)), false);
  assert.equal(isPeakAt(rule, at(7)), false);
  assert.equal(isPeakAt(rule, at(8)), true);
  assert.equal(isPeakAt(rule, at(21, 59)), true);
});

test('resolvePrice: user overrides win, and may pin a vendor', () => {
  const overrides = [{ pattern: 'deepseek', currency: 'CNY', input: 0.5, output: 1, label: '我的协议价' }];
  const anyVendor = resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash-1017' }, { overrides });
  assert.equal(anyVendor.input, 0.5);
  assert.equal(anyVendor.source, 'custom');

  const pinned = resolvePrice({ vendor: 'deepseek', model: 'deepseek-v4.1-flash' }, {
    overrides: [{ pattern: 'deepseek', vendor: 'aliyun', currency: 'CNY', input: 0.5, output: 1 }],
  });
  assert.equal(pinned.id, 'deepseek-v41-flash', 'a vendor-pinned override does not leak to another vendor');
});

test('matchPriceRule tolerates a bad pattern instead of throwing', () => {
  assert.equal(matchPriceRule({ pattern: '([' }, { model: 'x' }), false);
});

test('computeCost: input and output are priced per million, cached reads discounted', () => {
  const price = { id: 'p', currency: 'CNY', input: 2, output: 8, cacheRead: 0.2 };
  const cost = computeCost({ promptTokens: 1_000_000, completionTokens: 1_000_000 }, price);
  assert.equal(cost.currency, 'CNY');
  assert.equal(cost.amount, 10);

  const cached = computeCost({ promptTokens: 1_000_000, completionTokens: 0, cacheHitTokens: 500_000 }, price);
  assert.equal(cached.amount, 1.1, 'half at ¥2/M + half at ¥0.2/M');
});

test('computeCost: no cache rate falls back to the input rate, never to zero', () => {
  const price = { id: 'p', currency: 'USD', input: 3, output: 15, cacheRead: null };
  const cost = computeCost({ promptTokens: 1000, completionTokens: 0, cacheHitTokens: 1000 }, price);
  assert.equal(cost.amount, 0.003);
});

test('computeCost: no price is null — an unpriced call costs nothing *unknown*', () => {
  assert.equal(computeCost({ promptTokens: 10, completionTokens: 10 }, null), null);
});

test('buildUsageRow records the route, the vendor and the priced cost', () => {
  const price = resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash-1017' }, { atMs: at(12) });
  const row = buildUsageRow({
    kind: 'proactive',
    trigger: 'auto',
    usage: { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, real: true },
    model: 'deepseek-v4.1-flash-1017',
    provider: 'qwen-token-plan',
    vendor: 'aliyun',
    price,
    nowMs: at(12),
  });
  assert.equal(row.model, 'deepseek-v4.1-flash-1017');
  assert.equal(row.provider, 'qwen-token-plan');
  assert.equal(row.vendor, 'aliyun');
  assert.equal(row.priced, true);
  assert.equal(row.cost.currency, 'CNY');
  assert.equal(row.cost.amount, 2);
});

test('buildUsageRow without a price stays priced:false — history keeps meaning', () => {
  const row = buildUsageRow({
    kind: 'chat',
    trigger: 'user',
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15, real: true },
    model: 'mystery-model',
    nowMs: at(12),
  });
  assert.equal(row.priced, false);
  assert.equal(row.cost, null);
  assert.equal(row.totalTokens, 15, 'tokens are still recorded');
});

test('aggregateBilling: sums by vendor and model, counts unpriced honestly', () => {
  const rows = [
    buildUsageRow({
      kind: 'chat', trigger: 'user', nowMs: at(10), model: 'deepseek-v4.1-flash', provider: 'qwen-token-plan', vendor: 'aliyun',
      usage: { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, real: true },
      price: resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash' }, { atMs: at(10) }),
    }),
    buildUsageRow({
      kind: 'chat', trigger: 'user', nowMs: at(11), model: 'claude-sonnet-4', provider: 'anthropic',
      usage: { promptTokens: 0, completionTokens: 1_000_000, totalTokens: 1_000_000, real: true },
      price: resolvePrice({ model: 'claude-sonnet-4' }),
    }),
    buildUsageRow({
      kind: 'chat', trigger: 'user', nowMs: at(12), model: 'mystery-model',
      usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10, real: true },
    }),
  ];
  const bill = aggregateBilling(rows);
  assert.equal(bill.calls, 3);
  assert.equal(bill.pricedCalls, 2);
  assert.equal(bill.unpricedCalls, 1);
  assert.equal(bill.unpricedTokens, 10, 'the tokens behind the missing money are reported too');
  assert.equal(bill.totals.CNY, 2);
  assert.equal(bill.totals.USD, 15);
  assert.equal(bill.byProvider.length, 3);
  assert.deepEqual(bill.byProvider.map((p) => p.provider).sort(), ['aliyun', 'anthropic', 'unknown']);
});

test('aggregateBilling: a price override re-costs existing rows on read', () => {
  const row = buildUsageRow({
    kind: 'chat', trigger: 'user', nowMs: at(10), model: 'deepseek-v4.1-flash', provider: 'qwen-token-plan', vendor: 'aliyun',
    usage: { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, real: true },
    price: resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash' }, { atMs: at(10) }),
  });
  assert.equal(aggregateBilling([row]).totals.CNY, 2, 'peak list price');
  const repriced = aggregateBilling([row], {
    overrides: [{ vendor: 'aliyun', pattern: 'deepseek-v4.1-flash', currency: 'CNY', input: 0.5, output: 1 }],
  });
  assert.equal(repriced.totals.CNY, 0.5, 'the corrected price applies to history immediately');
});

test('aggregateBilling: blocked rows are not money', () => {
  const bill = aggregateBilling([{ blocked: true, cost: { currency: 'CNY', amount: 99 }, totalTokens: 0 }]);
  assert.equal(bill.calls, 0);
  assert.deepEqual(bill.totals, {});
});

test('aggregateBilling: a row without a recorded vendor is priced from the route table', () => {
  // Written before 0.2.238: provider known, vendor not. Re-reading must not leave it unpriced.
  const legacy = {
    at: new Date(at(10)).toISOString(), dateKey: '2026-11-11', kind: 'chat', trigger: 'user',
    promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000,
    model: 'deepseek-v4.1-flash', provider: 'qwen-token-plan', cost: null,
  };
  const vendorOf = (id) => (id === 'qwen-token-plan' ? 'aliyun' : '');
  const bill = aggregateBilling([legacy], { vendorOf });
  assert.equal(bill.pricedCalls, 1);
  assert.equal(bill.totals.CNY, 2);
  assert.equal(bill.byProvider[0].provider, 'aliyun');

  // A recorded vendor wins: the route may be re-pointed later, history must not follow it.
  const recorded = { ...legacy, vendor: 'deepseek' };
  const kept = aggregateBilling([recorded], { vendorOf });
  assert.equal(kept.totals.CNY, 2);
  assert.equal(kept.totals.USD, undefined);
});

test('aggregateBilling: byDay gives each day cost + priced/unpriced split for the history view', () => {
  const rows = [
    buildUsageRow({
      kind: 'chat', trigger: 'user', nowMs: at(10), model: 'deepseek-v4.1-flash', provider: 'qwen-token-plan', vendor: 'aliyun',
      usage: { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, real: true },
      price: resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash' }, { atMs: at(10) }),
    }),
    // A legacy row on the same day: tokens but no recorded model → unpriced.
    { at: new Date(at(11)).toISOString(), dateKey: '2026-11-11', kind: 'boot', trigger: 'auto', promptTokens: 5, completionTokens: 5, totalTokens: 10 },
  ];
  const day = aggregateBilling(rows).byDay.find((d) => d.dateKey === '2026-11-11');
  assert.equal(day.calls, 2);
  assert.equal(day.pricedCalls, 1);
  assert.equal(day.unpricedCalls, 1);
  assert.equal(day.unpricedTokens, 10);
  assert.equal(day.cost.CNY, 2, 'the day shows the priced money, not a fabricated total');
});

test('getRangeBill filters by date window and provider, keeps an all-time reference', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-range-'));
  try {
    const usagePath = join(dir, 'usage.jsonl');
    const rows = [
      { at: '2026-11-10T02:00:00Z', dateKey: '2026-11-10', kind: 'chat', provider: 'qwen-token-plan', vendor: 'aliyun', model: 'deepseek-v4.1-flash', promptTokens: 1000, completionTokens: 0, totalTokens: 1000, cost: { currency: 'CNY', amount: 0.002 }, priced: true },
      { at: '2026-11-20T02:00:00Z', dateKey: '2026-11-20', kind: 'chat', provider: 'other', vendor: 'openai', model: 'gpt-4o', promptTokens: 2000, completionTokens: 0, totalTokens: 2000, cost: { currency: 'USD', amount: 0.0006 }, priced: true },
    ];
    await writeFile(usagePath, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
    const { getRangeBill } = createBillingSnapshot({
      home: { usagePath },
      loadUsageConfig: async () => ({ billing: { enabled: true, prices: [] }, tzOffsetMinutes: 480 }),
      vendorOf: () => '',
    });
    const all = await getRangeBill({});
    assert.equal(all.calls, 2);
    assert.ok(all.allTotals.CNY > 0 && all.allTotals.USD > 0, 'all-time reference spans both currencies');
    const win = await getRangeBill({ from: '2026-11-15', to: '2026-11-25' });
    assert.equal(win.calls, 1, 'only the 11-20 row falls in the window');
    assert.equal(win.totalTokens, 2000);
    assert.equal(win.allTotals.CNY, all.allTotals.CNY, 'the all-time reference ignores the window');
    const prov = await getRangeBill({ provider: 'aliyun' });
    assert.equal(prov.calls, 1, 'provider filter keeps only the aliyun row');
    assert.equal(prov.totalTokens, 1000);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test('host turn billing records assistant usage for the daily card and resolves by messageId', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-host-turn-'));
  try {
    const listeners = [];
    const emitted = [];
    const ctx = { on(name, cb, options) { assert.equal(name, 'session/event'); assert.equal(options.global, true); listeners.push(cb); return () => {}; } };
    const host = createHostTurnBilling({
      ctx,
      home: { usagePath: join(dir, 'usage.jsonl') },
      loadUsageConfig: async () => ({ billing: { enabled: true, prices: [] } }),
      vendorOf: (id) => id === 'qwen-token-plan' ? 'aliyun' : '',
      getRoute: () => ({ provider: 'qwen-token-plan', model: 'deepseek-v4.1-flash' }),
      pushEvent: (...args) => emitted.push(args),
    });
    const evt = { type: 'assistant/message', data: { message: { id: 'msg-1' }, usage: { inputTokens: 100_000, outputTokens: 1000 } } };
    await listeners[0]({ sessionId: 'session-a' }, evt);
    await listeners[0]({ sessionId: 'session-a' }, evt);
    const turn = await host.getTurnCost('msg-1');
    assert.equal(turn.found, true);
    assert.equal(turn.totalTokens, 101_000);
    assert.equal(turn.priced, true);
    assert.equal(turn.cost.currency, 'CNY');
    const rows = (await readFile(join(dir, 'usage.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(rows.length, 1, 'duplicate host event must not double count');
    assert.equal(rows[0].kind, 'chat');
    assert.equal(rows[0].messageId, 'msg-1');
    assert.equal(emitted.length, 1, 'card refresh event emitted once');
    host.dispose();
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test('summarizeUsage carries the day cost and unpriced count', () => {
  const rows = [
    buildUsageRow({
      kind: 'dream-llm', trigger: 'auto', model: 'deepseek-v4.1-flash', vendor: 'aliyun', nowMs: at(9),
      usage: { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000, real: true },
      price: resolvePrice({ vendor: 'aliyun', model: 'deepseek-v4.1-flash' }, { atMs: at(9) }),
    }),
    buildUsageRow({
      kind: 'chat', trigger: 'user', model: 'mystery', nowMs: at(9),
      usage: { promptTokens: 10, completionTokens: 0, totalTokens: 10, real: true },
    }),
  ];
  const sum = summarizeUsage(rows, { nowMs: at(12), tzOffsetMinutes: TZ });
  assert.equal(sum.cost.CNY, 2);
  assert.equal(sum.pricedCalls, 1);
  assert.equal(sum.unpricedCalls, 1);
  assert.equal(sum.byKind.find((k) => k.kind === 'dream-llm').cost.CNY, 2);
});

test('formatCost / formatTotals keep tiny amounts visible', () => {
  assert.equal(formatCost(0.0042, 'CNY'), '¥0.0042');
  assert.equal(formatCost(1.234, 'USD'), '$1.23');
  assert.equal(formatTotals({ CNY: 1.5, USD: 0 }), '¥1.50');
  assert.equal(formatTotals({}), '—');
});

test('buildCatalog drops malformed override rows but keeps the built-ins', () => {
  const catalog = buildCatalog([{ pattern: '', input: 1, output: 1 }, { pattern: 'x', input: -1, output: 1 }]);
  assert.equal(catalog.filter((c) => c.source === 'custom').length, 0);
  assert.ok(catalog.some((c) => c.source === 'builtin'));
});

/** A desktop-style profile patch naming one route's endpoint. */
async function writePatch(dir, provider = 'qwen-token-plan', baseURL = 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1') {
  const patchPath = join(dir, 'cordis.patch.yml');
  await writeFile(patchPath, [
    '- id: llm-pi-ai',
    '  name: "@deepseek-ai/dsh-llm-pi-ai"',
    '  config:',
    '    providers:',
    `      ${provider}:`,
    `        baseURL: ${baseURL}`,
    '        models:',
    '          - id: deepseek-v4.1-flash',
    '            name: DeepSeek V4.1 Flash',
    '      other-route:',
    '        baseURL: https://open.bigmodel.cn/api/paas/v4',
  ].join('\n'), 'utf8');
  return patchPath;
}

test('parseProviderBaseUrls reads providers.<route>.baseURL and nothing else', () => {
  const map = parseProviderBaseUrls([
    '- id: llm-pi-ai',
    '  config:',
    '    providers:',
    '      qwen-token-plan:',
    '        baseURL: https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1  # 北京',
    '        models:',
    '          - id: deepseek-v4.1-flash',
    '            baseURL: https://nested.example.com/v1',
    '      zhipu:',
    "        baseURL: 'https://open.bigmodel.cn/api/paas/v4'",
    '    unrelated:',
    '      providers:',
    '        not-a-route:',
    '          baseURL: https://ignored.example.com',
  ].join('\n'));
  assert.equal(map.get('qwen-token-plan'), 'https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1');
  assert.equal(map.get('zhipu'), 'https://open.bigmodel.cn/api/paas/v4');
  assert.equal(map.has('nested'), false, 'a model-level baseURL is not a route endpoint');
});

test('createProviderVendor: no profile context means no vendor, not a guess', () => {
  assert.equal(createProviderVendor({})('qwen-token-plan'), '');
  assert.equal(createProviderVendor({ getProfileContext: () => null })('qwen-token-plan'), '');
});

test('meteredCall resolves the vendor from the provider baseURL and prices the row', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-meter-'));
  try {
    const usagePath = join(dir, 'logs', 'usage.jsonl');
    const patchPath = await writePatch(dir);
    const rt = createUsageRuntime({
      home: { usagePath, configPath: join(dir, 'config.json') },
      cfg: {},
      warn: () => {},
      pushEvent: () => 0,
      sessionController: () => null,
      getProfileContext: () => ({ patchPath }),
      desktopSelection: { current: () => ({ model: 'deepseek-v4.1-flash', provider: 'qwen-token-plan' }) },
    });
    const res = await rt.meteredCall({
      kind: 'intent-llm',
      trigger: 'user',
      prompt: 'x',
      call: async () => ({ text: 'ok', usage: { inputTokens: 1_000_000, outputTokens: 0 } }),
    });
    assert.equal(res.route.provider, 'qwen-token-plan');
    assert.equal(res.cost, 'priced');
    const rows = (await readFile(usagePath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].model, 'deepseek-v4.1-flash');
    assert.equal(rows[0].vendor, 'aliyun', 'vendor came from the baseURL, not the model name');
    assert.equal(rows[0].priced, true);
    assert.ok(rows[0].cost.amount > 0);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test('meteredCall leaves the row unpriced when the baseURL cannot be read', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-meter-novendor-'));
  try {
    const usagePath = join(dir, 'logs', 'usage.jsonl');
    const rt = createUsageRuntime({
      home: { usagePath, configPath: join(dir, 'config.json') },
      cfg: {},
      warn: () => {},
      pushEvent: () => 0,
      sessionController: () => null,
      getProfileContext: () => null,
      desktopSelection: { current: () => ({ model: 'deepseek-v4.1-flash', provider: 'qwen-token-plan' }) },
    });
    const res = await rt.meteredCall({
      kind: 'intent-llm', trigger: 'user', prompt: 'x',
      call: async () => ({ text: 'ok', usage: { inputTokens: 1000, outputTokens: 10 } }),
    });
    assert.equal(res.cost, 'unpriced');
    const rows = (await readFile(usagePath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(rows[0].vendor, '');
    assert.equal(rows[0].priced, false);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ---------------------------------------------------------------------------
// HTTP surface: the card polls /api/usage/billing; overrides round-trip.
// ---------------------------------------------------------------------------

function createMockCtx(dir) {
  const routes = new Map();
  const disposers = [];
  const webServer = {
    registerRoute(method, path, handler) {
      routes.set(`${method} ${path}`, handler);
      return () => {};
    },
  };
  const mockCtx = {
    tools: { register: () => () => {} },
    systemPrompt: { section: () => () => {}, context: () => () => {} },
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === 'function') disposers.push(dispose);
    },
    provide() {},
    set(k, v) { mockCtx[k] = v; },
    get(k) {
      if (k === 'dshHomePath') return (...segs) => join(dir, ...segs);
      if (k === 'webServer') return webServer;
      return mockCtx[k];
    },
    inject(deps, callback) {
      const inner = callback({ ...mockCtx, webServer, get: mockCtx.get });
      return typeof inner === 'function' ? inner : () => {};
    },
  };
  return { mockCtx, routes, dispose: () => { for (const d of disposers) d(); } };
}

const body = (out) => JSON.parse(out.body);

async function withCtx(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'sm-billing-'));
  const { mockCtx, routes, dispose } = createMockCtx(dir);
  apply(mockCtx, {});
  try {
    await mockCtx.soulmate.ready;
    await fn({ routes, dir });
  } finally {
    dispose();
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

test('billing API: an empty ledger reports an enabled, zero card', async () => {
  await withCtx(async ({ routes }) => {
    const res = await routes.get('GET /dsh-soulmate/api/usage/billing')({ method: 'GET', url: '/dsh-soulmate/api/usage/billing' });
    assert.equal(res.status, 200);
    const json = body(res);
    assert.equal(json.ok, true);
    assert.equal(json.enabled, true);
    assert.equal(json.today.calls, 0);
    assert.equal(json.today.label, '—', 'nothing spent yet must read as a dash');
  });
});

test('billing API: price overrides round-trip and reject bad rows loudly', async () => {
  await withCtx(async ({ routes }) => {
    const post = (payload) => routes.get('POST /dsh-soulmate/api/usage')({
      method: 'POST',
      url: '/dsh-soulmate/api/usage',
      body: payload,
      headers: { 'content-type': 'application/json' },
    });

    const ok = body(await post({
      billing: {
        prices: [{ vendor: 'aliyun', pattern: 'deepseek', currency: 'CNY', input: 0.1, output: 0.2, label: '促销价' }],
      },
    }));
    assert.equal(ok.ok, true);

    const get = () => routes.get('GET /dsh-soulmate/api/usage')({ method: 'GET', url: '/dsh-soulmate/api/usage' });
    const settings = body(await get()).config.billing;
    assert.deepEqual(settings.prices, ok.config.billing.prices);
    const malformed = await post({ billing: { prices: [{ pattern: '[', input: 1, output: 2 }] } });
    assert.equal(malformed.status, 400);
    assert.deepEqual(body(await get()).config.billing.prices, settings.prices);
    assert.equal((await post({ billing: { prices: [] } })).status, 200);
    assert.deepEqual(body(await get()).config.billing.prices, []);
    const bad = await post({ billing: { prices: [{ pattern: 'x' }] } });
    assert.equal(bad.status, 400);
    assert.match(String(body(bad).error), /prices\[0\]/);

    const badCurrency = await post({ billing: { displayCurrency: 'EUR' } });
    assert.equal(badCurrency.status, 400);
  });
});