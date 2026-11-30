import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendImChat, listImChat, listImContacts, recentImBotSend } from '../packages/soulmate-core/im-chat.mjs';
import { composeImPersonaPrompt, extractImReplyText } from '../packages/soulmate-core/im-reply.mjs';
import { resolveVisionModel } from '../packages/soulmate-core/llm-model-pick.mjs';

test('im-chat: append + contacts + peer timeline paging', async () => {
  const root = await mkdtemp(join(tmpdir(), 'soulmate-im-chat-'));
  const home = { rootDir: root, logsDir: root };
  try {
    await appendImChat(home, { platform: 'weixin', peerId: 'a@im.wechat', peerLabel: '甲', role: 'user', text: '你好', at: '2026-11-16T01:00:00.000Z' });
    await appendImChat(home, { platform: 'weixin', peerId: 'a@im.wechat', peerLabel: '甲', role: 'bot', text: '嗯，在呢', at: '2026-11-16T01:00:01.000Z' });
    await appendImChat(home, { platform: 'weixin', peerId: 'b@im.wechat', peerLabel: '乙', role: 'user', text: '嗨', at: '2026-11-16T02:00:00.000Z' });

    const contacts = await listImContacts(home, { platform: 'weixin' });
    assert.equal(contacts[0].peerId, 'b@im.wechat');
    assert.equal(contacts.find((c) => c.peerId === 'a@im.wechat').count, 2);

    const newest = await listImChat(home, { platform: 'weixin', peerId: 'a@im.wechat', limit: 1 });
    assert.equal(newest.length, 1);
    assert.equal(newest[0].text, '嗯，在呢');

    const older = await listImChat(home, {
      platform: 'weixin',
      peerId: 'a@im.wechat',
      limit: 10,
      before: '2026-11-16T01:00:01.000Z',
    });
    assert.equal(older.length, 1);
    assert.equal(older[0].text, '你好');

    const recent = await recentImBotSend(home, { platform: 'weixin', peerId: 'a@im.wechat', withinMs: 86_400_000_000 });
    assert.equal(recent.text, '嗯，在呢');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('im-reply: persona prompt asks for in-character speech, extract text', () => {
  const prompt = composeImPersonaPrompt({
    persona: { name: '大海', callUser: '主人', selfRef: '本鱼', traits: { tsundere: 80, clinginess: 60, sassiness: 65, curiosity: 70, brevity: 65 } },
    state: { mood: 'happy' },
    text: '你在干嘛',
    memories: { facts: [{ topic: '独立开发', content: '喜欢小而美' }], wiki: [] },
    platform: 'weixin',
    trusted: true,
  });
  assert.match(prompt, /大海/);
  assert.match(prompt, /主人/);
  assert.match(prompt, /本鱼/);
  assert.match(prompt, /你在干嘛/);
  assert.match(prompt, /你说的「…」我收到了/);
  assert.match(prompt, /只输出一段话/);
  assert.equal(extractImReplyText({ text: ' 嗨～ ' }), '嗨～');
  assert.equal(extractImReplyText('直接字符串'), '直接字符串');
  assert.equal(extractImReplyText({ choices: [{ message: { content: '嵌套回复' } }] }), '嵌套回复');
  assert.equal(extractImReplyText({ content: [{ type: 'text', text: '块' }, { type: 'text', text: '拼接' }] }), '块拼接');

  const visionPrompt = composeImPersonaPrompt({
    persona: { name: '大海' },
    text: '[图片]',
    visionText: '一张切开的柠檬照片',
    platform: 'weixin',
  });
  assert.match(visionPrompt, /对方发来的图片内容：一张切开的柠檬照片/);

  const unseenPrompt = composeImPersonaPrompt({
    persona: { name: '大海' },
    text: '[图片]',
    imageUnseen: true,
    platform: 'weixin',
  });
  assert.match(unseenPrompt, /绝对不要猜测或编造图片里有什么/);
  assert.doesNotMatch(unseenPrompt, /对方发来的图片内容/);
});

test('vision model pick: skips the text-only default and image generators', () => {
  const models = [
    { id: 'qwen4-max', name: 'qwen4-max' },
    { id: 'qwen3.8-flash', name: 'Qwen3.8 Flash', input: ['text', 'image'] },
    { id: 'qwen-image-3.0-pro', name: 'qwen-image-3.0-pro', input: ['text', 'image'] },
    { id: 'auto', name: 'auto', input: ['text', 'image'] },
  ];
  assert.equal(resolveVisionModel({ models }).id, 'qwen3.8-flash');
  assert.equal(resolveVisionModel({ models, preferredId: 'my-vl' }).id, 'my-vl');
  assert.equal(resolveVisionModel({ models: [{ id: 'qwen4-max' }] }).id, '');
  // catalogs without `input` metadata: known multimodal ids still rescue the pick
  assert.equal(resolveVisionModel({ models: [{ id: 'qwen4-max' }, { id: 'qwen3.8-flash' }] }).id, 'qwen3.8-flash');
});

test('im-chat: group threads are one conversation, DMs do not leak into them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'soulmate-im-group-'));
  const home = { rootDir: root, logsDir: root };
  try {
    await appendImChat(home, { platform: 'qq', peerId: 'u1', peerLabel: '主人', groupId: 'g1', role: 'user', text: '群里甲', at: '2026-11-24T01:00:00.000Z' });
    await appendImChat(home, { platform: 'qq', peerId: 'u2', peerLabel: '群友乙', groupId: 'g1', role: 'user', text: '群里乙', at: '2026-11-24T01:00:01.000Z' });
    await appendImChat(home, { platform: 'qq', peerId: 'u1', peerLabel: '主人', role: 'user', text: '私聊一句', at: '2026-11-24T01:00:02.000Z' });
    const group = await listImChat(home, { platform: 'qq', groupId: 'g1', limit: 10 });
    assert.equal(group.length, 2);
    assert.ok(group.every((r) => r.groupId === 'g1'));
    assert.equal(group[0].text, '群里乙');
    const dm = await listImChat(home, { platform: 'qq', peerId: 'u1', limit: 10 });
    assert.equal(dm.length, 1);
    assert.equal(dm[0].text, '私聊一句');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('im-reply: group prompts tell owner from member and forbid private memory', () => {
  const owner = composeImPersonaPrompt({
    persona: { name: '小海' }, text: '在吗', platform: 'qq',
    speaker: { isGroup: true, isOwner: true, name: 'Jasper' },
  });
  assert.match(owner, /刚说话的是主人（Jasper本人）/);
  assert.match(owner, /群聊规则/);
  assert.match(owner, /不要提任何私密记忆/);

  const member = composeImPersonaPrompt({
    persona: { name: '小海' }, text: '这是谁', platform: 'qq',
    speaker: { isGroup: true, isOwner: false, name: '路人丙' },
  });
  assert.match(member, /群友「路人丙」/);
  assert.match(member, /不是主人/);
  assert.doesNotMatch(member, /刚说话的是主人/);

  const dm = composeImPersonaPrompt({ persona: { name: '小海' }, text: '嗨', platform: 'qq', speaker: { isGroup: false, isOwner: false } });
  assert.doesNotMatch(dm, /群聊规则|刚说话的是主人/);
});

test('im-chat: QQ group contacts aggregate by group and thread loads by groupId', async () => {
  const root = await mkdtemp(join(tmpdir(), 'soulmate-qq-contacts-'));
  const home = { rootDir: root, logsDir: root };
  try {
    await appendImChat(home, { platform: 'qq', peerId: 'u1', peerLabel: '主人', groupId: 'G1', role: 'user', text: '群里一句', at: '2026-11-24T09:02:59.000Z' });
    await appendImChat(home, { platform: 'qq', peerId: 'G1', peerLabel: '小海', groupId: 'G1', role: 'bot', text: '群里回一句', at: '2026-11-24T09:03:01.000Z' });
    await appendImChat(home, { platform: 'qq', peerId: 'u1', peerLabel: '主人', role: 'user', text: '私聊一句', at: '2026-11-24T09:04:00.000Z' });
    const contacts = await listImContacts(home, { platform: 'qq' });
    assert.equal(contacts.length, 2, 'one group + one DM');
    const g = contacts.find((c) => c.groupId === 'G1');
    assert.ok(g, 'group contact present');
    assert.equal(g.peerId, 'G1');
    assert.equal(g.count, 2);
    const thread = await listImChat(home, { platform: 'qq', groupId: 'G1', limit: 10 });
    assert.equal(thread.length, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
