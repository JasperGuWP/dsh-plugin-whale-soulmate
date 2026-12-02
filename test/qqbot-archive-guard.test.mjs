import test from 'node:test';
import assert from 'node:assert/strict';
import { patchSessionManagerArchive } from '../packages/soulmate-core/qqbot-archive-guard.mjs';

class FakeManager {
  constructor(ctx) {
    this.ctx = ctx;
    this.sessions = new Map();
    this.rebuilt = [];
    this.cleared = [];
    this._current = {};
    const self = this;
    this.modelResolver = { clearSessionId(k) { self.cleared.push(k); delete self._current[k]; } };
  }
  sessionKey(scope, peer) { return `${scope}:${peer}`; }
  currentSessionId(key) { return this._current[key]; }
  async rebuildSession(record) {
    this.rebuilt.push(record.sessionId);
    if (this.rebuildThrows) throw new Error('fork unavailable');
    record.sessionId = `child-of-${record.sessionId}`;
  }
  async getOrCreate(scope, peer) {
    const key = this.sessionKey(scope, peer);
    const existing = this.sessions.get(key);
    if (existing) return existing;
    return { sessionId: this.currentSessionId(key) || 'fresh', key };
  }
}

const ctxWith = (archived) => ({ get: (k) => (k === 'workspaceRegistry' ? { archivedSessionIds: archived } : undefined) });

test('qq archive guard: live archived record is fork-rebuilt before reuse', async () => {
  patchSessionManagerArchive(FakeManager);
  const m = new FakeManager(ctxWith(['sess-archived']));
  const record = { sessionId: 'sess-archived' };
  m.sessions.set('c2c:peer', record);
  const out = await m.getOrCreate('c2c', 'peer');
  assert.deepEqual(m.rebuilt, ['sess-archived']);
  assert.equal(out.sessionId, 'child-of-sess-archived');
  assert.equal(m.cleared.length, 0);
});

test('qq archive guard: evicted record bound to archived id clears the binding', async () => {
  const m = new FakeManager(ctxWith(['sess-archived']));
  m._current['c2c:peer'] = 'sess-archived';
  const out = await m.getOrCreate('c2c', 'peer');
  assert.deepEqual(m.cleared, ['c2c:peer']);
  assert.equal(out.sessionId, 'fresh');
  assert.equal(m.rebuilt.length, 0);
});

test('qq archive guard: unarchived sessions are untouched', async () => {
  const m = new FakeManager(ctxWith([]));
  const record = { sessionId: 'sess-live' };
  m.sessions.set('c2c:peer', record);
  const out = await m.getOrCreate('c2c', 'peer');
  assert.equal(out.sessionId, 'sess-live');
  assert.equal(m.rebuilt.length, 0);
  assert.equal(m.cleared.length, 0);
});

test('qq archive guard: fork failure drops the record instead of reusing the dead one', async () => {
  const m = new FakeManager(ctxWith(['sess-archived']));
  m.rebuildThrows = true;
  m.sessions.set('c2c:peer', { sessionId: 'sess-archived' });
  const out = await m.getOrCreate('c2c', 'peer');
  assert.equal(m.sessions.has('c2c:peer'), false);
  assert.equal(out.sessionId, 'fresh');
});

test('qq archive guard: patch is idempotent and skips non-conforming classes', () => {
  class Again {}
  Again.prototype.getOrCreate = async () => {};
  assert.equal(patchSessionManagerArchive(Again), true);
  assert.equal(patchSessionManagerArchive(Again), false);
  assert.equal(patchSessionManagerArchive(null), false);
  assert.equal(patchSessionManagerArchive(class {}), false);
});