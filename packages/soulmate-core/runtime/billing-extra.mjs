import { insights } from './billing-insights.mjs';
import { classify } from './billing-event.mjs';
export function indexSessions(rows) {
  const index=new Map();
  function get(id) {
    if(!index.has(id)) index.set(id,{id,rows:[],inherited:0});
    return index.get(id);
  }
  for(const row of rows) {
    if(row.blocked || !row.sessionId) continue;
    const owner=get(row.sessionId);
    owner.rows.push(row);
    owner.last=row.at;
    for(const id of row.sessions || []) if(id!==row.sessionId) get(id).inherited++;
  }
  for(const s of index.values()){
    Object.assign(s,insights(s.rows,'','',false));
    delete s.rows;
  }
  return index;
}
const api = r => !r.blocked && r.cost?.currency==='CNY' && classify(r.provider,r.billingMode)==='API';
export function summaryExtras(rows,cfg,now) {
  if(!cfg.turnLimit&&!cfg.burstLimit)return {alerts:[],burst:0};
  const turns=new Map(),alerts=[];
  let burst=0;
  for(const r of rows){
    if(!api(r)) continue;
    const age=now-Date.parse(r.at);
    if(age<0)continue;
    if(age<=300000)burst+=r.cost.amount;
    const id=r.turnSeq!=null ? r.sessionId+'/'+r.turnSeq : r.messageId || r.at;
    const t=turns.get(id)||{amount:0,recent:false};
    t.amount+=r.cost.amount;
    if(age<=300000)t.recent=true;
    turns.set(id,t);
  }
  if(cfg.burstLimit && burst>=cfg.burstLimit) alerts.push('近 5 分钟 API 估算 ¥'+burst.toFixed(3));
  let peak=0;
  for(const v of turns.values())if(v.recent)peak=Math.max(peak,v.amount);
  if(cfg.turnLimit && peak>=cfg.turnLimit) alerts.push('单轮 API 估算达 ¥'+peak.toFixed(3));
  return {alerts,burst};
}
export function balanceCheck(){
  let start, cached;
  return (rows,balance,epoch,now=Date.now())=>{
    if(!start || epoch!==start.epoch) start={at:now,balance,epoch};
    if(cached?.rows===rows && cached.start===start && now>=cached.at && now<cached.next){
      const spent=start.balance-balance;
      return {from:start.at,spent,estimate:cached.estimate,delta:spent-cached.estimate,missing:cached.missing};
    }
    let estimate=0,missing=0,next=Infinity;
    for(const r of rows){
      if(r.provider!=='deepseek-account'||r.blocked)continue;
      const at=Date.parse(r.at);
      if(!(at>start.at))continue;
      if(at>now){next=Math.min(next,at);continue;}
      if(api(r))estimate+=r.cost.amount;
      else if(!r.cost)missing++;
    }
    const spent=start.balance-balance;
    cached={rows,start,at:now,next,estimate,missing};
    return {from:start.at,spent,estimate,delta:spent-estimate,missing};
  };
}