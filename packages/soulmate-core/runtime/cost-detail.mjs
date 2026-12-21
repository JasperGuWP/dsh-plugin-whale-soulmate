import { buildCatalog, computeCost, isPeakAt, resolvePrice } from '../billing.mjs';
import { billingEvent, classify } from './billing-event.mjs';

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

export function createWallet(ctx, ttl = 15000) {
  let cache;
  let epoch = 0;
  const invalidate = () => { cache = null; };
  const offs = ['deepseek-account/signed-out', 'deepseek-account/session-expired', 'deepseek-account/signed-in']
    .map(name => ctx?.on?.(name, () => { epoch++; invalidate(); }));
  async function read() {
    try {
      const account = ctx?.get?.('deepseekAccount');
      if (!account?.getBalance) return null;
      const service = account[Symbol.for('cordis.original')] ?? account;
      if (cache?.service === service && Date.now() < cache.until) return cache.pending;
      const entry = { service, until: Date.now() + ttl };
      cache = entry;
      entry.pending = Promise.resolve().then(() => account.getBalance({
        version: '', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      })).then(data => cache === entry ? walletCny(data) : null).catch(() => null);
      return entry.pending;
    } catch { return null; }
  }
  return { read, epoch:()=>epoch, invalidate, dispose() { invalidate(); for (const off of offs) if (typeof off === 'function') off(); } };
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
    const fields = billingEvent(ev, route);
    if (!fields) continue;
    const { usage, model, provider, at } = fields;
    const key = fields.messageId || ev.seq;
    if (!usage.real || seen.has(key)) continue;
    seen.add(key);
    const source = (d.message ?? d).source || {};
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
    const signal = AbortSignal.timeout(12000);
    const records = [];
    let end = to;
    while (end >= from) {
      signal.throwIfAborted();
      const page = await controller.events({
        address: { kind: 'session', sessionId }, throughSeq: end, beforeSeq: end + 1,
        maxMessages: Math.min(2048, end - from + 1), turnWindow: { minMessages: 1, minTurns: 1 },
      }, signal);
      let first = end + 1;
      for (const r of Array.isArray(page) ? page : page?.records ?? []) {
        const ev = r.event ?? r;
        if (!Number.isSafeInteger(ev.seq) || ev.seq < from || ev.seq > end) continue;
        first = Math.min(first, ev.seq);
        if (['request/header','assistant/message','compaction/summary'].includes(ev.type)) records.push(ev);
      }
      if (first > end) return { ok: true, found: false };
      end = first - 1;
    }
    return quoteTurn(records, from, to, billing.prices, vendorOf, billing.official);
  } catch { return { ok: false, error: '暂时无法读取本轮用量' }; }
}
