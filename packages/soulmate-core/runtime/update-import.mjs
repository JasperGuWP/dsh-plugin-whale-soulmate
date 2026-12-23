// Paths come only from the local OS file dialog, never from an HTTP parameter.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, stat, writeFile, rm } from 'node:fs/promises';
import { join, extname } from 'node:path';

const run = promisify(execFile);
export async function choosePackage() {
  const win = process.platform === 'win32';
  const mac = process.platform === 'darwin';
  const script = [
    '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)',
    'Add-Type -AssemblyName System.Windows.Forms',
    '$dlg=New-Object System.Windows.Forms.OpenFileDialog',
    "$dlg.Title='Soulmate - Import .tgz'",
    "$dlg.Filter='Soulmate (*.tgz)|*.tgz'",
    'if($dlg.ShowDialog() -eq [Windows.Forms.DialogResult]::OK){Write-Output $dlg.FileName}',
    '$dlg.Dispose()',
  ].join(';');
  const cmd = win ? ['powershell.exe','-NoProfile','-STA','-Command',script]
    : mac ? ['osascript','-e','POSIX path of (choose file with prompt "Soulmate .tgz")']
    : ['zenity','--file-selection','--file-filter=*.tgz'];
  try {
    const {stdout} = await run(cmd[0], cmd.slice(1), {windowsHide:true, timeout:180000});
    return stdout.trim();
  } catch (err) {
    if ((!win && err.code === 1 && !err.stderr) || err.stderr?.includes('(-128)')) return '';
    throw new Error('无法打开系统文件选择器，请使用 DSH 命令安装');
  }
}

const sha = data => createHash('sha256').update(data).digest('hex');
export async function stagePackage(file, cacheDir) {
  if (extname(file).toLowerCase() !== '.tgz') throw new Error('请选择 .tgz 安装包');
  const info = await stat(file);
  if (!info.isFile() || !info.size || info.size > 64 * 1024 * 1024) throw new Error('请选择不超过 64 MB 的安装包');
  const bytes = await readFile(file);
  const digest = sha(bytes);
  const token = randomUUID();
  const dir = join(cacheDir, 'imports', token);
  await mkdir(dir, {recursive:true, mode:0o700});
  const target = join(dir, 'soulmate.tgz');
  try {
    await writeFile(target, bytes, {flag:'wx', mode:0o600});
    const {stdout} = await run(process.platform === 'win32' ? 'tar.exe' : 'tar', ['-xOzf',target,'package/package.json'],
      {windowsHide:true, timeout:15000, maxBuffer:128*1024});
    const {name, version} = JSON.parse(stdout);
    if (name !== 'dsh-plugin-whale-soulmate' || typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw Error();
    return {token, version, digest, target, dir, expires:Date.now()+300000};
  } catch (err) {
    await rm(dir,{recursive:true,force:true}).catch(()=>{});
    throw new Error(err.code === 'ENOENT' ? '本机缺少 tar，无法检查安装包' : '安装包损坏或不是 Soulmate 正式版本');
  }
}

export async function verifyStaged(staged) {
  if (Date.now() > staged.expires || sha(await readFile(staged.target)) !== staged.digest) {
    throw new Error('安装包已变化或确认超时，请重新选择');
  }
}
