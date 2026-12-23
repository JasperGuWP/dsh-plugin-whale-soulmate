// Only the main process speaks to the parent. The remote page gets no preload or IPC.
const {app,BrowserWindow,Menu,session,dialog}=require('electron')
const {join}=require('node:path')
const {allowed,link,site}=require('../../packages/soulmate-douyin/links.cjs')
app.setPath('userData',join(app.getPath('appData'),'Soulmate-Douyin'))
let feed,win,interval,until=0,working=false,round=0
let shuttingDown=false
function send(payload){
 if(shuttingDown||!process.connected||!process.send)return
 // The parent can disconnect between the connected check and the async write.
 try{process.send(payload,error=>{if(error&&!process.connected)shutdown()})}
 catch(error){if(process.connected&&error.code!=='ERR_IPC_CHANNEL_CLOSED')throw error}
}
function shutdown(){
 if(shuttingDown)return
 shuttingDown=true
 clearTimeout(interval);round=0;until=0
 app.quit()
}
const {probe,recover}=require('./navigation.cjs')
let planId=0
const plans=new Map()
async function choose(request,capture){
 const ask=data=>new Promise(resolve=>{
   const key=++planId
   const timer=setTimeout(()=>finish('local'),6500)
   function finish(value){clearTimeout(timer);plans.delete(key);resolve(value)}
   plans.set(key,finish)
   send({event:'plan',key,request:data})
 })
 const first=await ask(request)
 if(first!=='capture')return first
 const image=await capture()
 return image?ask({...request,image}):'stop'
}
async function readPage(view){
 if(!view||view.isDestroyed())return {issue:'请先打开抖音窗口'}
 const state=await probe(view)
 return {page:state.page,playing:state.playing,blocked:state.blocked,following:state.following,inbox:state.inbox,sharePanel:state.sharePanel}
}
const status=message=>send({event:'status',message,until})
const mail=require('./mail.cjs').createMail(()=>win,m=>send({event:'mail',...m}),(view,config)=>require('./identity.cjs').lookup(view,config,choose))
function stop(message){
 clearTimeout(interval);until=0
 if(round){round=0;mail.cancel()}
 status(message)
 if(win&&!win.isDestroyed())win.setTitle('抖音 · Soulmate')
}
function valid(){
 return win&&!win.isDestroyed()&&allowed(win.webContents.getURL())
}
// Isolated world: never read inputs, messages, account details or cookies.
async function video(action){
 if(!valid()||win.isMinimized())throw Error()
 const wc=win.webContents,url=wc.getURL()
 if(!/^https:\/\/www\.douyin\.com\/(?:$|[?#]|video\/|recommend|jingxuan|root|search\/)/.test(url))throw Error()
 const data=await wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+inspect.toString()+')('+JSON.stringify(action)+')'}])
 if(!valid()||url!==wc.getURL()||!data)throw Error()
 const item=link(data.url)||link(url)
 if(!item&&action==='scroll')return null
 if(!item)throw Error()
 const title=String(data.title||'').slice(0,120)
 return {...item,title,...(data.image?{image:data.image}:{}),...(data.pcm?{pcm:data.pcm}:{})}
}
async function inspect(action){
 if(document.hidden||document.querySelector('input:focus,textarea:focus,[contenteditable=true]:focus,[role=dialog]'))return
 const candidates=Array.from(document.querySelectorAll('video')).filter(v=>{
   const r=v.getBoundingClientRect()
   return !v.paused&&v.videoWidth&&r.width>120&&r.height>120&&r.bottom>100&&r.top<innerHeight-100
 })
 if(candidates.length!==1)return
 const v=candidates[0],root=v.closest('[data-e2e="feed-active-video"],[data-e2e="feed-video"],[data-e2e="video-detail"]')
 const id=v.closest('[data-e2e="feed-active-video"]')?.getAttribute('data-e2e-vid')||root?.getAttribute('data-aweme-id')||root?.getAttribute('data-video-id')
 const result={url:id&&/^\d+$/.test(id)?'https://www.douyin.com/video/'+id:root?.querySelector('a[href*="/video/"]')?.href,
   title:root?.querySelector('[data-e2e="video-desc"]')?.innerText||document.title}
 if(action==='capture'){
   const canvas=document.createElement('canvas'),scale=Math.min(1,960/Math.max(v.videoWidth,v.videoHeight))
   canvas.width=v.videoWidth*scale;canvas.height=v.videoHeight*scale
   canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height)
   result.image=canvas.toDataURL('image/jpeg',.8).split(',')[1]
 }
 if(action==='audio'){
   const stream=v.captureStream(),ctx=new AudioContext({sampleRate:16000})
   try{
     if(!stream.getAudioTracks().length)return
     await ctx.resume()
     const src=ctx.createMediaStreamSource(stream),proc=ctx.createScriptProcessor(4096,1,1),chunks=[]
     proc.onaudioprocess=e=>{
       const bytes=new Uint8Array(Int16Array.from(e.inputBuffer.getChannelData(0),x=>Math.max(-32768,Math.min(32767,x*32767))).buffer)
       chunks.push(String.fromCharCode(...bytes))
     }
     src.connect(proc);proc.connect(ctx.destination)
     const start=v.currentSrc
     await new Promise(resolve=>setTimeout(resolve,12000))
     proc.disconnect();src.disconnect()
     if(start!==v.currentSrc||!chunks.length||!v.isConnected)return
     result.pcm=btoa(chunks.join(''))
   }finally{stream.getTracks().forEach(t=>t.stop());await ctx.close()}
 }
 return result
}
async function prepareFeed(winInput){
 return prepareWindow(winInput||win)
}
async function prepareWindow(win){
 if(!allowed(win.webContents.getURL())||!/^https:\/\/www\.douyin\.com\/(?:$|[?#]|video\/\d+|jingxuan|recommend)/.test(win.webContents.getURL()))await win.loadURL(site)
 win.show();win.focus()
 async function ready(){
   let clicked=false
   for(let i=0;i<24;i++){
     if(location.origin!=='https://www.douyin.com')return false
     if(!clicked&&location.pathname.startsWith('/jingxuan')){
       const tab=Array.from(document.querySelectorAll('a')).find(a=>a.origin===location.origin&&a.pathname==='/'&&a.getClientRects().length&&a.innerText.trim()==='推荐')
       if(tab){tab.click();clicked=true}
     }
     const video=document.querySelector('[data-e2e="feed-active-video"] video,[data-e2e="video-detail"] video')
     if(video?.videoWidth&&!video.paused&&video.getClientRects().length)return true
     await new Promise(resolve=>setTimeout(resolve,400))
   }
   return false
 }
 const ok=await win.webContents.executeJavaScriptInIsolatedWorld(1002,[{code:'('+ready.toString()+')()'}]).catch(()=>false)
 if(ok&&(await probe(win)).playing)return true
 return !!(await recover(win,'feed',choose)).ok
}
async function next(seconds,retry=0){
 const single=round>0
 if(!until)return
 if(!valid()||Date.now()>=until||(!round&&!win.isFocused()))return stop('定时浏览已停止')
 try{
   const item=await video('scroll')
   if(single&&!item)throw Error()
   if(!until||(!round&&!win.isFocused()))return stop('已暂停浏览')
   if(item){send({event:'watched',item});if(round)mail.add(item)}
   if(round>0)round--
   if(round===0&&single){
     stop('本轮结束，正在核对收件人')
     await mail.resolve()
     return status('本轮结束，请在抖音面板核对私信')
   }
   for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode:'Down'})
   const remaining=until-Date.now()
   if(remaining<=0)return stop('十分钟已到')
   interval=setTimeout(()=>next(seconds),Math.min(remaining,seconds*1000))
 }catch{
   if(round&&retry<3&&Date.now()+2000<until){
     status('等待视频加载，正在重试')
     interval=setTimeout(()=>next(seconds,retry+1),2000)
     return
   }
   if(round){
     round=0;stop('未识别到正在播放的作品，正在核对本轮记录')
     await mail.resolve()
     return status('播放中断，请检查本轮已记录的作品')
   }
   stop('未定位到正在播放的作品，请打开单条视频后再试')
 }
}
async function command({action,url,highlight,seconds,prefs,nonce,target,text,expected,strategy,videoId}){
 if(action==='inspectPage')return readPage(feed&&!feed.isDestroyed()?feed:win)
 if(action==='unwatch'){
   if(valid())await win.webContents.executeJavaScriptInIsolatedWorld(1002,[{code:'globalThis.soulmateCancelWatch?.()'}])
   return {}
 }
 if(['identify','read','deliver','watch','receipt'].includes(action)){
   if(!valid()||until)throw Error()
   return require('./conversation.cjs').conversation(win,action,{target,text,expected})
 }
 if(action==='feedClose'){if(feed&&!feed.isDestroyed())feed.close();return {}}
 if(action==='feedBegin'){
   if(!valid()||until)throw Error()
   if(!feed||feed.isDestroyed()){
     const view=feed=new BrowserWindow({width:1100,height:780,title:'抖音 · 自主冲浪',webPreferences:{session:win.webContents.session,backgroundThrottling:false,contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}})
     view.setMenu(null)
     view.webContents.setAudioMuted(true)
     view.webContents.setWindowOpenHandler(()=>({action:'deny'}))
     for(const name of ['will-navigate','will-redirect'])view.webContents.on(name,(e,u)=>{if(!allowed(u))e.preventDefault()})
     view.webContents.on('before-input-event',(_,key)=>{if(key.key==='Escape')view.close()})
     view.once('closed',()=>{if(feed===view)feed=null})
   }
   const ready=await prepareWindow(feed)
   return {ready}
 }
 if(['feedSubtitle','feedSample','feedItem','feedPause','feedResume','feedReplay','feedNext','feedCheck','feedCommit'].includes(action)){
   if(!valid()||!feed||feed.isDestroyed()||feed.isMinimized())throw Error()
   let person
   if(action==='feedCheck'||action==='feedCommit'){
     const identity=await require('./conversation.cjs').conversation(win,'avatar',{target})
     person={name:target.name,avatar:identity.avatar}
   }
   return require('./native.cjs').run(feed,action,person,videoId,choose)
 }
 if(action==='round'){
   stop('准备本轮冲浪')
   if(!await prepareFeed()){
     status('未能开始播放，请检查推荐页')
     return {ok:false,error:'未找到播放中的推荐视频，请检查登录和播放状态'}
   }
   mail.begin(prefs);round=3;until=Date.now()+115000
   status('本轮冲浪中 · 每 30 秒一条')
   win.setTitle('抖音 · 一轮冲浪 · Esc 停止')
   interval=setTimeout(()=>next(30),30000)
   return {}
 }
 if(action==='findPeer'){
   if(!valid()||until||!target||!['search','header'].includes(strategy)||win.webContents.getURL().split(/[?#]/)[0]!==target.url)throw Error()
   return require('./conversation.cjs').openPeer(win,target,strategy)
 }
 if(action==='openPeer'){
   if(until||!target||!require('../../packages/soulmate-douyin/mail.cjs').recipient([target],''))throw Error()
   win.show();win.focus()
   if(win.webContents.getURL().split(/[?#]/)[0]!==target.url)await win.loadURL(target.url)
   const api=require('./conversation.cjs')
   const first=await api.openPeer(win,target)
   if(!first.verified&&first.choices?.includes('header')&&(await recover(win,'messages',choose)).ok)return api.openPeer(win,target,'search')
   return first
 }
 if(action==='primary'){
   if(until)throw Error()
   win.show();win.focus()
   const here=valid()&&win.webContents.getURL().startsWith(site+'user/')
   await mail.resolve(prefs,here,true)
   return {}
 }
 if(action==='resolve'){
   if(round)throw Error()
   await mail.resolve(prefs,true);return {}
 }
 if(action==='submit'){await mail.submit(nonce);return {}}
 if(action==='discard'){stop('已取消');mail.cancel();return {}}
 if(action==='stop'){stop('已停止');return {}}
 if(action==='messages'){
   stop('私信')
   win.show();win.focus()
   if(!valid()||!win.webContents.getURL().startsWith(site))await win.loadURL(site)
   const result=await require('./conversation.cjs').openPeer(win)
   if(result?.opened)return {hint:'已打开抖音消息列表'}
   const alt=await recover(win,'messages',choose)
   return alt.ok?{hint:'已通过备用入口打开消息列表'}:{ok:false,error:alt.issue}

 }
 if(action==='navigate'&&allowed(url)){
   stop('正在打开抖音')
   win.show();win.focus()
   await win.loadURL(url)
   if(highlight&&valid()){
     await win.webContents.insertCSS('[data-e2e="video-like"],[data-e2e="video-collect"],[data-e2e="video-comment"]{outline:2px solid #88caff!important;outline-offset:3px;border-radius:10px}')
   }
   status('已打开，请在独立窗口内操作')
   return {}
 }
 if(action==='start'){
   if(!valid()||![30,60,120].includes(seconds))throw Error()
   stop('等待确认')
   const answer=await dialog.showMessageBox(win,{type:'question',message:'定时浏览抖音？',detail:'每 '+seconds+' 秒记录当前视频标题和链接，并按一次方向下键。最多十分钟，切换窗口或按 Esc 即停。不会发送画面或操作社交按钮。',buttons:['取消','开始'],defaultId:0,cancelId:0})
   if(answer.response!==1)return {}
   win.focus()
   until=Date.now()+600000
   win.setTitle('抖音 · 定时浏览中 · Esc 停止')
   status('定时浏览中')
   interval=setTimeout(()=>next(seconds),seconds*1000)
   return {}
 }
 if(!['capture','audio','current'].includes(action)||working)throw Error()
 working=true
 try{return await video(action)}finally{working=false}
}
app.whenReady().then(()=>{
 const s=session.fromPartition('persist:douyin-only')
 s.setPermissionRequestHandler((_w,_p,cb)=>cb(false))
 s.setPermissionCheckHandler(()=>false)
 s.on('will-download',e=>e.preventDefault())
 s.webRequest.onBeforeRequest({urls:['<all_urls>']},(detail,cb)=>{
   const u=new URL(detail.url)
   cb({cancel:!['https:','wss:','blob:','data:'].includes(u.protocol)||/^(localhost|127\.|0\.|192\.168\.|10\.|\[::1\])/.test(u.hostname)})
 })
 win=new BrowserWindow({width:1100,height:780,title:'抖音 · Soulmate',webPreferences:{session:s,backgroundThrottling:false,contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}})
 win.once('closed',()=>{if(feed&&!feed.isDestroyed())feed.close()})
 win.on('page-title-updated',e=>e.preventDefault())
 win.on('blur',()=>{if(until&&!round)stop('切换窗口，已停止定时浏览')})
 const wc=win.webContents
 for(const name of ['will-navigate','will-redirect'])wc.on(name,(e,u)=>{if(!allowed(u))e.preventDefault()})
 wc.setWindowOpenHandler(({url})=>{if(allowed(url))void win.loadURL(url).catch(()=>{});return {action:'deny'}})
 wc.on('before-input-event',(_,key)=>{if(key.key==='Escape'&&until)stop('已停止定时浏览')})
 win.setMenu(Menu.buildFromTemplate([{label:'推荐',click:()=>void win.loadURL(site).catch(()=>{})},
   {label:'定时浏览',submenu:[30,60,120].map(seconds=>({label:seconds+' 秒 / 条',click:()=>command({action:'start',seconds}).catch(()=>stop('请先打开抖音'))}))},
   {label:'停止浏览',click:()=>stop('已停止')},{label:'刷新',click:()=>wc.reload()}]))
 process.on('message',req=>{
   if(req.planKey){plans.get(req.planKey)?.(req.answer);return}
   command(req).then(data=>send({id:req.id,data})).catch(()=>send({id:req.id,error:true}))
 })
 send({event:'ready'})
})
process.once('disconnect',shutdown)
app.once('before-quit',()=>{shuttingDown=true;clearTimeout(interval)})
app.on('window-all-closed',shutdown)
