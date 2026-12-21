const React=require('react'),h=React.createElement
const {api}=require('./util.mjs')
function VoicePacks({options,engines,save,load,disabled}){
 const [job,set]=React.useState(null)
 const studio=options.tier==='studio'
 const running=job?.phase==='running'
 React.useEffect(()=>{
   let active=true,timer
   async function poll(){
     const r=await api('life/packs')
     if(!active||!r.job)return
     set(r.job)
     if(r.job.phase==='running')timer=setTimeout(poll,1500)
     if(r.job.phase==='done'&&running)void load()
   }
   poll()
   return()=>{active=false;clearTimeout(timer)}
 },[running])
 async function install(tier){
   const desc=tier==='kokoro'?'下载 Kokoro 中文音色包，约 147 MB。':tier==='light'?'轻量包包括 Kokoro、晓雅、朝闻与 Whisper Base，模型压缩包约 475 MB。':'高品质版需 NVIDIA 显卡和 CUDA 驱动。模型约 4.52 GB，推理环境另需数 GB，建议预留 18 GB。'
   if(!window.confirm(desc+'将从官方软件源和模型仓库下载到本机独立目录，继续安装吗？'))return
   set({phase:'starting',label:'准备安装…'})
   const r=await api('life/packs',{tier,confirm:true})
   set(r.job||{phase:'error',label:'无法启动安装，请稍后重试'})
 }
 const blocked=disabled||running||job?.phase==='starting'
 const light=engines.xiao_ya&&engines.chaowen&&engines.whisper
 function tier(id,title,desc,ready,selected){
   return h('article',{style:{border:'1px solid '+(selected?'#668bff':'#8294c330'),padding:14}},
     h('strong',null,title),selected&&h('small',null,'  · 使用中'),
     h('p',{style:{minHeight:44,margin:'6px 0 12px'}},desc),
     h('footer',null,
       !selected&&(ready||id==='light')&&h('button',{type:'button',disabled:blocked,onClick:()=>save({tier:id})},'切换到'+title),
       !ready&&engines.supported&&h('button',{type:'button',disabled:blocked,onClick:()=>install(id)},id==='light'?'下载本地音色包':'按需下载高品质版'),
       !ready&&!engines.supported&&h('small',null,'一键安装支持 Windows x64')))
 }
 return h('section',null,h('strong',null,'语音版本'),
   h('div',{className:'lc-grid'},
     tier('light','轻量版',engines.kokoro?'本机 CPU · Kokoro 24 kHz 已就绪。':light?'本机 CPU · 晓雅、朝闻与 Whisper 已就绪。':'系统语音即可使用，可另装 CPU 本地音色与识别模型。',light,!studio),
     tier('studio','高品质版',engines.studio?'Qwen3-TTS · 可选择角色表演风格。':'Qwen3-TTS · 8 种风格，建议 NVIDIA 显存 8 GB 以上。模型约 4.52 GB。',engines.studio,studio)),
   light&&!engines.kokoro&&engines.supported&&h('button',{type:'button',disabled:blocked,onClick:()=>install('kokoro')},'添加 Kokoro 精选音色 · 147 MB'),
   job?.label&&h('small',{role:'status'},job.label+(job.mb?' · 当前文件 '+job.mb+' MB':'')),
   h('small',null,'两档均在本机合成。高品质版首次加载较慢，显存不足时回退轻量版。'))
}
module.exports={VoicePacks}