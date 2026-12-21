import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { reviewFacts,manageFact } from '../memory-engine.mjs';
import { backups } from '../runtime/local-backup.mjs';
import { localDateKey } from '../usage.mjs';
import { jsonOut } from '../http-plumbing.mjs';

async function log(path){
  const raw=await readFile(path,'utf8').catch(()=> '');
  return raw.trim().split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
}
export async function daily(home,date){
  const interactions=await log(join(home.rootDir,'logs','interactions.jsonl'));
  const events=await log(join(home.rootDir,'memory','events.jsonl'));
  const day=r=>localDateKey(Date.parse(r.at));
  const today=interactions.filter(r=>day(r)===date);
  const previous=interactions.filter(r=>day(r)<date && Number.isFinite(r.affinity)).at(-1);
  const measured=today.filter(r=>Number.isFinite(r.affinity));
  const start=previous?.affinity??measured[0]?.affinity;
  const end=measured.at(-1)?.affinity;
  return {date,count:today.length,affinity:end,delta:end!=null&& (previous||measured.length>1)?end-start:null,
    events:[...today.filter(r=>r.milestone).map(r=>'关系达到 '+r.milestone),
      ...events.filter(e=>e.date===date && e.visibility==='syncable'&&!String(e.episodeFile).includes('inner')).map(e=>e.summary).filter(Boolean)].slice(-10)};
}
export function companionRoutes({home,refreshPresence,cfg}){
  const route=(method,path,fn)=>({method,paths:['/dsh-soulmate/api/'+path],handler:async args=>{
    try{return jsonOut(200,await fn(args||{}));}
    catch{return jsonOut(400,{ok:false,error:'操作失败，请检查口令、文件完整性与目录权限'});}
  }});
  return [
    route('GET','companion',async({query})=>({ok:true,
      facts:await reviewFacts(home,query?.get('private')==='1'),
      report:await daily(home,query?.get('date')||localDateKey(Date.now())),
      backup:await backups(home,{},cfg?.ledgerBackups)})),
    route('POST','companion/fact',async({body})=>{
      const res=await manageFact(home,body);
      if(res.ok)await refreshPresence?.();
      return res;
    }),
    route('POST','companion/backup',async({body})=>backups(home,body,cfg?.ledgerBackups)),
  ];
}