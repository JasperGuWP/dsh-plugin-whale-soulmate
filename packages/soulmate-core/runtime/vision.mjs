import {join} from 'node:path'
import {readFile,stat} from 'node:fs/promises'
import {atomicWriteJson} from '../state.mjs'
import {readUsageRows} from '../usage.mjs'

// DSH resolves retained images by attachmentId before calling the provider.
export async function saveVisionImage(store,image){
 if(!store?.saveImage)throw new Error('VISION_STORE_UNAVAILABLE')
 try{
   const attachment=await store.saveImage({data:Buffer.from(image,'base64'),mediaType:'image/jpeg'})
   if(!attachment?.attachmentId)throw Error()
   return {type:'image',attachment}
 }catch{throw new Error('VISION_SAVE_FAILED')}
}

const same=(a,b)=>a.provider===b.provider&&a.model===b.model
export function capability(r,model){
 const c=r.capabilities||{}
 const flag=[r.vision,r.supportsVision,r.supportsImages,r.supportsImageInput,c.vision,c.imageInput,c.images,c.image,c.supportsVision].find(x=>typeof x==='boolean')
 const inputs=r.modalityInput||r.inputModalities||r.modalities?.input||r.input?.modalities||c.inputModalities||c.input?.modalities||r.input
 const hasImage=list=>list.some(x=>/^(image(s|_url)?|vision|multimodal|image[-_]input)$/i.test(x))
 if(model==='auto'||flag===false||Array.isArray(inputs)&&inputs.length&&!hasImage(inputs))return 'excluded'
 if(/(^|[-_./ ])(asr|tts|audio|video|rerank(er)?|embeddings?|image-gen(eration)?|text-only|whisper|dall-e|speech|qwen-image)([-_./ ]|$)/i.test(model+' '+(r.type||'')))return 'excluded'
 if(flag||/^(vision|multimodal)$/i.test(r.modality||r.type)||[inputs,c,r.modalities].some(list=>Array.isArray(list)&&hasImage(list)))return 'declared'
 return 'unknown'
}
export function reaction(text){
 if(/失败|异常|报错|出错|警告|错误|error|failed/i.test(text))return ['pout','一起排查']
 if(/成功|完成|通过|恭喜|胜利|passed|success/i.test(text))return ['happy','好耶']
 if(/休息|放松|喝水|晚安/.test(text))return ['sit','歇一会儿']
 if(/加油|辛苦|别急|慢慢来/.test(text))return ['heart','陪着你']
 return ['think','一起想想']
}
export function visionTotals(rows){
 const totals={manual:{},auto:{},test:{}}
 for(const row of rows){
   if(row.blocked||row.note==='vision call failed'||!['screen','screen-test'].includes(row.kind))continue
   const x=totals[row.kind==='screen-test'?'test':row.trigger==='auto'?'auto':'manual']
   x.calls=(x.calls||0)+1
   x.tokens=(x.tokens||0)+(Number(row.totalTokens)||0)
   if(row.cost?.currency==='CNY'&&Number.isFinite(row.cost.amount))x.amount=(x.amount||0)+row.cost.amount
   else x.unknown=(x.unknown||0)+1
 }
 return totals
}
export function createVision({home,life,usage}){
 const file=join(home.rootDir,'vision.json')
 let history=[],checks=[],busy='',watch=null,stamp,totals
 const ready=readFile(file,'utf8').then(raw=>{
   const data=JSON.parse(raw)
   history=data.history.slice(0,30);checks=data.checks.slice(0,100)
 }).catch(()=>{})
 let queue=ready
 function persist(fn){
   queue=queue.then(async()=>{fn();await atomicWriteJson(file,{history,checks},{mode:0o600});storageError=false}).catch(()=>{storageError=true})
   return queue
 }
 let storageError=false
 async function catalog(){
   await ready
   const models=[],candidates=[]
   for(const r of await usage.listHostModels?.()||[]){
     const model=String(r.id||r.model||r.name||''),provider=String(r.provider||'')
     const status=capability(r,model)
     if(!model||!provider||status==='excluded')continue
     const check=checks.find(x=>same(x,{model,provider})&&Date.now()-x.at<30*86400000)
     const item={model,provider,status:check?.status||status}
     if([...models,...candidates].some(x=>same(x,item)))continue
     if(['declared','verified'].includes(item.status))models.push(item)
     else candidates.push(item)
   }
   return {models,candidates}
 }
 async function find(target){
   const {models,candidates}=await catalog()
   return [...models,...candidates].find(m=>same(m,target))
 }
 async function run({target,image,prompt,mode,expected}){
   if(busy)return {ok:false,error:'视觉模型正在处理，请稍后重试'}
   busy=mode
   const entry={at:Date.now(),mode,provider:target.provider,model:target.model,status:'failed'}
   const kind=mode==='test'?'screen-test':'screen'
   try{
     const result=await usage.meteredCall({kind,trigger:mode==='auto'?'auto':'user',prompt,...target,
       call:()=>usage.oneShotLlm({kind,prompt,image,modelId:target.model||undefined,providerId:target.provider||undefined})})
     if(result.blocked){entry.status='blocked';return {ok:false,error:'已达到每日自动用量上限'}}
     if(result.route){entry.provider=result.route.provider;entry.model=result.route.model}
     const text=result.out?.text?.trim()
     if(!text)throw Error()
     if(mode==='test'){
       const pass=text.normalize('NFKC').replace(/\s/g,'')===expected
       entry.status=pass?'verified':'mismatch'
       return {passed:pass,message:pass?'测试通过，已加入视觉模型列表':'模型已响应，但未正确识别数字。请重试或换模型'}
     }
     entry.status='success'
     const [action,label]=reaction(text)
     entry.label=label
     life.reactToImage?.(action,label)
     return {text}
   }catch(err){
     const message=String(err?.message||'')
     const error=message==='VISION_STORE_UNAVAILABLE'?'DSH 附件服务未就绪，请检查桌面端版本或重启':
       message==='VISION_SAVE_FAILED'?'DSH 保存图片失败，请检查图片格式和本机存储':
       /UNSUPPORTED_CONTENT|does not support image/i.test(message)?'当前模型或接口不支持图片输入':
       /401|403|unauthorized|authentication|not logged in/i.test(message)?'模型授权失败，请检查 DSH 登录状态':
       /429|quota|rate.limit/i.test(message)?'模型额度不足或请求过于频繁':
       /timeout|timed out/i.test(message)?'图片识别超时，请稍后重试':
       '未收到有效回复，请检查模型权限、图片支持和额度'
     return {ok:false,error}
   }
   finally{
     entry.ms=Date.now()-entry.at
     await persist(()=>{
       history=[entry,...history].slice(0,30)
       if(mode==='test'&&entry.status!=='failed')checks=[entry,...checks.filter(x=>!same(x,target))].slice(0,100)
     })
     busy='';stamp=null
   }
 }
 async function status(){
   await ready
   const s=home.usagePath&&await stat(home.usagePath).catch(()=>null)
   const key=s?s.mtimeMs+':'+s.size:'empty'
   if(stamp!==key){
     totals=visionTotals(s?await readUsageRows(home.usagePath):[])
     stamp=key
   }
   return {busy,history,totals,storageError,watch:watch?.until>Date.now()?watch:null}
 }
 const routes=route=>[
   route('GET','/vision',status),
   route('POST','/vision/clear',async b=>{if(b.confirm!==true)throw Error();await persist(()=>{history=[]});return {ok:!storageError}}),
   route('POST','/vision/watch',async b=>{
     if(!/^[a-z0-9-]{6,60}$/i.test(b.id))throw Error()
     if(b.stop){if(watch?.id===b.id)watch=null}
     else watch={id:b.id,count:Math.max(0,Number(b.count)||0),next:Number(b.next)||0,until:Date.now()+18000}
     return {}
   }),
   route('POST','/vision/test',async b=>{
     if(b.confirm!==true||typeof b.expected!=='string'||!/^\d{5}$/.test(b.expected)||typeof b.image!=='string'||b.image.length>120000||!/^\/9j\/[a-zA-Z0-9+/]+=*$/.test(b.image))throw Error()
     const m=await find(b)
     if(!m)throw Error()
     return run({target:{provider:m.provider,model:m.model},image:b.image,expected:b.expected,mode:'test',prompt:'从左至右读取图片中的五位数字，只回答五位阿拉伯数字，不要添加解释或标点。'})
   })
 ]
 return {routes,catalog,find,run}
}
