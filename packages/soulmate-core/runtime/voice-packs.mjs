import {join,dirname} from 'node:path'
import {homedir} from 'node:os'
import {existsSync,createReadStream} from 'node:fs'
import {mkdir,rename,stat,unlink,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export const root=join(homedir(),'.dsh','soulmate-speech')
export const studioPython=join(root,'studio','Scripts','python.exe')
export const studioScript=fileURLToPath(new URL('../../../runtime/studio.py',import.meta.url))
export const supported=process.platform==='win32'&&process.arch==='x64'
export const roles={
  drama:['网剧男主','Dylan','像都市情感剧的男主角，嗓音低沉磁性，语气克制，关键处轻微停顿，近距离自然对白。'],
  mature:['沉稳型男','Uncle_Fu','用低沉浑厚的男中音，坚定从容，节奏稍慢，保持自然。'],
  youth:['清爽少年','Dylan','用阳光、清朗的年轻男声，轻快自然，带一点笑意。'],
  cool:['清冷御姐','Vivian','用成熟女声，音调略低，清晰冷静，自信干练，不要播音腔。'],
  bright:['元气少女','Vivian','用明亮活泼的少女声，轻快而有朝气，句尾略上扬。'],
  sweet:['软萌萝莉','Serena','用可爱的卡通童声风格，音高偏高，俏皮轻盈，语调起伏自然。'],
  soft:['温柔姐姐','Serena','温暖柔和的成年女声，像在安慰身边的朋友，语速放缓。'],
  lead:['高冷帅哥','Dylan','以年轻男声冷静地说话，音色清澈，语气简洁利落，略带疏离感。']
}
const files=['config.json','generation_config.json','merges.txt','preprocessor_config.json','speech_tokenizer/config.json','speech_tokenizer/configuration.json','speech_tokenizer/preprocessor_config.json','tokenizer_config.json','vocab.json','speech_tokenizer/model.safetensors','model.safetensors']
const hashes={
 'model.safetensors':'38b1d5971bdbd982b561cccec982669a53b0537c3cf5e9bd4778ed07bb2f5137',
 'speech_tokenizer/model.safetensors':'836b7b357f5ea43e889936a3709af68dfe3751881acefe4ecf0dbd30ba571258'
}
const model=join(root,'qwen-custom')
export const studioReady=()=>existsSync(studioPython)&&existsSync(join(model,'ready'))&&files.every(f=>existsSync(join(model,f)))
const kokoro=['tts-models','kokoro-int8-multi-lang-v1_1','259c9c8bc906d6078e4e0570421885dabb68b539c2f970fcbb890a58eeaf3e9c']
const light=[
 kokoro,
 ['asr-models','sherpa-onnx-whisper-base','911b2083efd7c0dca2ac3b358b75222660dc09fb716d64fbfc417ba6c99ff3de'],
 ['tts-models','vits-piper-zh_CN-xiao_ya-medium','9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65'],
 ['tts-models','vits-piper-zh_CN-chaowen-medium','1b69bdcf10bb6331c7f8a7591940febeb175c6bb86caa3802d96531f8e4ad211']
]
async function sha(path){
 const h=createHash('sha256')
 for await(const chunk of createReadStream(path))h.update(chunk)
 return h.digest('hex')
}
export function voiceInstaller(){
 let job={phase:'idle'},child,disposed=false,device
 const cmd=(exe,args)=>new Promise((resolve,reject)=>{
   if(disposed)return reject(Error())
   const p=child=spawn(exe,args,{windowsHide:true,cwd:root,stdio:['ignore','pipe','pipe']})
   let out=''
   p.stdout.on('data',b=>{out=(out+b).slice(-2048)})
   p.stderr.on('data',()=>{})
   p.once('error',reject)
   p.once('close',code=>{if(child===p)child=null;code===0?resolve(out):reject(Error())})
 })
 async function download(url,path,digest){
   await mkdir(dirname(path),{recursive:true})
   if(existsSync(path)&&(!digest||await sha(path)===digest))return
   const tmp=path+'.partial'
   job.file=tmp
   const args=['-q','-fsSL','--proto','=https','--retry','2','--connect-timeout','20','--max-time','2400','-o',tmp,url]
   try{await cmd('curl.exe',[...args.slice(0,1),'-C','-',...args.slice(1)])}
   catch{await cmd('curl.exe',args)}
   if(digest&&await sha(tmp)!==digest){await unlink(tmp);throw Error()}
   await rename(tmp,path);job.file=null
 }
 async function install(tier){
   await mkdir(root,{recursive:true})
   if(tier==='studio'){
     job.label='检测 NVIDIA 显卡'
     device=await cmd('nvidia-smi.exe',['--query-gpu=name,memory.total','--format=csv,noheader,nounits'])
     if(Number(device.split('\n')[0].split(',').at(-1))<8192)throw Error()
   }
   job.label='准备独立 Python 环境'
   const wheel=join(root,'uv-0.9.18.whl')
   await download('https://files.pythonhosted.org/packages/11/0b/50e13ebc1eedb36d88524b7740f78351be33213073e3faf81ac8925d0c6e/uv-0.9.18-py3-none-win_amd64.whl',wheel,'c82b0e2e36b33e2146fba5f0ae6906b9679b3b5fe6a712e5d624e45e441e58e9')
   const file='uv-0.9.18.data/scripts/uv.exe'
   await cmd('tar.exe',['-xf',wheel,file])
   const uv=join(root,file),dir=join(root,tier==='studio'?'studio':'venv'),py=join(dir,'Scripts','python.exe')
   if(!existsSync(py))await cmd(uv,['venv',dir,'--python','3.12','--managed-python'])
   const pip=['pip','install','--python',py,'--only-binary',':all:']
   if(tier==='light'||tier==='kokoro'){
     job.label='安装 CPU 语音引擎'
     await cmd(uv,[...pip,'sherpa-onnx==2.0.4','numpy==2.5.5','opencc-python-reimplemented==0.1.7'])
     for(const [tag,name,hash] of tier==='kokoro'?[kokoro]:light){
       job.label='下载并校验 '+name
       const path=join(root,name+'.tar.bz2')
       await download('https://github.com/k2-fsa/sherpa-onnx/releases/download/'+tag+'/'+name+'.tar.bz2',path,hash)
       await cmd('tar.exe',['-xf',path])
     }
   }else{
     job.label='安装 CUDA 版 PyTorch'
     await cmd(uv,[...pip,'torch==2.8.0+cu126','torchaudio==2.8.0+cu126','--index','https://download.pytorch.org/whl/cu126'])
     job.label='安装 Qwen3-TTS 推理依赖'
     await cmd(uv,['pip','install','--python',py,'qwen-tts==0.1.1','numpy<2.4','huggingface-hub<1'])
     for(const file of files){
       job.label='下载模型 '+(files.indexOf(file)+1)+' / '+files.length+' · '+file
       const path=join(model,file)
       try{await download('https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice/resolve/0c0e3051f131929182e2c023b9537f8b1c68adfe/'+file,path,hashes[file])}
       catch{await download('https://modelscope.cn/models/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice/resolve/master/'+file,path,hashes[file])}
     }
     job.label='检查本地模型和显卡'
     await cmd(py,['-I',studioScript,'--check'])
     await writeFile(join(model,'ready'),'1')
   }
 }
 return {
   start(tier){
     if(!supported||disposed||job.phase==='running'||!['light','kokoro','studio'].includes(tier))throw Error()
     job={tier,phase:'running',label:'准备下载'}
     install(tier).then(()=>{job={tier,phase:'done',label:'安装完成'}}).catch(()=>{job={tier,phase:'error',label:job.label+'失败，请检查网络、磁盘和显卡驱动后重试'}})
   },
   async status(){
     const {file,...rest}=job
     return {...rest,mb:file?Math.floor(((await stat(file).catch(()=>null))?.size||0)/1048576):0}
   },
   dispose(){disposed=true;child?.kill()}
 }
}