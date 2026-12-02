// Keep the official QQ bot alive when its DSH session is archived.
//
// The host's ArchivedSessionGate rejects every model step on an archived Session,
// but dsh-qqbot's SessionManager.getOrCreate happily returns the cached live record
// (or resumes the persisted id) for that archived Session — so QQ messages go in and
// nothing ever answers ("归档后就不记得了"). Soulmate already rotates its own dedicated
// window on archive; this brings the same behaviour to the upstream QQ bot without
// forking the package: wrap getOrCreate so an archived bound Session is rebuilt via
// fork (transcript carried into a fresh, unarchived child) before the normal open path.
//
// The wrap is a prototype patch applied once, before applyOfficial constructs any
// SessionManager. It is defensive: any failure falls through to the original behaviour
// so a guard bug can never make QQ worse than it already was.

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { attachQqSessionById, resolveQqCwd } from './qqbot-workspace.mjs';

const require = createRequire(import.meta.url);

/** Resolve the upstream SessionManager class through the installed package layout. */
export async function loadQqSessionManager() {
  // Prefer the bare deep subpath: inside the DSH host the bundle loader resolves it
  // (and supplies the host-only peer deps). Plain Node enforces the exports map and
  // lacks those peers, so fall back to the absolute file URL for tooling/tests.
  try {
    const mod = await import('@tencent-connect/dsh-qqbot/lib/session/session-manager.js');
    if (mod?.SessionManager) return mod.SessionManager;
  } catch { /* fall through to absolute path */ }
  const pkgPath = require.resolve('@tencent-connect/dsh-qqbot/package.json');
  const file = join(dirname(pkgPath), 'lib', 'session', 'session-manager.js');
  const mod = await import(pathToFileURL(file).href);
  return mod.SessionManager;
}

const archivedIdsOf = (ctx) => {
  try {
    const reg = typeof ctx?.get === 'function' ? ctx.get('workspaceRegistry') : ctx?.workspaceRegistry;
    const list = reg?.archivedSessionIds;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/**
 * Wrap SessionManager.prototype.getOrCreate once.
 * @param {Function} SessionManager upstream class
 * @param {(ctx:object)=>string[]} [readArchived] injectable archive reader (tests)
 * @returns {boolean} whether the wrap was installed
 */
export function patchSessionManagerArchive(SessionManager, readArchived = archivedIdsOf) {
  const proto = SessionManager?.prototype;
  if (!proto || typeof proto.getOrCreate !== 'function') return false;
  if (proto.getOrCreate.__soulmateArchiveGuard) return false;

  const original = proto.getOrCreate;
  const wrapped = async function getOrCreate(scope, peerId, senderId, replyTarget) {
    try {
      const key = this.sessionKey(scope, peerId);
      const archived = readArchived(this.ctx);
      const isArchived = (id) => Boolean(id) && archived.includes(id);
      const existing = this.sessions?.get?.(key);
      if (existing && isArchived(existing.sessionId)) {
        // Live record points at an archived Session: fork it into a fresh seeded child
        // (memory carried) so the archived parent stays archived and QQ keeps answering.
        try {
          await this.rebuildSession(existing, {});
        } catch {
          // Fork unavailable (no completed turn / old host): drop the record so the
          // normal open path builds a new Session instead of reusing the dead one.
          this.sessions?.delete?.(key);
        }
      } else if (!existing && isArchived(this.currentSessionId?.(key))) {
        // Evicted record but prefs still bind the peer to an archived Session: clear the
        // binding so openSession creates a fresh Session rather than resuming the dead one.
        try { this.modelResolver?.clearSessionId?.(key); } catch { /* fall through */ }
      }
    } catch {
      // Guard must never break the QQ turn it was protecting.
    }
    const record = await original.call(this, scope, peerId, senderId, replyTarget);
    // Whatever session the bot ends up on (reused / forked / brand-new) must be grouped
    // immediately — a fresh child left to the periodic pass shows up in「未分组」first.
    try {
      await attachQqSessionById(this.ctx, record?.sessionId, { cwd: resolveQqCwd(this.config?.cwd) });
    } catch { /* grouping is best-effort */ }
    return record;
  };
  wrapped.__soulmateArchiveGuard = true;
  proto.getOrCreate = wrapped;
  return true;
}

/** Load + patch in one step; returns whether the guard is active. */
export async function installQqArchiveGuard(logger) {
  try {
    const SessionManager = await loadQqSessionManager();
    const ok = patchSessionManagerArchive(SessionManager);
    logger?.info?.(`im-qqbot: archive guard ${ok ? 'installed' : 'already present'}`);
    return ok;
  } catch (err) {
    logger?.warn?.(`im-qqbot: archive guard unavailable: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}