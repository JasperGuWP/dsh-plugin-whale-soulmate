// Token accounting: today's spend, the 7-day trend, and the editable daily cap.
// The billing sub-route feeds the cost card above the input and stays intentionally cheap.

import { jsonOut } from '../http-plumbing.mjs';
import { errMsg } from '../small-utils.mjs';

export function usageRoutes({ usage }) {
  const { getUsageSnapshot, getBillingSnapshot, getRangeBill, getTurnCost, setUsageConfig } = usage;
  return [
    {
      method: 'GET', paths: ['/dsh-soulmate/api/usage/session'],
      handler: async ({query}) => jsonOut(200, await usage.sessionBill(query.get('sessionId'))),
    },
    {
      method: 'POST', paths: ['/dsh-soulmate/api/usage/rebuild'],
      handler: async () => {
        try { return jsonOut(200,await usage.rebuild()); }
        catch { return jsonOut(500,{ok:false,error:'重算未完成，原账本已保留。请检查会话文件与磁盘权限。'}); }
      },
    },
    {
      method: 'GET',
      paths: ['/dsh-soulmate/api/usage'],
      handler: async () => jsonOut(200, await getUsageSnapshot()),
    },
    {
      method: 'GET',
      paths: ['/dsh-soulmate/api/usage/billing'],
      handler: async () => jsonOut(200, await (usage.sidebarCost || getBillingSnapshot)()),
    },
    {
      method: 'GET',
      paths: ['/dsh-soulmate/api/usage/turn-cost'],
      handler: async ({ query }) => {
        if (query.has('sessionId') && query.has('from') && query.has('to')) {
          return jsonOut(200, await usage.turnDetails({
            sessionId: query.get('sessionId'), from: Number(query.get('from')), to: Number(query.get('to')),
          }));
        }
        return jsonOut(200, await getTurnCost?.(query.get('messageId') || '') || { ok: true, found: false });
      },
    },
    {
      // Date-range search: ?from=YYYY-MM-DD&to=YYYY-MM-DD&provider=&model= (all optional).
      method: 'GET',
      paths: ['/dsh-soulmate/api/usage/range'],
      handler: async ({ query }) => jsonOut(200, await getRangeBill({
        from: query.get('from') || '', to: query.get('to') || '',
        provider: query.get('provider') || '', model: query.get('model') || '',
      })),
    },
    {
      method: 'POST',
      paths: ['/dsh-soulmate/api/usage/sync-prices'],
      handler: async () => jsonOut(200, await usage.syncPrices()),
    },
    {
      method: 'POST',
      paths: ['/dsh-soulmate/api/usage'],
      handler: async ({ body }) => {
        try {
          const res = await setUsageConfig(body ?? {});
          return jsonOut(200, res);
        } catch (err) {
          return jsonOut(400, { ok: false, error: errMsg(err) });
        }
      },
    },
  ];
}
