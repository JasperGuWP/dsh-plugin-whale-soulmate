// Observe completed host assistant messages so normal DSH conversation usage is included
// in the daily cost card and can be looked up by message id for the turn action row.
import { appendUsageRow, buildUsageRow, normalizeUsage, readUsageRows } from '../usage.mjs';
import { repriceRow, resolvePrice } from '../billing.mjs';
import { str } from '../small-utils.mjs';

const MAX_RECENT = 500;

function eventData(event) {
  return event?.data && typeof event.data === 'object' ? event.data : event || {};
}

function turnFields(event) {
  const data = eventData(event);
  const message = data.message && typeof data.message === 'object' ? data.message : data;
  const usage = data.usage ?? message.usage ?? data.tokenUsage ?? message.tokenUsage;
  const messageId = str(message.id ?? data.messageId ?? data.message_id ?? event?.messageId).trim();
  const model = str(data.model ?? message.model ?? message.source?.model ?? data.modelId ?? data.request?.model ?? data.config?.model);
  const provider = str(data.provider ?? message.provider ?? message.source?.provider ?? data.providerId ?? data.request?.provider ?? data.config?.provider);
  return { messageId, usage: normalizeUsage({ usage }), model, provider };
}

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
  const pending = new Map();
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
        if (disposed || str(event?.type) !== 'assistant/message') return;
        try {
          const { messageId, usage, model, provider } = turnFields(event);
          if (!messageId || !usage.real || recent.has(messageId)) return;
          const route = getRoute?.() || {};
          const actualModel = model || str(route.model);
          const actualProvider = provider || str(route.provider);
          const vendor = actualProvider ? vendorOf(actualProvider) : '';
          const cfg = await loadUsageConfig();
          const price = cfg.billing.enabled
            ? resolvePrice({ model: actualModel, provider: actualProvider, vendor }, { overrides: cfg.billing.prices, official: cfg.billing.official, atMs: Date.now() })
            : null;
          const row = {
            ...buildUsageRow({ kind: 'chat', trigger: 'user', usage, model: actualModel, provider: actualProvider, vendor, price }),
            messageId,
            note: 'host conversation turn',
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