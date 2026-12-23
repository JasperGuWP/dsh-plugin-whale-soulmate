const {api}=require('./util.mjs')
function installLifeBridge(){
 let cursor=Date.now(),last=0,disposed=false,timer
 const input=e=>{
   if(Date.now()-last<4000||e.target?.type==='password')return
   last=Date.now();void api('life',{action:'typing'})
 }
 async function poll(){
   const n=(await api('life')).navigate
   if(disposed)return
   if(n?.at>cursor){
     cursor=n.at
     require('./notify.mjs').openToastTarget({sessionId:n.id,openTab:n.tab})
   }
   timer=setTimeout(poll,1600)
 }
 document.addEventListener('input',input,true)
 void poll()
 return ()=>{disposed=true;clearTimeout(timer);document.removeEventListener('input',input,true)}
}
const touches={head:['heart','摸摸头，充好电啦！'],face:['happy','脸颊有点痒～'],hand:['wave','来，击个掌！'],body:['pout','衣角都被你捏皱啦。'],combo:['game','三连击！接住这颗星星 ✦']}
const touchLines={
 rest:['唔…再眯一会儿。','轻点，困着呢。','手借我靠一下。','让我窝会儿。','慢一点嘛。'],
 soft:['嗯，别松手。','脸有点热。','碰一下就好。','挪过来一点。','好啦，我在呢。'],
 play:['才没等你摸。','啧，偷袭啊。','这掌算我赢。','又捏我衣角。','手速挺快啊。'],
 warm:['再摸一下嘛。','好啦，要脸红了。','牵住啦。','挨着你坐会儿。','接住你啦。'],
 curious:['咦，发现什么了？','在看我的脸？','你也想试试？','这里有机关吗？','下一招呢？']
}
function createPetLife({hit,stage,widget,getPet,video,screens,act,reduced,say}){
 const speech=require('./pet-speech.mjs').petSpeech({stage,getPet,act,say})
 const box=document.createElement('div'),chip=document.createElement('button'),menu=document.createElement('div')
 box.style.cssText='position:fixed;z-index:2147483646;pointer-events:auto;font:12px/1.5 system-ui;color:#254775'
 const surface='border:1px solid #cedeff;border-radius:15px;background:#f8fbfffa;color:#254775;box-shadow:0 4px 14px #2b579524;'
 chip.style.cssText=surface+'padding:5px 10px;cursor:pointer;white-space:nowrap'
 menu.style.cssText=surface+'padding:7px;width:192px;max-height:65vh;overflow:auto'
 box.appendChild(chip);box.appendChild(menu)
 document.body.appendChild(box)
 box.style.display=menu.style.display='none'
 const layer=document.createElement('canvas')
 layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;mask-image:linear-gradient(#000 35%,transparent 55%);display:none'
 stage.appendChild(layer)
 let life={},options={},open=false,until=0,smile='',prev='',seenImage=0,clicks=0,last=0,next=0,focus=null,expire,frameAt=0
 function sticker(text,ms=4500){smile=text;until=Date.now()+ms}
 function gesture(e,kind){
   const r=hit.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
   const now=Date.now()
   clicks=(now-last<900?clicks:0)+(kind==='nuzzle'?2:1);last=now
   const key=clicks>=3?'combo':y<.24?'head':y<.48?'face':y<.76&&(x<.31||x>.69)?'hand':'body'
   if(key==='combo')clicks=0
   const [action,base]=touches[key]
   const profile=life.style||{}
   const line=touchLines[profile.tone]?.[Object.keys(touches).indexOf(key)]
   const text=profile.familiar&&key==='combo'&&profile.tone!=='rest'?'又是咱们的三连击。':line||base
   sticker(profile.tone==='rest'?'💤 犯困':({head:'💗 开心',face:'😊 害羞',hand:'🖐 击掌',body:'🙃 哼哼',combo:'🌟 连击'})[key])
   void api('life',{action:'touch',zone:key})
   return {action:options.actions?.[key]||(profile.tone==='rest'?'sit':action),text}
 }
 function close(){clearTimeout(expire);open=false;menu.style.display='none';box.style.display='none'}
 async function jump(tab,row){
   close()
   await api('life',{action:'jump',...(row?.source==='DSH'?{id:row.id}:{tab})})
   await api('notify/focus',{})
 }
 function button(label,fn){
   const b=document.createElement('button')
   b.textContent=label;b.style.cssText='border:0;border-radius:8px;display:block;text-align:left;width:100%;padding:6px 9px;color:inherit;cursor:pointer;font:inherit;background:transparent'
   b.onmouseenter=()=>b.style.background='#deebff';b.onmouseleave=()=>b.style.background='transparent'
   b.onclick=()=>{close();fn()};menu.appendChild(b);return b
 }
 function perch(edge){
   const r=widget.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2
   const s=screens?.find(s=>cx>=s.x&&cx<s.x+s.w&&cy>=s.y&&cy<s.y+s.h)||{x:0,y:0,w:window.innerWidth,h:window.innerHeight}
   act('sit')
   Object.assign(widget.style,{left:(edge?s.x+(cx<s.x+s.w/2?0:s.w-r.width):Math.max(s.x,Math.min(s.x+s.w-r.width,r.left)))+'px',top:(edge?r.top:(s.bottom??s.y+s.h)-r.height)+'px',right:'auto',bottom:'auto'})
 }
 function context(e){
   e.preventDefault();e.stopPropagation();close();open=true
   menu.textContent='';chip.style.display='none';box.style.display=menu.style.display='block'
   const b=button('余额与今日费用…',()=>jump('usage'))
   const money=v=>Number.isFinite(v)?'¥'+Number(v.toFixed(4)):'—'
   api('usage/billing').then(d=>{b.textContent='余额 '+money(d.balance)+' · 今日 '+money(d.today?.totals?.CNY??(d.today?.calls===0?0:null))})
   button('进行中 '+(life.tasks?.length||0)+'  ·  陪伴中心',()=>jump('life'))
   for(const r of [...life.tasks||[],...life.recent||[]].slice(0,4))button(r.source+' '+r.id.slice(-5)+' · '+r.label,()=>jump('life',r))
   button('记忆与备份',()=>jump('companion'));button('更换皮肤',()=>jump('identity'))
   button('坐到任务栏',()=>perch(false));button('靠到窗口边',()=>perch(true))
   button(options.quiet?'结束专注':'会议 / 专注模式',()=>api('life',{action:'save',patch:{quiet:!options.quiet}}))
   if(window.smPetWindow)button(speech.watching()?'停止共享':'授权看屏陪伴',speech.observe)
   if(speech.active())button('结束语音和看屏',speech.halt)
   button('收起',close)
   box.style.left=Math.max(0,Math.min(window.innerWidth-box.offsetWidth,e.clientX-12))+'px'
   box.style.top=Math.max(0,Math.min(window.innerHeight-box.offsetHeight,e.clientY-12))+'px'
   expire=setTimeout(close,18000)
 }
 hit.addEventListener('contextmenu',context)
 chip.onclick=()=>speech.active()?speech.halt():life.douyinAt&&!focus?jump('douyin'):jump('life',focus)
 function sync(data){
   life=data.life||{};options=life.options||{};speech.sync(life)
   const v=life.visual,p=getPet()
   if(v?.at>seenImage&&p&&!life.quiet&&!life.tasks?.length&&!p.m.dragging&&!speech.active()){
     seenImage=v.at
     if(!reduced()&&!p.cfg.lowPower)act(v.action)
     if(options.stickers!==false)sticker(v.label)
   }
   const t=data.petSay?.text
   if(t&&t!==prev){
     prev=t
     if(/休息|晚安|睡/.test(t))sticker('🌙 晚安')
     else if(/辛苦|加油|别怕/.test(t))sticker('🫶 陪着你')
     else if(/开心|成功|太好/.test(t))sticker('🎉 好耶')
   }
 }
 function frame(time,point){
   if(time-frameAt<60)return
   frameAt=time
   const p=getPet()
   layer.style.display='none'
   if(!p){box.style.display='none';return}
   const r=hit.getBoundingClientRect()
   if(!r.width){box.style.display='none';return}
   const still=!speech.frame(p)&&['idle','sit'].includes(p.m.state)&&!p.m.dragging&&!reduced()&&!p.cfg.lowPower
   if(still&&point&&options.follow!==false){
     const dx=Math.tanh((point.x-r.left-r.width/2)/180),dy=Math.tanh((point.y-r.top-r.height/3)/180)
     const src=video()
     if(src&&(src.videoWidth||src.naturalWidth)&&Math.hypot(dx,dy)>.1){
       const w=320,h=180
       if(layer.width!==w){layer.width=w;layer.height=h}
       const ctx=layer.getContext('2d')
       ctx.clearRect(0,0,w,h)
       ctx.drawImage(src,dx*3,dy*2,w,h)
       ctx.save();ctx.beginPath();ctx.rect(112,65,96,20);ctx.clip()
       ctx.drawImage(src,dx*4.2,dy*2.6,w,h);ctx.restore()
       layer.style.display='block'
       layer.style.transform=src.classList.contains('is-mirror')?'scaleX(-1)':src.style.transform||''
     }
   }
   if(open)return
   const pace=life.style?.pace??1
   if(!next&&pace)next=time+165000/pace
   if(still&&pace&&time>next&&options.roam&&!life.quiet&&!life.tasks?.length&&time-p.m.lastAct>60000){
     next=time+240000/pace;perch(Math.random()<.5)
   }
   const task=life.tasks?.[0],notice=life.notice,wait=task?.key==='wait'
   focus=options.tasks&&(wait?task:Date.now()-notice?.at<12000?notice:task)
   const mood=life.mood?'✧ '+life.mood:''
   const msg=speech.label()||(!focus&&life.douyinAt?'抖音 · 想和你分享一条 ↗':'')||(focus?(life.tasks.length?'● '+life.tasks.length+' · ':'')+focus.label:options.stickers&&(Date.now()<until?smile:life.anniversaries?.length?'🎂 '+life.anniversaries[0].title:mood))
   if(!msg||life.quiet&&!wait&&!speech.active()||p.m.dragging){box.style.display='none';return}
   if(chip.textContent!==msg)chip.textContent=msg
   chip.style.display=box.style.display='block'
   box.style.left=Math.max(0,Math.min(window.innerWidth-box.offsetWidth,r.left+(r.width-box.offsetWidth)/2))+'px'
   box.style.top=(r.top>55?r.top-46:r.bottom+2)+'px'
 }
 function rect(){return box.style.display==='none'?null:box.getBoundingClientRect()}
 function contains(pt){const r=rect();return !!(r&&pt&&pt.x>=r.left&&pt.x<=r.right&&pt.y>=r.top&&pt.y<=r.bottom)}
 return {sync,gesture,frame,rect,contains,destroy(){speech.destroy();close();hit.removeEventListener('contextmenu',context);box.remove();layer.remove()}}
}
module.exports={createPetLife,installLifeBridge}