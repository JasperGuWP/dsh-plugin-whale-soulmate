async function panel(op,person,id){
 if(location.origin!=='https://www.douyin.com')return
 const all=(r,q)=>Array.from(r.querySelectorAll(q)).filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden')
 const key=n=>n?.currentSrc?.split('?')[0].split('/').pop().split('~')[0].replace(/\.(?:jpe?g|webp|avif|png)$/i,'')
 const point=n=>{const r=n.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return n.contains(document.elementFromPoint(x,y))?{x,y}:null}
 const choices=all(document,'[data-e2e=feed-active-video]')
 const centered=all(document,'video').filter(v=>{const r=v.getBoundingClientRect();return r.width>=150&&r.top<innerHeight*.5&&r.bottom>innerHeight*.5})
 const active=choices.length===1?choices[0]:centered.length===1&&centered[0].closest('[data-e2e-vid],[data-aweme-id],[data-video-id],[data-e2e=video-detail]')
 const share=active&&all(active,'[data-e2e=video-player-share]')[0]
 const vid=active?.dataset?.e2eVid||active?.dataset?.awemeId||active?.dataset?.videoId||location.pathname.match(/^\/video\/(\d+)/)?.[1]
 if(!active||!/^\d{5,24}$/.test(vid)||id&&id!==vid)return {issue:'当前视频已切换或不支持分享'}
 const v=active.querySelector('video')
 // Only the active recommendation's media element. Never capture a window or chat UI.
 if(op==='feedSubtitle'){
   if(!id||!v||!/^\/(?:recommend|jingxuan|root)?\/?$/.test(location.pathname))return {}
   const parts=all(active,'[data-e2e="video-subtitle"],[class*="videoSubtitle"]').map(el=>el.innerText)
   for(const track of Array.from(v.textTracks||[]))for(const cue of Array.from(track.activeCues||[]))parts.push(cue.text)
   return {id,subtitle:parts.join(' ').slice(0,500)}
 }
 if(op==='feedSample'){
   if(!id||!v?.videoWidth||!/^\/(?:recommend|jingxuan|root)?\/?$/.test(location.pathname))return {}
   const source=v.currentSrc,canvas=document.createElement('canvas'),subtitles=new Set(),chunks=[]
   const width=Math.min(384,Math.round(480*v.videoWidth/v.videoHeight)),height=Math.round(width*v.videoHeight/v.videoWidth)
   canvas.width=width*3;canvas.height=height
   const same=()=>v.isConnected&&v.currentSrc===source&&active.contains(v)&&
     (!active.dataset.e2eVid||active.dataset.e2eVid===id)
   let stream,ctx,src,proc,image
   try{
     try{
       stream=v.captureStream()
       if(stream.getAudioTracks().length){
         ctx=new AudioContext({sampleRate:16000})
         src=ctx.createMediaStreamSource(stream);proc=ctx.createScriptProcessor(4096,1,1)
         proc.onaudioprocess=e=>{
           if(!same()||chunks.length>=24)return
           const bytes=new Uint8Array(Int16Array.from(e.inputBuffer.getChannelData(0),x=>Math.max(-32768,Math.min(32767,x*32767))).buffer)
           chunks.push(String.fromCharCode(...bytes))
         }
         src.connect(proc);proc.connect(ctx.destination);void ctx.resume().catch(()=>{})
       }
     }catch{}
     for(let n=0;n<3;n++){
       if(n)await new Promise(resolve=>setTimeout(resolve,Math.min(2400,Math.max(300,(v.duration||10)*220))))
       if(!same())return {}
       try{canvas.getContext('2d').drawImage(v,n*width,0,width,height)}catch{}
       for(const track of Array.from(v.textTracks||[]))for(const cue of Array.from(track.activeCues||[]))if(cue.text)subtitles.add(cue.text)
       for(const el of all(active,'[data-e2e="video-subtitle"],[class*="videoSubtitle"]'))subtitles.add(el.innerText)
     }
     try{image=canvas.toDataURL('image/jpeg',.78).split(',')[1]}catch{}
     return {id,image,subtitle:[...subtitles].join(' ').slice(0,500),pcm:chunks.length?btoa(chunks.join('')):''}
   }finally{
     proc?.disconnect();src?.disconnect();stream?.getTracks().forEach(t=>t.stop())
     if(ctx)await ctx.close().catch(()=>{})
   }
 }
 if(op==='item'){
   const title=active.querySelector('[data-e2e="video-desc"],[data-e2e="video-title"],[class*="video-desc"],[class*="videoTitle"]')?.innerText?.trim().slice(0,120)
   if(!title||!v?.videoWidth)return {issue:'等待视频播放'}
   return {id:vid,title,position:v.currentTime,duration:Number.isFinite(v.duration)?v.duration:0,ended:v.ended,url:'https://www.douyin.com/video/'+vid}
 }
 if(op==='feedPause'||op==='feedResume'||op==='feedReplay'){
   if(!v||!id)return {ok:false}
   if(op==='feedPause')v.pause()
   else{
     if(op==='feedReplay')v.currentTime=0
     try{await v.play()}catch{return {ok:false}}
   }
   return {ok:true}
 }
 if(!share&&op==='locate')return {issue:'当前作品未找到分享入口'}
 if(op==='locate')return {point:point(share)}
 let panels=all(document,'[data-e2e="video-share-container"]').filter(n=>n.innerText.includes('分享给朋友'))
 if(!panels.length)panels=all(document,'[role=dialog],[role=menu],[class*="share-panel"],[class*="sharePanel"]').filter(n=>n.innerText.includes('分享给朋友'))
 if(panels.length!==1)return {wait:true}
 const root=panels[0]
 const names=all(root,'span,div').filter(n=>!n.children.length&&n.innerText.trim()===person.name)
 if(names.length>1)return {issue:'分享列表有重名，已停止'}
 if(!names.length)return {wait:true}
 let row=names[0].parentElement
 while(row&&row!==root){
   const buttons=all(row,'div,button,span').filter(n=>!n.children.length&&n.innerText.trim()==='分享')
   const images=all(row,'img')
   if(buttons.length&&images.length){
     if(buttons.length!==1||images.length!==1)return {issue:'无法确认唯一分享按钮'}
     if(!key(images[0]))return {wait:true}
     if(key(images[0])!==person.avatar.replace(/\.(?:jpe?g|webp|avif|png)$/i,''))return {issue:'分享头像与绑定的账号不一致'}
     const button=buttons[0]
     if(!point(button)||button.disabled||button.getAttribute('aria-disabled')==='true')return {wait:true}
     if(op==='commit'){
       button.click()
       return {clicked:true}
     }
     return {verified:true}
   }
   row=row.parentElement
 }
 return {wait:true}
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function run(feed,action,target,id,choose){
 const {recover,probe,complete}=require('./navigation.cjs')
 const wc=feed.webContents
 const call=op=>wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+panel.toString()+')(...'+JSON.stringify([op,target,id])+')'}])
 if(action==='feedSample'||action==='feedSubtitle')return call(action)
 if(action==='feedItem')return call('item')
 if(['feedPause','feedResume','feedReplay'].includes(action))return call(action)
 if(action==='feedNext'){
   const before=await probe(feed)
   if(before.focused)return {issue:'输入框正在使用，已暂停切换视频'}
   if(before.blocked)return {issue:'请先完成登录或验证'}
   if(id&&before.id!==id)return complete(before,'next',id)?{next:true}:{issue:'当前视频无法核验'}
   if(!before.id)return {issue:'当前视频无法核验'}
   wc.sendInputEvent({type:'mouseMove',x:120,y:150})
   await wait(250)
   for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'Down'})
   for(let i=0;i<10;i++){
     await wait(300)
     if(complete(await probe(feed),'next',before.id))return {next:true}
   }
   const alt=await recover(feed,'next',choose,before.id)
   return alt.ok?{next:true}:{issue:alt.issue}
 }
 if(!target?.avatar||!target.name||!id)throw Error()
 if(action==='feedCommit')return call('commit')
 if(action!=='feedCheck')throw Error()
 const result=await call('locate')
 if(!result?.point){
   const alt=await recover(feed,'share',choose,id)
   if(!alt.ok)return {issue:alt.issue}
 }
 // Hover opens Douyin's native share panel. Only commit may click a recipient.
 if(result.point)wc.sendInputEvent({type:'mouseMove',...result.point})
 for(let i=0;i<32;i++){
   await wait(400)
   const check=await call('check')
   if(!check?.wait)return check
 }
 return {issue:'原生分享面板中无法核对联系人'}
}
module.exports={run,panel}
