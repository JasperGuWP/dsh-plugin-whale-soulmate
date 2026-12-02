// Server-only mount point for the official QQ bot.
//
// The bundle patch loads the QQ bot through this subpath instead of the package
// root. The host's client registry only loads a browser surface when
// `<spec>/package.json` resolves, so rooting the patch at the official package
// made DSH also mount its standalone sidebar (id `im-qqbot`). Soulmate ships its
// own QQ column that drives the same `/qqbot/im-qqbot/*` routes, so the extra
// sidebar is redundant.
//
// The official node half stays authoritative: routes, QR binding, credential
// persistence and message routing all still come from upstream. Soulmate only
// wraps apply to keep each QQ step on the model last picked in the DSH
// conversation picker.
import { apply as applyOfficial } from '@tencent-connect/dsh-qqbot'
import { QQBot } from '@tencent-connect/qqbot-nodejs'
import { mkdir, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { installQqModelSync } from './qqbot-model-sync.mjs'
import { startQqMsgIdMirror } from './qqbot-msgid-mirror.mjs'
import { installQqInboundMirror, installQqBotEventMirror } from './qqbot-inbound-mirror.mjs'
import { installQqArchiveGuard } from './qqbot-archive-guard.mjs'
import { createQqWorkspaceGrouping, resolveQqCwd } from './qqbot-workspace.mjs'

export { name, inject, Config } from '@tencent-connect/dsh-qqbot'

export async function apply(ctx, config) {
  installQqModelSync(ctx)
  // Archived QQ sessions must not silently die: rebuild (fork, memory carried) before
  // the official getOrCreate reuses them. Patch the prototype before any manager exists.
  const guardOk = await installQqArchiveGuard(ctx.logger)
  // Mirror the official SDK's in-memory reply-id cache to disk so the proactive
  // sender can use REAL QQ msg_ids (the session transcript only has DSH-internal ids,
  // which the platform rejects with "msg_id 无效或越权").
  startQqMsgIdMirror(ctx, QQBot)
  // Full inbound mirror (text + attachments + nicknames, real-time) — the bridge's
  // primary source, replacing 2-minute zstd transcript polling.
  installQqInboundMirror(ctx, QQBot)
  // Lifecycle (GROUP_ADD_ROBOT / FRIEND_ADD / …) + button interactions → disk journal.
  installQqBotEventMirror(ctx, QQBot)
  // New QQ sessions should run DSH's 创造模式 (cordis), same as the soulmate window.
  // Per-peer /preset overrides still win; this only sets the default for new sessions.
  await applyOfficial(ctx, { ...config, preset: config?.preset || 'cordis' })
  // QQ sessions are created under ~/.dsh-qqbot/workspace and never grouped, so they
  // land in「未分组」. Give them their own workspace (host requires cwd match) and keep
  // newly bound / fork-rebuilt sessions attached.
  const grouping = createQqWorkspaceGrouping({
    ctx,
    warn: (...a) => ctx.logger?.warn?.(...a),
    cwd: resolveQqCwd(config?.cwd),
  })
  const grouped = await (async () => {
    // The workspace registry starts after this plugin loads; retry briefly so the
    // first grouping pass lands once the registry is actually available.
    let last = null
    for (let attempt = 0; attempt < 10; attempt++) {
      last = await grouping.groupOnce().catch((err) => ({ ok: false, reason: String(err?.message || err) }))
      if (last?.ok && last.workspaceId) return last
      await new Promise((r) => { const t = setTimeout(r, 2000); t.unref?.() })
    }
    return last
  })()
  const groupTimer = setInterval(() => { grouping.groupOnce().catch(() => {}) }, 60_000)
  groupTimer.unref?.()
  try {
    const homePath = typeof ctx.get === 'function' ? ctx.get('dshHomePath') : undefined
    if (typeof homePath === 'function') {
      const dir = homePath('soulmate', 'logs')
      await mkdir(dir, { recursive: true })
      await appendFile(join(dir, 'qq-archive-guard.jsonl'),
        `${JSON.stringify({ at: new Date().toISOString(), installed: guardOk, grouped: grouped?.attached ?? 0, workspaceId: grouped?.workspaceId ?? '', reason: grouped?.reason ?? '' })}\n`, 'utf8')
    }
  } catch { /* journal is best-effort */ }
}
