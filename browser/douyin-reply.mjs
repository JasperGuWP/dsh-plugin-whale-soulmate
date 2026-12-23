const React=require('react'),h=React.createElement
const {api}=require('./util.mjs')

function ReplyBox({sessionId}){
 const [target,set]=React.useState(null),[draft,edit]=React.useState(null)
 const [busy,lock]=React.useState(false),[notice,note]=React.useState('')
 const sending=React.useRef(false)
 React.useEffect(()=>{
   let alive=true,timer
   async function update(){
     const r=await api('douyin/reply')
     if(!alive)return
     set(r.ok&&r.target?.sessionId===sessionId?r.target:null)
     timer=setTimeout(update,3000)
   }
   void update()
   return ()=>{alive=false;clearTimeout(timer)}
 },[sessionId])
 const stale=draft&&draft.revision!==target?.revision
 const disabled=busy||!draft?.text.trim()||!target||target.reason||stale
 async function send(){
   if(disabled||sending.current)return
   sending.current=true;lock(true);note('')
   try{
     const r=await api('douyin',{action:'workspaceReply',sessionId,confirm:true,...draft})
     if(r.ok&&r.submitted){edit(null);set(null);note(r.hint)}
     else note(r.error||'请核对抖音中的发送记录，未自动重发')
   }finally{sending.current=false;lock(false)}
 }
 const icon=path=>h('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:path}))
 const recipient=target?'发给 '+target.name:'只读会话'
 const hint=target?.reason||(stale?'有新消息，请核对后重新编辑回复':notice)
 return h('div',{className:'sm-dy-composer'},
   h('div',{className:'sm-dy-input-card'},
     h('textarea',{'aria-label':'回复抖音私信',placeholder:target?'输入私信，直接发送给对方':'请连接对应的主私信人',rows:1,maxLength:600,value:draft?.text||'',
       disabled:busy||!target,onChange:e=>{
         const text=e.target.value
         edit(text?{text,requestId:crypto.randomUUID(),revision:target.revision}:null);note('')
       },onKeyDown:e=>{
         e.stopPropagation()
         if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing){e.preventDefault();void send()}
       }}),
     h('div',{className:'sm-dy-input-row'},
       h('span',{className:'sm-dy-contact-icon'},icon('M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 20c0-6 16-6 16 0')),
       h('span',{className:'sm-dy-recipient',title:recipient},recipient),
       draft?.text.length>=500&&h('span',null,draft.text.length+'/600'),
       h('span',{className:'sm-dy-channel'},'抖音私信'),
       h('button',{type:'button',onClick:send,disabled:!!disabled,'aria-label':'发送到抖音','aria-busy':busy,
         title:busy?'发送中…':target?'发送到抖音 · '+target.name+' (Ctrl + Enter)':'当前会话只读',
         onMouseDown:e=>e.preventDefault()},busy?'…':icon('M12 20V4m-7 7 7-7 7 7')))),
   h('div',{className:'sm-dy-input-dock',role:'status'},hint||(target?'Enter 换行　Ctrl + Enter 发送':'请在抖音面板连接对应的主私信人')))
}
function Composer({sessionId}){
 return h(ReplyBox,{key:sessionId,sessionId})
}
// Register only for session IDs in the dedicated workspace. Never relay host prompts.
function installReply(slots){
 if(typeof setTimeout!=='function'||typeof window==='undefined'||window.__smPetWindow)return ()=>{}
 let closed=false,dispose,timer,last=''
 async function refresh(){
   const r=await api('douyin/reply')
   if(closed)return
   if(r.ok&&Array.isArray(r.ids)){
     const ids=new Set(r.ids),key=JSON.stringify([[...ids].sort(),r.breaks,r.videos])
     if(key!==last){
       dispose?.();dispose=null
       if(ids.size){
       const composer=slots.register({name:'conversation.composer',priority:-20,
         select:({sessionId,pendingInteraction,session})=>!pendingInteraction&&!session?.subagent&&ids.has(sessionId)?sessionId:null,
         inject:sessionId=>({sessionId})},Composer)
       const dates=slots.inject('conversation.chat.turnTail',()=>slots.register({
         name:'conversation.chat.turnTail',id:'soulmate-douyin-date',order:85,
         select:id=>id,inject:sessionId=>({sessionId})
       },({sessionId,turn})=>{
         const date=r.breaks?.[sessionId]?.[turn?.start?.seq]
         const video=r.videos?.[sessionId]?.[turn?.start?.seq]
         const link=/^\d{5,24}$/.test(video)?h('a',{href:'https://www.douyin.com/video/'+video,target:'_blank',rel:'noopener noreferrer',style:{color:'#5271e7',fontSize:13}},'▶ 打开抖音视频'):null
         if(!date)return link
         const now=Date.now()+28800000
         const label=ms=>new Date(ms).toISOString().slice(0,10)
         const tag=date===label(now)?'今天 · ':date===label(now-86400000)?'昨天 · ':''
         return h(React.Fragment,null,link,h('div',{style:{textAlign:'center',color:'#6383d7',fontSize:12,margin:'14px auto'}},'────  '+tag+date+'  ────'))
       }))
       dispose=()=>{composer?.();dates?.()}
       }
       last=key
     }
   }
   timer=setTimeout(refresh,10000)
 }
 void refresh()
 return ()=>{closed=true;clearTimeout(timer);dispose?.()}
}
module.exports={installReply,Composer}
