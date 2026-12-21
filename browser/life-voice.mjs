const React=require('react'),h=React.createElement,use=React.useState
const {api}=require('./util.mjs')
const {Vision}=require('./vision.mjs')
const {VoicePacks}=require('./voice-packs.mjs')
const {conversation}=require('./speech-session.mjs')
const {screenWatch,jpeg}=require('./screen-watch.mjs')
const {choices,effective,Kokoro}=require('./kokoro.mjs')
function Voice({reload,skin}){
 const [text,edit]=use(''),[image,preview]=use(''),[reply,answer]=use(''),[status,note]=use(''),[read,speak]=use(false)
 const [mode,changed]=use(''),[watch,state]=use(''),[interval,period]=use(60)
 const [info,update]=use(null),[busy,lock]=use(false)
 const session=React.useRef(),screen=React.useRef(),cfg=React.useRef({}),alive=React.useRef(false),sending=React.useRef(false)
 const o=effective(info?.options||{},skin),eng=info?.engines||{}
 const [testing,setTesting]=use(false)
 const disabled=testing||busy||!!mode||!!watch
 async function load(){
   const r=await api('life/media')
   if(!alive.current)return
   if(!r.ok){note('无法读取本地引擎和模型');return}
   cfg.current=effective(r.options,skin);update(r)
 }
 async function save(patch){
   if(sending.current)return
   lock(true);sending.current=true
   const next={...info.options,...patch}
   if(!patch.bindings&&o.bindings?.[skin]&&['voice','mix','second','pitch'].some(k=>k in patch)){
     const tuning={...o,...patch}
     next.bindings={...o.bindings,[skin]:tuning.voice.startsWith('k')?{voice:tuning.voice,second:tuning.second,mix:tuning.mix,pitch:tuning.pitch}:null}
   }
   const r=await api('life/media',next)
   sending.current=false;lock(false)
   if(!r.ok){note('保存失败，请刷新模型列表');return}
   cfg.current=effective(r.options,skin)
   update(old=>({...old,options:r.options}));note('已保存');reload()
 }
 React.useEffect(()=>{if(info)cfg.current=effective(info.options,skin)},[skin,info])
 React.useEffect(()=>{
   alive.current=true;void load()
   const c=session.current=conversation({options:()=>cfg.current,note,changed,heard:edit,reply:answer})
   const w=screen.current=screenWatch({note,state,preview,answer:t=>{answer(t);note('已收到看屏建议')}})
   function down(e){
     if(!e.altKey||e.code!=='KeyV'||e.ctrlKey||e.repeat||sending.current||w.active())return
     e.preventDefault();c.start(false)
   }
   function up(e){if(['KeyV','AltLeft','AltRight'].includes(e.code))c.release()}
   function blur(){if(c.active()==='hold')c.stop()}
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur)
   return()=>{alive.current=false;c.dispose();w.stop()
     window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)}
 },[])
 async function upload(e){
   const file=e.target.files?.[0];if(!file)return
   e.target.value=''
   try{
     if(file.size>15000000)throw Error()
     const bitmap=await createImageBitmap(file)
     try{preview(jpeg(bitmap,bitmap.width,bitmap.height));note('请检查图片后再发送')}finally{bitmap.close()}
   }catch{note('请使用更小的截图')}
 }
 async function ask(){
   if(!text.trim()||disabled||sending.current)return
   session.current.speaker.unlock()
   sending.current=true;lock(true);note('等待模型回答…')
   const r=await api('life/ask',{confirm:true,text,image:image.split(',')[1]})
   sending.current=false;lock(false)
   if(!alive.current)return
   if(!r.ok){note(r.error);return}
   answer(r.text);note('');preview('');edit('');if(read)void session.current.speaker.play(r.text)
 }
 const btn=(t,fn,off=false,on=false)=>h('button',{type:'button',disabled:off,'aria-pressed':on,onClick:fn},t)
 const select=(title,v,list,fn)=>h('label',null,title,h('select',{value:v,disabled:disabled||!info,onChange:e=>fn(e.target.value)},...list.map(([id,name])=>h('option',{key:id,value:id},name))))
 const validModel=info?.models?.some(m=>m.provider===o.provider&&m.model===o.model)
 const voices=[['auto',eng.kokoro?'自动 · Kokoro':eng.xiao_ya?'自动 · 晓雅':eng.chaowen?'自动 · 朝闻':eng.vits?'自动 · 星声':'自动 · 系统语音'],['system','系统默认']]
 if(eng.kokoro)voices.push(...choices(o))
 if(eng.chaowen)voices.push(['chaowen','朝闻 · 神经语音'])
 if(eng.xiao_ya)voices.push(['xiao_ya','晓雅 · 神经语音'])
 if(eng.vits)for(let i=0;i<174;i++)voices.push(['v'+i,'星声 '+String(i+1).padStart(3,'0')])
 function continuous(){
   if(!window.confirm('开始连续对话？每次停顿后会自动将识别文字和最近两轮对话发给 DSH 当前模型，可能产生费用。最长十分钟。'))return
   session.current.start(true)
 }
 function observe(){
   if(!window.confirm('只共享你选中的画面。将立即发送第一帧给 '+o.provider+' / '+o.model+'，此后每 '+interval+' 秒检查变化，最多十分钟。DSH 可能在本机保留图片附件，图片可能含敏感信息并产生费用，是否开始？'))return
   void screen.current.start(o,interval)
 }
 return h(React.Fragment,null,
 h(VoicePacks,{options:o,engines:eng,save,load,disabled:disabled||!info}),
 h('section',null,h('strong',null,'声音与口型'),
 select('语音识别',o.asr,[['auto',eng.whisper?'本机 Whisper · 自动':'Windows · 自动'],['whisper','只用 Whisper'],['windows','Windows 中文']],v=>save({asr:v})),
 o.tier==='studio'?select('角色风格',o.role,info.roles||[],v=>save({role:v})):select('伙伴音色',o.voice,voices,v=>save({voice:v})),
 o.tier==='studio'&&h('small',null,'风格由基础音色与语气指令组合，语速为表演提示，效果随台词变化。'),
 o.tier==='light'&&eng.kokoro&&(o.voice==='auto'||o.voice.startsWith('k'))&&h(Kokoro,{o,skin,save,disabled,select,play:params=>session.current.speaker.play('等一下，你忘了带伞。走吧，我送你回家。',params)}),
 select('朗读速度',o.speed,[.8,.9,1,1.1,1.2,1.35].map(v=>[v,v+' ×']),v=>save({speed:Number(v)})),
 select('口型位置',o.mouth,Array.from({length:41},(_,i)=>[25+i,(25+i)+'%']),v=>save({mouth:Number(v)})),
 h('footer',null,btn('试听音色',()=>session.current.speaker.play(o.tier==='studio'?'等一下。你忘了带伞，外面还在下雨。走吧，我送你回家。':'你好，今天的天气很好，我们一起去公园散步吧。'),disabled),btn('停止朗读',()=>session.current.speaker.stop())),
 h('label',null,'全局连续对话 · Ctrl + Alt + V',h('input',{type:'checkbox',disabled:disabled||!info,checked:!!o.hotkey,onChange:e=>save({hotkey:e.target.checked})})),
 h('small',null,'需开启独立桌宠窗口。按一次开始，再按一次结束。开启快捷键不会立即录音。'),
 o.hotkey&&h('footer',null,({conflict:'快捷键已被占用',ready:'全局快捷键已注册',off:'等待桌宠启用',offline:'未连接桌宠窗口'})[info.shortcut],btn('刷新状态',load,disabled))),
 h('section',null,h('strong',null,'语音对话'),h('small',null,'本页按住 Alt + V 录音，松开后核对文字。连续对话自动发送，停顿约一秒换轮。说「停止对话」可退出。'),
 h('footer',null,h('button',{type:'button',disabled:busy||!!watch||!!mode&&mode!=='hold',style:{touchAction:'none',userSelect:'none'},onPointerDown:e=>{e.currentTarget.setPointerCapture(e.pointerId);session.current.start(false)},onPointerUp:()=>session.current.release(),onPointerCancel:()=>session.current.stop()},'按住说话'),
 mode?btn('结束对话',()=>session.current.stop('麦克风已关闭'),false,true):btn('开始连续对话',continuous,disabled||!info)),
 h('textarea',{rows:3,value:text,disabled,maxLength:1500,placeholder:'输入问题或核对语音文字…',onChange:e=>edit(e.target.value)}),
 h('label',null,'自动朗读手动发送的回复',h('input',{type:'checkbox',checked:read,onChange:e=>speak(e.target.checked)})),
 h('small',{role:'status'},status),
 reply&&h('article',null,reply),reply&&h('footer',null,btn('朗读',()=>session.current.speaker.play(reply),disabled),btn('停止朗读',()=>session.current.speaker.stop()))),
 h('section',null,h('strong',null,'视觉模型与看屏陪伴'),
 h(Vision,{o,info,load,save,disabled,btn,select,testing,setTesting}),
 h('small',null,'请选支持图片的模型。只发送所选画面，图片不自动脱敏。自动看屏会在离开本页、停止共享或十分钟后关闭。'),
 h('footer',null,btn('选择屏幕并截一帧',()=>screen.current.start(null),disabled),h('input',{type:'file',accept:'image/jpeg,image/png,image/webp',onChange:upload,disabled})),
 image&&h('img',{src:image,alt:'待发送画面'}),image&&btn('移除图片',()=>preview(''),disabled),
 btn(image?'确认发送文字和图片':'确认发送文字',ask,disabled||!text.trim()||!!(image&&o.model&&!validModel),true),
 select('变化检查间隔',interval,[[30,'30 秒'],[60,'1 分钟'],[120,'2 分钟']],v=>period(Number(v))),
 watch?h('article',null,watch,' ',btn('停止共享',()=>screen.current.stop('共享已结束'),false,true)):btn('授权看屏陪伴',observe,disabled||!validModel)))
}
module.exports={Voice}