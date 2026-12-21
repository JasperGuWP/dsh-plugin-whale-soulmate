'use strict'
const {globalShortcut,ipcMain,desktopCapturer,dialog,powerMonitor}=require('electron')
const key='Control+Alt+V'
function install(win,target){
 const wc=win.webContents
 const local=()=>!wc.isDestroyed()&&new URL(wc.getURL()||'about:blank').origin===target.origin
 const valid=e=>e.sender===wc&&e.senderFrame===wc.mainFrame&&local()
 let held=false,last=0,approved=false,busy=false
 function disable(){
   if(held)globalShortcut.unregister(key)
   held=false;approved=false
 }
 async function toggle(){
   if(!local()||busy||Date.now()-last<650)return
   last=Date.now()
   if(!approved){
     busy=true
     try{
       const r=await dialog.showMessageBox({type:'question',title:'桌宠连续对话',message:'使用麦克风开始连续对话？',detail:'本机识别后会自动发送文字及最近两轮对话到 DSH 当前模型，可能产生费用。再按 Ctrl + Alt + V 结束。最长十分钟。',buttons:['取消','开始对话'],cancelId:0,defaultId:0})
       if(!held||r.response!==1||!local())return
       approved=true
     }finally{busy=false}
   }
   wc.send('pet-window:talk')
 }
 ipcMain.handle('pet-window:voice-key',(e,on)=>{
   if(!valid(e))return 'off'
   if(!on){disable();return 'off'}
   if(!held)try{held=globalShortcut.register(key,toggle)}catch{}
   return held?'ready':'conflict'
 })
 ipcMain.on('pet-window:voice-ended',e=>{if(valid(e))approved=false})
 wc.setWindowOpenHandler(()=>({action:'deny'}))
 wc.on('will-navigate',e=>e.preventDefault())
 wc.session.setDisplayMediaRequestHandler(async(req,callback)=>{
   let choice={}
   try{
     if(local()&&req.frame===wc.mainFrame&&req.videoRequested){
       const sources=await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:0,height:0}})
       const list=sources.filter(s=>s.name!==win.getTitle())
       for(let start=0;start<list.length;start+=5){
         const group=list.slice(start,start+5)
         const more=start+5<list.length
         const {response}=await dialog.showMessageBox({title:'桌宠看屏',message:'选择允许共享的屏幕或窗口',detail:'立即发送第一帧，之后每分钟画面变化时发送，最长十分钟。点击桌宠上方状态可停止。',buttons:['取消',...group.map(s=>s.name.slice(0,32)),...(more?['下一页']:[])],cancelId:0,defaultId:0})
         if(!response||!local())break
         if(group[response-1]){choice={video:group[response-1]};break}
       }
     }
   }catch{}
   callback(choice)
 })
 const halt=()=>{if(local())wc.send('pet-window:halt')}
 powerMonitor.on('lock-screen',halt)
 powerMonitor.on('suspend',halt)
 win.once('closed',()=>{
   disable()
   powerMonitor.off('lock-screen',halt)
   powerMonitor.off('suspend',halt)
   ipcMain.removeHandler('pet-window:voice-key')
 })
}
module.exports={install}