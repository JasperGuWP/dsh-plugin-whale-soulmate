import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../scripts/check-privacy.mjs'

test('release privacy blocks local state, credentials and personal identifiers without echoing them', () => {
  for (const file of ['runtime/.env.local', 'assets/.npmrc', 'douyin/conversation.json', 'douyin/library.json', '.claude/settings.json']) {
    assert.ok(inspect(file, '').length, file)
  }
  for (const sample of [
    'D:' + '\\agent\\private',
    'C:/' + 'Users/Somebody/Desktop',
    '/home' + '/somebody/private',
    'sk-' + 'A'.repeat(32),
    'npm_' + 'B'.repeat(36),
    'sessionid=' + 'a'.repeat(25),
    'apiKey: "' + 'x'.repeat(24) + '"',
    'https://www.douyin.com/user/' + 'Z'.repeat(32),
    '139' + '00001111',
    'alice@' + 'private.invalid'
  ]) {
    const result = inspect('client.js', '\n' + sample)
    assert.ok(result.length)
    assert.match(result[0], /L2$/)
    assert.ok(!result.join('').includes(sample))
  }
})

test('release privacy keeps examples narrow and checks the rest of the same line', () => {
  const example = 'C:/Users/Alice/data'
  assert.deepEqual(inspect('test/demo.mjs', example), [])
  assert.ok(inspect('client.js', example).length)
  assert.ok(inspect('test/demo.mjs', example + ' C:/' + 'Users/Private/data').length)
  assert.deepEqual(inspect('README.md', 'https://www.douyin.com/user/<id> ~/.dsh/soulmate/'), [])
})
