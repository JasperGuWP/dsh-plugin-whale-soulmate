const {api}=require('./util.mjs')
const stopTracks=s=>s?.getTracks().forEach(t=>t.stop())
function energy(data){
 let total=0
 for(const v of data)total+=v*v
 return Math.sqrt(total/data.length)
}
function envelope(samples,rate,speed=1){
 const chunk=Math.round(rate*.06*speed),frames=[]
 for(let i=0;i<samples.length;i+=chunk)frames.push(Math.min(100,Math.round(energy(samples.subarray(i,i+chunk))*610)))
 return frames
}
function player(options,note){
 let ctx,source,serial=0,finish,id
 function unlock(){
   try{
     ctx??=new AudioContext()
     if(ctx.state==='suspended')void ctx.resume()
   }catch{}
 }
 function stop(){
   serial++
   if(source){try{source.stop()}catch{}source=null}
   if(id)void api('life/playback',{id,stop:true})
   id=null
   if(finish){window.speechSynthesis?.cancel();finish();finish=null}
 }
 function onAir(frames){
   id=Date.now()+'-'+Math.random()
   void api('life/playback',{id,frames})
 }
 function system(text){
   if(!window.speechSynthesis)throw Error()
   return new Promise(resolve=>{
     const u=new SpeechSynthesisUtterance(text)
     u.lang='zh-CN';u.rate=options().speed||1
     const session=serial
     u.onstart=()=>{if(session===serial)onAir(Array.from({length:Math.min(3950,text.length*5)},(_,i)=>i%4===0?15:66))}
     finish=resolve;u.onend=u.onerror=resolve
     speechSynthesis.speak(u)
   })
 }
 async function play(text,preview){
   stop();unlock()
   const job=serial
   const cfg=preview||options()
   try{
     if(cfg.voice==='system'&&cfg.tier!=='studio')return await system(text)
     const local=cfg.tier!=='studio'&&(cfg.voice==='auto'||!cfg.voice||cfg.voice.startsWith('k'))
     const parts=text.match(local?/[\s\S]{1,44}(?:[。！？；，,.!?\n]|$)|[\s\S]{1,44}/g:cfg.tier==='studio'?/[\s\S]{1,70}(?:[。！？；，]|$)|[\s\S]{1,70}/g:/[\s\S]{1,200}/g)||[]
     for(const part of parts){
       if(serial!==job)return
       if(cfg.tier==='studio')note('本机高品质合成中，首次加载可能需要一些时间…')
       const r=await api('life/speak',{text:part,voice:cfg.voice,speed:cfg.speed,tier:cfg.tier,role:cfg.role,mix:cfg.mix,second:cfg.second,pitch:cfg.pitch})
       if(serial!==job)return
       if(cfg.tier==='studio')note(r.tier==='studio'?'正在播放高品质语音':'高品质不可用，已回退轻量版')
       if(r.system){await system(part);continue}
       if(!r.ok||!ctx){
         note('神经语音不可用，本次改用系统朗读')
         await system(part);continue
       }
       const pcm=new Int16Array(Uint8Array.from(atob(r.pcm),c=>c.charCodeAt(0)).buffer)
       const buffer=ctx.createBuffer(1,pcm.length,r.rate)
       const data=buffer.getChannelData(0)
       for(let i=0;i<data.length;i++)data[i]=pcm[i]/32768
       source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=r.factor||1;source.connect(ctx.destination)
       if(ctx.state==='suspended')await ctx.resume()
       if(serial!==job)return
       onAir(envelope(data,r.rate,r.factor||1))
       await new Promise(resolve=>{finish=resolve;source.onended=resolve;source.start()})
     }
   }catch{note('无法播放，请检查音频设备')}
   finally{if(job===serial)stop()}
 }
 return {play,stop,unlock,dispose(){stop();ctx?.close()}}
}

