import {createInterface} from 'node:readline'
import {imChatPath} from '../im-chat.mjs'
import {createReadStream} from 'node:fs'
import {readdir,stat} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import * as zlib from 'node:zlib'
export const roles={user:'用户',companion:'伙伴',third:'第三方',unknown:'待确认'}
export function actorOf(f){
  if(Object.hasOwn(roles,f.actor))return f.actor
  const t=String(f.text||'').trim()
  if(/^(用户|主人)?的?(同事|朋友|家人|父亲|母亲|哥哥|姐姐|弟弟|妹妹)/.test(t))return 'third'
  if(/^(用户|主人)(?!的)/.test(t))return 'user'
  if(/^(助手|桌宠|AI伙伴|本助手)/.test(t))return 'companion'
  return 'unknown'
}
const themes=[
 ['开发与项目',/插件|代码|开发|安装|部署|编程|脚本|版本|仓库|程序|dsh|github|npm|项目/i],
 ['饮食与生活',/美食|早餐|吃|喝|饮料|晚餐|做饭|咖啡|奶茶/],
 ['健康与作息',/睡|起床|熬夜|运动|休息|健康|生病/],
 ['相识与称呼',/名字|身份|性别|生日|称呼|叫我|年龄|职业|昵称/],
 ['出行与风景',/旅行|海边|天气|出差|旅游|出行/],
 ['情感与约定',/承诺|约定|陪伴|纪念|情绪|心情|关系|信任/],
 ['喜好与习惯',/喜欢|爱好|习惯|偏好|讨厌|颜色|风格|皮肤|音乐/],
 ['学习与工作',/学习|工作|上班|考试|学校|公司|读书/]
]
export const dream=p=>/^dream-/.test(p.slug)||/梦境|梦记|^梦[ ·：]/.test(p.title)
export function groupTopics(pages,facts){
 const groups=new Map(),real=pages.filter(p=>!dream(p))
 const owned=new Set(real.flatMap(p=>p.sourceFactIds))
 for(const f of facts){
   if(owned.has(f.id)||real.some(p=>p.title===f.topic||p.slug===f.topic))continue
   const i=themes.findIndex(([,rx])=>rx.test(f.topic+' '+f.text))
   if(i<0)continue
   const slug='auto-theme-'+i
   if(pages.some(p=>p.slug===slug))continue
   const title=themes[i][0]
   const p=groups.get(i)||{slug,title,category:'derived',content:'根据公开记忆自动归类',summary:'自动主题',links:[],sourceFactIds:[],createdAt:f.createdAt||f.t,updatedAt:f.updatedAt}
   p.sourceFactIds.push(f.id)
   if(f.updatedAt>p.updatedAt)p.updatedAt=f.updatedAt
   groups.set(i,p)
 }
 pages.push(...groups.values())
}
const concepts=[/加班|工作|上班|职场/,/膳食|美食|吃饭|饮食|口味|早餐|午餐|晚餐/,/睡眠|睡觉|失眠|熬夜|作息/,/出游|出行|旅游|旅行/,/编程|写代码|开发/,/称呼|名字|昵称/,/宠物|猫咪|小狗/]
const emotions=[/难受|伤心|低落|沮丧|难过|悲伤/,/焦虑|紧张|担心|压力|不安/,/快乐|开心|高兴|愉快|喜悦/,/生气|愤怒|恼火/]
export function routesFor(query,pages,now){
 const related=new Set(pages.filter(p=>!dream(p)&&p.title?.length>=2&&query.includes(p.title)).flatMap(p=>p.sourceFactIds))
 return f=>{
   const routes=[]
   if(concepts.some(r=>r.test(query)&&r.test(f.text)))routes.push('语义')
   if(emotions.some(r=>r.test(query)&&r.test(f.text)))routes.push('情绪')
   if(related.has(f.id))routes.push('主题关联')
   const age=now-Date.parse(f.t||f.createdAt)
   if(/最近|近期|近一周/.test(query)&&age>=0&&age<604800000)routes.push('近期')
   return routes
 }
}
export async function wikiDate(path,slug,meta){
 if(meta.createdAt||meta.firstAt)return {createdAt:meta.createdAt||meta.firstAt,dateEstimated:!!meta.dateEstimated}
 const m=/^dream-(\d{4})-?(\d\d)-?(\d\d)/.exec(slug)
 if(m&&Date.parse(m.slice(1).join('-')))return {createdAt:m.slice(1).join('-')+'T00:00:00',dateEstimated:true}
 const info=await stat(path)
 return {createdAt:new Date(Math.min(info.birthtimeMs||info.mtimeMs,Date.parse(meta.updatedAt)||info.mtimeMs)).toISOString(),dateEstimated:true}
}
const cache=new Map()
async function header(path,id){
 const file=createReadStream(path)
 const input=path.endsWith('.zstd')?zlib.createZstdDecompress():file
 if(input!==file)file.on('error',e=>input.destroy(e)).pipe(input)
 try{
   let buf=''
   input.setEncoding('utf8')
   for await(const chunk of input){
     buf+=chunk
     if(buf.includes('\n')||buf.length>262144)break
   }
   const h=JSON.parse(buf.split('\n')[0])
   if(h.id===id&&h.createdAt)return new Date(Number(h.createdAt)||h.createdAt).toISOString()
 }finally{file.destroy();input.destroy()}
}
export async function recoverDates(home,eps){
 const root=join(dirname(home.rootDir),'sessions')
 const pending=new Map()
 const im=eps.filter(e=>e.sessionId?.startsWith('im:')&&!e.createdAt)
 if(im.length){
   const file=imChatPath(home)
   const info=await stat(file).catch(()=>null)
   if(info){
     const stream=createReadStream(file)
     try{
       for await(const line of createInterface({input:stream,crlfDelay:Infinity})){
         let row
         try{row=JSON.parse(line)}catch{continue}
         const key=row.groupId?'im:group:'+row.platform+':'+row.groupId:'im:'+row.platform+':'+row.peerId
         const e=im.find(x=>x.sessionId===key)
         if(e&&Date.parse(row.at)&&(!e.createdAt||Date.parse(row.at)<Date.parse(e.createdAt)))e.createdAt=row.at
       }
     }catch{}finally{stream.destroy()}
   }
 }
 for(const e of eps){
   if(!e.sessionId||e.createdAt)continue
   const id=e.sessionId.replace(/^transcript:/,'')
   if(!/^[\w-]+$/.test(id))continue
   const found=cache.get(root+':'+id)
   if(found)e.createdAt=found
   else pending.set(id,[...(pending.get(id)||[]),e])
 }
 async function scan(dir,depth){
   if(!pending.size)return
   for(const item of await readdir(dir,{withFileTypes:true}).catch(()=>[])){
     if(!item.isDirectory())continue
     const path=join(dir,item.name)
     if(!pending.has(item.name)){if(depth<2)await scan(path,depth+1);continue}
     for(const name of await readdir(path).catch(()=>[])){
       if(!/^session(?:\.v\d+)?\.jsonl(?:\.zstd)?$/.test(name))continue
       const at=await header(join(path,name),item.name).catch(()=>null)
       if(!at)continue
       cache.set(root+':'+item.name,at)
       for(const e of pending.get(item.name))e.createdAt=at
       pending.delete(item.name);break
     }
   }
 }
 await scan(root,0)
}