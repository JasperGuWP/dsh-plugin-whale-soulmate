import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {loadConfig} from '../soulmate-core/state.mjs'

export function createWindow(home,watched,onMail,plan){
 let mail={phase:'idle'},child,ready,id=0,until=0,message='',disposed=false
 const pending=new Map()
 function request(key,send,timeout=35000){
   return new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>finish(null),timeout)
     function finish(data){
       clearTimeout(timer);pending.delete(key)
       if(data)resolve(data)
       else reject(Error('window'))
     }
     pending.set(key,finish)
     try{send()}catch{finish(null)}
   })
 }
 async function launch(){
   const config=await loadConfig(home)
   if(disposed)throw Error()
   const exe=config.pet?.windowElectronPath||join(homedir(),'.dsh','electron',process.platform==='win32'?'electron.exe':'electron')
   const entry=fileURLToPath(new URL('../../runtime/douyin-window/main.cjs',import.meta.url))
   const env={...process.env}
   delete env.ELECTRON_RUN_AS_NODE
   const p=child=spawn(exe,[entry],{stdio:['ignore','ignore','ignore','ipc'],env,windowsHide:true})
   function end(){
     if(child!==p)return
     child=null;ready=null;until=0;message='';mail={phase:'idle'};onMail?.(mail)
     for(const finish of pending.values())finish(null)
   }
   p.once('error',end);p.once('exit',end);p.once('disconnect',end)
   return request('ready',()=>p.on('message',m=>{
     if(child!==p)return
     if(m.event==='ready')pending.get('ready')?.({})
     else if(m.event==='plan'){
       const reply=answer=>{
         if(!disposed&&p===child&&p.connected)try{p.send({planKey:m.key,answer},()=>{})}catch{}
       }
       Promise.resolve().then(()=>plan?.(m.request)??'local').then(reply,()=>reply('stop'))
     }
     else if(m.event==='mail'){mail=m.mail;onMail?.(mail)}
     else if(m.event==='status'){until=m.until;message=m.message}
     else if(m.event==='watched')void watched(m.item).catch(()=>{message='记录保存失败'})
     else pending.get(m.id)?.(m.data)
   }))
 }
 async function command(action,opts={}){
   if(disposed||(!ready&&!['navigate','messages','round','primary'].includes(action)))throw Error()
   if(!ready)ready=launch().catch(e=>{child?.kill();ready=null;throw e})
   await ready
   if(action==='close'){
     const p=child
     if(p?.connected)await new Promise((resolve,reject)=>{
       const timer=setTimeout(()=>reject(Error('close timeout')),5000)
       p.once('exit',()=>{clearTimeout(timer);resolve()})
       p.disconnect()
     })
     return {}
   }
   const key=++id
   const p=child
   if(!p?.connected||disposed)throw Error('window closed')
   return request(key,()=>p.send({...opts,id:key,action},error=>{
     if(error)pending.get(key)?.(null)
   }),['primary','resolve'].includes(action)?95000:['openPeer','messages','feedBegin','feedNext','feedCheck'].includes(action)?65000:35000)
 }
 function dispose(){
   disposed=true
   if(child?.connected)child.disconnect()
   for(const finish of pending.values())finish(null)
 }
 function watch(target,expected,notify){
   let cancelled=false
   command('watch',{target,expected}).then(r=>{if(!cancelled)notify(r.changed)},()=>{if(!cancelled)notify(null)})
   return ()=>{cancelled=true;void command('unwatch').catch(()=>{})}
 }
 return {command,watch,dispose,status:()=>({open:!!child,until,message,mail})}
}
