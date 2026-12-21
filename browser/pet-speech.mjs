const {api}=require('./util.mjs')
const {conversation}=require('./speech-session.mjs')
const {screenWatch}=require('./screen-watch.mjs')
function petSpeech({stage,getPet,act,say}){
 const bridge=window.__smPetWindow&&window.smPetWindow
 const mouth=document.createElement('i')
 mouth.style.cssText='pointer-events:none;position:absolute;z-index:5;left:49.65%;transform:translate(-50%,-50%);border-radius:45% 45% 56% 56%;background:linear-gradient(#602c47 50%,#ee91a5 75%);display:none'
 stage.appendChild(mouth)
 let opts={},status='',registered,heartbeat=0,stale=false,timer,pulse,seen,muted=false
 const reply=text=>say({text,at:new Date().toISOString()})
 function note(s){
   status=s
   if(s&&!c.active()&&!w.active()&&!stale)reply(s)
 }
 const c=conversation({options:()=>opts,note,heard:()=>{},reply,changed:mode=>{if(!mode)bridge?.voiceEnded?.()}})
 const w=screenWatch({note,state:s=>{status=s},preview:()=>{},answer:reply})
 function halt(){if(w.active())w.stop('已停止共享');if(c.active())c.stop('已结束对话')}
 const off=bridge?.onTalk?.(()=>{
   if(c.active()){c.stop('连续对话已结束');return}
   if(!opts.hotkey||w.active()){bridge.voiceEnded();return}
   c.start(true)
 })
 const offHalt=bridge?.onHalt?.(halt)
 function observe(){
   if(w.active()){w.stop('已停止共享');return}
   if(c.active()){reply('请先结束连续对话');return}
   if(!opts.model){reply('请先在陪伴中心选择独立视觉模型');return}
   if(window.confirm('授权看屏？首帧和每分钟变化的画面将发给 '+opts.provider+' / '+opts.model+'，DSH 可能在本机保留图片附件，画面可能含隐私并产生费用。十分钟后停止。'))void w.start(opts,60)
 }
 async function poll(){
   if(stale)return
   const data=await api('life/playback')
   if(stale)return
   pulse=data.playback
   if(pulse&&pulse.id!==seen){
     seen=pulse.id
     const p=getPet()
     if(p&&!p.m.dragging&&!muted){p.m.lastAct=performance.now();act('idle')}
   }
   timer=setTimeout(poll,380)
 }
 if(bridge)void poll()
 function sync(life){
   if(w.active()&&(opts.model!==life.options?.media?.model||opts.provider!==life.options?.media?.provider))w.stop('模型改变，已停止共享')
   opts=require('./kokoro.mjs').effective(life.options?.media||{},getPet()?.cfg?.skin)
   muted=life.tasks?.[0]?.key==='wait'
   if(!bridge?.voiceKey)return
   if(c.active()&&!opts.hotkey)c.stop('快捷键已关闭')
   if(registered!==!!opts.hotkey||Date.now()-heartbeat>7000){
     heartbeat=Date.now();registered=!!opts.hotkey
     bridge.voiceKey(registered).then(shortcut=>api('life/playback',{shortcut})).catch(()=>{})
   }
 }
 function frame(p){
   const k=pulse&&Math.floor((Date.now()-pulse.at)/60)
   const on=!!(pulse&&k>=0&&k<pulse.frames.length&&p?.m?.state==='idle'&&!p.m.dragging)
   const value=on?pulse.frames[k]:0
   if(value>5){
     const size=stage.offsetHeight
     Object.assign(mouth.style,{display:'block',top:(opts.mouth||50)+'%',width:Math.max(3,size*.022)+'px',height:Math.max(1,size*(.004+value*.00017))+'px'})
   }else mouth.style.display='none'
   return on
 }
 return {frame,sync,observe,halt,active:()=>!!(c.active()||w.active()),watching:()=>w.active(),
   label:()=>w.active()?'◉ '+status+' · 点击停止':c.active()?'● '+status+' · 点击结束':'',
   destroy(){stale=true;clearTimeout(timer);off?.();offHalt?.();w.stop();c.dispose();mouth.remove();if(registered)void bridge.voiceKey(false)}}
}
module.exports={petSpeech}