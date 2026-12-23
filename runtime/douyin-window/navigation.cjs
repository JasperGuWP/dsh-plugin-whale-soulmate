// Runs in the isolated world. Return a vocabulary of UI controls, never page text.
async function inspect(goal,choice){
 if(location.origin!=='https://www.douyin.com')return {page:'未知',blocked:true}
 const visible=n=>{
   const r=n.getBoundingClientRect()
   return r.width>0&&r.height>0&&r.top<innerHeight&&r.bottom>0&&r.left<innerWidth&&r.right>0&&getComputedStyle(n).visibility!=='hidden'
 }
 const all=(q,root=document)=>Array.from(root.querySelectorAll(q)).filter(visible)
 const any=q=>all(q).length>0
 const blocked=any('[data-e2e="login-modal"],[class*="captcha"],[id*="captcha"],iframe[src*="captcha"],[data-e2e="verify-dialog"]')||
   all('[role=dialog]').some(d=>/扫码登录|登录后继续|安全验证|请完成验证/.test(d.innerText.slice(0,100)))
 const inbox=any('[data-e2e=im-dialog],[data-e2e=conversation-item],[data-e2e=chat-panel],[class*=chatPanel]')
 const following=any('[data-e2e=user-follow-list],[data-e2e=user-fans-container],[class*=follow-list],[class*=followList]')||
   all('[role=dialog] [role=tab][aria-selected=true]').some(n=>/^关注/.test(n.innerText.trim()))
 const profile=location.pathname.startsWith('/user/')
 const sharePanel=any('[data-e2e=video-share-container]')||all('[role=dialog],[role=menu],[class*=share]').some(n=>n.innerText?.includes('分享给朋友'))
 const players=all('video').filter(n=>{const r=n.getBoundingClientRect();return r.width>=150&&r.height>=120&&r.top<innerHeight*.65&&r.bottom>innerHeight*.35})
 const v=players.find(n=>n.closest('[data-e2e=feed-active-video]'))||(players.length===1?players[0]:null)
 const root=v?.closest('[data-e2e=feed-active-video],[data-e2e-vid],[data-aweme-id],[data-video-id],[data-e2e=video-detail]')
 const id=root?.dataset.e2eVid||root?.dataset.awemeId||root?.dataset.videoId||location.pathname.match(/^\/video\/(\d+)/)?.[1]||''
 const page=blocked?'登录或验证':sharePanel?'分享面板':inbox?'私信窗口':following?'关注列表':profile?'个人主页':v||/^\/(jingxuan|recommend)?$/.test(location.pathname)?'推荐页':'其他页面'
 const focused=!!document.querySelector('input:focus,textarea:focus,[contenteditable=true]:focus')
 const state={page,blocked,focused,inbox,following,sharePanel,id,playing:!!(v?.videoWidth&&!v.paused&&!v.ended),candidates:[]}
 if(blocked||!goal||focused)return state
 const defs={
   messages:/^(消息|私信|消息中心|我的消息|打开消息)$/,
   following:/^(我的关注|关注列表|关注的人|关注[\d.万亿wW]+|[\d.万亿wW]+关注)$/,
   feed:/^(推荐|推荐页|首页推荐)$/,
   next:/^(下一个|下一条|下个视频|下一个视频|下一视频|下一条视频)$/,
   share:/^(分享|转发|分享视频|分享给朋友|分享作品)$/
 }
 const elements=[]
 function add(node,kind,how){
   if(elements.some(e=>e.node===node)||elements.length>=10)return
   const r=node.getBoundingClientRect()
   const x=Math.floor(r.x+r.width/2),y=Math.floor(r.y+r.height/2)
   if(!node.contains(document.elementFromPoint(x,y)))return
   const token=[kind,how,x,y,Math.round(r.width),Math.round(r.height)].join(':')
   elements.push({node,token})
   const box=how==='icon'?{x:Math.ceil(r.x),y:Math.ceil(r.y),width:Math.floor(r.width),height:Math.floor(r.height)}:undefined
   state.candidates.push({token,kind,how,x,y,box})
 }
 if(goal==='feed'&&v&&v.paused&&root&&visible(v))add(v,'play','video')
 if(goal==='next'&&v&&root&&id)add(v,'scroll','video')
 if(defs[goal]){
   const zone=goal==='share'?root:document
   if(zone)for(const node of all('a,button,[role=button],[role=tab],[aria-label],[title],[data-e2e],nav span,header span,svg',zone)){
     if(node.closest('[data-e2e=im-dialog],[data-e2e=video-share-container],[data-e2e=video-desc],form,[contenteditable=true],[data-e2e=comment-list]'))continue
     const r=node.getBoundingClientRect()
     if(r.width>255||r.height>125||node.disabled||node.getAttribute('aria-disabled')==='true')continue
     if(goal==='messages'&&r.top>115&&!node.closest('nav,header,[role=navigation]'))continue
     if(goal==='following'&&location.pathname.replace(/\/$/,'')!=='/user/self')continue
     if(goal==='next'&&node.closest('aside,[role=dialog],footer'))continue
     if(goal==='feed'&&!node.closest('nav,header,[role=navigation]')&&node.tagName!=='A')continue
     const anchor=node.closest('a')
     if(anchor&&(anchor.origin!==location.origin||!/^\/(?:recommend|jingxuan)?\/?$/.test(anchor.pathname)))continue
     const attr=['aria-label','title'].map(k=>node.getAttribute(k)||'')
     const label=node.innerText?.trim().replace(/\s+/g,'')||''
     const how=attr.some(t=>defs[goal].test(t.trim()))?'label':defs[goal].test(label)?'text':''
     if(how)add(node,goal,how)
     else if((goal==='messages'||goal==='share')&&node.tagName.toLowerCase()==='svg'&&r.width>=12&&r.height>=12&&r.width<=56&&r.height<=56&&r.left>innerWidth*.5&&!node.closest('[role=dialog]'))add(node,goal,'icon')
   }
 }
 if(choice){
   const entry=elements.find(e=>e.token===choice.token)
   if(!entry||choice.page!==page||choice.id!==id)return {stale:true}
   const n=entry.node
   if(choice.hover)return {hover:true}
   if(choice.token.includes(':icon:')){
     // Never click an unlabelled icon solely on a model guess.
     const tip=all('[role=tooltip],[class*=tooltip],[class*=Tooltip]').some(t=>{
       const r=t.getBoundingClientRect(),b=n.getBoundingClientRect()
       return Math.abs(r.left-b.left)<100&&Math.abs(r.top-b.top)<90&&defs[goal].test(t.innerText.trim())
     })
     if(!tip)return {stale:true}
   }
   if(n===v){try{await v.play()}catch{return {failed:true}}}
   else if(goal!=='share')n.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))
   return {acted:true}
 }
 return state
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const probe=(win,goal,choice)=>win.webContents.executeJavaScriptInIsolatedWorld(1002,[{code:'('+inspect.toString()+')(...'+JSON.stringify([goal,choice])+')'}])
const complete=(s,goal,id)=>!s.blocked&&({
 messages:s.inbox,following:s.following,feed:s.playing&&!!s.id,
 share:s.sharePanel&&s.id===id,next:s.playing&&!!s.id&&s.id!==id
})[goal]
async function recover(win,goal,choose,id=''){
 const tried=new Set()
 let reason='原入口未找到'
 for(let attempt=0;attempt<3;attempt++){
   const state=await probe(win,goal)
   if(state.focused)return {issue:'输入框正在使用，已暂停导航'}
   if(state.blocked)return {issue:'请先在抖音窗口完成登录或验证'}
   if(complete(state,goal,id))return {ok:true}
   if((goal==='share'||goal==='next')&&(!id||state.id!==id))return {issue:'视频已经切换，停止操作'}
   const choices=state.candidates.filter(c=>!tried.has(c.token))
   if(!choices.length)break
   const wc=win.webContents
   const named=choices.filter(c=>!c.box)
   const pool=named.length?named:choices.slice(0,1)
   const icon=pool[0].box
   let selected=0
   if(choose){
     const answer=await choose({goal,page:state.page,reason,ways:pool.map(c=>c.kind+'-'+c.how),icon:!!icon},async()=>{
       const check=await probe(win,goal,{...pool[0],page:state.page,id:state.id,hover:true})
       if(!check.hover)return
       return (await wc.capturePage(icon)).resize({width:96}).toJPEG(85).toString('base64')
     })
     if(answer==='stop')return {issue:icon?'未能安全确认图标，请检查视觉辅助设置或手动打开入口':'DSH 未能确认安全入口，已暂停'}
     if(answer==='local'&&icon)break
     if(answer!=='local')selected=answer
   }else if(icon)break
   const entry=pool[selected]
   if(!entry)break
   tried.add(entry.token)
   const choice={token:entry.token,page:state.page,id:state.id}
   if(entry.kind==='scroll'){
     if(!(await probe(win,goal,{...choice,hover:true})).hover)continue
     wc.sendInputEvent({type:'mouseWheel',x:entry.x,y:entry.y,deltaX:0,deltaY:-220,canScroll:true})
   }else if(icon||goal==='share'){
     if(!(await probe(win,goal,{...choice,hover:true})).hover)continue
     wc.sendInputEvent({type:'mouseMove',x:entry.x,y:entry.y})
     await delay(400)
   }
   if(goal!=='share'&&entry.kind!=='scroll'){
     const applied=await probe(win,goal,choice).catch(()=>null)
     if(applied?.stale){reason='页面变化，原入口失效';continue}
   }
   for(let i=0;i<7;i++){
     await delay(250)
     const after=await probe(win).catch(()=>null)
     if(after&&complete(after,goal,id))return {ok:true}
     if(after?.blocked)return {issue:'请先在抖音窗口完成登录或验证'}
   }
   reason='执行后未到达目标'
 }
 return {issue:reason+'，请检查抖音窗口'}
}
module.exports={inspect,probe,recover,complete}
