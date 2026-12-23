// Serialized into the Douyin renderer's isolated world. Read only visible profile cards.
async function following(auto){
 const pause=()=>new Promise(resolve=>setTimeout(resolve,350))
 const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'
 const find=(r,q)=>Array.from(r.querySelectorAll(q)).filter(visible)
 const label=n=>(n?.innerText||'').trim()
 const compact=n=>label(n).replace(/\s/g,'')
 const count=n=>/^(?:关注[\d.万亿wW]+|[\d.万亿wW]+关注)$/.test(compact(n))
 const profile='a[href*="/user/"]'
 const panels='[role="dialog"],[aria-modal="true"],[data-e2e="user-follow-list"],[class*="follow-list"],[class*="followList"],[class*="modal-content"],[class*="modal-wrap"],[class*="drawer-content"]'
 const title=/^(?:我的关注|关注列表|全部关注|关注的人|我关注的人|关注)(?:[（(]?[\d.万亿wW]+[）)]?)?$/
 function extract(root){
   const rows=new Map()
   for(const a of find(root,profile)){
     const u=new URL(a.href)
     const id=u.origin===location.origin&&u.pathname.match(/^\/user\/([\w-]{3,200})\/?$/)?.[1]
     if(!id||id==='self')continue
     const url=u.origin+'/user/'+id
     let row=a.closest('li,[role=listitem],[data-e2e*="follow-item"]')||a.parentElement
     for(let i=0;i<3&&row&&row!==root&&row.parentElement!==root&&!label(row);i++){
       const parent=row.parentElement
       if(!parent||find(parent,profile).some(x=>new URL(x.href).pathname!==u.pathname))break
       row=parent
     }
     if(!row||!root.contains(row))row=a
     const lines=label(row).split('\n').map(s=>s.trim()).filter(Boolean)
     const name=label(a).split('\n')[0]||label(row.querySelector('[data-e2e*="nickname"],[data-e2e*="user-name"]'))||
       lines.find(s=>!title.test(s)&&!/^(已关注|相互关注|互相关注|私信|粉丝|抖音号|回关|推荐关注|可能认识)/.test(s))||''
     const number=label(row).match(/抖音号[：:]\s*([\w.-]+)/)?.[1]||''
     const prev=rows.get(url)
     const avatar=row.querySelector('img')?.currentSrc?.split('?')[0].split('/').pop().split('~')[0]||prev?.avatar||''
     rows.set(url,{url,avatar,name:(label(a).split('\n')[0]||prev?.name||name).slice(0,64),number:prev?.number||number})
   }
   return [...rows.values()].slice(0,150)
 }
 let clicked=false
 for(let i=0;i<22;i++){
   if(location.origin!=='https://www.douyin.com')return {issue:'请打开抖音官网'}
   const self=/^\/user\/self\/?$/.test(location.pathname)
   const roots=find(document,panels)
   const counts=find(document,'span,div,li,button').filter(n=>n.childElementCount<=4&&n.textContent.length<35&&count(n))
   if(!self)return {issue:'请在自己的主页打开关注列表'}
   // Douyin shares the same container between Following and Followers.
   const fan=find(document,'[data-e2e="user-fans-container"]')[0]
   if(fan){
     const tab=find(fan.parentElement,'[role="tab"][aria-selected="true"]')
     if(tab.length!==1||!title.test(compact(tab[0])))return {issue:'请切换到「关注」标签后重新识别'}
     if(fan.parentElement.scrollTop>1||fan.scrollTop>1||find(fan,'*').some(n=>n.scrollTop>1&&n.querySelector(profile)))return {issue:'请将关注列表滚动到顶部再识别'}
     const rows=extract(fan)
     if(rows.length&&rows[0].name)return {rows}
     await pause()
     continue
   }
   const headings=find(document,'h1,h2,h3,span,div,[role=tab]').filter(n=>n.textContent.length<24&&title.test(compact(n)))
   for(const h of headings){
     if(!/^(我的关注|关注列表|全部关注|关注的人|我关注的人)/.test(compact(h)))continue
     let p=h.parentElement
     while(p&&p!==document.body){
       if(['fixed','absolute'].includes(getComputedStyle(p).position)&&p.querySelector(profile)){
         roots.push(p);break
       }
       p=p.parentElement
     }
   }
   for(const root of roots){
     const first=label(root).split('\n').slice(0,3).map(x=>x.replace(/\s/g,''))
     if(!first.some(t=>title.test(t))&&root.dataset.e2e!=='user-follow-list')continue
     if(first.some(t=>/^(推荐关注|可能认识|关注我|粉丝列表)/.test(t)))continue
     if(find(root,'[aria-selected=true],[data-state=active]').some(n=>/^粉丝/.test(compact(n))))continue
     if(root.scrollTop>1||find(root,'*').some(n=>n.scrollTop>1&&n.querySelector(profile)))return {issue:'请将关注列表滚动到顶部再识别'}
     const rows=extract(root)
     if(rows.length&&rows[0].name)return {rows}
   }
   if(auto&&!clicked&&self&&!roots.length){
     const candidate=counts.find(n=>n.closest('[data-e2e*="user-info"],[data-e2e*="follow-count"]'))||counts.find(n=>!counts.some(m=>m!==n&&n.contains(m)))
     if(candidate&&!candidate.closest('nav,aside')&&candidate.closest('main,[data-e2e*="user"],[data-e2e*="follow"]')){
       clicked=true;candidate.click()
     }
   }
   await pause()
 }
 return {issue:'请确认已登录，并在「我」打开关注列表，回到顶部后重新识别'}
}
module.exports={following}