// Half duplex. Stop audio capture before recognition, playback or model calls.
function conversation({options,note,heard,reply,changed}){
 const speaker=player(options,note)
 let mode='',epoch=0,recording,history=[],deadline,restart
 function resetMic(){
   const r=recording
   recording=null
   if(!r)return
   clearTimeout(r.timer)
   if(r.proc){r.proc.onaudioprocess=null;r.proc.disconnect()}
   stopTracks(r.stream);r.ctx?.close()
 }
 function stop(message=''){
   mode='';epoch++;clearTimeout(deadline);clearTimeout(restart);resetMic();speaker.stop()
   changed('');note(message)
 }
 async function complete(){
   const r=recording
   if(!r)return
   resetMic()
   const job=epoch,auto=mode==='continuous'
   if(!r.parts.length||auto&&!r.started)return stop(auto?'长时间没有说话，已关闭麦克风':'请按住说话')
   changed(auto?'continuous':'recognizing')
   note('本机识别中…')
   const result=await api('life/speech',{pcm:btoa(r.parts.join('')),confirm:true})
   if(job!==epoch)return
   if(!result.ok||!result.text)return stop(result.error||'没有听清')
   heard(result.text)
   if(!auto)return stop('请核对文字后发送')
   if(/^(退出对话|停止对话|关闭麦克风)[。！.! ]*$/.test(result.text))return stop('连续对话已结束')
   note('正在思考…')
   const response=await api('life/ask',{text:result.text,confirm:true,history})
   if(job!==epoch)return
   if(!response.ok)return stop(response.error||'对话失败')
   history=[...history.slice(-2),'用户：'+result.text,'伙伴：'+response.text]
   reply(response.text);note('正在回答…')
   await speaker.play(response.text)
   if(job===epoch)restart=setTimeout(()=>listen(job),350)
 }
 async function listen(job){
   const r=recording={parts:[],loud:0,silent:0,started:false}
   note('等待麦克风授权…')
   try{
     const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
     if(job!==epoch||recording!==r){stopTracks(stream);return}
     r.stream=stream
     const ctx=r.ctx=new AudioContext({sampleRate:16000})
     if(ctx.sampleRate!==16000)throw Error()
     const input=ctx.createMediaStreamSource(stream),proc=r.proc=ctx.createScriptProcessor(2048,1,1)
     const auto=mode==='continuous'
     note(auto?'正在听 · 停顿后自动发送':'正在听，松开结束 · 最长 16 秒')
     proc.onaudioprocess=e=>{
       if(recording!==r)return
       const a=e.inputBuffer.getChannelData(0)
       const pcm=Int16Array.from(a,v=>Math.round(Math.max(-1,Math.min(1,v))*32767))
       r.parts.push(String.fromCharCode(...new Uint8Array(pcm.buffer)))
       if(auto){
         if(energy(a)>.013){r.loud++;r.silent=0}else{r.silent++;r.loud=0}
         if(!r.started){
           if(r.loud>=2)r.started=true
           else if(r.parts.length>5)r.parts.shift()
           if(r.started){clearTimeout(r.timer);r.timer=setTimeout(complete,15000)}
         }
         if(r.started&&r.silent>=7)return void complete()
       }
       if(r.parts.length>=125)void complete()
     }
     input.connect(proc);proc.connect(ctx.destination)
     r.timer=setTimeout(complete,auto?45000:16000)
     await ctx.resume()
   }catch{if(job===epoch&&recording===r)stop('无法录音，请检查麦克风权限')}
 }
 function start(auto){
   if(mode)return
   speaker.stop();speaker.unlock()
   mode=auto?'continuous':'hold';changed(mode)
   history=[]
   deadline=setTimeout(()=>stop('本次语音已结束'),auto?600000:90000)
   void listen(++epoch)
 }
 return {start,stop,release:()=>{if(mode==='hold')void complete()},speaker,active:()=>mode,
   dispose(){stop();speaker.dispose()}}
}
module.exports={conversation,envelope,stopTracks}