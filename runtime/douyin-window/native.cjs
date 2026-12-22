async function panel(op,person,id){
 if(location.origin!=='https://www.douyin.com')return
 const all=(r,q)=>Array.from(r.querySelectorAll(q)).filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden')
 const key=n=>n?.currentSrc?.split('?')[0].split('/').pop().split('~')[0].replace(/\.(?:jpe?g|webp|avif|png)$/i,'')
 const point=n=>{const r=n.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return n.contains(document.elementFromPoint(x,y))?{x,y}:null}
 const active=all(document,'[data-e2e=feed-active-video]')[0]
 const share=active&&all(active,'[data-e2e=video-player-share]')[0]
 const vid=active?.dataset.e2eVid
 if(!share||!/^\d{5,24}$/.test(vid)||id&&id!==vid)return {issue:'当前视频已切换或不支持分享'}
 const v=active.querySelector('video')
 if(op==='item'){
   const title=active.querySelector('[data-e2e="video-desc"]')?.innerText?.trim().slice(0,120)
   if(!title||!v?.videoWidth||v.paused)return {issue:'等待视频播放'}
   return {id:vid,title,url:'https://www.douyin.com/video/'+vid}
 }
 if(op==='locate')return {point:point(share)}
 const panels=all(document,'[data-e2e="video-share-container"]').filter(n=>n.innerText.includes('分享给朋友'))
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
async function run(feed,action,target,id){
 const wc=feed.webContents
 const call=op=>wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+panel.toString()+')(...'+JSON.stringify([op,target,id])+')'}])
 if(action==='feedItem')return call('item')
 if(action==='feedNext'){
   wc.sendInputEvent({type:'mouseMove',x:120,y:150})
   await wait(250)
   for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode:'Down'})
   return {next:true}
 }
 if(!target?.avatar||!target.name||!id)throw Error()
 if(action==='feedCommit')return call('commit')
 if(action!=='feedCheck')throw Error()
 const result=await call('locate')
 if(!result?.point)return {issue:'找不到当前作品的分享按钮'}
 // Hover opens Douyin's native share panel. Only commit may click a recipient.
 wc.sendInputEvent({type:'mouseMove',...result.point})
 for(let i=0;i<32;i++){
   await wait(400)
   const check=await call('check')
   if(!check?.wait)return check
 }
 return {issue:'原生分享面板中无法核对联系人'}
}
module.exports={run,panel}
