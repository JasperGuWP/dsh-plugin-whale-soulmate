import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {root,roles,studioPython,studioScript,studioReady,voiceInstaller,supported} from './voice-packs.mjs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const python=join(root,'venv',process.platform==='win32'?'Scripts/python.exe':'bin/python')
const script=fileURLToPath(new URL('../../../runtime/speech.py',import.meta.url))
const isK=v=>typeof v==='string'&&/^k(?:[3-9]|[1-9]\d|10[0-2])$/.test(v)
const tuning=input=>({
  second:isK(input.second)?input.second:'k10',
  mix:[0,10,20,30,40,50,60,70,80,90].includes(input.mix)?input.mix:0,
  pitch:Number.isInteger(input.pitch)&&Math.abs(input.pitch)<=4?input.pitch:0
})
export const defaults={tier:'light',role:'drama',asr:'auto',voice:'auto',speed:1,hotkey:false,model:'',provider:'',mouth:50}
export function settings(input={}){
  const s={...defaults,...tuning(input),favorites:[],bindings:{}}
  if(Array.isArray(input.favorites))s.favorites=[...new Set(input.favorites.filter(isK))].slice(0,100)
  for(const [skin,v] of Object.entries(input.bindings||{}).slice(0,64)){
    if(/^[a-zA-Z0-9_-]{1,80}$/.test(skin)&&skin!=='__proto__'&&isK(v?.voice))s.bindings[skin]={voice:v.voice,...tuning(v)}
  }
  if(input.tier==='studio')s.tier='studio'
  if(Object.hasOwn(roles,input.role))s.role=input.role
  if(['auto','windows','whisper'].includes(input.asr))s.asr=input.asr
  if(isK(input.voice)||['auto','system','xiao_ya','chaowen'].includes(input.voice)||/^v\d{1,3}$/.test(input.voice)&&Number(input.voice.slice(1))<174)s.voice=input.voice
  if(input.speed>=.75&&input.speed<=1.4)s.speed=Number(input.speed)
  if(input.mouth>=25&&input.mouth<=65)s.mouth=Number(input.mouth)
  s.hotkey=input.hotkey===true
  if(typeof input.model==='string'&&typeof input.provider==='string'&&input.model&&input.provider){
    s.model=input.model.slice(0,200);s.provider=input.provider.slice(0,150)
  }
  return s
}
export function engines(){
  const has=name=>existsSync(python)&&existsSync(join(root,name))
  const kokoro=['model.int8.onnx','voices.bin','tokens.txt','lexicon-zh.txt','espeak-ng-data'].every(f=>has('kokoro-int8-multi-lang-v1_1/'+f))
  return {kokoro,supported,studio:studioReady(),whisper:has('sherpa-onnx-whisper-base/base-encoder.int8.onnx'),vits:has('vits-zh-aishell3/vits-aishell3.onnx'),
    xiao_ya:has('vits-piper-zh_CN-xiao_ya-medium'),chaowen:has('vits-piper-zh_CN-chaowen-medium')}
}
// One request at a time, audio stays on pipes. Release model RAM after idle.
function worker(executable,entry,timeout){
  let proc,current,timer,disposed=false
  function close(){
    clearTimeout(timer)
    const p=proc;proc=null
    if(p)p.kill()
    current?.reject(Error('speech engine unavailable'))
    current=null
  }
  function launch(){
    const p=proc=spawn(executable,['-I','-u',entry],{windowsHide:true,stdio:['pipe','pipe','ignore']})
    let buf=''
    const fail=()=>{if(proc===p)close()}
    p.on('error',fail);p.stdin.on('error',fail);p.on('exit',fail)
    p.stdout.setEncoding('utf8')
    p.stdout.on('data',s=>{
      if(proc!==p||!current)return
      buf+=s
      if(buf.length>16000000)return fail()
      if(!buf.includes('\n'))return
      try{
        const result=JSON.parse(buf);buf=''
        if(result.error)throw Error()
        current.resolve(result);current=null
        clearTimeout(timer);timer=setTimeout(close,120000);timer.unref?.()
      }catch{fail()}
    })
  }
  async function run(input){
    if(current||disposed)throw Error('speech busy')
    clearTimeout(timer)
    if(!proc)launch()
    return new Promise((resolve,reject)=>{
      current={resolve,reject}
      timer=setTimeout(close,timeout)
      proc.stdin.write(JSON.stringify(input)+'\n')
    })
  }
  return {run,close,dispose(){disposed=true;close()}}
}

