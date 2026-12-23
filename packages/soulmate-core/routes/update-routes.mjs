// 自更新路由:状态查询 / 一键安装新 tarball / 桌面端自重启。
import { jsonOut } from '../http-plumbing.mjs';

export function updateRoutes({ selfUpdate }) {
  const action = (path, run) => ({
    method:'POST', paths:['/dsh-soulmate/api/'+path],
    handler:async ({body={},req}={})=>{
      if (req?.headers?.['sec-fetch-site']==='cross-site') return jsonOut(403,{ok:false,error:'拒绝跨站请求'});
      try { return jsonOut(200, await run(body)); }
      catch (err) { return jsonOut(200,{ok:false,error:/^[一-龥]/.test(err.message)?err.message:'操作失败，请检查本机环境'}); }
    },
  });
  return [
    action('update-source', b=>selfUpdate.selectMode(b.mode)),
    action('update-diagnose', ()=>selfUpdate.diagnose()),
    action('update-import', ()=>selfUpdate.prepareImport()),
    action('update-confirm', b=>selfUpdate.install(b.token || null,b.method)),
    action('update-cancel', ()=>{ selfUpdate.discard(); return {ok:true}; }),
    {
      method: 'GET',
      paths: ['/dsh-soulmate/api/update-status'],
      handler: async () => jsonOut(200, { ok: true, ...selfUpdate.status() }),
    },
    {
      // 面板「检查更新」：立即探测三渠道后返回最新状态（GET status 只读缓存）。
      method: 'POST',
      paths: ['/dsh-soulmate/api/update-check'],
      handler: async () => {
        try {
          if (typeof selfUpdate.checkNow === 'function') await selfUpdate.checkNow();
          return jsonOut(200, { ok: true, ...selfUpdate.status() });
        } catch (err) {
          return jsonOut(200, { ...selfUpdate.status(), ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      },
    },
    {
      method: 'POST',
      paths: ['/dsh-soulmate/api/self-update'],
      handler: async ({body}={}) => jsonOut(200, await selfUpdate.install(undefined,body?.method)),
    },
    {
      method: 'POST',
      paths: ['/dsh-soulmate/api/self-restart'],
      handler: async () => jsonOut(200, await selfUpdate.restart()),
    },
  ];
}