// Group the official QQ bot's DSH sessions into a real workspace instead of「未分组」.
//
// dsh-qqbot creates every peer session with cwd = ~/.dsh-qqbot/workspace and never
// attaches it to a workspace, so QQ conversations pile up under「未分组」in the DSH
// sidebar. The host only lets a session join a workspace whose path equals the
// session's canonical cwd, so QQ sessions cannot join soulmate's plugin-sessions
// group — they need their own workspace rooted at the QQ agent cwd. This module
// ensures that workspace and attaches every session bound in model-prefs.json
// (current bindings, including archive-guard fork children), on load and periodically.

import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const QQ_PREF_PATH = join(homedir(), '.dsh-qqbot', 'model-prefs.json');
export const QQ_DEFAULT_CWD = join(homedir(), '.dsh-qqbot', 'workspace');

const normPath = (p) => String(p || '').replace(/[/\\]+$/, '').toLowerCase();

/** Session ids currently bound to QQ peers (values of prefs.sessionIds). */
export function qqSessionIdsFromPrefs(prefs) {
  const map = prefs && typeof prefs.sessionIds === 'object' && prefs.sessionIds !== null ? prefs.sessionIds : {};
  return [...new Set(Object.values(map).filter((v) => typeof v === 'string' && v.trim()))];
}

export function createQqWorkspaceGrouping({ ctx, warn, title = 'QQ消息', prefsPath = QQ_PREF_PATH, cwd = QQ_DEFAULT_CWD } = {}) {
  const logWarn = typeof warn === 'function' ? warn : () => {};
  const registry = () => {
    if (typeof ctx?.get === 'function') {
      const viaGet = ctx.get('workspaceRegistry');
      if (viaGet) return viaGet;
    }
    return ctx?.workspaceRegistry;
  };

  const ensureWorkspace = async () => {
    const reg = registry();
    if (!reg || typeof reg.list !== 'function') return null;
    const target = normPath(cwd);
    let list = [];
    try { list = Array.isArray(reg.list()) ? reg.list() : []; } catch { return null; }
    let found = list.find((w) => normPath(w?.path) === target) || null;
    if (!found && typeof reg.create === 'function') {
      try {
        found = await reg.create(cwd, title);
      } catch (err) {
        logWarn('qq workspace create failed', err);
        return null;
      }
    }
    if (found && String(found.title || '').trim() !== title && typeof found.setTitle === 'function') {
      try { await found.setTitle(title); } catch (err) { logWarn('qq workspace rename failed', err); }
    }
    return found;
  };

  /** Attach all QQ-bound sessions to the QQ workspace. Idempotent. */
  const groupOnce = async () => {
    const reg = registry();
    if (!reg) return { ok: false, reason: 'no-registry', attached: 0 };
    let prefs = null;
    try { prefs = JSON.parse(await readFile(prefsPath, 'utf8')); } catch { prefs = null; }
    const ids = qqSessionIdsFromPrefs(prefs);
    if (!ids.length) return { ok: true, attached: 0, reason: 'no-prefs' };
    const ws = await ensureWorkspace();
    if (!ws || typeof ws.attachSession !== 'function') return { ok: false, reason: 'no-workspace', attached: 0 };
    const members = new Set(Array.isArray(ws.sessionIds) ? ws.sessionIds : []);
    let attached = 0;
    for (const id of ids) {
      if (members.has(id)) continue;
      try {
        await ws.attachSession(id);
        members.add(id);
        attached += 1;
      } catch (err) {
        // cwd mismatch / unknown session: leave it ungrouped rather than fail the pass.
        logWarn(`qq workspace attach ${id} failed`, err);
      }
    }
    return { ok: true, attached, workspaceId: ws.id };
  };

  return { ensureWorkspace, groupOnce };
}

/**
 * Attach a single QQ session to the QQ workspace immediately (used right after the
 * archive guard fork-rebuilds or the bot opens a session), so a brand-new child never
 * sits in「未分组」waiting for the periodic pass.
 */
export async function attachQqSessionById(ctx, sessionId, { cwd = QQ_DEFAULT_CWD, title = 'QQ消息', warn } = {}) {
  const id = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!id) return { ok: false, reason: 'no-session' };
  const grouping = createQqWorkspaceGrouping({ ctx, warn, cwd, title });
  const ws = await grouping.ensureWorkspace();
  if (!ws || typeof ws.attachSession !== 'function') return { ok: false, reason: 'no-workspace' };
  if (Array.isArray(ws.sessionIds) && ws.sessionIds.includes(id)) return { ok: true, attached: 0 };
  try {
    await ws.attachSession(id);
    return { ok: true, attached: 1 };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err) };
  }
}

/** Resolve the QQ agent cwd the same way dsh-qqbot does (config.cwd wins). */
export function resolveQqCwd(configCwd) {
  return configCwd ? resolve(configCwd) : QQ_DEFAULT_CWD;
}