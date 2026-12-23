import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSelfUpdate, cmpVer } from '../packages/soulmate-core/runtime/self-update.mjs';

/**
 * 自更新:版本比较 / 源目录扫描 / profile 守卫 / 一键 pnpm add / 桌面端自重启。
 */

function fakeSpawn(exitCode = 0) {
  const calls = [];
  const impl = (exe, args, opts) => {
    const handlers = {};
    const child = {
      exe, args, opts,
      once(ev, fn) { handlers[ev] = fn; return child; },
      unref() { child.unrefed = true; return child; },
    };
    calls.push(child);
    queueMicrotask(async () => {
      const version = /soulmate-([\d.]+)\.tgz$/.exec(args.at(-1))?.[1];
      if (exitCode === 0 && version) {
        const name = 'dsh-plugin-whale-soulmate';
        await writeFile(join(opts.cwd, 'node_modules', name, 'package.json'), JSON.stringify({ name, version }));
      }
      handlers.exit?.(exitCode);
    });
    return child;
  };
  return { impl, calls };
}

async function env({ version = '0.2.119', inProfile = true, source = true, cfg = {} } = {}) {
  const base = await mkdtemp(join(tmpdir(), 'sm-selfupd-'));
  const pkgRoot = inProfile
    ? join(base, 'profile', 'node_modules', 'dsh-plugin-whale-soulmate')
    : join(base, 'repo');
  await mkdir(pkgRoot, { recursive: true });
  await writeFile(join(pkgRoot, 'package.json'), JSON.stringify({ name: 'dsh-plugin-whale-soulmate', version }));
  const src = join(base, 'source');
  await mkdir(src, { recursive: true });
  if (source) {
    await writeFile(join(src, 'dsh-plugin-whale-soulmate-0.2.119.tgz'), 'x');
    await writeFile(join(src, 'dsh-plugin-whale-soulmate-0.2.120.tgz'), 'x');
    await writeFile(join(src, 'unrelated-1.0.0.tgz'), 'x');
  }
  const conf = { update: { enabled: true, sourceDir: src, intervalSec: 3600, checkNpm: false, checkGithub: false }, ...cfg };
  return { base, pkgRoot, src, conf };
}

const tick = () => new Promise((r) => setTimeout(r, 30));

test('self-update: cmpVer orders semver numerically', () => {
  assert.equal(cmpVer('0.2.120', '0.2.119'), 1);
  assert.equal(cmpVer('0.2.9', '0.2.10'), -1);
  assert.equal(cmpVer('1.0.0', '1.0.0'), 0);
});

test('self-update: poll finds the newest matching tarball above installed version', async () => {
  const { pkgRoot, src, conf } = await env();
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot, warn: () => {} });
  await su.begin();
  await tick();
  const st = su.status();
  assert.equal(st.current, '0.2.119');
  assert.equal(st.latest, '0.2.120');
  assert.equal(st.available, true);
  assert.ok(st.tgz.endsWith('dsh-plugin-whale-soulmate-0.2.120.tgz'));
  su.dispose();
});

test('self-update: up-to-date or empty source or disabled → not available', async () => {
  const a = await env({ version: '0.2.120' });
  const suA = createSelfUpdate({ getConfig: async () => a.conf, packageRoot: a.pkgRoot, warn: () => {} });
  await suA.begin(); await tick();
  assert.equal(suA.status().available, false);
  suA.dispose();
  const b = await env({ source: false });
  const suB = createSelfUpdate({ getConfig: async () => b.conf, packageRoot: b.pkgRoot, warn: () => {} });
  await suB.begin(); await tick();
  assert.equal(suB.status().available, false);
  suB.dispose();
  const c = await env();
  c.conf.update.enabled = false;
  const suC = createSelfUpdate({ getConfig: async () => c.conf, packageRoot: c.pkgRoot, warn: () => {} });
  await suC.begin(); await tick();
  assert.equal(suC.status().available, false);
  suC.dispose();
});

test('self-update: dev copy (no node_modules in path) never self-installs', async () => {
  const { pkgRoot, conf } = await env({ inProfile: false });
  const { impl, calls } = fakeSpawn();
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot, warn: () => {}, spawnImpl: impl, bins: { node: process.execPath, pnpm: join(pkgRoot, 'package.json') } });
  await su.begin(); await tick();
  assert.equal(su.status().available, false);
  assert.equal(su.status().inProfile, false);
  const r = await su.install();
  assert.equal(r.ok, false);
  assert.equal(calls.length, 0);
  su.dispose();
});

