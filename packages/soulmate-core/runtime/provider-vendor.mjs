// Which vendor a route actually talks to, resolved from its configured baseURL.
//
// The model name is not a price source: `deepseek-v4.1-flash` reached through an
// `*.aliyuncs.com` route is billed at Alibaba Cloud's rate, not DeepSeek's. The host's
// `llm` service cannot answer this — `listProviders()` publishes only `{ id, name }`.
// The endpoint lives in the profile that configures the route, and `ctx.profileContext`
// names that file (`patchPath`). Its YAML is scanned for `providers.<route>.baseURL`
// alone: no general YAML parsing, no dependency, no network.
//
// Lives outside usage-runtime to keep that assembly file inside its line ceiling.
import { readFileSync, statSync } from 'node:fs';
import { vendorFromBaseUrl } from '../billing.mjs';
import { str } from '../small-utils.mjs';

/** Re-read at most this often when the file's mtime has not changed. */
const REREAD_MS = 30_000;

/** `key:`, `key: value`, `- key: value` — comments and quoting are handled by `scalar()`. */
const KEY_LINE = /^(\s*)(?:-\s+)?("[^"]+"|'[^']+'|[A-Za-z0-9_.$-]+):(?:\s+(.*))?$/;

/** A YAML scalar as text: unquoted, without a trailing comment. Empty for `~`/`null`. */
function scalar(raw) {
  let value = str(raw).trim();
  if (!value || value === '~' || value === 'null') return '';
  const quoted = /^(['"])([\s\S]*)\1$/.exec(value);
  if (quoted) return quoted[2];
  const comment = value.search(/\s#/);
  if (comment >= 0) value = value.slice(0, comment).trim();
  return value;
}

/**
 * Read `providers.<route>.baseURL` out of a profile patch.
 *
 * Only the block form the harness writes is recognised; an inline mapping
 * (`route: { baseURL: … }`) and `!!js` expressions are left to the caller's fallback.
 *
 * @param {string} text patch YAML
 * @returns {Map<string,string>} route id → baseURL (routes without one are omitted)
 */
export function parseProviderBaseUrls(text) {
  const map = new Map();
  if (typeof text !== 'string' || !text) return map;
  /** @type {{indent:number, key:string, route:boolean}[]} */
  const stack = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const match = KEY_LINE.exec(line);
    if (!match) continue;
    const indent = match[1].length;
    const key = scalar(match[2]);
    const value = match[3];
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack.length ? stack[stack.length - 1] : null;
    if (key === 'baseURL' && parent?.route) {
      const url = scalar(value);
      if (url && !/^!!/.test(url)) map.set(parent.key, url);
    }
    stack.push({
      indent,
      key,
      // A route is a key directly under `providers:` whose own body is a block.
      route: parent?.key === 'providers' && !str(value).trim(),
    });
  }
  return map;
}

/**
 * @param {{getProfileContext?:() => any, warn?:(...args:any[])=>void}} deps
 * @returns {(providerId:string) => string} vendor key, or '' when the route endpoint is unknown
 */
export function createProviderVendor({ getProfileContext, warn } = {}) {
  /** @type {{path:string, mtimeMs:number, at:number, map:Map<string,string>}|null} */
  let cache = null;

  const routes = () => {
    const profile = typeof getProfileContext === 'function' ? getProfileContext() : null;
    const path = str(profile?.patchPath);
    if (!path) return null;
    let mtimeMs = -1;
    try {
      mtimeMs = statSync(path).mtimeMs;
    } catch {
      return null;
    }
    const now = Date.now();
    if (cache && cache.path === path && cache.mtimeMs === mtimeMs && now - cache.at < REREAD_MS) {
      return cache.map;
    }
    try {
      const map = parseProviderBaseUrls(readFileSync(path, 'utf8'));
      cache = { path, mtimeMs, at: now, map };
      return map;
    } catch (err) {
      warn?.('provider baseURL probe failed', err);
      return null;
    }
  };

  function vendorOf(providerId) {
    const id = str(providerId).trim();
    if (!id) return '';
    try {
      const endpoint = routes()?.get(id);
      // The built-in account adapter normally has no user-supplied endpoint.
      // If an explicit endpoint exists, it takes precedence over the route name.
      if (endpoint) return vendorFromBaseUrl(endpoint);
      return id === 'deepseek-account' ? 'deepseek' : '';
    } catch (err) {
      warn?.('provider baseURL probe failed', err);
      return '';
    }
  }
  // A change to the route table can change the price of legacy rows without a vendor.
  vendorOf.revision = () => {
    try { return JSON.stringify([...(routes() || [])]); } catch { return ''; }
  };
  return vendorOf;
}
