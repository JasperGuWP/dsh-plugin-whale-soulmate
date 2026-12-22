const {api}=require('./util.mjs')
function wait(v,event,fn){
 return new Promise((resolve,reject)=>{
   const timer=setTimeout(fail,12000)
   function finish(){
     clearTimeout(timer)
     v.removeEventListener(event,done)
     v.removeEventListener('error',fail)
   }
   function done(){finish();resolve()}
   function fail(){finish();reject(Error('视频格式不支持或读取超时'))}
   v.addEventListener(event,done);v.addEventListener('error',fail)
   fn()
 })
}
async function frames(file){
 const src=URL.createObjectURL(file),v=document.createElement('video')
 v.muted=true;v.preload='auto'
 try{
   await wait(v,'loadeddata',()=>{v.src=src})
   if(!Number.isFinite(v.duration)||!v.duration)throw Error('无法读取视频时长')
   const c=document.createElement('canvas'),ctx=c.getContext('2d')
   const scale=Math.min(1,448/Math.max(v.videoWidth,v.videoHeight))
   const w=Math.round(v.videoWidth*scale),h=Math.round(v.videoHeight*scale),cols=w<h?3:2
   c.width=cols*w;c.height=(h+22)*6/cols
   for(let i=0;i<6;i++){
     await wait(v,'seeked',()=>{v.currentTime=v.duration*(i+.5)/6})
     const x=i%cols*w,y=Math.floor(i/cols)*(h+22)
     ctx.drawImage(v,x,y,w,h)
     ctx.fillStyle='white';ctx.font='14px sans-serif'
     ctx.fillText(v.currentTime.toFixed(1)+' s',x+4,y+h+16)
   }
   const image=c.toDataURL('image/jpeg',.75).split(',')[1]
   if(image.length>850000)throw Error('画面过大，请使用较小的视频')
   return image
 }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(src)}
}
async function transcript(file,alive,progress){
 const ctx=new OfflineAudioContext(1,1,16000)
 const decoded=await ctx.decodeAudioData(await file.arrayBuffer())
 if(decoded.duration>180)throw Error('转写限 3 分钟以内，请先剪辑')
 const samples=decoded.getChannelData(0),lines=[]
 for(let start=0;start<samples.length;start+=192000){
   if(!alive())return ''
   const pcm=Int16Array.from(samples.subarray(start,start+192000),x=>Math.min(32767,Math.max(-32768,x*32767)))
   if(pcm.length<1600)break
   const bytes=new Uint8Array(pcm.buffer)
   let s=''
   for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
   progress('本机转写 · '+(start/16000)+' / '+Math.ceil(decoded.duration)+' 秒')
   const r=await api('douyin',{action:'transcribe',confirm:true,pcm:btoa(s)})
   if(!r.ok)throw Error(r.error||'转写失败')
   if(r.text)lines.push(r.text)
 }
 return lines.join(' ').slice(0,3500)
}
module.exports={frames,transcript}