test('self-update: install runs pnpm add in the profile dir and flips to installed', async () => {
  const { pkgRoot, conf } = await env();
  const { impl, calls } = fakeSpawn(0);
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot, warn: () => {}, spawnImpl: impl, bins: { node: process.execPath, pnpm: join(pkgRoot, 'package.json') } });
  await su.begin(); await tick();
  const r = await su.install();
  assert.equal(r.ok, true);
  assert.equal(r.needRestart, true);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.includes('add'));
  assert.ok(calls[0].args.some((a) => a.endsWith('dsh-plugin-whale-soulmate-0.2.120.tgz')));
  assert.equal(calls[0].opts.cwd, join(pkgRoot, '..', '..'));
  const st = su.status();
  assert.equal(st.phase, 'installed');
  assert.equal(st.current, '0.2.120');
  assert.equal(st.available, false);
  su.dispose();
});

test('self-update: pnpm failure surfaces error phase and retry is possible', async () => {
  const { pkgRoot, conf } = await env();
  const { impl } = fakeSpawn(1);
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot, warn: () => {}, spawnImpl: impl, bins: { node: process.execPath, pnpm: join(pkgRoot, 'package.json') } });
  await su.begin(); await tick();
  const r = await su.install();
  assert.equal(r.ok, false);
  assert.equal(su.status().phase, 'error');
  assert.ok(su.status().error.includes('exited 1'));
  su.dispose();
});

test('self-update: restart only self-restarts the desktop exe host', async () => {
  if (process.platform !== 'win32') {
    console.log(`skip: self-update restart requires win32 (got ${process.platform})`);
    return;
  }
  const { pkgRoot, conf } = await env();
  const { EventEmitter } = await import('node:events');
  const { PassThrough } = await import('node:stream');
  const calls = [];
  const impl = (exe,args,opts)=>{
    const child=Object.assign(new EventEmitter(), {exe,args,opts,stdin:new PassThrough(),stdout:new PassThrough(),unref(){}});
    calls.push(child);
    queueMicrotask(()=>child.stdout.write('READY 1234\r\n'));
    return child;
  };
  const su = createSelfUpdate({
    getConfig: async () => conf, packageRoot: pkgRoot, warn: () => {}, spawnImpl: impl,
    execPath: 'C:/Program Files/DSH/DeepSeek Harness.exe',
  });
  const r = await su.restart();
  assert.equal(r.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].exe, 'powershell.exe');
  assert.equal(calls[0].opts.env.ELECTRON_RUN_AS_NODE,undefined);
  assert.equal(String(calls[0].stdin.read()),'GO\n');
  await su.restart();
  assert.equal(calls.length,1);
  assert.match(calls[0].args.at(-1),/ShellExecute/);
  assert.doesNotMatch(calls[0].opts.env.SOULMATE_RESTART_WORKER,/Stop-Process -Name/);
  assert.equal(calls[0].opts.detached, false);
  assert.ok(calls[0].opts.env.SOULMATE_RESTART_WORKER.includes('Stop-Process'));
  assert.ok(calls[0].opts.env.SOULMATE_RESTART_WORKER.includes('Start-Process'));
  su.dispose();
  const su2 = createSelfUpdate({
    getConfig: async () => conf, packageRoot: pkgRoot, warn: () => {}, spawnImpl: impl,
    execPath: 'C:/Program Files/nodejs/node.exe',
  });
  assert.equal((await su2.restart()).ok, false);
  su2.dispose();
});
test('self-update: checkNow forces a fresh probe and update-check route returns latest state', async () => {
  const e = await env({ version: '0.2.119' });
  const su = createSelfUpdate({ getConfig: async () => e.conf, packageRoot: e.pkgRoot, warn: () => {} });
  await su.begin();
  assert.equal(typeof su.checkNow, 'function');
  // 源目录后放一个更新包：status 缓存不变，checkNow 后立即可见
  await writeFile(join(e.src, 'dsh-plugin-whale-soulmate-0.2.121.tgz'), 'x');
  assert.equal(su.status().latest, '0.2.120', 'status 只读缓存');
  await su.checkNow();
  assert.equal(su.status().latest, '0.2.121');
  assert.equal(su.status().available, true);
  su.dispose();

  const { updateRoutes } = await import('../packages/soulmate-core/routes/update-routes.mjs');
  const routes = updateRoutes({ selfUpdate: { status: () => ({ current: '0.2.119', latest: '0.2.121', available: true }), checkNow: async () => {} } });
  const check = routes.find((r) => r.paths.includes('/dsh-soulmate/api/update-check'));
  assert.ok(check && check.method === 'POST');
  const out = await check.handler({});
  const body = JSON.parse(out.body);
  assert.equal(body.ok, true);
  assert.equal(body.latest, '0.2.121');
});

