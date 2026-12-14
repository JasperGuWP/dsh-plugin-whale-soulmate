// Cost summary in the sidebar footer.
//
// Why a card and not another settings tab: the existing 用量统计 page answers "how much did
// she spend" only if you go looking. A cost meter is useful at the moment you are about to
// send a long prompt or switch from a cheap model to an expensive one — i.e. while typing.
// So this surface stays one line until clicked, and reads the cheap `/usage/billing`
// endpoint (no session-event scan, no model-catalogue probe) on a slow poll.
//
// It renders nothing at all when billing is off or the endpoint has never answered, so an
// older host that lacks the route simply shows no card instead of a broken one.
const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')

// The plugin keeps spending in the background (proactive turns, IM replies), so the card
// refreshes on a short poll; the endpoint is the cheap one (ledger only, no session scan).
const POLL_MS = 6_000

function fmtMoney(amount, currency) {
  if (currency && currency !== 'CNY') return '—'
  const sign = '¥'
  const n = Number(amount) || 0
  const abs = Math.abs(n)
  if (abs > 0 && abs < 0.01) return sign + n.toFixed(4)
  if (abs > 0 && abs < 1) return sign + n.toFixed(3)
  return sign + n.toFixed(2)
}

function fmtTok(n) {
  const v = Math.max(0, Number(n) || 0)
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + 'M'
  if (v >= 10_000) return (v / 1000).toFixed(1) + 'k'
  return String(Math.round(v))
}

/** Preserve a genuine free tier. A dash means there was no priced usage. */
function totalsLine(totals) {
  return Number.isFinite(totals?.CNY) ? fmtMoney(totals.CNY, 'CNY') : '—'
}

function providerRows(today) {
  const list = Array.isArray(today && today.byProvider) ? today.byProvider : []
  const maxTokens = Math.max(1, ...list.map((p) => Number(p.totalTokens) || 0))
  return list.map((p) => {
    const pct = Math.max(2, Math.round(((Number(p.totalTokens) || 0) / maxTokens) * 100))
    return h('div', { key: p.provider, className: 'sm-cost-row' }, [
      h('span', { key: 'n', title: p.provider }, p.provider || 'unknown'),
      h('i', { key: 'b', className: 'sm-cost-meter' }, h('em', { style: { width: pct + '%' } })),
      h('span', { key: 'v', className: 'sm-cost-amount' }, totalsLine(p.cost)),
      h('span', { key: 't', className: 'sm-cost-tok' }, fmtTok(p.totalTokens)),
    ])
  })
}

