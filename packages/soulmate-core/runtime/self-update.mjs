// 插件自更新:三渠道检查——本地打包源目录 / npm registry / GitHub Releases,取最高版本;
// 面板一键下载(远程包先校验 integrity/大小)→ pnpm add → 按需重启桌面端。
// 只在「装在 profile 里」的副本上生效:repo 源码副本(packageRoot 不含 node_modules)不自我安装。
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, basename, dirname, isAbsolute } from 'node:path';
import { appendJsonl } from '../state.mjs';
import { probeRemoteChannels, downloadUpdateTgz } from './update-channels.mjs';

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
  let timer = null;
  let disposed = false;
  let busy = false;
  const state = {
    current: '', latest: '', available: false, tgz: '', phase: 'idle', error: '',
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
    const sourceDir = String(u.sourceDir || '').trim();
    const wantNpm = u.checkNpm !== false;
    const wantGithub = u.checkGithub !== false;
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
      const { candidates: remote, errors } = await probeRemoteChannels(fetchImpl, { npm: wantNpm, github: wantGithub });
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

  /** 面板「更新」:远程包先下载+校验到缓存,再 pnpm add;跑完需重启才生效。 */
  async function install() {
    if (state.phase === 'installed') return { ok: true, version: state.current, needRestart: true, channel: state.channel };
    if (busy) return { ok: false, error: 'busy' };
    if (!inProfile) return { ok: false, error: 'dev copy: self-install disabled' };
    busy = true;
    state.phase = 'installing';
    state.error = '';
    let step = '检查更新';
    try {
      await (checking || probe());
      if (!state.available) throw new Error(Object.values(state.channelErrors).join(' / ') || '没有可安装的新版本');
      step = '安装';
      const bins = deps.bins || runtimeBins();
      if (!bins || !existsSync(bins.node) || !existsSync(bins.pnpm)) throw new Error('未找到 DSH 的 Node 或 pnpm 运行环境');
      let target = state.tgz;
      if (!target || !existsSync(target)) {
        step = '下载更新';
        if (!downloads.length) throw new Error('未找到安装包');
        const cacheDir = deps.cacheDir || join(homedir(), '.dsh', 'soulmate', 'cache', 'updates');
        for (const candidate of downloads) {
          try {
            // A mirror must satisfy the original npm hash as well as its own metadata.
            target = await downloadUpdateTgz(fetchImpl, {
              ...candidate, integrity: downloads[0].integrity || candidate.integrity,
            }, cacheDir);
            state.channel = candidate.channel;
            break;
          } catch (err) {
            if (!err.retryDownload || candidate === downloads.at(-1)) throw err;
          }
        }
      }
      step = '安装';
      // Published bundles already contain the built client.
      const args = [bins.pnpm, 'add', '--ignore-scripts', ...await storeArgs(profileDir), target];
      await new Promise((resolve, reject) => {
        const child = spawnImpl(bins.node, args, { cwd: profileDir, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 300_000 });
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
          reject(new Error('pnpm add exited ' + (code ?? 1) + (reason ? ' · ' + reason : '')));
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
    if (process.platform !== 'win32' || !/DeepSeek Harness/i.test(name)) {
      logIt({ ok: false, execPath, reason: 'not-desktop' });
      return { ok: false, error: 'not the desktop app: restart the host manually' };
    }
    const cmd = `Start-Sleep -Seconds 2; Stop-Process -Name '${name.replace(/\.exe$/i, '')}' -Force -ErrorAction SilentlyContinue; Start-Sleep -Seconds 1; Start-Process -FilePath '${execPath}'`;
    const child = spawnImpl('powershell', ['-NoProfile', '-Command', cmd], { detached: true, stdio: 'ignore', windowsHide: true });
    if (child && typeof child.unref === 'function') child.unref();
    logIt({ ok: true, execPath, pid: child && child.pid });
    return { ok: true };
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
    if (timer) { clearInterval(timer); timer = null; }
  }

  return { begin, dispose, install, restart, status: () => ({ ...state, inProfile }), checkNow };
}