test('self-update: reuse existing store, serialize double clicks and keep restart state', async () => {
  const { base, pkgRoot, conf } = await env();
  const store = join(base, 'custom cache');
  await mkdir(join(store, 'v11'), { recursive: true });
  await writeFile(join(pkgRoot, '..', '.modules.yaml'), JSON.stringify({ storeDir: join(store, 'v11') }));
  const { impl, calls } = fakeSpawn();
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot, spawnImpl: impl,
    bins: { node: process.execPath, pnpm: process.execPath } });
  const [first, second] = await Promise.all([su.install(), su.install()]);
  assert.equal(first.ok, true);
  assert.equal(second.error, 'busy');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args.slice(2, -1), ['--ignore-scripts', '--store-dir', store]);
  await su.checkNow();
  assert.equal(su.status().phase, 'installed');
  su.dispose();
});

test('self-update: launch failure is retryable and pnpm errors do not expose raw output', async () => {
  const { pkgRoot, conf } = await env();
  const { EventEmitter } = await import('node:events');
  let count = 0;
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot,
    bins: { node: process.execPath, pnpm: process.execPath }, spawnImpl() {
      if (!count++) throw new Error('launch failed');
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      queueMicrotask(() => {
        child.stdout.emit('data', '[ERR_PNPM_UNEXPECTED_STORE] private output');
        child.emit('close', 1);
      });
      return child;
    } });
  assert.match((await su.install()).error, /launch failed/);
  const result = await su.install();
  assert.match(result.error, /ERR_PNPM_UNEXPECTED_STORE/);
  assert.doesNotMatch(result.error, /private output/);
  await su.checkNow();
  assert.equal(su.status().phase, 'idle');
  su.dispose();
});

test('self-update: exit 0 with old files is not success', async () => {
  const { pkgRoot, conf } = await env();
  const su = createSelfUpdate({ getConfig: async () => conf, packageRoot: pkgRoot,
    bins: { node: process.execPath, pnpm: process.execPath },
    spawnImpl: () => ({ once(event, fn) { if (event === 'exit') queueMicrotask(() => fn(0)); } }),
  });
  const result = await su.install();
  assert.equal(result.ok, false);
  assert.match(result.error, /核对安装结果失败/);
  assert.equal(su.status().current, '0.2.119');
  assert.equal(su.status().phase, 'error');
});

test('local import requires a correct name, newer version, confirmation and unchanged content', async t => {
  const {execFileSync}=await import('node:child_process');
  const {rm, readdir}=await import('node:fs/promises');
  const {base,pkgRoot,conf}=await env();
  t.after(()=>rm(base,{recursive:true,force:true,maxRetries:4,retryDelay:80}));
  const file=join(base,'test package.tgz');
  await mkdir(join(base,'package'));
  async function pack(name,version){
    await writeFile(join(base,'package','package.json'),JSON.stringify({name,version}));
    execFileSync('tar',['-czf',file,'package'],{cwd:base,windowsHide:true});
  }
  let runs=0;
  const su=createSelfUpdate({packageRoot:pkgRoot,cacheDir:base,getConfig:async()=>conf,
    choosePackage:async()=>file, bins:{node:process.execPath,pnpm:process.execPath},
    spawnImpl(){runs++;throw Error('unexpected');}});
  await pack('wrong','0.2.120');
  await assert.rejects(su.prepareImport(),/损坏/);
  await pack('dsh-plugin-whale-soulmate','0.2.119');
  await assert.rejects(su.prepareImport(),/更新/);
  await pack('dsh-plugin-whale-soulmate','0.2.120');
  const prepared=await su.prepareImport();
  assert.equal(prepared.version,'0.2.120');
  assert.equal(prepared.digest.length,64);
  assert.equal(prepared.target,undefined);
  assert.equal((await su.install('bad')).ok,false);
  assert.ok((await readdir(join(base,'imports'))).includes(prepared.token));
  await writeFile(join(base,'imports',prepared.token,'soulmate.tgz'),'changed');
  assert.match((await su.install(prepared.token)).error,/变化/);
  assert.equal(runs,0);
  su.dispose();
});