function BillingCard({ sidebar = false } = {}) {
  const [snap, setSnap] = React.useState(null)
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    let timer = 0
    let revision
    let request = 0
    const load = () => {
      // Do not spend requests on a window nobody is looking at.
      if (typeof document !== 'undefined' && document.hidden) return
      const id = ++request
      api('usage/billing').then((data) => {
        if (!alive || id !== request || !data || data.ok === false) return
        const next = data.priceRevision || 'disabled'
        if (revision && next !== revision) window.dispatchEvent(new Event('soulmate:prices-changed'))
        revision = next
        setSnap(data)
      }).catch(() => { /* keep the last good snapshot */ })
    }
    load()
    timer = setInterval(load, POLL_MS)
    const onFocus = () => load()
    const onVisible = () => load()
    window.addEventListener('focus', onFocus)
    window.addEventListener('soulmate:billing-saved', load)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('soulmate:billing-saved', load)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!snap || snap.enabled === false || snap.showCard === false) return null

  const today = snap.today || {}
  const week = snap.week || {}
  const all = snap.all || {}
  const unpriced = Number(today.unpricedCalls) || 0
  const label = totalsLine(today.totals)
  const allLabel = totalsLine(all.totals)

  const head = h('button', {
    key: 'head',
    type: 'button',
    className: 'sm-cost-head' + (sidebar ? ' sm-cost-head-sidebar' : ''),
    title: '今日及累计费用仅含人民币计价的调用，点击展开厂商明细',
    onClick: () => setOpen((v) => !v),
  }, [
    h('span', { key: 'dot', className: 'sm-cost-dot', 'aria-hidden': 'true' }),
    h('span', { key: 'today', className: 'sm-cost-primary' }, [
      h('span', { key: 'label', className: 'sm-cost-label' }, '今日费用'),
      h('b', { key: 'value', className: 'sm-cost-today' }, label),
    ]),
    h('span', { key: 'divider', className: 'sm-cost-divider', 'aria-hidden': 'true' }),
    h('span', { key: 'tokens', className: 'sm-cost-metric' }, [
      h('b', { key: 'v' }, fmtTok(today.totalTokens)),
      h('span', { key: 'l' }, 'tokens'),
    ]),
    h('span', { key: 'lifetime', className: 'sm-cost-lifetime' }, [
      h('span', { key: 'l' }, '累计'),
      h('b', { key: 'v' }, allLabel),
    ]),
    unpriced > 0
      ? h('span', { key: 'u', className: 'sm-cost-unpriced', title: '这些调用没有匹配到价格，未被计入金额' }, unpriced + ' 次未计价')
      : null,
    h('span', { key: 'c', className: 'sm-cost-chev' + (open ? ' open' : '') }, '›'),
  ])

  if (!open) return h('div', { className: 'sm-cost' + (sidebar ? ' sm-cost-sidebar' : '') }, head)

  return h('div', { className: 'sm-cost' + (sidebar ? ' sm-cost-sidebar' : '') }, [
    head,
    h('div', { key: 'body', className: 'sm-cost-body' }, [
      h('div', { key: 'sum', className: 'sm-cost-sum' }, [
        h('span', { key: 'd' }, '今天'),
        h('b', { key: 'dv', className: 'sm-cost-today' }, label),
        h('span', { key: 'dn' }, (Number(today.calls) || 0) + ' 次'),
        h('span', { key: 'w' }, '近 7 天'),
        h('b', { key: 'wv', className: 'sm-cost-today' }, totalsLine(week.totals)),
        h('span', { key: 'a' }, '累计'),
        h('b', { key: 'av', className: 'sm-cost-today' }, allLabel),
        h('span', { key: 'an' }, (Number(all.calls) || 0) + ' 次'),
      ]),
      providerRows(today).length
        ? providerRows(today)
        : h('p', { key: 'none', className: 'sm-cost-note' }, '今天还没有可计费的调用。'),
    ]),
  ])
}

function TurnCostBadge({ messageId }) {
  const [result, setResult] = React.useState(null)
  React.useEffect(() => {
    let alive = true
    let generation = 0
    let timer
    const refresh = () => {
      clearTimeout(timer)
      const current = ++generation
      let tries = 0
      const load = async () => {
        const data = await api('usage/turn-cost?messageId=' + encodeURIComponent(messageId))
        if (!alive || current !== generation || !data || data.ok === false) return
        if (data.enabled === false) { setResult(null); return }
        if (data.found) { setResult(data); return }
        if (++tries < 8) timer = setTimeout(load, 350)
        else setResult(null)
      }
      if (messageId) load()
    }
    setResult(null)
    refresh()
    window.addEventListener('soulmate:prices-changed', refresh)
    return () => {
      alive = false
      clearTimeout(timer)
      window.removeEventListener('soulmate:prices-changed', refresh)
    }
  }, [messageId])
  if (!result) return null
  if (result.priced && result.cost) {
    if (result.cost.currency !== 'CNY') return null
    return h('span', { className: 'sm-turn-cost', title: '本回合参考费用' }, fmtMoney(result.cost.amount, result.cost.currency))
  }
  return h('span', { className: 'sm-turn-cost unpriced', title: '缺少输入输出明细或参考单价' }, '未定价')
}

function SidebarBillingCard() {
  return h(BillingCard, { sidebar: true })
}

function BillingDockCard() {
  return h(BillingCard, { sidebar: false })
}

module.exports = { BillingDockCard, SidebarBillingCard, TurnCostBadge, fmtMoney, fmtTok, totalsLine }