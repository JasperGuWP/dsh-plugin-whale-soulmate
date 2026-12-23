// 插件自更新:三渠道检查——本地打包源目录 / npm registry / GitHub Releases,取最高版本;
// 面板一键下载(远程包先校验 integrity/大小)→ pnpm add → 按需重启桌面端。
// 只在「装在 profile 里」的副本上生效:repo 源码副本(packageRoot 不含 node_modules)不自我安装。
import { launchRestart } from './update-restart.mjs';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, readdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, basename, dirname, isAbsolute } from 'node:path';
import { choosePackage, stagePackage, verifyStaged } from './update-import.mjs';
import { appendJsonl, saveConfigAuto } from '../state.mjs';
import { registries, modes, probeRemoteChannels, downloadUpdateTgz } from './update-channels.mjs';

const DEFAULT_INTERVAL_SEC = 300;

export function cmpVer(a, b) {
  const pa = String(a || '0').split('.').map((n) => Number(n) || 0);
  const pb = String(b || '0').split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function runtimeBins() {
  const roots = [join(homedir(), '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies')];
  if (process.resourcesPath) roots.push(join(process.resourcesPath, 'runtime', 'primary-runtime', 'dependencies'));
  if (process.env.ELECTRON_RUN_AS_NODE) roots.push(join(dirname(process.execPath), 'resources', 'runtime', 'primary-runtime', 'dependencies'));
  for (const base of roots) {
    const node = join(base, 'node', 'bin', process.platform === 'win32' ? 'node.exe' : 'node');
    const pnpm = join(base, 'pnpm', 'bin', 'pnpm.cjs');
    if (existsSync(node) && existsSync(pnpm)) return { node, pnpm };
  }
}

// pnpm selects a different default store on other drives. Reuse this profile's
// existing store without changing global settings. v11 writes JSON, older versions YAML.
async function storeArgs(profileDir) {
  try {
    const meta = await readFile(join(profileDir, 'node_modules', '.modules.yaml'), 'utf8');
    let store;
    if (meta.trimStart().startsWith('{')) store = JSON.parse(meta).storeDir;
    else {
      const raw = /^storeDir:\s*(.+)$/m.exec(meta)?.[1].trim();
      store = raw?.startsWith('"') ? JSON.parse(raw) : raw?.replace(/^'|'$/g, '');
    }
    if (store && isAbsolute(store) && /^v\d+$/.test(basename(store)) && existsSync(store)) {
      return ['--store-dir', dirname(store)];
    }
  } catch { /* No usable metadata: leave pnpm's default intact. */ }
  return [];
}

/**
 * deps: getConfig() → 用户配置 / packageRoot(本副本根) / warn / spawnImpl? / execPath?
 * 返回 { begin, dispose, status, install, restart }。
 */
export function createSelfUpdate(deps) {
  const { getConfig, packageRoot, warn } = deps;
  const spawnImpl = deps.spawnImpl || spawn;
  const execPath = deps.execPath || process.execPath;
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const inProfile = packageRoot.replace(/\\/g, '/').includes('/node_modules/');
  // Test guard: only an INJECTED fetch may hit the network from a source checkout —
  // the repo's own integration boots must never probe npm/GitHub for real.
  const allowRemote = !!deps.fetchImpl || inProfile;
  const [outer, nested] = packageRoot.split(/[\\/]node_modules[\\/]\.pnpm[\\/]/);
  const profileDir = nested ? outer : dirname(dirname(packageRoot));
  const cacheDir = deps.cacheDir || join(homedir(), '.dsh', 'soulmate', 'cache', 'updates');
  let staged, choosing = false, expiry;
  const dshCli = join(dirname(execPath),'resources','app.asar','dsh','node_modules','@deepseek-ai','dsh-desktop-host','lib','cli.js');
  const canUseDsh = process.platform === 'win32' && basename(execPath) === 'DeepSeek Harness.exe'
    && profileDir.toLowerCase() === join(homedir(),'.dsh','profiles','desktop').toLowerCase()
    && existsSync(join(dirname(execPath),'resources','app.asar'));
  let timer = null;
  let disposed = false;
  let busy = false;
  let restarting = false;
  const state = {
    canUseDsh, mode: 'auto', enabled: true, current: '', latest: '', available: false, tgz: '', phase: 'idle', error: '',
    channel: '', remoteUrl: '', integrity: '', bytes: 0, channels: {}, channelErrors: {},
  };

  const log = (m) => { if (typeof warn === 'function') warn(`[self-update] ${m}`); };

  async function readCurrent() {
    try {
      const pkg = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'));
      state.current = String(pkg.version || '');
    } catch { state.current = ''; }
  }

  /** 源目录里名字匹配的最大版本 tarball = 可安装的最新版本。 */
  async function scanSource(dir) {
    let best = '';
    let tgz = '';
    let names = [];
    try { names = await readdir(dir); } catch { return { best, tgz }; }
    for (const name of names) {
      const m = /^dsh-plugin-whale-soulmate-(\d+(?:\.\d+)*)\.tgz$/.exec(name);
      if (!m) continue;
      if (!best || cmpVer(m[1], best) > 0) { best = m[1]; tgz = join(dir, name); }
    }
    return { best, tgz };
  }

  let downloads = [];
  let checking;
  function check() {
    if (disposed || busy || state.phase === 'installed') return;
    return checking ??= probe().finally(() => { checking = null; });
  }

  async function probe() {
    await readCurrent();
    const cfg = (await (getConfig && getConfig())) || {};
    const u = cfg.update || {};
    state.enabled = u.enabled !== false;
    state.mode = u.mode ?? 'auto';
    if (!modes.includes(state.mode)) throw new Error('请选择内置更新源');
    const multi = ['auto', 'official'].includes(state.mode);
    const sourceDir = multi ? String(u.sourceDir || '').trim() : '';
    const wantNpm = multi ? u.checkNpm !== false : state.mode !== 'github';
    const wantGithub = multi ? u.checkGithub !== false : state.mode === 'github';
    downloads = [];
    if (!inProfile || u.enabled === false || (!sourceDir && !wantNpm && !wantGithub)) {
      Object.assign(state, { channels: {}, channelErrors: {}, remoteUrl: '', integrity: '', bytes: 0 });
      state.available = false;
      state.latest = '';
      state.tgz = '';
      state.channel = '';
      return;
    }
    // Local tarballs (dev/release machine) + remote channels; highest version wins.
    const candidates = [];
    if (sourceDir) {
      const { best, tgz } = await scanSource(sourceDir);
      if (best) candidates.push({ channel: 'local', version: best, tgz });
    }
    state.channels = {};
    state.channelErrors = {};
    if (candidates.length) state.channels.local = candidates[0].version;
    if (allowRemote && (wantNpm || wantGithub)) {
      const { candidates: remote, errors } = await probeRemoteChannels(fetchImpl, { npm: wantNpm, github: wantGithub, mode: state.mode });
      for (const r of remote) {
        candidates.push(r);
        state.channels[r.channel] = r.version;
      }
      state.channelErrors = errors;
    }
    let best = null;
    for (const c of candidates) {
      if (!best || cmpVer(c.version, best.version) > 0) best = c;
    }
    downloads = candidates.filter(c => c.url && c.version === best?.version);
    state.latest = best ? best.version : '';
    state.channel = best ? best.channel : '';
    state.tgz = best?.tgz || '';
    state.remoteUrl = best?.url || '';
    state.integrity = best?.integrity || '';
    state.bytes = best?.bytes || 0;
    state.available = !!best && cmpVer(best.version, state.current) > 0;
  }

  async function checkNow() {
    await check();
    if (!busy && state.phase === 'error' && state.latest) { state.phase = 'idle'; state.error = ''; }
  }

  // Only allow built-in source names. Never persist a caller-supplied registry URL.
  async function selectMode(mode) {
    if (!modes.includes(mode) || !deps.home) throw new Error('请选择内置更新源');
    if (busy || choosing || disposed || state.phase === 'installed') throw new Error('安装进行中或等待重启');
    await checking;
    if (busy || disposed) throw new Error('安装进行中');
    await saveConfigAuto(deps.home, {update:{mode}});
    await checkNow();
    return {ok:true,...state,inProfile};
  }

  async function diagnose() {
    if (!allowRemote) throw new Error('源码副本未启用网络检查');
    const { candidates, errors, timings } = await probeRemoteChannels(fetchImpl, {diagnose:true});
    const bins = deps.bins || runtimeBins();
    return {ok:true, inProfile, enabled:state.enabled, runtime:!!(bins && existsSync(bins.node) && existsSync(bins.pnpm)),
      timings, errors, versions:Object.fromEntries(candidates.map(c => [c.channel,c.version]))};
  }

  function discard() {
    if (busy && !disposed) return;
    clearTimeout(expiry);
    const old = staged;
    staged = undefined;
    if (old) void rm(old.dir,{recursive:true,force:true}).catch(()=>{});
  }

  async function prepareImport() {
    if (!inProfile || busy || choosing || disposed || state.phase === 'installed') throw new Error('当前无法导入，请检查安装状态');
    choosing = true;
    try {
      discard();
      const file = await (deps.choosePackage || choosePackage)();
      if (!file) return {ok:true,cancelled:true};
      staged = await stagePackage(file, cacheDir);
      await readCurrent();
      if (busy || disposed || !state.current || cmpVer(staged.version,state.current)<=0) {
        discard();
        throw new Error('请选择比当前版本更新的 Soulmate 安装包');
      }
      expiry = setTimeout(discard,300000);
      expiry.unref?.();
      const {token,version,digest} = staged;
      return {ok:true,token,version,digest};
    } finally { choosing=false; }
  }

  async function install(token, method='pnpm') {
    const dsh = method === 'dsh';
    if (dsh && !canUseDsh) return {ok:false,error:'请在终端使用 DSH 安装命令'};
    if (state.phase === 'installed') return { ok: true, version: state.current, needRestart: true, channel: state.channel };
    if (busy || choosing || restarting || disposed) return { ok: false, error: 'busy' };
    if (token !== undefined && (!staged || token !== staged.token)) return {ok:false,error:'安装确认已失效'};
    const local = token ? staged : null;
    if (!inProfile) return { ok: false, error: 'dev copy: self-install disabled' };
    busy = true;
    state.phase = 'installing';
    state.error = '';
    let step = '检查更新';
    try {
      if (local) {
        await checking;
        await verifyStaged(local);
        await readCurrent();
        if (!state.current || cmpVer(local.version,state.current)<=0) throw new Error('安装包版本过旧');
        Object.assign(state,{latest:local.version,channel:'local',tgz:local.target,available:true});
        downloads=[];
      } else await (checking || probe());
      if (!state.available) throw new Error(Object.values(state.channelErrors).join(' / ') || '没有可安装的新版本');
      step = '安装';
      const bins = deps.bins || runtimeBins();
      if (!dsh && (!bins || !existsSync(bins.node) || !existsSync(bins.pnpm))) throw new Error('未找到 DSH 的 Node 或 pnpm 运行环境');
      let target = state.tgz;
      if (!target || !existsSync(target)) {
        step = '下载更新';
        if (!downloads.length) throw new Error('未找到安装包');
        const alternatives = [...downloads];
        if (state.mode === 'auto' && downloads[0].channel === 'npm') {
          for (const channel of ['npmmirror','tencent']) {
            alternatives.push({...downloads[0],channel,url:registries[channel]+'/dsh-plugin-whale-soulmate/-/dsh-plugin-whale-soulmate-'+state.latest+'.tgz'});
          }
        }
        for (const candidate of alternatives) {
          try {
            // A mirror must satisfy the original npm hash as well as its own metadata.
            target = await downloadUpdateTgz(fetchImpl, {
              ...candidate, integrity: downloads[0].integrity || candidate.integrity,
            }, cacheDir);
            state.channel = candidate.channel;
            break;
          } catch (err) {
            if (!err.retryDownload || candidate === alternatives.at(-1)) throw err;
          }
        }
      }
      step = '安装';
      // Published bundles already contain the built client.
      const registry = registries[state.channel];
      const command = dsh ? ['--expose-internals',dshCli,'plugin','--profile','desktop'] : [bins.pnpm];
      const args = [...command, 'add', '--ignore-scripts', ...await storeArgs(profileDir),
        ...(registry ? ['--registry',registry] : []), target];
      // pnpm persists the tarball path. Keep an imported file once installation starts.
      if (local) { clearTimeout(expiry); staged=undefined; }
      await new Promise((resolve, reject) => {
        const child = spawnImpl(dsh ? execPath : bins.node, args, { cwd: profileDir,
          ...(dsh ? {env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}} : {}), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 300_000 });
        let output = '';
        const capture = chunk => { output = (output + chunk).slice(-8192); };
        child.stdout?.on('data', capture);
        child.stderr?.on('data', capture);
        child.once('error', err => reject(new Error(err.code || '无法启动 pnpm')));
        child.once(child.stdout ? 'close' : 'exit', (code, signal) => {
          if (signal) return reject(new Error('pnpm 安装超时或中断（' + signal + '）'));
          if (code === 0) return resolve();
          // Do not expose raw logs, local paths, or registry credentials.
          const reason = output.match(/\b(?:ERR_PNPM_[A-Z0-9_]+|EPERM|EACCES|EBUSY|ENOSPC|ETIMEDOUT|ECONNRESET)\b/)?.[0];
          reject(new Error((dsh ? 'DSH 安装失败 ' : 'pnpm add exited ') + (code ?? 1) + (reason ? ' · ' + reason : '')));
        });
      });
      step = '核对安装结果';
      // With isolated pnpm the old virtual store path can survive after the link switches.
      const manifest = join(profileDir, 'node_modules', 'dsh-plugin-whale-soulmate', 'package.json');
      const installed = await readFile(manifest, 'utf8').then(JSON.parse).catch(() => null);
      if (installed?.name !== 'dsh-plugin-whale-soulmate' || installed.version !== state.latest) {
        throw new Error('目标版本 ' + state.latest + '，实际版本 ' + (installed?.version || '无法读取'));
      }
    } catch (err) {
      if (local) { state.available=false; state.tgz=''; state.latest=''; }
      state.phase = 'error';
      state.error = step + '失败：' + (err?.message || err);
      log(state.error);
      return { ok: false, error: state.error };
    } finally {
      busy = false;
    }
    const version = state.latest;
    state.phase = 'installed';
    state.current = version;
    state.available = false;
    return { ok: true, version, needRestart: true, channel: state.channel };
  }

  /** 面板「重启」:仅桌面端(exe 宿主)能自重启;web profile 返回手动重启提示。 */
  async function restart() {
    const name = basename(execPath);
    const logIt = (rec) => {
      if (deps.home && deps.home.proactiveLogPath) {
        appendJsonl(deps.home.proactiveLogPath, { at: new Date().toISOString(), kind: 'self-restart', ...rec }).catch(() => {});
      }
    };
    if (process.platform !== 'win32' || name.toLowerCase() !== 'deepseek harness.exe') {
      logIt({ ok: false, execPath, reason: 'not-desktop' });
      return { ok: false, error: 'not the desktop app: restart the host manually' };
    }
    if (busy || choosing || disposed) return {ok:false,error:'请先等待安装结束'};
    if (restarting) return {ok:true,restarting:true};
    restarting=true;
    try {
      const result=await launchRestart(spawnImpl,execPath,deps.home?.proactiveLogPath);
      logIt({phase:'ready',...result});
      const timeout=setTimeout(()=>{ restarting=false; },20000);
      timeout.unref?.();
      return {ok:true,restarting:true};
    } catch {
      restarting=false;
      logIt({ok:false,phase:'failed'});
      return {ok:false,error:'重启助手未就绪，请手动退出并重新打开 DSH'};
    }
  }

  async function begin() {
    if (disposed || timer) return;
    await check();
    const cfg = (await (getConfig && getConfig())) || {};
    const sec = Number(cfg.update && cfg.update.intervalSec);
    timer = setInterval(() => { check()?.catch(err => log(err.message)); }, (Number.isFinite(sec) && sec >= 30 ? sec : DEFAULT_INTERVAL_SEC) * 1000);
    timer.unref?.();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    discard();
    if (timer) { clearInterval(timer); timer = null; }
  }

  return { begin, dispose, install, restart, selectMode, diagnose, prepareImport, discard, status: () => ({ ...state, inProfile }), checkNow };
}