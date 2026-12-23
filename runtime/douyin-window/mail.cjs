const {settings,recipient,draft}=require('../../packages/soulmate-douyin/mail.cjs')
const {randomUUID}=require('node:crypto')
const {following}=require('./following.cjs')
const site='https://www.douyin.com/'
// Operate only on the visible Following panel or the verified profile's chat.
async function page(op,person,text){
 const pause=()=>new Promise(resolve=>setTimeout(resolve,350))
 const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'
 const find=(root,selector)=>Array.from(root.querySelectorAll(selector)).filter(visible)
 const label=n=>n.innerText?.trim()||''
 const exact=(r,s)=>find(r,'button,[role="button"],span,a,div').find(n=>!n.children.length&&label(n)===s)
 for(let i=0,clicked=false;i<16;i++){
   if(location.origin!=='https://www.douyin.com')return
   {
     if(location.origin+location.pathname!==person.url)return
     const chat=find(document,'[role=dialog],[data-e2e="chat-panel"],[class*="chat-panel"],[class*="chatPanel"]')
       .find(n=>find(n,'a[href*="/user/"]').some(a=>a.href.split('?')[0]===person.url&&label(a)===person.name)&&find(n,'textarea,[contenteditable=true]').length===1)
     if(chat){
       const box=find(chat,'textarea,[contenteditable=true]')[0]
       const value=()=>(box.value??box.innerText??'').replace(/[\u200b\ufeff]/g,'')
       if(value()?.trim()||box.querySelector('img,video,[contenteditable=false]'))return {error:'私信框有未发内容，已保留原文'}
       box.focus()
       if(!document.execCommand('insertText',false,text))return
       await pause()
       if(!chat.isConnected||location.origin+location.pathname!==person.url||value()?.trim()!==text||
         !find(chat,'a[href*="/user/"]').some(a=>a.href.split('?')[0]===person.url&&label(a)===person.name))return
       const send=exact(chat,'发送')
       if(!send)return {error:'已填入草稿，请在抖音页面核对并发送'}
       send.click()
       return {submitted:true}
     }
     const btn=exact(document,'私信')
     if(btn&&!clicked){clicked=true;btn.click()}
   }
   await pause()
 }
}
function createMail(getWindow,status,lookup){
 let state={phase:'idle'},rows=[],options=settings(),busy=false
 const publish=next=>{state=next;status({mail:state})}
 async function invoke(...args){
   const wc=getWindow().webContents
   if(!wc.getURL().startsWith(site))return
   if(args[0]==='following')return wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+following.toString()+')('+JSON.stringify(args[1])+')'}])
   return wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+page.toString()+')(...'+JSON.stringify(args)+')'}])
 }
 function begin(config){
   if(busy)throw Error()
   options={...settings(config),tone:config?.tone};rows=[]
   publish({phase:'browsing',count:0})
 }
 function add(item){
   if(state.phase!=='browsing'||rows.some(r=>r.id===item.id))return
   rows.push(item);publish({phase:'browsing',count:rows.length})
 }
 async function resolve(config,manual=false,identify=false){
   if(busy)throw Error()
   busy=true
   options={...settings(config||options),tone:config?.tone||options.tone}
   const text=identify?'':draft(rows,options)
   let issue='',candidates=[]
   try{
     if(!text&&!identify){publish({phase:'empty',hint:'没有可分享的作品或两项私信都已关闭'});return}
     publish({phase:'resolving',text,count:rows.length})
     const win=getWindow()
     let target
     if(lookup&&options.to){
       const result=await lookup(win,options)
       target=result.target
       candidates=result.candidates||[]
       issue=result.issue
     }else{
       if(!manual||!win.webContents.getURL().startsWith(site+'user/self'))await win.loadURL(site+'user/self')
       const result=await invoke('following',!manual||identify)
       issue=result?.issue
       target=recipient(result?.rows||[],options.to)
     }
     if(!target)throw Error()
     if(identify){publish({phase:'identified',target,hint:'已识别主私信人，尚未发送消息'});return}
     publish({phase:'ready',count:rows.length,target,text,nonce:randomUUID()})
   }catch{
     publish({phase:'unresolved',identify,candidates,count:rows.length,text,hint:issue||'请登录并在「我」打开关注列表后重新识别。若重名或未显示抖音号，可填对方主页链接。'})
   }finally{busy=false}
 }
 async function submit(nonce){
   if(busy||!nonce||state.phase!=='ready'||state.nonce!==nonce)throw Error()
   busy=true
   const {target,text}=state
   publish({phase:'sending',target,text})
   try{
     const win=getWindow()
     win.show();win.focus()
     await win.loadURL(target.url)
     const result=await invoke('send',target,text)
     publish({phase:result?.submitted?'submitted':'check',target,text,hint:result?.submitted?'已点发送，请在抖音确认送达':result?.error||'无法核对私信对象，未自动发送。请在对方主页核对。'})
   }catch{publish({phase:'check',target,text,hint:'请在抖音检查发送结果，未重试'})}
   finally{busy=false}
 }
 return {begin,add,resolve,submit,cancel(){if(busy)throw Error();rows=[];publish({phase:'idle'})}}
}
module.exports={createMail}
