import {createRequire} from 'node:module'
import {mkdirSync,chmodSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {inspectAndScrub} from '../soulmate-core/privacy-firewall.mjs'

export const stamp=at=>new Date(at+28800000).toISOString().slice(0,19).replace('T',' ')
export const day=at=>stamp(at).slice(0,10)
export const month=at=>stamp(at).slice(0,7)
export const retentionDays=[0,30,90,180,365]
export const cutoff=(now,days)=>days?Date.parse(day(now-(days-1)*86400000)+'T00:00:00+08:00'):0
export function uuid(...parts){
 const s=createHash('sha256').update(JSON.stringify(parts)).digest('hex')
 return s.slice(0,8)+'-'+s.slice(8,12)+'-5'+s.slice(13,16)+'-a'+s.slice(17,20)+'-'+s.slice(20,32)
}
export function safe(text){
 const result=inspectAndScrub(String(text||''))
 return result.allowed?result.scrubbedText.trim():''
}
export function normalize(key,rows){
 const repeats=new Map(),out=[]
 for(const row of rows){
   if(!['对方','已提交','已分享视频'].includes(row.role)||!Number.isFinite(row.at))continue
   const text=safe(row.text)
   if(!text)continue
   const base=uuid(key,row.at,row.role,row.text),n=repeats.get(base)||0
   repeats.set(base,n+1)
   const videoId=row.role!=='对方'&&/^\d{5,24}$/.test(row.videoId)?row.videoId:null
   out.push({videoId,id:row.id||uuid(base,n),at:row.at,role:row.role,text})
 }
 return out
}
export function openHistory(home,cwd,now){
 const dir=join(home.rootDir,'douyin'),file=join(dir,'history.sqlite')
 mkdirSync(dir,{recursive:true,mode:0o700})
 const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite')
 const db=new DatabaseSync(file)
 chmodSync(file,0o600)
 db.exec(`PRAGMA busy_timeout=3000;
 PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS policy (id INTEGER PRIMARY KEY,days INTEGER,cap INTEGER);
 INSERT OR IGNORE INTO policy VALUES(1,0,500);
 CREATE TABLE IF NOT EXISTS people (peer TEXT PRIMARY KEY,name TEXT);
 CREATE TABLE IF NOT EXISTS volumes (sid TEXT PRIMARY KEY,peer TEXT,month TEXT,part INTEGER,n INTEGER DEFAULT 0,synced INTEGER DEFAULT -1,archived INTEGER DEFAULT 0,UNIQUE(peer,month,part));
 CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY,peer TEXT,sid TEXT,at INTEGER,role TEXT,text TEXT);
 CREATE INDEX IF NOT EXISTS by_volume ON messages(sid,at);
 CREATE INDEX IF NOT EXISTS by_time ON messages(at);`)
 if(!db.prepare('PRAGMA table_info(messages)').all().some(c=>c.name==='videoId'))db.exec('ALTER TABLE messages ADD COLUMN videoId TEXT')
 const policy=()=>db.prepare('SELECT days,cap FROM policy WHERE id=1').get()
 const latest=(key,m)=>db.prepare('SELECT * FROM volumes WHERE peer=? AND month=? ORDER BY part DESC LIMIT 1').get(key,m)
 function transact(fn){
   db.exec('BEGIN IMMEDIATE')
   try{const result=fn();db.exec('COMMIT');return result}
   catch(e){db.exec('ROLLBACK');throw e}
 }
 function purge(days=policy().days){
   if(days)db.prepare('DELETE FROM messages WHERE at<?').run(cutoff(now(),days))
 }
 function configure({days,cap}){
   if(!retentionDays.includes(days)||!Number.isInteger(cap)||cap<1||cap>5000)throw Error('参数无效')
   transact(()=>{
     db.prepare('UPDATE policy SET days=?,cap=? WHERE id=1').run(days,cap)
     purge(days)
   })
 }
 function record(key,name,messages,legacy){
   const {days,cap}=policy(),floor=cutoff(now(),days),current=month(now())
   const known=db.prepare('SELECT 1 FROM messages WHERE id=?')
   const insert=db.prepare('INSERT INTO messages (id,peer,sid,at,role,text,videoId) VALUES(?,?,?,?,?,?,?)')
   const link=db.prepare('UPDATE messages SET videoId=? WHERE id=? AND peer=? AND videoId IS NULL')
   return transact(()=>{
     db.prepare('INSERT OR REPLACE INTO people VALUES(?,?)').run(key,safe(name).slice(0,40)||'私信')
     function allocate(m,write){
       const last=latest(key,m)
       if(last&&(!write||last.n<cap))return last.sid
       const part=(last?.part||0)+1
       const sid=legacy||uuid('douyin',cwd,key,m,part)
       legacy=null
       db.prepare('INSERT INTO volumes(sid,peer,month,part) VALUES(?,?,?,?)').run(sid,key,m,part)
       return sid
     }
     for(const row of messages){
       if(row.at<floor)continue
       if(known.get(row.id)){
         if(row.videoId)link.run(row.videoId,row.id,key)
         continue
       }
       const sid=allocate(month(row.at),true)
       insert.run(row.id,key,sid,row.at,row.role,row.text,row.videoId||null)
       db.prepare('UPDATE volumes SET n=n+1 WHERE sid=?').run(sid)
     }
     return allocate(current,false)
   })
 }
 function search({peer='',keyword='',from='',to='',page=0,exportAll=false}={}){
   for(const date of [from,to])if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||day(Date.parse(date+'T00:00:00+08:00'))!==date))throw Error('日期无效')
   if(from&&to&&to<from)throw Error('日期范围无效')
   if(!Number.isSafeInteger(page)||page<0||typeof keyword!=='string'||keyword.length>200||typeof peer!=='string')throw Error('查询无效')
   const args=[peer,peer,from,from+' 00:00:00',to,to+' 23:59:59',keyword.trim()]
   const where=` FROM messages m JOIN people p ON m.peer=p.peer JOIN volumes v ON v.sid=m.sid
     WHERE (?='' OR m.peer=?) AND (?='' OR datetime(m.at/1000,'unixepoch','+8 hours')>=?) AND (?='' OR datetime(m.at/1000,'unixepoch','+8 hours')<=?) AND instr(lower(m.text),lower(?))>0`
   const total=db.prepare('SELECT count(*) AS n'+where).get(...args).n
   const limit=exportAll?1000:30,order=exportAll?'ASC':'DESC'
   const rows=db.prepare('SELECT p.name,m.peer,m.role,m.text,m.at,v.part,v.month'+where+' ORDER BY m.at '+order+',m.rowid '+order+' LIMIT ? OFFSET ?').all(...args,limit,page*limit)
   return {total,rows:rows.map(({at,...r})=>({...r,time:stamp(at)})),today:day(now()),yesterday:day(now()-86400000),policy:policy(),
     people:db.prepare('SELECT peer,name FROM people ORDER BY name').all()}
 }
 return {policy,purge,configure,record,search,close:()=>db.close(),
   contacts:()=>db.prepare('SELECT * FROM people').all(),
   volumes:key=>db.prepare('SELECT * FROM volumes WHERE peer=? ORDER BY month,part').all(key),
   ids:()=>db.prepare('SELECT sid FROM volumes').all().map(r=>r.sid),
   rows:id=>db.prepare('SELECT id,at,role,text,videoId FROM messages WHERE sid=? ORDER BY at,rowid').all(id),
   synced:id=>db.prepare('UPDATE volumes SET synced=n WHERE sid=?').run(id),
   archived:id=>db.prepare('UPDATE volumes SET archived=1 WHERE sid=?').run(id)}
}
