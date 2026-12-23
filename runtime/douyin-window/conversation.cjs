// Only the active conversation's header identifies a peer. Ignore links in messages.
function inspectChat(op,target,text,expected){
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'
 const all=(el,q)=>Array.from(el.querySelectorAll(q)).filter(visible)
 if(location.origin!=='https://www.douyin.com')return
 const chats=all(document,'[data-e2e="chat-panel"],[data-e2e="chat-conversation"],[class*="chat-panel"],[class*="chatPanel"],[role=dialog]')
 const found=new Map()
 for(const chat of chats){
   const boxes=all(chat,'textarea,[contenteditable=true]')
   if(boxes.length!==1||chat.querySelector('[data-chat-type="group"],[data-e2e="group-chat"]'))continue
   const anchors=all(chat,'header a[href*="/user/"],[data-e2e*="chat-header"] a[href*="/user/"],[class*="chatHeader"] a[href*="/user/"],[class*="chat-header"] a[href*="/user/"],[class*="conversation-header"] a[href*="/user/"]')
   const ids=new Set(anchors.map(a=>a.href.split(/[?#]/)[0]))
   if(ids.size!==1)continue
   const url=[...ids][0],name=anchors.map(a=>a.innerText.trim()).find(Boolean)
   if(!/^https:\/\/www\.douyin\.com\/user\/[\w-]{3,200}$/.test(url)||!name||name.length>64)continue
   found.set(boxes[0],{chat,url,name})
 }
 // Douyin compact IM lacks a profile link. Require a matching profile, title and avatar.
 if(!found.size&&target&&location.origin+location.pathname===target.url){
   const dialogs=all(document,'[data-e2e="im-dialog"] [class*="StackLayoutpagespageRoot"]')
   const key=img=>img?.currentSrc?.split('?')[0].split('/').pop().split('~')[0]
   for(const chat of dialogs){
     const boxes=all(chat,'[data-e2e="msg-input"] [contenteditable=true]')
     const titles=all(chat,'[class~="StackLayoutStackChatHeadertitle"]')
     const avatars=all(chat,'[class*="StackChatHeaderuser"] img')
     const profile=all(document,'[data-e2e="user-detail"] [data-e2e="live-avatar"] img').filter(n=>!n.closest('[data-e2e="im-dialog"]'))
     if(boxes.length!==1||titles.length!==1||titles[0].innerText.trim()!==target.name||
       avatars.length!==1||profile.length!==1||!key(avatars[0])||key(avatars[0])!==key(profile[0]))continue
     found.set(boxes[0],{chat,url:target.url,name:target.name,compact:true})
   }
 }
 if(found.size!==1)return
 const [[box,{chat,url,name,compact}]]=found
 if(op==='identify')return {target:{url,name}}
 if(!target||target.url!==url||target.name!==name)return
 const rows=compact?all(chat,'[data-message-server-id]').filter(n=>!n.classList.contains('messageMessageBoxisFullRowCenterMessage')):all(chat,'[data-message-id],[data-msg-id],[data-e2e="message-item"]')
 // The compact inbox renders newest first in the DOM, but visually at the bottom.
 if(compact)rows.sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)
 const last=rows.at(-1)
 function parse(last){
   const id=last?.getAttribute('data-message-server-id')||last?.getAttribute('data-message-id')||last?.getAttribute('data-msg-id')||''
   const mine=compact&&last?.querySelector('.MessageBoxContentisFromMe')
   const incoming=compact?(!mine&&last?.querySelector('.MessageBoxContentcolumnBox')):last?.matches('[data-direction="incoming"],[data-is-self="false"],[data-from-self="false"],[data-e2e="message-receive"]')||
     (last&&all(last,'a[href*="/user/"]').some(a=>a.href.split(/[?#]/)[0]===url&&a.querySelector('img')&&a.closest('[data-e2e*="avatar"],[class*="avatar"]')))
   const body=incoming&&last.querySelector(compact?'[data-e2e=msg-item-content] .TextMessageTextpureText':'[data-e2e="message-text"],[data-e2e="text-message"],[class*="message-text"],[class*="messageText"]')
   const latest=body&&id?body.innerText.trim().slice(0,800):''
   return {id,mine,incoming,latest}
 }
 const {id,mine,incoming,latest}=parse(last)
 if(op==='avatar'){
   const pics=all(chat,'[class*="StackChatHeaderuser"] img')
   const avatar=pics.length===1&&pics[0].currentSrc?.split('?')[0].split('/').pop().split('~')[0]
   if(!compact||!avatar)return
   return {avatar}
 }
 if(op==='receipt'){
   const line=text?.split(' https://www.douyin.com/')[0]?.trim()
   const observed=!!line&&rows.slice(-12).some(row=>{
     const item=parse(row)
     const outgoing=item.mine||row.matches('[data-is-self="true"],[data-direction="outgoing"]')
     return item.id&&item.id!==expected&&outgoing&&row.innerText?.includes(line)
   })
   return {observed}
 }
 if(op==='watch'){
   globalThis.soulmateCancelWatch?.()
   return new Promise(resolve=>{
     const finish=changed=>{
       observer.disconnect()
       clearTimeout(timeout)
       delete globalThis.soulmateCancelWatch
       resolve({changed})
     }
     const observer=new MutationObserver(records=>{
       const selector='[data-message-server-id],[data-message-id],[data-msg-id],[data-e2e="message-item"]'
       if(!box.isConnected||records.some(r=>r.type==='attributes'||Array.from(r.addedNodes).some(n=>n.nodeType===1&&(n.matches(selector)||n.querySelector(selector)))))finish(true)
     })
     const timeout=setTimeout(()=>finish(false),20000)
     globalThis.soulmateCancelWatch=()=>finish(false)
     observer.observe(chat,{childList:true,subtree:true,attributes:true,attributeFilter:['data-message-server-id','data-message-id','data-msg-id']})
     if(id!==expected)finish(true)
   })
 }
 // Empty Douyin ACE lines contain a zero-width character.
 const content=()=>(box.value??box.innerText??'').replace(/[\u200b\ufeff]/g,'').trim()
 const composing=()=>!!content()||!!box.querySelector('img,video,[contenteditable=false]')
 if(op==='read'){
   const nonText=!!(incoming&&!latest&&id&&last.querySelector('[data-e2e="msg-item-content"] img,[data-e2e="msg-item-content"] video,[data-e2e="msg-item-content"] [class*="MessageItemShare"]'))
   const batch=[]
   if(expected!==undefined&&expected!==id&&latest){
     const recent=rows.slice(-11)
     const anchor=expected?recent.findIndex(n=>['data-message-server-id','data-message-id','data-msg-id'].some(k=>n.getAttribute(k)===expected)):-1
     if(anchor>=0||(!expected&&rows.length<=10)){
       for(const row of recent.slice(anchor+1)){
         const item=parse(row)
         if(!item.latest||!item.id)batch.length=0
         else batch.push({id:item.id,text:item.latest})
       }
     }
   }
   return {id,incoming:latest,batch,nonText,card:!!(mine&&last.querySelector('[class*="MessageItemShareAweme"]')),composing:composing(),
     unsupported:!!last&&(!id||(!latest&&!nonText&&!mine&&!last.matches('[data-is-self="true"],[data-direction="outgoing"]')))}
 }
 if(!['deliver','commit'].includes(op)||!text||expected!==id||(!id&&last))return
 if(op==='deliver'){
   if(composing())return
   box.focus()
   if(document.activeElement!==box||!document.execCommand('insertText',false,text))return
   return {inserted:true}
 }
 const buttons=compact?all(chat,'[data-e2e="msg-input"] .e2e-send-msg-btn'):all(chat,'button,[role=button],[data-e2e="send-button"]').filter(b=>b.innerText.trim()==='发送')
 if(buttons.length!==1)return
 // Recheck after the site's composer has processed the input event.
 if(!chat.isConnected||!box.isConnected||content()!==text||
   !buttons[0].isConnected||buttons[0].disabled||!chat.contains(buttons[0]))return
 const button=buttons[0]
 if(typeof button.click==='function')button.click()
 else button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}))
 return {submitted:true}
}
async function conversation(win,action,params){
 const wc=win.webContents
 if(!wc.getURL().startsWith('https://www.douyin.com/'))throw Error()
 const {target,text,expected}=params
 const result=await wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+inspectChat.toString()+')(...'+JSON.stringify([action,target,text,expected])+')'}])
 if(!result)throw Error('unverified chat')
 if(action==='deliver'&&result.inserted){
   await new Promise(resolve=>setTimeout(resolve,250))
   const submitted=await conversation(win,'commit',params)
   if(submitted.submitted){
     for(let i=0;i<7;i++){
       await new Promise(resolve=>setTimeout(resolve,500))
       const receipt=await conversation(win,'receipt',params).catch(()=>null)
       if(receipt?.observed)return {...submitted,observed:true}
     }
   }
   return submitted
 }
 return result
}
module.exports={conversation,inspectChat}
async function openPeer(win,target,strategy="default"){
 const wc=win.webContents
 const result=await wc.executeJavaScriptInIsolatedWorld(1002,[{code:'('+openInbox.toString()+')('+JSON.stringify(target?{...target,strategy}:null)+')'}])
 if(!target||!result?.selected)return result
 if(wc.getURL().split(/[?#]/)[0]!==target.url||!win.isFocused())return {issue:'窗口已切换，请重试'}
 const {x,y}=result
 for(const type of ['mouseMove','mouseDown','mouseUp'])wc.sendInputEvent({type,x,y,button:'left',clickCount:1})
 for(let i=0;i<18;i++){
   const check=await conversation(win,'identify',{target}).catch(()=>null)
   if(check?.target.url===target.url&&check.target.name===target.name)return {verified:true}
   await new Promise(resolve=>setTimeout(resolve,350))
 }
 return {issue:'聊天标题或头像与主私信人不一致，已暂停'}
}
// Locate only the conversation title and avatar. Never use the message preview.
async function openInbox(person){
 const all=(r,q)=>Array.from(r.querySelectorAll(q)).filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden')
 const key=img=>img?.currentSrc?.split('?')[0].split('/').pop().split('~')[0]
 let clicked=false,seen=false,matched=false,searched=false
 for(let i=0;i<28;i++){
   if(location.origin!=='https://www.douyin.com'||(person&&location.origin+location.pathname!==person.url))return {issue:'页面已切换'}
   const dialogs=all(document,'[data-e2e="im-dialog"],[role=dialog]:has([data-e2e="conversation-item"]),[role=dialog]:has([data-e2e="conversation-title"])')
   if(dialogs.length>1)return {issue:'检测到多个消息面板，请关闭多余面板'}
   if(!dialogs.length&&!clicked){
     const entries=person?.strategy==='header'
       ?all(document,'header span,nav span,[role=navigation] span,button,[role=button],span').filter(n=>/^(消息|私信)$/.test(n.innerText.trim())&&n.getBoundingClientRect().top<110&&!n.children.length)
       :all(document,'[data-e2e="im-entry"],[data-e2e="message-icon"],[data-e2e="top-message"]')
     if(entries.length===1){const button=all(entries[0],'span,div').reverse().find(n=>n.innerText.trim()==='消息')||entries[0]
       button.click();clicked=true}
   }else if(dialogs.length){
     seen=true
     if(!person&&all(dialogs[0],'[data-e2e="conversation-item"],input,[data-e2e="msg-input"]').length)return {opened:true}
     if(!person){await new Promise(resolve=>setTimeout(resolve,350));continue}
     const list=all(dialogs[0],'[data-e2e="conversation-item"],[role=listitem]:has([data-e2e="conversation-title"])')
     const rows=list.filter(row=>{
       if(!all(row,'.conversationConversationItemtitle,[data-e2e="conversation-title"]').some(n=>n.innerText.trim()===person.name))return false
       const ids=all(row,'a[href*="/user/"]').filter(a=>a.href).map(a=>a.href.split(/[?#]/)[0].replace(/\/$/,''))
       const uid=row.getAttribute?.('data-sec-uid')
       return (!uid||person.url.endsWith('/'+uid))&&ids.every(url=>url===person.url)
     })
     if(!rows.length&&person.strategy==='search'&&!searched&&i>2){
       const fields=all(dialogs[0],'input[placeholder*="搜索"]')
       if(fields.length===1&&!fields[0].value){
         const field=fields[0]
         searched=true
         field.focus()
         if(document.activeElement===field)document.execCommand('insertText',false,person.name)
       }
     }
     if(rows.length>1)return {issue:'消息列表存在同名会话，无法唯一核对'}
     if(rows.length===1){
       matched=true
       const profile=all(document,'[data-e2e="user-detail"] [data-e2e="live-avatar"] img').filter(n=>!n.closest('[data-e2e="im-dialog"]'))
       const avatar=all(rows[0],'img').filter(n=>key(n)&&key(n)===key(profile[0]))
       if(profile.length===1&&avatar.length===1){
         const title=rows[0].querySelector('.conversationConversationItemtitle,[data-e2e="conversation-title"]')
         const r=title.getBoundingClientRect()
         const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
         if(!title.contains(document.elementFromPoint(x,y))){
           rows[0].scrollIntoView({block:'center'})
         }else return {selected:true,x,y}
       }
     }
   }
   await new Promise(resolve=>setTimeout(resolve,350))
 }
 return {choices:matched?[]:seen?['search','stop']:['header','stop'],issue:!seen?'未打开顶部消息面板，请确认已登录':matched?'会话头像与主私信人不匹配':'消息列表未找到指定联系人，请检查会话和昵称'}
}
module.exports.openPeer=openPeer
module.exports.openInbox=openInbox
