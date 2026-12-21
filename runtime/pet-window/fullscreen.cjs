'use strict'
const { spawn } = require('node:child_process')
// Only a boolean leaves the foreground-window probe. No window titles or screenshots.
const script = String.raw`
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class PetScreen {
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int l,t,r,b; }
  [StructLayout(LayoutKind.Sequential)] struct Info { public int size; public Rect bounds,work; public int flags; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr w,int flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref Info i);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w,out Rect r);
  [DllImport("user32.dll")] static extern int GetClassName(IntPtr w,StringBuilder name,int size);
  public static bool Full(){
    IntPtr w=GetForegroundWindow(); Rect r; Info i=new Info();i.size=Marshal.SizeOf(i);
    StringBuilder s=new StringBuilder(256);GetClassName(w,s,256);
    if(s.ToString()=="Progman"||s.ToString()=="WorkerW"||s.ToString()=="Shell_TrayWnd")return false;
    if(!GetWindowRect(w,out r)||!GetMonitorInfo(MonitorFromWindow(w,2),ref i))return false;
    return r.l==i.bounds.l && r.t==i.bounds.t && r.r==i.bounds.r && r.b==i.bounds.b;
  }
}
'@
while($true){[Console]::WriteLine([int][PetScreen]::Full());Start-Sleep -Milliseconds 850}
`
function monitor(onChange){
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['ignore','pipe','ignore']})
  child.on('error',()=>{})
  child.stdout.on('data',buf=>{const v=buf.toString().trim().slice(-1);if(v)onChange(v==='1')})
  child.on('close',()=>onChange(false))
  return ()=>child.kill()
}
module.exports={monitor,script}