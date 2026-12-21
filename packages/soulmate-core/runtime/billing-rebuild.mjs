import { createReadStream } from 'node:fs';
import { mkdir, readdir, copyFile, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { trimLedger } from './local-backup.mjs';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createInterface } from 'node:readline';
import * as zlib from 'node:zlib';
import { billingEvent } from './billing-event.mjs';
import { buildCatalog, repriceRow } from '../billing.mjs';
import { buildUsageRow, readUsageRows, withLedgerLock } from '../usage.mjs';

async function scan(path, calls) {
  let sessionId, route, turnSeq, created;
  const stream = createReadStream(path);
  const decode = path.endsWith('.zstd') ? zlib.createZstdDecompress() : null;
  const consume = async input => {
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      if (!line.trim()) continue;
      const ev = JSON.parse(line);
      if (!sessionId) { sessionId = ev.id; created = Number(ev.createdAt) || Date.parse(ev.createdAt) || Infinity; }
      if (ev.type === 'turn/start') turnSeq = ev.seq;
      if (ev.type === 'request/header') route = ev.data?.header?.config;
      const v = billingEvent(ev, route);
      if (!v?.messageId || !v.usage.real || !v.at) continue;
      const prior = calls.get(v.messageId);
      if (prior) {
        if (prior.totalTokens !== v.usage.totalTokens) throw new Error('重复消息用量不一致');
        if (sessionId && sessionId !== prior.sessionId) {
          const ids = new Set([...(prior.sessions || []),sessionId,prior.sessionId]);
          if (created < prior.created || (created === prior.created && sessionId < prior.sessionId)) {
            Object.assign(prior,{sessionId,created,turnSeq});
          }
          ids.delete(prior.sessionId); prior.sessions = [...ids].sort();
        }
        continue;
      }
      const row = buildUsageRow({ ...v, kind:'chat', trigger:'user', nowMs:v.at,
        note:v.summary ? 'compaction summary' : 'host conversation turn' });
      calls.set(v.messageId, { ...row, messageId:v.messageId, billingMode:v.billingMode, sessionId, created, turnSeq });
    }
  };
  if (decode) await pipeline(stream, decode, consume);
  else await pipeline(stream, consume);
}

async function collect(dir, calls, depth = 0) {
  let count = 0;
  for (const item of await readdir(dir,{withFileTypes:true})) {
    const path = join(dir,item.name);
    if (item.isDirectory() && depth < 3) count += await collect(path,calls,depth+1);
    else if (item.isFile() && /^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/.test(item.name)) {
      await scan(path,calls);
      count++;
    }
  }
  return count;
}

export function createRebuild({home, loadUsageConfig, vendorOf, sessionsDir, keep=10}) {
  let active;
  async function run() {
    const path = home.usagePath;
    const events = new Map();
    const sessions = await collect(sessionsDir || join(dirname(home.rootDir),'sessions'),events).catch(e => {
        if (e.code === 'ENOENT' && !events.size) return 0;
        throw new Error('会话读取失败，请等会话写入完成后重试');
      });
    for(const v of events.values()){delete v.created;v.sessions ||= [];}
    const { billing } = await loadUsageConfig();
    if (!billing.enabled) throw new Error('计费已关闭');
    const catalog = buildCatalog(billing.prices,billing.official);
    return withLedgerLock(path, async () => {
      const raw = await readFile(path,'utf8').catch(e => { if (e.code === 'ENOENT') return ''; throw e; });
      for (const line of raw.split('\n')) if (line.trim()) JSON.parse(line);
      const rows = await readUsageRows(path);
      const before = rows.length;
      for (const r of rows) {
        const v = events.get(r.messageId);
        if (!v || r.blocked) continue;
        events.delete(r.messageId);
        const {kind, trigger, note, vendor, model, provider} = r;
        Object.assign(r,v,{kind,trigger,note,vendor,model:v.model || model,provider:v.provider || provider});
      }
      const result = rows.concat([...events.values()]).map(r=>repriceRow(r,{catalog,vendorOf}))
        .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
      const data = result.map(r=>JSON.stringify(r)+'\n').join('');
      if (data !== raw) {
        const dir = join(home.rootDir,'backups');
        await mkdir(dir,{recursive:true});
        await mkdir(dirname(path),{recursive:true});
        const tmp = path + '.' + process.pid + '.tmp';
        try {
          if (raw) await copyFile(path,join(dir,'usage-'+Date.now()+'.jsonl'));
          await writeFile(tmp,data,{mode:0o600});
          if (raw && await readFile(path,'utf8') !== raw) throw new Error('账本已更新，请重试');
          await rename(tmp,path);
          await trimLedger(dir,keep).catch(()=>{});
        } finally { await rm(tmp,{force:true}); }
      }
      const billed = result.filter(r=>!r.blocked);
      return {ok:true,sessions,added:result.length-before,calls:billed.length,
        unpriced:billed.filter(r=>r.cost?.currency !== 'CNY').length};
    });
  }
  return () => active ??= run().finally(()=>{active=null;});
}
