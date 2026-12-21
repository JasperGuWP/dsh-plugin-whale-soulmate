const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')

const money = n => Number.isFinite(n) ? '¥' + n.toFixed(4).replace(/\.?0+$/, '') : '—'
const count = n => n.toLocaleString('zh-CN')
function tariffHint(windows, { minute, x }) {
  const clock = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
  let from = 0, to = 1440, peak = false
  for (const [a,b] of windows) {
    const start = Math.round(a * 60), end = Math.round(b * 60)
    if (minute < start) { to = start; break }
    if (minute < end) { from = start; to = end; peak = true; break }
    from = end
  }
  return h('span', { className: 'sm-tariff-tip', role: 'tooltip', style: { '--hover-x': x + 'px' } },
    '北京时间 ' + clock(minute),
    h('strong', { style: { color: peak ? '#ffbd59' : '#a9caff' } }, peak ? '峰时' : '平价'),
    clock(from) + '–' + clock(to))
}

function Wallet({ balance, tariff }) {
  const [point, setMinute] = React.useState(null)
  const hover = e => {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    if (width > 0) {
      const x = Math.max(0, Math.min(width, e.clientX - left))
      setMinute({ x, minute: Math.min(1439, Math.floor(x * 1440 / width)) })
    }
  }
  const now = Date.now()
  const mins = Math.max(1, Math.ceil((tariff.next - now) / 60000))
  const time = (mins >= 1440 ? Math.floor(mins / 1440) + '天' : '') +
    (mins % 1440 >= 60 ? Math.floor(mins % 1440 / 60) + '小时' : '') + (mins % 60 ? mins % 60 + '分' : '')
  const peak = tariff.peak
  return h('div', { className: 'sm-wallet' },
    h('div', { className: 'sm-wallet-row' },
      h('a', { href: 'https://platform.deepseek.com/usage', target: '_blank', rel: 'noopener noreferrer', title: 'DeepSeek 登录账号余额，含赠送余额' }, '余额 ↗'),
      h('b', { title: 'DeepSeek 账号人民币余额' }, Number.isFinite(balance) ? money(balance) : '暂不可用')),
    h('div', { className: 'sm-tariff' + (peak ? ' peak' : '') },
      point !== null && tariffHint(tariff.windows, point),
      h('span', { className: 'sm-clockbar', style: point ? { '--hover-x': point.x + 'px' } : undefined, onMouseEnter: hover, onMouseMove: hover, onMouseLeave: () => setMinute(null) },
        tariff.windows.map(([a,b]) => h('i', { key: a, style: { left: a / 24 * 100 + '%', width: (b-a) / 24 * 100 + '%' } })),
        h('em', { style: { left: Math.min(100,Math.max(0,(now-tariff.start)/864000)) + '%' } })),
      h('span', null, (peak ? '峰时' : '平价') + ' · ' + time + '后进入' + (peak ? '平价' : '峰时'))))
}

function groups(calls) {
  const list = new Map()
  for (const c of calls) {
    if (!c.rates) continue
    const key = JSON.stringify([c.provider,c.model,c.mode,c.rates])
    if (!list.has(key)) list.set(key, { ...c, tokens: [0,0,0] })
    c.tokens.forEach((v,i) => { list.get(key).tokens[i] += v })
  }
  return Array.from(list.values())
}

const route = c => [c.provider,c.model].filter(Boolean).join(' · ') || '未知模型'
function lines(c, prefix) {
  if (!c.rates) return h('div', null, count(c.totalTokens) + ' tokens · 无可用人民币单价或用量拆分')
  return c.tokens.map((n,i) => h('div', { key: i },
    (prefix ? route(c) + ' · ' : '') + ['输入','输出','缓存读取'][i] + ' ' + count(n) +
    ' × ¥' + c.rates[i] + ' / 1,000,000 ≈ ' + money(n * c.rates[i] / 1000000)))
}

function detail(data) {
  const label = data.amount == null ? '未计价' : '≈ ' + money(data.amount)
  return h('details', { className: 'sm-turn-bill' },
    h('summary', null, '本轮费用 ' + label + (data.unpriced ? ' · ' + data.unpriced + ' 次未计价' : '')),
    h('div', { className: 'sm-turn-body' },
      h('div', null, '仅统计本会话本轮调用，按每百万 Token 的人民币参考价估算。'),
      h('div', { className: 'sm-turn-split' }, ['API','Plan'].map(mode => {
        const rows = data.calls.filter(c => c.mode === mode)
        const priced = !rows.length || rows.some(c => c.rates)
        return h('span', { key: mode }, mode + (priced ? ' ≈ ' + money(mode === 'API' ? data.api : data.plan) : ' 未计价') + (mode === 'Plan' ? '（等值）' : ''))
      })),
      groups(data.calls).map((c,i) => h('div', { key: i }, lines(c,true))),
      h('details', null, h('summary', null, '逐次调用明细（' + data.calls.length + '）'),
        data.calls.map((c,i) => h('details', { key: i, className: 'sm-turn-call' },
          h('summary', null, '#' + (i+1) + ' ' + c.kind + ' · ' + route(c) + ' · ' +
            (c.at == null ? '时间未知' : new Date(c.at).toLocaleTimeString('zh-CN',{ hour12:false })) +
            ' · ' + c.mode + (c.rates ? ' ≈ ' + money(c.amount) : ' 未计价')),
          h('div', { className: 'sm-turn-body' }, lines(c,false)))))))
}

function TurnCostBadge({ sessionId, turn }) {
  const from = turn?.start?.seq
  const to = turn?.end?.seq
  const [data,setData] = React.useState(null)
  const ref = React.useRef(null)
  React.useEffect(() => {
    setData(null)
    if (!sessionId || from == null || to == null) return
    let active = true, generation = 0, timer, observer
    function refresh() {
      const id = ++generation
      clearTimeout(timer)
      async function load(attempt) {
        const result = await api('usage/turn-cost?sessionId=' + encodeURIComponent(sessionId) + '&from=' + from + '&to=' + to)
        if (!active || id !== generation) return
        if (result?.found) setData(result)
        else if (result?.enabled === false) setData(null)
        else if (attempt < 2) timer = setTimeout(() => load(attempt + 1), 800)
      }
      load(0)
    }
    function start() {
      observer?.disconnect()
      refresh()
      window.addEventListener('soulmate:prices-changed',refresh)
    }
    if (typeof IntersectionObserver === 'function' && ref.current) {
      observer = new IntersectionObserver(entries => { if (active && entries.some(e => e.isIntersecting)) start() }, { rootMargin: '250px' })
      observer.observe(ref.current)
    } else start()
    return () => {
      active = false
      clearTimeout(timer)
      observer?.disconnect()
      window.removeEventListener('soulmate:prices-changed',refresh)
    }
  }, [sessionId,from,to])
  if (to == null || !sessionId) return null
  return h('div', { ref, style: { minHeight: 1 } }, data ? detail(data) : null)
}
module.exports = { Wallet, TurnCostBadge, groups, detail, money }
