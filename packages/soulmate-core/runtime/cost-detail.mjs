import { buildCatalog, computeCost, isPeakAt, resolvePrice } from '../billing.mjs';
import { normalizeUsage } from '../usage.mjs';

const hour = 3600000;
export function tariff(now = Date.now(), official) {
  const schedule = buildCatalog([], official).find(p => p.id === 'deepseek-v41-flash');
  const peak = isPeakAt(schedule, now);
  const start = Math.floor((now + 8 * hour) / (24 * hour)) * 24 * hour - 8 * hour;
  const windows = schedule.peakWindows.filter(([a]) => isPeakAt(schedule, start + Math.round(a * hour)));
  const boundaries = [...new Set([0, ...schedule.peakWindows.flat()])].sort((a,b) => a-b);
  let next;
  for (let day = start; !next && day < now + 32 * 24 * hour; day += 24 * hour) {
    next = boundaries.map(h => day + Math.round(h * hour)).find(t => t > now && isPeakAt(schedule, t) !== peak);
  }
  return { peak, next, start, windows };
}

export function walletCny(wallet) {
  if (wallet?.status !== 'ready' || !Array.isArray(wallet.value) || !Array.isArray(wallet.bonusWallets ?? [])) return null;
  const items = [...wallet.value, ...(wallet.bonusWallets ?? [])].filter(x => x?.currency?.toUpperCase?.() === 'CNY');
  if (!items.length || items.some(x => !['string','number'].includes(typeof x.balance) ||
    !String(x.balance).trim() || !Number.isFinite(Number(x.balance)))) return null;
  return items.reduce((sum, x) => sum + Number(x.balance), 0);
}

export function createWallet(ctx) {
  let cache;
  const invalidate = () => { cache = null; };
  const offs = ['deepseek-account/signed-out', 'deepseek-account/session-expired', 'deepseek-account/signed-in']
    .map(name => ctx?.on?.(name, invalidate));
  async function read() {
    try {
      const account = ctx?.get?.('deepseekAccount');
      if (!account?.getBalance) return null;
      const service = account[Symbol.for('cordis.original')] ?? account;
      if (cache?.service === service && Date.now() < cache.until) return cache.pending;
      const entry = { service, until: Date.now() + 60000 };
      cache = entry;
      entry.pending = Promise.resolve().then(() => account.getBalance({
        version: '', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      })).then(data => cache === entry ? walletCny(data) : null).catch(() => null);
      return entry.pending;
    } catch { return null; }
  }
  return { read, dispose() { invalidate(); for (const off of offs) if (typeof off === 'function') off(); } };
}

function classify(provider, mode) {
  if (mode === 'plan' || mode === 'subscription') return 'Plan';
  if (mode === 'api') return 'API';
  return /(?:^|[-_])(plan|subscription|codex|copilot)(?:$|[-_])|^(kimi-code|workbuddy|cursor|windsurf|trae)$/i.test(provider) ? 'Plan' : 'API';
}

// Query only a completed turn. Never persist replayed events or expose message text.
export function quoteTurn(records, from, to, prices, vendorOf, official) {
  const catalog = buildCatalog(prices, official);
  const events = records.map(r => r.event ?? r).filter(e => e.seq >= from && e.seq <= to).sort((a,b) => a.seq - b.seq);
  const calls = [];
  const seen = new Set();
  let route = {};
  for (const ev of events) {
    const d = ev.data || {};
    if (ev.type === 'request/header') route = d.header?.config ?? {};
    if (ev.type !== 'assistant/message' && ev.type !== 'compaction/summary') continue;
    const msg = d.message ?? d;
    const usage = normalizeUsage({ usage: d.usage ?? msg.usage ?? d.tokenUsage ?? msg.tokenUsage });
    const key = msg.id || d.messageId || ev.seq;
    if (!usage.real || seen.has(key)) continue;
    seen.add(key);
    const source = msg.source || {};
    const provider = String(source.provider || d.provider || msg.provider || route.provider || '');
    const model = String(source.model || d.model || msg.model || route.model || '');
    const at = typeof ev.time === 'number' ? ev.time : Date.parse(ev.time ?? ev.at);
    const price = resolvePrice({ provider, model, vendor: vendorOf?.(provider) || '' }, { catalog, atMs: at });
    const cost = price?.currency === 'CNY' ? computeCost(usage, price) : null;
    const cache = Math.min(usage.promptTokens, Math.max(0, usage.cacheHitTokens || 0));
    const rates = cost ? [price.input, price.output, price.cacheRead ?? price.input] : null;
    calls.push({ provider, model, at: Number.isFinite(at) ? at : null,
      mode: classify(provider, d.billingMode ?? source.billingMode ?? route.billingMode),
      kind: ev.type === 'compaction/summary' ? '压缩摘要' : '模型调用',
      tokens: [usage.promptTokens - cache, usage.completionTokens, cache],
      totalTokens: usage.totalTokens, rates, amount: cost?.amount ?? null });
  }
  const priced = calls.filter(c => c.amount !== null);
  const sum = mode => priced.reduce((n,c) => n + (!mode || mode === c.mode ? c.amount : 0), 0);
  return { ok: true, found: !!calls.length, calls, api: sum('API'), plan: sum('Plan'),
    amount: priced.length ? sum() : null, unpriced: calls.length - priced.length };
}

export async function readTurn(query, controller, billing, vendorOf) {
  if (!billing.enabled) return { ok: true, enabled: false };
  const { sessionId, from, to } = query;
  if (!sessionId || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
      from < 0 || to < from || !controller?.events) return { ok: false };
  try {
    const page = await controller.events({
      address: { kind: 'session', sessionId }, throughSeq: to, beforeSeq: to + 1,
      maxMessages: Math.min(2048, to - from + 1), turnWindow: { minMessages: 1, minTurns: 1 },
    }, AbortSignal.timeout(12000));
    const records = Array.isArray(page) ? page : page?.records ?? [];
    if (!records.some(r => (r.event ?? r).seq === from)) return { ok: true, found: false };
    return quoteTurn(records, from, to, billing.prices, vendorOf, billing.official);
  } catch { return { ok: false, error: '暂时无法读取本轮用量' }; }
}
