// Remote update channels for self-update: npm registry + GitHub Releases.
// Both are read-only JSON probes; the install step downloads the tarball to a local
// cache and verifies it (npm sha512 integrity / GitHub asset byte size) before pnpm add.
// Network is injectable (fetchImpl) so everything is testable offline. On machines
// behind a proxy, plain fetch may fail — the caller surfaces that honestly and the
// local-sourceDir channel keeps working.

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cmpVer } from './self-update.mjs';

export const NPM_REGISTRY_URL = 'https://registry.npmjs.org/dsh-plugin-whale-soulmate';
export const GH_RELEASES_URL = 'https://api.github.com/repos/JasperGuWP/dsh-plugin-whale-soulmate/releases?per_page=10';
export const registries = Object.freeze({
  npm: 'https://registry.npmjs.org',
  npmmirror: 'https://registry.npmmirror.com',
  tencent: 'https://mirrors.cloud.tencent.com/npm',
});
export const modes = ['auto', 'official', ...Object.keys(registries), 'github'];
const PROBE_TIMEOUT_MS = 8000;
const DOWNLOAD_TIMEOUT_MS = 300_000;
const MAX_TGZ_BYTES = 64 * 1024 * 1024;

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    headers: { accept: 'application/json', 'user-agent': 'soulmate-self-update' },
  });
  if (!res || !res.ok) throw new Error(`HTTP ${res?.status || '?'}`);
  return res.json();
}

/** npm: dist-tags.latest + that version's tarball URL and sha512 integrity. */
export async function probeNpm(fetchImpl, { registryUrl = NPM_REGISTRY_URL } = {}) {
  const doc = await getJson(fetchImpl, registryUrl);
  const latest = String(doc?.['dist-tags']?.latest || '').trim();
  const ver = doc?.versions?.[latest];
  const tarball = String(ver?.dist?.tarball || '').trim();
  if (!/^\d+(?:\.\d+){2}$/.test(latest) || !tarball) return { ok: false, error: 'npm: no latest version' };
  return {
    ok: true,
    channel: 'npm',
    version: latest,
    url: tarball,
    integrity: String(ver?.dist?.integrity || ''),
    bytes: 0,
  };
}

/** GitHub: newest non-draft release that carries the plugin tgz asset. */
export async function probeGithub(fetchImpl, { releasesUrl = GH_RELEASES_URL } = {}) {
  const list = await getJson(fetchImpl, releasesUrl);
  let best = null;
  for (const rel of Array.isArray(list) ? list : []) {
    if (rel?.draft || rel?.prerelease) continue;
    const version = String(rel.tag_name || '').replace(/^v/, '');
    const asset = (rel.assets || []).find((a) => a?.name === 'dsh-plugin-whale-soulmate-' + version + '.tgz');
    if (!asset || !/^\d+(\.\d+)*$/.test(version)) continue;
    if (!best || cmpVer(version, best.version) > 0) {
      best = {
        ok: true,
        channel: 'github',
        version,
        url: String(asset.browser_download_url || ''),
        bytes: Number(asset.size) || 0,
        integrity: '', digest: asset.digest || '',
      };
    }
  }
  return best || { ok: false, error: 'github: no release with a plugin tgz' };
}

/**
 * Probe every enabled remote channel; one failure never sinks the others.
 * Returns { candidates: [...ok results], errors: { channel: message } }.
 */
function diagnosticError(err) {
  const code = err?.cause?.code || err?.code || '';
  if (err?.name === 'TimeoutError' || /TIMEOUT|ETIMEDOUT/.test(code)) return '连接超时，请检查网络或代理';
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return '域名解析失败，请检查 DNS';
  if (/CERT|TLS|SSL/.test(code)) return '证书验证失败，请检查代理和系统时间';
  if (/ECONNREFUSED|ECONNRESET/.test(code)) return '连接被拒绝或中断';
  if (/^HTTP \d+$/.test(err?.message)) return err.message;
  if (err?.message === 'ECONNREFUSED') return 'ECONNREFUSED · 连接被拒绝';
  if (err?.message === 'offline') return 'offline';
  return '连接或响应异常，请检查网络与代理';
}

