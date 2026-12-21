// Billing snapshot for the cost card above the input.
//
// Lives in its own module so `usage-runtime.mjs` stays inside the assembly-file ceiling;
// the card only needs this view, never the session-event scan that `/api/usage` performs.
//
// Cost is re-priced at read time (overrides included), so a user who edits a price in
// settings sees the corrected number immediately instead of only on the next call.
import { indexSessions, summaryExtras, balanceCheck } from './billing-extra.mjs';
import { insights, spending } from './billing-insights.mjs';
import { stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { aggregateBilling, buildCatalog, formatTotals, repriceRow } from '../billing.mjs';
import { localDateKey, readUsageRows } from '../usage.mjs';
import { str } from '../small-utils.mjs';

/**
 * @param {{home:{usagePath:string}, loadUsageConfig:() => Promise<object>, vendorOf?:(id:string)=>string}} deps
 * @returns {{getBillingSnapshot:(o?:object)=>Promise<object>, getRangeBill:(o?:object)=>Promise<object>}}
 */
export function createBillingSnapshot({ home, loadUsageConfig, vendorOf }) {
  // Share one immutable priced ledger per plugin instance. An idle poll costs a stat,
  // not a JSONL parse and several full aggregations. Bound the range cache to one filter.
  let cache;
  const reconcile = balanceCheck();
  const price = (rows, filters) => aggregateBilling(rows, { prepriced: true, countCurrency:'CNY', ...filters });

  async function loadLedger(cfg) {
    const info = await stat(home.usagePath, { bigint: true }).catch(err => {
      if (err.code !== 'ENOENT') throw err;
      return null;
    });
    const fileKey = info ? [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/') : 'empty';
    const revision = createHash('sha256')
      .update(JSON.stringify([cfg.billing, vendorOf?.revision?.()])).digest('hex');
    const key = fileKey + ':' + revision;
    if (cache?.key === key) return cache.promise;
    const promise = (async () => {
      const rows = info ? await readUsageRows(home.usagePath) : [];
      const catalog = buildCatalog(cfg.billing.prices, cfg.billing.official);
      const vendors = new Map();
      const lookup = id => {
        if (!vendors.has(id)) vendors.set(id, vendorOf?.(id) || '');
        return vendors.get(id);
      };
      if (cfg.billing.enabled) {
        for (let i = 0; i < rows.length; i++) {
          const row = repriceRow(rows[i], { catalog, vendorOf: lookup });
          rows[i] = row;
        }
      }
      return { rows, revision, sessions:indexSessions(rows), allBill: cfg.billing.enabled ? price(rows) : null };
    })();
    cache = { key, promise };
    try { return await promise; }
    catch (err) {
      if (cache?.promise === promise) cache = null;
      throw err;
    }
  }

  async function getBillingSnapshot(options = {}) {
    const cfgUsage = options.cfgUsage || await loadUsageConfig();
    if (!cfgUsage.billing.enabled) return { ok: true, enabled: false };
    const ledger = options.ledger || await loadLedger(cfgUsage);
    const { rows: all, allBill } = ledger;
    const nowMs = Number.isFinite(Number(options.nowMs)) ? Number(options.nowMs) : Date.now();
    const todayKey = localDateKey(nowMs, cfgUsage.tzOffsetMinutes);
    if (ledger.card?.today.dateKey === todayKey) return {...ledger.card,extras:summaryExtras(all,cfgUsage.billing,nowMs)};
    const startKey = localDateKey(nowMs - 6 * 86_400_000, cfgUsage.tzOffsetMinutes);
    const week = all.filter(row => row.dateKey >= startKey && row.dateKey <= todayKey);
    const todayBill = price(week.filter(row => row.dateKey === todayKey));
    const weekBill = price(week);
    let firstAt = '';
    let lastAt = '';
    for (const row of all) {
      const at = Date.parse(String(row?.at || ''));
      if (!Number.isFinite(at)) continue;
      if (!firstAt || at < Date.parse(firstAt)) firstAt = row.at;
      if (!lastAt || at > Date.parse(lastAt)) lastAt = row.at;
    }

    ledger.card = {
      ok: true,
      enabled: true,
      priceRevision: ledger.revision,
      spending: spending(all, todayKey, startKey, cfgUsage.billing),
      extras: summaryExtras(all,cfgUsage.billing,nowMs),
      split: insights(week.filter(r => r.dateKey === todayKey), '', '', false),
      customPrices: cfgUsage.billing.prices?.length || 0,
      showCard: cfgUsage.billing.showCard,
      displayCurrency: cfgUsage.billing.displayCurrency,
      asOf: todayBill.asOf,
      today: {
        dateKey: todayKey,
        totals: todayBill.totals,
        label: formatTotals(todayBill.totals),
        calls: todayBill.calls,
        pricedCalls: todayBill.pricedCalls,
        unpricedCalls: todayBill.unpricedCalls,
        unpricedTokens: todayBill.unpricedTokens,
        totalTokens: todayBill.totalTokens,
        estimatedCalls: todayBill.estimatedCalls,
        byKind: todayBill.byKind.slice(0, 6),
        byModel: todayBill.byModel.slice(0, 6),
        byProvider: todayBill.byProvider.slice(0, 6),
      },
      week: {
        byDay: weekBill.byDay,
        totals: weekBill.totals,
        label: formatTotals(weekBill.totals),
        calls: weekBill.calls,
        unpricedCalls: weekBill.unpricedCalls,
      },
      all: {
        totals: allBill.totals,
        label: formatTotals(allBill.totals),
        calls: allBill.calls,
        pricedCalls: allBill.pricedCalls,
        unpricedCalls: allBill.unpricedCalls,
        unpricedTokens: allBill.unpricedTokens,
        totalTokens: allBill.totalTokens,
        byProvider: allBill.byProvider,
        byModel: allBill.byModel,
        byDay: allBill.byDay,
        firstAt,
        lastAt,
      },
    };
    return ledger.card;
  }

  // Date-range search for the statistics view: a local-date window [from, to] (YYYY-MM-DD,
  // inclusive) plus optional provider / model filters. Empty from/to means "all". The
  // all-time total rides along so the UI can keep a "累计" reference beside the window.
  async function getRangeBill(options = {}) {
    const cfgUsage = await loadUsageConfig();
    if (!cfgUsage.billing.enabled) return { ok: true, enabled: false };
    const ledger = await loadLedger(cfgUsage);
    const { rows: all, allBill } = ledger;
    const from = str(options.from).slice(0, 10);
    const to = str(options.to).slice(0, 10);
    const provider = str(options.provider);
    const model = str(options.model);
    const key = JSON.stringify([from, to, provider, model]);
    if (ledger.range?.key === key) return ledger.range.value;
    const rows = all.filter((r) => {
      const key = str(r && r.dateKey);
      return r && (!from || key >= from) && (!to || key <= to);
    });
    const bill = from || to || provider || model ? price(rows, { provider, model }) : allBill;
    const value = {
      ok: true, enabled: true, from, to, provider, model, asOf: bill.asOf,
      label: formatTotals(bill.totals), totals: bill.totals,
      insights: insights(rows, provider, model),
      ranking: [...indexSessions(rows.filter(r=>(!provider || (r.vendor || r.provider || 'unknown')===provider || r.provider===provider) && (!model || (r.model || 'unknown')===model))).values()]
        .filter(s=>s.calls).sort((a,b)=>b.api-a.api || b.plan-a.plan),
      calls: bill.calls, pricedCalls: bill.pricedCalls, unpricedCalls: bill.unpricedCalls,
      unpricedTokens: bill.unpricedTokens, totalTokens: bill.totalTokens,
      byDay: bill.byDay, byModel: bill.byModel, byProvider: bill.byProvider.slice(0, 8),
      allLabel: formatTotals(allBill.totals), allTotals: allBill.totals,
      providers: allBill.byProvider.map((p) => p.provider),
      models: allBill.byModel.map((m) => ({ provider: m.provider, model: m.model })),
    };
    ledger.range = { key, value };
    return value;
  }

  async function sessionBill(id) {
    const cfg = await loadUsageConfig();
    if (!cfg.billing.enabled || !id) return { ok: true, enabled: false };
    const { sessions } = await loadLedger(cfg);
    return { ok: true, ...sessions.get(id) };
  }
  async function compareBalance(balance,epoch) {
    if (!Number.isFinite(balance)) return null;
    const {rows} = await loadLedger(await loadUsageConfig());
    return reconcile(rows,balance,epoch);
  }
  return { getBillingSnapshot, getRangeBill, loadLedger, sessionBill, compareBalance };
}