export function speechEngine(){
  const light=worker(python,script,45000),studio=worker(studioPython,studioScript,150000)
  const installer=voiceInstaller()
  return {run:light.run,studio:studio.run,installer,release:studio.close,
    dispose(){installer.dispose();studio.dispose();light.dispose()}}
}
export async function synthesize(speech,b,available=engines()){
  const {voice,speed,tier,role,second,mix,pitch}=settings(b)
  if(tier==='studio'&&available.studio){
    const [,speaker,instruction]=roles[role]
    try{return {...await speech.studio({text:b.text,speaker,instruction,speed}),tier:'studio'}}
    catch{/* A failed GPU allocation must not silence the companion. */}
  }
  if((voice==='auto'||isK(voice))&&available.kokoro){
    const factor=2**(pitch/12)
    const sid=voice==='auto'?7:Number(voice.slice(1))
    try{
      const audio=await speech.run({kind:'tts',text:b.text,voice:'kokoro',sid,second:Number(second.slice(1)),mix:mix/100,speed:speed/factor})
      return {...audio,tier:'light',engine:'kokoro',factor}
    }catch{/* Keep the CPU fallback available when the voice pack is incomplete. */}
  }
  const selected=voice==='auto'||isK(voice)?(available.xiao_ya?'xiao_ya':available.chaowen?'chaowen':available.vits?'v8':'system'):voice
  if(selected==='system')return {tier:'light',system:true}
  const audio=await speech.run({kind:'tts',text:b.text,voice:selected,sid:selected.startsWith('v')?Number(selected.slice(1)):8,speed})
  return {...audio,tier:'light'}
}

export function mediaRoutes(route,{life,vision,speech}){
  let playback=null,shortcut=null
  const config=async()=>settings((await life.snapshot()).options.media)
  return [
    route('GET','/packs',async()=>({job:await speech.installer.status()})),
    route('POST','/packs',async b=>{
      if(b.confirm!==true)throw Error()
      speech.installer.start(b.tier)
      return {job:await speech.installer.status()}
    }),
    route('GET','/media',async()=>({roles:Object.entries(roles).map(([k,v])=>[k,v[0]]),engines:engines(),options:await config(),...await vision.catalog(),shortcut:Date.now()-shortcut?.at<12000?shortcut.status:'offline'})),
    route('POST','/media',async b=>{
      const media=settings(b)
      const prior=await config()
      if(media.model&&(prior.model!==media.model||prior.provider!==media.provider)&&!['declared','verified'].includes((await vision.find(media))?.status))throw Error()
      if(media.tier==='studio'&&!studioReady())throw Error()
      if(media.tier==='light')speech?.release?.()
      await life.save({media});return {options:media}
    }),
    route('POST','/speak',async b=>{
      if(typeof b.text!=='string'||!b.text.trim()||b.text.length>260)throw Error()
      return synthesize(speech,b)
    }),
    route('POST','/playback',async b=>{
      if(b.shortcut){shortcut={at:Date.now(),status:b.shortcut==='ready'?'ready':b.shortcut==='off'?'off':'conflict'};return {}}
      if(typeof b.id!=='string'||b.id.length>64)throw Error()
      if(b.stop){if(playback?.id===b.id)playback=null;return {}}
      if(!Array.isArray(b.frames)||b.frames.length>4000||b.frames.some(v=>!Number.isInteger(v)||v<0||v>100))throw Error()
      playback={id:b.id,at:Date.now(),frames:b.frames}
      return {}
    }),
    route('GET','/playback',async()=>({playback:Date.now()-playback?.at<playback?.frames.length*60?playback:null}))
  ]
}