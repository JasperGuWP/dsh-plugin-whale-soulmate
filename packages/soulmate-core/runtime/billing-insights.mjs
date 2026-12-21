import { lacksTokenSplit } from '../billing.mjs';
import { classify } from './billing-event.mjs';

const round = n => Math.round(n * 1e6) / 1e6;
const empty = () => ({ api: 0, plan: 0, saved: 0, off: 0, calls: 0, tokens: 0, missing: 0 });
function add(bucket, row) {
  bucket.calls++;
  bucket.tokens += row.totalTokens || 0;
  if (row.cost?.currency !== 'CNY') { bucket.missing++; return; }
  const key = classify(row.provider, row.billingMode) === 'Plan' ? 'plan' : 'api';
  bucket[key] = round(bucket[key] + Number(row.cost.amount));
  bucket.saved += row.cacheSavings || 0;
  bucket.off += row.offSavings || 0;
}

export function insights(rows, provider = '', model = '', detail = true) {
  const total = empty(), groups = new Map(), gaps = new Map();
  for (const row of rows) {
    const route = row.provider || 'unknown', name = row.model || 'unknown';
    if (row.blocked || (provider && provider !== route && provider !== row.vendor) || (model && model !== name)) continue;
    add(total, row);
    if (!detail) continue;
    const key = JSON.stringify([row.dateKey, route, name]);
    if (!groups.has(key)) groups.set(key, { day: row.dateKey, provider: route, model: name, ...empty() });
    add(groups.get(key), row);
    if (row.cost?.currency === 'CNY') continue;
    const reason = name === 'unknown' ? '缺少模型记录' : lacksTokenSplit(row) ? '缺少输入输出明细'
      : row.cost ? '缺少人民币单价' : !row.vendor ? '厂商未确认，缺少专用单价' : '模型缺少单价';
    const id = JSON.stringify([route, name, reason]);
    if (!gaps.has(id)) gaps.set(id, { provider: route, model: name, reason, calls: 0,
      editable: name !== 'unknown' && route !== 'unknown' && !lacksTokenSplit(row) });
    gaps.get(id).calls++;
  }
  for (const b of [total,...groups.values()]) { b.saved = round(b.saved); b.off = round(b.off); }
  return detail ? { ...total, lines: [...groups.values()].sort((a,b)=>a.day.localeCompare(b.day)),
    gaps: [...gaps.values()].sort((a,b)=>b.calls-a.calls) } : total;
}

export function spending(rows, today, start, cfg) {
  const month = insights(rows.filter(r => r.dateKey?.startsWith(today.slice(0,7)) && r.dateKey <= today), '', '', false);
  const recent = rows.filter(r => r.provider === 'deepseek-account' && r.dateKey >= start && r.dateKey <= today);
  const week = insights(recent, '', '', false);
  return { month, budget: cfg.monthlyBudget || 0, threshold: cfg.lowBalance || 0, daily: week.api / 7,
    change: cfg.official?.history?.at(-1)?.until || 0 };
}
