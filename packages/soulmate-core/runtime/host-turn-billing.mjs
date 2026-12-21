// Observe completed host assistant messages so normal DSH conversation usage is included
// in the daily cost card and can be looked up by message id for the turn action row.
import { appendUsageRow, buildUsageRow, readUsageRows } from '../usage.mjs';
import { billingEvent } from './billing-event.mjs';
import { repriceRow, resolvePrice } from '../billing.mjs';
import { str } from '../small-utils.mjs';

const MAX_RECENT = 500;

/** @param {{ctx:any,home:{usagePath:string},loadUsageConfig:()=>Promise<any>,vendorOf:(id:string)=>string,getRoute:()=>object,pushEvent?:(type:string,data?:object)=>void,warn?:(...args:any[])=>void}} deps */
export function createHostTurnBilling({ ctx, home, loadUsageConfig, vendorOf, getRoute, pushEvent, warn }) {
  const recent = new Map();
  let disposed = false;

  const remember = (id, row) => {
    if (!id) return;
    recent.delete(id);
    recent.set(id, row);
    while (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value);
  };

  // Restore recent message->price mappings from the append-only ledger, so reopening the
  // app does not lose the cost beside already-rendered assistant messages.
  const restored = readUsageRows(home.usagePath).then((rows) => {
    for (const row of rows.slice(-MAX_RECENT)) {
      if (row?.messageId) remember(str(row.messageId), row);
    }
  }).catch((err) => warn?.('host turn billing restore failed', err));

  // The global event and the dedicated session waiter race. Serialize both writes
  // for the same assistant id without blocking unrelated sessions.
  const pending = new Map(), turns = new Map();
  async function recordMessage(row) {
    const id = row.messageId;
    const prior = pending.get(id) || restored;
    const task = prior.then(async () => {
      const existing = recent.get(id);
      if (existing) {
        if (existing.kind === 'chat' && row.kind !== 'chat') {
          // Host won the race. Reclassify its spend for the automatic cap without
          // appending another token amount or rewriting the ledger in place.
          const patch = { kind: row.kind, trigger: row.trigger, note: row.note };
          const res = await appendUsageRow(home.usagePath, { type: 'usage-attribution', messageId: id, ...patch });
          if (!res.ok) return res;
          remember(id, { ...existing, ...patch });
        }
        return { ok: true, duplicate: true };
      }
      const res = await appendUsageRow(home.usagePath, row);
      if (res.ok) remember(id, row);
      return res;
    });
    pending.set(id, task);
    try { return await task; }
    finally { if (pending.get(id) === task) pending.delete(id); }
  }

  const off = typeof ctx?.on === 'function'
    ? ctx.on('session/event', async (_session, event) => {
        if (disposed || !event) return;
        try {
          const sid = _session?.id || _session?.sessionId || '';
          if (event.type === 'turn/start') { turns.set(sid,event.seq); return; }
          if (event.type === 'turn/end') { turns.delete(sid); return; }
          const fields = billingEvent(event);
          if (!fields) return;
          const { messageId, usage, model, provider, summary } = fields;
          const nowMs = fields.at ?? Date.now();
          if (!messageId || !usage.real || recent.has(messageId)) return;
          const route = getRoute?.() || {};
          const actualModel = model || str(route.model);
          const actualProvider = provider || str(route.provider);
          const vendor = actualProvider ? vendorOf(actualProvider) : '';
          const cfg = await loadUsageConfig();
          const price = cfg.billing.enabled
            ? resolvePrice({ model: actualModel, provider: actualProvider, vendor }, { overrides: cfg.billing.prices, official: cfg.billing.official, atMs: nowMs })
            : null;
          const row = {
            ...buildUsageRow({ nowMs, kind: 'chat', trigger: 'user', usage, model: actualModel, provider: actualProvider, vendor, price }),
            messageId, sessionId:sid, turnSeq: turns.get(sid),
            billingMode: provider ? fields.billingMode : undefined,
            note: summary ? 'compaction summary' : 'host conversation turn',
          };
          const res = await recordMessage(row);
          if (!res.ok) {
            warn?.('host turn usage append failed', res.error);
            return;
          }
          if (res.duplicate) return;
          pushEvent?.('usage', { kind: 'chat', tokens: row.totalTokens, priced: row.priced === true });
        } catch (err) {
          warn?.('host turn billing failed', err);
        }
      }, { global: true })
    : null;

  return {
    recordMessage,
    async getTurnCost(messageId) {
      const id = str(messageId).trim();
      await restored;
      const saved = recent.get(id);
      if (!saved) return null;
      const { billing } = await loadUsageConfig();
      if (!billing.enabled) return { ok: true, found: false, enabled: false };
      const row = repriceRow(saved, { overrides: billing.prices, official: billing.official, vendorOf });
      return {
        ok: true,
        found: true,
        messageId: id,
        priced: row.priced === true,
        cost: row.cost || null,
        totalTokens: row.totalTokens || 0,
      };
    },
    dispose() {
      disposed = true;
      if (typeof off === 'function') off();
    },
  };
}