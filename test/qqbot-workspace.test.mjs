import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createQqWorkspaceGrouping, qqSessionIdsFromPrefs, attachQqSessionById } from '../packages/soulmate-core/qqbot-workspace.mjs';

function mockRegistry(seed = []) {
  const workspaces = seed.map((w) => ({
    ...w,
    sessionIds: [...(w.sessionIds || [])],
    async setTitle(t) { this.title = t; },
    async attachSession(id) { if (!this.sessionIds.includes(id)) this.sessionIds.unshift(id); },
  }));
  return {
    list: () => workspaces,
    async create(path, title) {
      const ws = {
        id: `ws-${workspaces.length + 1}`, path, title, sessionIds: [],
        async setTitle(t) { this.title = t; },
        async attachSession(id) { if (!this.sessionIds.includes(id)) this.sessionIds.unshift(id); },
      };
      workspaces.unshift(ws);
      return ws;
    },
  };
}

test('qqSessionIdsFromPrefs dedupes and ignores non-strings', () => {
  assert.deepEqual(
    qqSessionIdsFromPrefs({ sessionIds: { a: 's1', b: 's2', c: 's1', d: 5, e: '' } }).sort(),
    ['s1', 's2'],
  );
  assert.deepEqual(qqSessionIdsFromPrefs(null), []);
});

test('qq workspace: creates a cwd-matched workspace and attaches bound sessions', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-qqws-'));
  try {
    const prefsPath = join(dir, 'model-prefs.json');
    await writeFile(prefsPath, JSON.stringify({ sessionIds: { 'qqbot:1:c2c:A': 'sess-a', 'qqbot:1:group:B': 'sess-b' } }), 'utf8');
    const cwd = join(dir, 'workspace');
    const reg = mockRegistry([]);
    const { groupOnce } = createQqWorkspaceGrouping({
      ctx: { get: (k) => (k === 'workspaceRegistry' ? reg : undefined) },
      prefsPath, cwd, title: 'QQ消息',
    });
    const res = await groupOnce();
    assert.equal(res.ok, true);
    assert.equal(res.attached, 2);
    const ws = reg.list()[0];
    assert.equal(ws.title, 'QQ消息');
    assert.equal(ws.path, cwd);
    assert.deepEqual(ws.sessionIds.slice().sort(), ['sess-a', 'sess-b']);

    const again = await groupOnce();
    assert.equal(again.attached, 0, 'idempotent');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('qq workspace: reuses an existing cwd workspace and tolerates attach failures', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-qqws-reuse-'));
  try {
    const prefsPath = join(dir, 'model-prefs.json');
    await writeFile(prefsPath, JSON.stringify({ sessionIds: { a: 'good', b: 'bad' } }), 'utf8');
    const cwd = join(dir, 'workspace');
    const reg = mockRegistry([{ id: 'existing', path: cwd, title: '旧名', sessionIds: [] }]);
    reg.list()[0].attachSession = async (id) => {
      if (id === 'bad') throw new Error('cwd mismatch');
      reg.list()[0].sessionIds.push(id);
    };
    const { groupOnce } = createQqWorkspaceGrouping({
      ctx: { get: (k) => (k === 'workspaceRegistry' ? reg : undefined) },
      prefsPath, cwd,
    });
    const res = await groupOnce();
    assert.equal(res.ok, true);
    assert.equal(res.attached, 1);
    assert.equal(reg.list().length, 1, 'reused, not duplicated');
    assert.equal(reg.list()[0].title, 'QQ消息');
    assert.deepEqual(reg.list()[0].sessionIds, ['good']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('qq workspace: missing prefs is a clean no-op', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-qqws-noprefs-'));
  try {
    const reg = mockRegistry([]);
    const { groupOnce } = createQqWorkspaceGrouping({
      ctx: { get: (k) => (k === 'workspaceRegistry' ? reg : undefined) },
      prefsPath: join(dir, 'absent.json'), cwd: join(dir, 'workspace'),
    });
    const res = await groupOnce();
    assert.equal(res.ok, true);
    assert.equal(res.attached, 0);
    assert.equal(reg.list().length, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('qq workspace: attachQqSessionById groups a brand-new child immediately', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sm-qqws-single-'));
  try {
    const cwd = join(dir, 'workspace');
    const reg = mockRegistry([]);
    const ctx = { get: (k) => (k === 'workspaceRegistry' ? reg : undefined) };
    const res = await attachQqSessionById(ctx, 'child-new', { cwd });
    assert.equal(res.ok, true);
    assert.equal(res.attached, 1);
    assert.deepEqual(reg.list()[0].sessionIds, ['child-new']);
    const again = await attachQqSessionById(ctx, 'child-new', { cwd });
    assert.equal(again.attached, 0, 'idempotent');
    const none = await attachQqSessionById(ctx, '', { cwd });
    assert.equal(none.ok, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});