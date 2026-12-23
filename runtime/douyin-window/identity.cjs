const {following}=require('./following.cjs')
const {recipient,profileUrl}=require('../../packages/soulmate-douyin/mail.cjs')
const site='https://www.douyin.com/'
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))

// Only inspect visible identity fields. Message bodies and previews are never read.
async function inboxRows(query){
 const all=(root,q)=>Array.from(root.querySelectorAll(q)).filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden')
 const pause=()=>new Promise(r=>setTimeout(r,250))
 let clicked=false,searched=false
 const found=new Map()
 for(let i=0;i<18;i++){
   if(location.origin!=='https://www.douyin.com')break
   const dialogs=all(document,'[data-e2e="im-dialog"]')
   if(dialogs.length===1){
     const list=dialogs[0]
     for(const row of all(list,'[data-e2e="conversation-item"]')){
       if(row.matches('[data-chat-type="group"]')||row.querySelector('[data-e2e="group-chat"]'))continue
       const name=all(row,'.conversationConversationItemtitle,[data-e2e="conversation-title"]')[0]?.innerText.trim()
       if(!name||name.length>64)continue
       const links=all(row,'a[href*="/user/"]')
       const id=row.getAttribute('data-sec-uid')
       const url=links[0]?.href?.split(/[?#]/)[0]||(id?'https://www.douyin.com/user/'+id:'')
       const avatar=all(row,'img')[0]?.currentSrc?.split('?')[0].split('/').pop().split('~')[0]||''
       found.set(url||name+'|'+avatar,{name,url,avatar})
     }
     if(!searched&&i>=3){
       const field=all(list,'input[placeholder*="搜索"]')[0]
       if(field&&!field.value){
         field.focus()
         if(document.activeElement===field)searched=document.execCommand('insertText',false,query)
       }
     }
     if(i>=9&&found.size)break
   }else if(!clicked){
     let entries=all(document,'[data-e2e="im-entry"],[data-e2e="message-icon"],[data-e2e="top-message"]')
     if(!entries.length)entries=all(document,'span').filter(n=>n.innerText.trim()==='消息'&&!n.children.length&&n.getBoundingClientRect().top<110)
     if(entries.length===1){entries[0].click();clicked=true}
   }
   await pause()
 }
 return [...found.values()].slice(0,150)
}

async function profile(expected){
 const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[data-e2e="im-dialog"]')
 const one=(root,q)=>Array.from(root.querySelectorAll(q)).find(visible)
 for(let i=0;i<18;i++){
   if(location.origin+location.pathname.replace(/\/$/,'')!==expected)return
   const root=one(document,'[data-e2e="user-detail"],[data-e2e="user-info"]')
   if(root){
     const name=(one(root,'[data-e2e="user-nickname"],[data-e2e="user-name"],h1')?.innerText||'').trim().split('\n')[0]
     const number=(one(root,'[data-e2e="user-id"],[data-e2e="user-unique-id"]')?.innerText||root.innerText.slice(0,500)).match(/抖音号\s*[：:]\s*([\w.-]+)/)?.[1]||''
     const img=one(root,'[data-e2e="live-avatar"] img,[data-e2e="user-avatar"] img')
     const avatar=img?.currentSrc?.split('?')[0].split('/').pop().split('~')[0]||''
     if(name&&name.length<=64&&(number&&avatar||i>=12)){
       let photo=''
       if(img?.naturalWidth){
         try{
           const canvas=document.createElement('canvas')
           canvas.width=canvas.height=48
           canvas.getContext('2d').drawImage(img,0,0,48,48)
           photo=canvas.toDataURL('image/jpeg',.8)
         }catch{}
       }
       return {url:expected,name,number,avatar:avatar.slice(0,180),photo,src:img?.currentSrc,secUid:expected.split('/').pop()}
     }
   }
   await new Promise(r=>setTimeout(r,230))
 }
}

// The page can show a cross-origin avatar that a renderer canvas cannot export.
// Load only that public avatar, without cookies, and store a tiny local JPEG.
async function thumbnail(wc,card){
 const src=card.src
 delete card.src
 if(card.photo||!card.avatar||!src)return card
 try{
   const u=new URL(src)
   if(u.protocol!=='https:'||u.port||u.username||u.password||!/\.(?:douyinpic|douyin|byteimg|pstatp|douyincdn|bytedance)\.com$/.test(u.hostname))return card
   const res=await wc.session.fetch(src,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(3000)})
   if(!res.ok||!/^image\/(?:png|webp|jpeg|avif)/i.test(res.headers.get('content-type')||''))return card
   const chunks=[]
   let size=0
   for await(const chunk of res.body){
     size+=chunk.length
     if(size>1024*1024)return card
     chunks.push(chunk)
   }
   const image=require('electron').nativeImage.createFromBuffer(Buffer.concat(chunks))
   if(!image.isEmpty())card.photo='data:image/jpeg;base64,'+image.resize({width:48,height:48}).toJPEG(80).toString('base64')
 }catch{}
 return card
}

async function lookup(win,config,choose){
 const wc=win.webContents
 const invoke=(fn,arg)=>wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+fn.toString()+')('+JSON.stringify(arg)+')'}])
 const to=config.to.trim(),direct=profileUrl(config.pinned||to)
 const deadline=Date.now()+52000
 const visit=async url=>{
   if(Date.now()>=deadline||!profileUrl(url))return
   try{
     await win.loadURL(url)
     const card=await invoke(profile,url)
     if(card?.url===url)return await thumbnail(wc,card)
   }catch{return null}
 }
 if(direct){
   const target=await visit(direct)
   return target?{target}:{issue:'无法核验指定主页，请检查登录、主页链接和账号状态'}
 }
 if(config.pinned||/^https?:|^sec_uid[:：]/i.test(to))return {issue:'主页或 sec_uid 无效，请使用完整的抖音个人主页链接'}
 await win.loadURL(site+'user/self')
 let follows=await invoke(following,true).catch(()=>null)
 if(choose&&!follows?.rows?.length&&!/顶部|标签/.test(follows?.issue||'')){
   if((await require('./navigation.cjs').recover(win,'following',choose)).ok)follows=await invoke(following,false).catch(()=>null)
 }
 const rows=follows?.rows||[]
 if(!to)return {target:recipient(rows,''),issue:follows?.issue}
 // Reload to close the Following overlay before searching Messages.
 await win.loadURL(site+'user/self')
 const query=to.replace(/^@/,'')
 let inbox=await invoke(inboxRows,query).catch(()=>[])||[]
 if(choose&&!inbox.length&&(await require('./navigation.cjs').recover(win,'messages',choose)).ok)inbox=await invoke(inboxRows,query).catch(()=>[])||[]
 const unique=new Map()
 for(const row of [...rows,...inbox]){
   const url=profileUrl(row.url)
   if(url&&!unique.has(url))unique.set(url,{...row,url})
 }
 const pool=[...unique.values()]
 const compact=inbox.filter(row=>!row.url&&row.name===to)
 const hinted=new Set(compact.map(row=>row.avatar).filter(Boolean))
 // Avatar matches only prioritize a profile visit, never authorize binding.
 pool.sort((a,b)=>Number(hinted.has(b.avatar))-Number(hinted.has(a.avatar)))
 const matches=r=>r.name===to||r.number===to.replace(/^@/,'')||r.url.split('/').pop()===to
 pool.sort((a,b)=>Number(matches(b))-Number(matches(a)))
 const candidates=[]
 // Exact hits first, then check a bounded set of profiles for numbers hidden in list rows.
 for(const row of pool.slice(0,10)){
   if(candidates.length&&!matches(row)&&recipient(candidates,to))break
   const card=await visit(row.url)
   if(card)candidates.push(card)
   if(Date.now()>=deadline)break
 }
 const exact=candidates.filter(matches)
 const ambiguous=compact.length>1||compact.some(row=>row.avatar&&exact.some(card=>card.name===to&&card.avatar&&card.avatar!==row.avatar))
 const target=recipient(candidates,to)
 const missing=pool.some(row=>matches(row)&&!candidates.some(c=>c.url===row.url))
 if(target&&!missing&&!ambiguous)return {target:candidates.find(c=>c.url===target.url)}
 const issue=ambiguous||exact.length>1?'有同名账号或头像不一致，请核对主页后选择':
   missing?'部分匹配主页无法核验，请核对后选择或粘贴主页链接':
   !pool.length?(follows?.issue||'关注和私信列表未提供可核验主页，请粘贴完整主页链接'):
   '已核对 '+candidates.length+' 个主页，未找到精确匹配。请核对抖音号或选择联系人'
 return {issue,candidates:exact.length?exact:candidates}
}
module.exports={lookup,profile,inboxRows}