export async function probeRemoteChannels(fetchImpl, { npm = true, github = true, mode = 'official', diagnose = false } = {}) {
  if (!modes.includes(mode)) throw new Error('请选择内置更新源');
  const errors = {}, timings = {}, candidates = [];
  async function run(names) {
    const results = await Promise.all(names.map(async channel => {
      const started = Date.now();
      try {
        const info = channel === 'github' ? await probeGithub(fetchImpl)
          : await probeNpm(fetchImpl, {registryUrl: registries[channel] + '/dsh-plugin-whale-soulmate'});
        if (!info.ok || !info.url) { errors[channel] = '暂无有效版本'; return; }
        if (channel !== 'github') {
          if (!info.integrity?.startsWith('sha512-')) { errors[channel] = '缺少完整性校验'; return; }
          if (channel !== 'npm') {
            info.url = registries[channel] + '/dsh-plugin-whale-soulmate/-/dsh-plugin-whale-soulmate-' + info.version + '.tgz';
          }
        }
        return { ...info, channel };
      } catch (err) { errors[channel] = diagnosticError(err); }
      finally { timings[channel] = Date.now() - started; }
    }));
    candidates.push(...results.filter(Boolean));
  }
  const mirrors = ['npmmirror', 'tencent'];
  if (diagnose) await run(['npm', 'github', ...mirrors]);
  else if (mode === 'auto' || mode === 'official') {
    await run([...(npm ? ['npm'] : []), ...(github ? ['github'] : [])]);
    if (npm && mode === 'auto' && errors.npm) await run(mirrors);
  } else await run([mode]);
  return { candidates, errors, timings };
}

/** sha512 SRI (`sha512-<base64>`) check for npm tarballs. Empty integrity = skip. */
export function verifyIntegrity(bytes, integrity) {
  const m = /^sha512-(.+)$/.exec(String(integrity || ''));
  if (!m) return !integrity;
  const actual = createHash('sha512').update(bytes).digest('base64');
  return actual === m[1];
}

/**
 * Download a remote tarball into cacheDir and verify it. Returns the local path.
 * npm: sha512 integrity must match. GitHub: byte size must match the asset record.
 */
export async function downloadUpdateTgz(fetchImpl, candidate, cacheDir) {
  if (!candidate?.url || !candidate.url.startsWith('https://')) {
    throw new Error('update download requires an https url');
  }
  if (!/^\d+(?:\.\d+){2}$/.test(candidate.version)) throw new Error('invalid release version');
  let bytes;
  try {
    const res = await fetchImpl(candidate.url, {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      redirect: 'follow',
    });
    if (!res?.ok) throw new Error('HTTP ' + (res?.status || '?'));
    if (Number(res.headers?.get('content-length')) > MAX_TGZ_BYTES) throw new Error('update tarball too large');
    bytes = Buffer.from(await res.arrayBuffer());
  } catch (cause) {
    throw Object.assign(new Error('下载中断：' + cause.message), { retryDownload: true });
  }
  if (!bytes.length) throw new Error('update download empty');
  if (bytes.length > MAX_TGZ_BYTES) throw new Error('update tarball too large');
  if (candidate.channel !== 'github' && !candidate.integrity) throw new Error('缺少 npm 完整性校验信息');
  if (candidate.digest && candidate.digest !== 'sha256:' + createHash('sha256').update(bytes).digest('hex')) {
    throw new Error('GitHub SHA256 校验失败');
  }
  if (candidate.integrity && !verifyIntegrity(bytes, candidate.integrity)) {
    throw new Error('npm tarball sha512 integrity mismatch');
  }
  if (candidate.channel === 'github' && candidate.bytes && bytes.length !== candidate.bytes) {
    throw new Error(`github asset size mismatch (${bytes.length} != ${candidate.bytes})`);
  }
  const file = join(cacheDir, `dsh-plugin-whale-soulmate-${candidate.version}.tgz`);
  await mkdir(cacheDir, { recursive: true });
  await writeFile(file, bytes);
  return file;
}