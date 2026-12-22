import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, lstatSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rules = [
  ['本机路径', /(?:\b[A-Za-z]:[\\/]+(?:agent|self|[Uu]sers)[\\/]+|\/(?:Users|home)\/)(?!<name>|你[\\/])[^\s"'<>\\/]+/g],
  ['私钥', /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g],
  ['访问密钥', /\b(?:sk-[\w-]{18,}|npm_\w{20,}|gh[pousr]_\w{20,}|github_pat_\w{18,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{10,}\.[\w-]{8,}\.[\w-]+)/g],
  ['凭据', /(?:\bBearer\s+|\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|_authToken)["']?\s*[:=]\s*["']|\b(?:SESSDATA|ttwid|sid_guard)=|(?:API_KEY|PASSWORD|_authToken)=)[\w%+./=-]{12,}/gi],
  ['会话 Cookie 或令牌', /\b(?:sessionid|[A-Z_]*TOKEN)=[\w%+./=-]{12,}/g],
  ['抖音个人主页', /(?:douyin\.com\/user\/[\w-]{12,}|MS4wLjAB[\w-]{12,})/gi],
  ['手机号', /(?<!\d)1[3-9]\d{9}(?!\d)/g],
  ['邮箱', /[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}\b/gi],
]
const privateFile = /^(?:\.env(?:\..*)?|\.npmrc|\.netrc|id_(?:rsa|ed25519)|cookies?(?:\.txt|\.json)?|(?:conversation|library|credentials|secrets|auth)\.json|.*\.(?:key|pem|p12|pfx|sqlite3?|db|log))$/i
const media = /\.(?:png|jpe?g|webm|gif|mp4)$/i

// Only known synthetic fixtures. Never skip a whole test file or a matching line.
function example(file, value) {
  if (file === 'server-mock/preview-server.mjs' && value.endsWith('ak_demo_soulmate_preview_88889999')) return true
  if (!file.startsWith('test/')) return false
  return /^(?:[a-z]:[\\/]+Users[\\/]+(?:Alice|x)|\/(?:Users|home)\/(?:alice|bob))$/i.test(value)
    || /^(?:1381234[5]678|SESSDATA=(?:abc123456789|abcdef123456)|sk-testonly-[\w-]+)$/.test(value)
    || (file === 'test/cloud-sync.test.mjs' && /ak_(?:whatever|verify|e2ee_user|audit_user|cap_user|wipe_user|note|div)_key_\d{4,5}$/.test(value))
    || /(?:ak_user[AB]_secret_key_(?:1111|2222)|incorrect-password|password=hunter2xyz|=sk-testonly-[\w-]+|ak_integration_user_1234|ak_live_1234567890abcdef|testing-only-123|hunter2hunter2)$/.test(value)
    || (file === 'test/privacy-and-state.test.mjs' && /^-----BEGIN RSA PRIVATE KEY-{5}$/.test(value))
    || value.endsWith('abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ')
    || /@(?:example\.com|evil\.invalid|corp\.(?:io|internal)|im\.bot|im\.wechat)$/i.test(value)
}

export function inspect(file, text) {
  const issues = []
  if (privateFile.test(basename(file)) || /(?:^|\/)\.(?:claude|dsh|ssh|codex)(?:\/|$)/i.test(file)) issues.push('本地配置或数据文件')
  for (const [label, pattern] of rules) {
    for (const hit of text.matchAll(pattern)) {
      if (example(file, hit[0])) continue
      issues.push(label + ' L' + (text.slice(0, hit.index).split('\n').length))
      break
    }
  }
  return issues
}

function check() {
  const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const npm = process.env.npm_execpath
  if (!npm) throw Error('请通过 npm run check:privacy 运行')
  // Some npm versions run prepare even on a dry run. Keep build output out of JSON.
  const manifest = run(process.execPath, [npm, 'pack', '--dry-run', '--ignore-scripts', '--foreground-scripts=false', '--json'])
  const [pack] = JSON.parse(manifest)
  const files = new Set(pack.files.map(entry => entry.path))
  const git = (...args) => run('git', args)
  const paths = (...args) => git(...args, '-z').split('\0').filter(Boolean)
  const tracked = existsSync('.git') ? paths('ls-files', '--cached') : []
  for (const file of tracked) files.add(file)
  if (tracked.length) {
    for (const file of paths('ls-files', '--others', '--exclude-standard', '--', 'scripts', 'test', 'browser')) files.add(file)
  }
  let failures = 0
  function verify(file, text, source) {
    const issues = inspect(file, text)
    if (!issues.length) return
    failures++
    console.error(source, JSON.stringify(file), issues.join(', '))
  }
  // A clean working copy can still have an unsafe staged version.
  if (tracked.length) {
    const staged = new Set(paths('diff', '--cached', '--name-only', '--diff-filter=ACMR'))
    for (const file of paths('diff', '--name-only')) {
      if (staged.has(file) && !media.test(file)) verify(file, git('show', ':' + file), 'Git index')
    }
  }
  for (const file of files) {
    if (!existsSync(file)) continue
    if (!lstatSync(file).isFile()) throw Error('无法检查非常规文件')
    verify(file, media.test(file) ? '' : readFileSync(file, 'utf8'), 'file')
  }
  if (failures) throw Error('发现疑似敏感信息，请清理后重试')
  console.log('隐私检查通过，Git 文件 ' + tracked.length + '，npm 文件 ' + pack.files.length)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { check() } catch (err) {
    console.error('隐私检查未通过', err.code || (err.status != null ? '子命令失败' : err.message))
    process.exitCode = 1
  }
}
