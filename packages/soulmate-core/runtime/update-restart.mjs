import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The desktop host terminates its children when it exits. Let the interactive
// Windows shell own the short-lived helper; require a two-way handshake.
const launcher = `
$ErrorActionPreference = 'Stop'
$signal = $env:SOULMATE_RESTART_SIGNAL
$shell = New-Object -ComObject Shell.Application
$params = '-NoProfile -NonInteractive -Command ' + [char]34 + $env:SOULMATE_RESTART_WORKER + [char]34
$shell.ShellExecute((Join-Path $PSHOME 'powershell.exe'),$params,$PSHOME,'open',0)
for ($i=0; $i -lt 100; $i++) {
  if (Test-Path -LiteralPath $signal) {
    $ready = [IO.File]::ReadAllText($signal)
    if ($ready -match '^READY [0-9]+$') {
      [Console]::WriteLine($ready)
      if ([Console]::ReadLine() -eq 'GO') { [IO.File]::WriteAllText($signal,'GO') }
      exit 0
    }
  }
  Start-Sleep -Milliseconds 100
}
exit 15
`

const quote = value => "'" + String(value).replaceAll("'", "''") + "'";

// Follow the DSH worker's ancestry, never stop unrelated apps with the same name.
// Handshake first so a failed launch cannot close the app after an error response.
const worker = (execPath, logPath, signal, pid) => `
$signal = ${quote(signal)}
$workerPid = ${pid}
$ErrorActionPreference = 'Stop'
$exe = ${quote(execPath)}
$root = Get-Process -Id ($workerPid)
if ($root.Path -ne $exe) { exit 11 }
for ($i = 0; $i -lt 8; $i++) {
  $info = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $root.Id)
  if (!$info.ParentProcessId) { break }
  $parent = Get-Process -Id $info.ParentProcessId -ErrorAction SilentlyContinue
  if (!$parent -or $parent.Path -ne $exe -or $parent.StartTime -gt $root.StartTime) { break }
  $root = $parent
}
if (!$root.MainWindowHandle -and $root.Id -eq $workerPid) { exit 12 }
$log = ${quote(logPath || '')}
function Write-RestartLog($phase, $processId) {
  if ($log) {
    try {
      $record = @{at=[DateTime]::UtcNow.ToString('o');kind='self-restart';phase=$phase;pid=$processId}
      [IO.File]::AppendAllText($log, ($record | ConvertTo-Json -Compress) + [Environment]::NewLine)
    } catch {}
  }
}
[IO.File]::WriteAllText($signal,('READY ' + $root.Id))
$confirmed = $false
try {
  for ($i=0; $i -lt 110; $i++) {
    if ([IO.File]::ReadAllText($signal) -eq 'GO') { $confirmed=$true; break }
    Start-Sleep -Milliseconds 100
  }
} finally { [IO.File]::Delete($signal) }
if (!$confirmed) { exit 13 }
Start-Sleep -Milliseconds 1400
try {
  Write-RestartLog 'closing' $root.Id
  if (!$root.HasExited) {
    [void]$root.CloseMainWindow()
    if (!$root.WaitForExit(5500)) {
      Stop-Process -InputObject $root -Force
      if (!$root.WaitForExit(5000)) { throw 'wait' }
    }
  }
  Start-Sleep -Milliseconds 1200
  $app = Start-Process -FilePath $exe -WorkingDirectory (Split-Path -Parent $exe) -PassThru
  if ($app.WaitForExit(2500)) { throw 'launch' }
  Write-RestartLog 'launched' $app.Id
} catch {
  Write-RestartLog 'failed' $root.Id
  exit 14
}
`

export function launchRestart(spawn, execPath, logPath) {
  const signal=join(tmpdir(),'soulmate-restart-'+randomUUID());
  const env={...process.env,SOULMATE_RESTART_SIGNAL:signal,
    SOULMATE_RESTART_WORKER:worker(execPath,logPath,signal,process.pid)};
  // The plugin runs in a Node-mode Electron worker. Do not start another worker in place of the GUI.
  for (const key of Object.keys(env)) {
    if (/^(ELECTRON_RUN_AS_NODE|NODE_CHANNEL_FD|NODE_CHANNEL_SERIALIZATION_MODE|NODE_OPTIONS|ELECTRON_NO_ASAR)$/i.test(key)) delete env[key];
  }
  return new Promise((resolve,reject)=>{
    // On Windows DETACHED_PROCESS can make powershell.exe exit 0 without running the script.
    const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',launcher],
      {env,detached:false,windowsHide:true,stdio:['pipe','pipe','ignore']});
    let output='', done=false;
    const fail=()=>{
      if(done)return;
      done=true;
      clearTimeout(timer);
      child.stdin?.destroy();
      child.kill?.();
      reject(new Error('重启助手未就绪，请手动退出并重新打开 DSH'));
    };
    const timer=setTimeout(fail,12000);
    child.once('error',fail);
    child.once('exit',fail);
    child.stdin.on('error',fail);
    child.stdout.on('error',fail);
    child.stdout.on('data',chunk=>{
      if(done)return;
      output+=chunk;
      const match=/^READY (\d+)\r?\n/.exec(output);
      if(!match)return;
      done=true;
      clearTimeout(timer);
      child.stdin.end('GO\n');
      child.stdout.destroy();
      child.unref();
      resolve({rootPid:Number(match[1]),pid:child.pid});
    });
  });
}
