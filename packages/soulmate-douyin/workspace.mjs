import {existsSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {openHistory,day,stamp,normalize,uuid,safe} from './history.mjs'

// Import only the messages produced by the previous Douyin mirror.
function imported(events){
 const rows=[]
 for(const e of events){
   const msg=e.type==='user/message'?e.data:e.type==='assistant/message'?e.data.message:null
   if(!msg||!(msg.source?.model==='douyin-transcript'||msg.source?.rpcId===msg.id))continue
   const match=/^抖音 · (对方|已提交|已分享视频) · ([\d-]+ [\d:]+)（北京）\n\n([\s\S]*)$/.exec(msg.content?.[0]?.text)
   if(match)rows.push({id:msg.id,role:match[1],at:Date.parse(match[2].replace(' ','T')+'+08:00'),text:match[3].replace(/^    /gm,'')})
 }
 return rows
}
function transcript(messages,events){
 const seen=new Set(),batch=[]
 let turn=0,active=false
 for(const {type,data} of events){
   if(type==='turn/start'){turn=Math.max(turn,data.turn);active=true}
   if(type==='turn/end')active=false
   if(type==='user/message')seen.add(data.id)
   if(type==='assistant/message')seen.add(data.message.id)
 }
 if(active)throw Error('busy')
 let prior=''
 for(const {id,at,role,text:value,videoId} of messages){
   const date=day(at),first=prior!==date
   prior=date
   if(seen.has(id))continue
   const heading=first?'────  '+date+'  ────\n\n':''
   const text=heading+'抖音 · '+role+' · '+stamp(at)+'（北京）\n\n'+value.split(/\r?\n/).map(v=>'    '+v).join('\n')
   const link=/^\d{5,24}$/.test(videoId)?'\n\n[▶ 打开抖音视频](https://www.douyin.com/video/'+videoId+')':''
   const content=[{type:'text',text:text+link}],step=1,opts={surfaceOp:'append'}
   turn++
   batch.push(['turn/start',{turn}],['step/start',{turn,step}])
   if(role==='对方')batch.push(['user/message',{role:'user',id,content,source:{kind:'user',rpcId:id}},opts])
   else batch.push(['assistant/message',{turn,step,stream:[],message:{role:'assistant',id,content,source:{kind:'model',provider:'soulmate',model:'douyin-transcript'}}},opts])
   batch.push(['step/end',{turn,step}],['turn/end',{turn,reason:{kind:'completed'}}])
 }
 return batch
}

export function createDouyinWorkspace({home,services,now=Date.now}){
 const cwd=join(home.rootDir,'douyin-sessions')
 let running=false,closed=false,timer,db
 const store=()=>db??=openHistory(home,cwd,now)
 const breaks={},videos={},jobs=new Map(),states=new Map(),current=new Map(),titles=new Map()
 const same=path=>path&&resolve(path)===resolve(cwd)
 async function sync({key,name,messages}){
   const {workspaceRegistry:registry,sessionController:controller,sessions}=services()||{}
   if(!registry||!controller||!sessions)throw Error('offline')
   await mkdir(cwd,{recursive:true})
   const ws=registry.list().find(w=>same(w.path))||await registry.create(cwd,'抖音')
   const workspaceId=ws.id||ws.workspace?.id
   if(!workspaceId)throw Error('workspace')
   const archive=store(),legacy=uuid('douyin',cwd,key)
   async function open(sessionId){
     if(closed)throw Error('closed')
     const existing=sessions.get(sessionId),attached=ws.sessionIds?.includes(sessionId)
     if(attached&&!existing){
       const result=await controller.resolveAgent(sessionId)
       if(result?.error)throw result.error
     }else if(!attached&&!existing){
       const created=await controller.create({sessionId,workspaceId})
       if(created.sessionId!==sessionId)throw Error('session')
     }
     const session=sessions.get(sessionId)
     if(!same(session?.header?.cwd))throw Error('path')
     if(!attached&&existing)await ws.attachSession(sessionId)
     return session
   }
   let rows=normalize(key,messages)
   const existingVolumes=archive.volumes(key),last=existingVolumes.at(-1)
   if(last&&!last.archived&&registry.archivedSessionIds?.includes(last.sid)){
     current.delete(key)
     return '已归档'
   }
   const migrate=!existingVolumes.length&&ws.sessionIds?.includes(legacy)
   if(migrate){
     if(registry.archivedSessionIds?.includes(legacy))return '已归档'
     const old=imported((await open(legacy)).ownEvents()),ids=new Set(rows.map(r=>r.id))
     rows=[...old.filter(r=>!ids.has(r.id)),...rows].sort((a,b)=>a.at-b.at)
   }
   const latest=archive.record(key,name,rows,migrate?legacy:null)
   current.set(key,latest)
   const volumes=archive.volumes(key)
   for(const v of volumes){
     if(closed)return
     if(v.archived)continue
     if(registry.archivedSessionIds?.includes(v.sid)){
       if(v.sid===latest)return '已归档'
       archive.archived(v.sid)
       continue
     }
     if(v.n===v.synced&&v.sid!==latest)continue
     const session=await open(v.sid)
     const title=(safe(name).slice(0,32)||'私信')+' · '+v.month.replace('-','年')+'月'+(v.part>1?' · 第'+v.part+'卷':'')
     if(titles.get(v.sid)!==title){
       await controller.rename({sessionId:v.sid,title})
       titles.set(v.sid,title)
     }
     if(closed)return
     const events=session.ownEvents()
     if(v.sid===legacy&&!breaks[v.sid]){
       // Render old boundaries via turn tails without rewriting historical logs.
       let previous,seq
       const boundaries={}
       for(const e of events){
         if(e.type==='turn/start')seq=e.seq
         const msg=e.type==='user/message'?e.data:e.type==='assistant/message'?e.data.message:null
         const d=/^抖音 · (?:对方|已提交|已分享视频) · (\d{4}-\d{2}-\d{2}) /.exec(msg?.content?.[0]?.text)?.[1]
         if(!d)continue
         if(previous&&previous.date!==d)boundaries[previous.seq]=d
         previous={seq,date:d}
       }
       breaks[v.sid]=boundaries
     }
     const saved=archive.rows(v.sid)
     const byId=new Map(saved.filter(row=>row.videoId).map(row=>[row.id,row.videoId]))
     const links={}
     let start
     for(const e of events){
       if(e.type==='turn/start')start=e.seq
       const msg=e.type==='assistant/message'&&e.data.message
       const videoId=msg&&byId.get(msg.id)
       if(start!=null&&/^\d{5,24}$/.test(videoId)&&!msg.content?.[0]?.text?.endsWith('/video/'+videoId+')'))links[start]=videoId
     }
     videos[v.sid]=links
     const batch=transcript(saved,events)
     if(batch.length)session.append(batch)
     await sessions.flush(session)
     archive.synced(v.sid)
   }
   // Only archive after the new writable volume has been flushed.
   for(const v of volumes){
     if(v.sid===latest||v.archived||closed)continue
     if(!registry.archivedSessionIds?.includes(v.sid))await registry.archiveSession(v.sid)
     archive.archived(v.sid)
   }
   return '已同步'
 }
 async function drain(){
   if(running||closed)return
   running=true
   try{
     for(const [key,job] of [...jobs]){
       if(closed)return
       try{
         const result=await sync(job)
         if(jobs.get(key)===job){states.set(key,result);jobs.delete(key)}
       }catch(e){
         const reason=({offline:'DSH 未就绪',busy:'会话忙',path:'会话目录不符',session:'会话已更换',workspace:'工作区未就绪'})[e.message]
         const code=String(e.code||e.name||'Error').replace(/[^a-zA-Z0-9_/-]/g,'').slice(0,64)
         states.set(key,'等待同步 · '+(reason||code+' '+(e.stack?.match(/workspace[.]mjs:(\d+)/)?.[1]||'')))
         if(job.errors++===0)console.warn('[soulmate] douyin workspace:',e.name,e.stack?.split('\n')[1]?.trim().slice(0,120))
       }
     }
   }finally{
     running=false
     if(closed)db?.close()
     if(!closed&&jobs.size){timer=setTimeout(drain,[...jobs.values()].some(j=>!j.errors)?50:10000);timer.unref?.()}
   }
 }
 function push(key,name,messages){
   if(closed||!key||!messages)return
   const old=jobs.get(key)
   const rows=old?[...new Map([...old.messages,...messages].map(r=>[r.id||uuid(key,r.at,r.role,r.text),r])).values()]:[...messages]
   jobs.set(key,{key,name,messages:rows,errors:0})
   states.set(key,'同步中')
   clearTimeout(timer)
   return drain()
 }
 return {
   push,
   hasHistory:()=>!!db||existsSync(join(home.rootDir,'douyin','history.sqlite')),
   maintain(){
     const db=store()
     db.purge()
     for(const {peer,name} of db.contacts())if(!jobs.has(peer))void push(peer,name,[])
   },
   search:params=>store().search(params),
   configure:params=>store().configure(params),
   days:()=>store().policy().days,
   breaks,videos,
   status:key=>states.get(key),
   sessions(){
     const registry=services()?.workspaceRegistry
     if(closed||!registry)return []
     const ws=registry.list().find(w=>same(w.path))
     const ids=new Set(store().ids())
     return (ws?.sessionIds||[]).filter(id=>ids.has(id))
   },
   sessionId(key){
     const id=current.get(key)
     if(!id||services()?.workspaceRegistry?.archivedSessionIds?.includes(id))return null
     return this.sessions().includes(id)?id:null
   },
   dispose(){closed=true;clearTimeout(timer);jobs.clear();if(!running)db?.close()}
 }
}
