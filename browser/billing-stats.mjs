// The cost statistics view, modelled on dsh-cost-meter's 计费统计: a time-range pill row
// (今天 / 近7天 / 近30天 / 全部 / 自定义) plus provider / model filters, driving KPI tiles,
// a cost-trend chart, a model ranking with share bars, and a per-day table. It owns its
// own range state and polls /usage/range, so it is independent of the panel's token stats.
const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')
const { totalsLine, fmtMoney } = require('./billing-card.mjs')
const { Insights } = require('./billing-insights.mjs')
const { rankModels, trendSeries } = require('./billing-series.mjs')

const POLL_MS = 15000
const fmt = (n) => {
  const v = Number(n) || 0
  if (v >= 1000000) return (v / 1000000).toFixed(2) + 'M'
  if (v >= 10000) return (v / 1000).toFixed(1) + 'k'
  return String(Math.round(v))
}
const pad = (n) => String(n).padStart(2, '0')
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const shiftKey = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return keyOf(d) }

const PRESETS = [
  { id: 'today', label: '今天' },
  { id: '7d', label: '近 7 天' },
  { id: '30d', label: '近 30 天' },
  { id: 'all', label: '全部' },
  { id: 'custom', label: '自定义' },
]

/** Resolve the active pill + custom inputs into a [from, to] local-date window. */
function rangeWindow(range, customFrom, customTo) {
  const today = keyOf(new Date())
  if (range === 'today') return { from: today, to: today }
  if (range === '7d') return { from: shiftKey(-6), to: today }
  if (range === '30d') return { from: shiftKey(-29), to: today }
  if (range === 'custom') return { from: customFrom || '', to: customTo || '' }
  return { from: '', to: '' }
}

function kpiTiles(d) {
  const tile = (key, label, value, sub, warn) => h('div', { key, className: 'sm-bill-kpi' + (warn ? ' warn' : '') }, [
    h('span', { key: 'l' }, label), h('b', { key: 'v' }, value), h('em', { key: 's' }, sub),
  ])
  return h('div', { key: 'kpis', className: 'sm-bill-kpis' }, [
    tile('t', '区间参考合计', totalsLine(d.totals), (d.calls || 0) + ' 次'),
    tile('a', '累计参考合计', totalsLine(d.allTotals), '全部历史'),
    tile('c', '调用次数', String(d.calls || 0), fmt(d.totalTokens) + ' tokens'),
    tile('u', '未计价', (d.unpricedCalls || 0) + ' 次', fmt(d.unpricedTokens) + ' tokens', Number(d.unpricedCalls) > 0),
  ])
}

function costChart(days, totals, currency, mode, models) {
  const { unit, bars } = mode === '模型' ? { unit:mode, bars: models.map(m=>({key:m.provider+'/'+m.model,amount:m.cost?.CNY || 0})) }
    : trendSeries(days, currency, mode)
  if (!bars.length || !currency) return null
  const max = bars.reduce((n, b) => Math.max(n, b.amount), 0)
  const money = n => fmtMoney(n, currency)
  return h('div', { key: 'chart', className: 'sm-bill-chart' }, [
    h('div', { key: 'head', className: 'sm-bill-chart-head' }, [
      h('b', { key: 't' }, '费用趋势 · 按' + unit),
      h('span', { key: 'm' }, '最高 ' + money(max) + ' · 合计 ' + money(totals[currency])),
    ]),
    h('div', { key: 'bars', className: 'sm-bill-bars' }, bars.map(b =>
      h('div', { key: b.key, className: 'sm-bill-bar', title: b.key + ' · ' + money(b.amount) },
        b.amount > 0 ? h('i', { style: { height: (b.amount / max * 100) + '%' } }) : null)
    )),
    h('div', { key: 'axis', className: 'sm-bill-axis' }, [
      h('span', { key: 's' }, bars[0].key),
      h('span', { key: 'e' }, bars[bars.length - 1].key),
    ]),
  ])
}

function modelRank(byModel, totals, currency) {
  const list = rankModels(byModel, totals, currency)
  if (!list.length) return null
  return h('div', { key: 'rank', className: 'sm-bill-rank' }, list.map(m =>
    h('div', { key: m.provider + '/' + m.model, className: 'sm-bill-rank-row' }, [
      h('div', { key: 'top', className: 'sm-bill-rank-top' }, [
        h('b', { key: 'n', title: m.model }, (m.provider || '?') + '/' + (m.model || '?')),
        h('span', { key: 'v' }, fmtMoney(m.amount, currency)),
      ]),
      h('div', { key: 'sub', className: 'sm-bill-rank-sub' },
        (m.callsByCurrency?.[currency] ?? m.calls) + ' 次 · ' + m.pct + '%'),
      h('div', { key: 'bar', className: 'sm-bill-share' }, h('i', { style: { width: m.pct + '%' } })),
    ])
  ))
}

function dayTable(byDay) {
  const list = (Array.isArray(byDay) ? byDay : []).slice().reverse()
  if (!list.length) return null
  return h('div', { key: 'days', className: 'sm-bill-days' }, list.map((d) =>
    h('div', { key: 'd-' + d.dateKey, className: 'sm-bill-day' + (Number.isFinite(d.cost?.CNY) ? '' : ' zero') }, [
      h('b', { key: 'date' }, String(d.dateKey || '')),
      h('span', { key: 'tok' }, fmt(d.totalTokens)),
      h('span', { key: 'calls' }, (d.calls || 0) + ' 次'),
      h('em', { key: 'cost' }, totalsLine(d.cost)),
    ])
  ))
}

function BillingStats({ priceRevision, billing, onSaved }) {
  const [mode,setMode] = React.useState('')
  const [reload,setReload] = React.useState(0)
  const [range, setRange] = React.useState('7d')
  const [customFrom, setCustomFrom] = React.useState('')
  const [customTo, setCustomTo] = React.useState('')
  const [provider, setProvider] = React.useState('')
  const [model, setModel] = React.useState('')
  const [data, setData] = React.useState(null)

  React.useEffect(() => {
    let alive = true
    const load = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      const { from, to } = rangeWindow(range, customFrom, customTo)
      const q = new URLSearchParams({ from, to, provider, model })
      api('usage/range?' + q).then((d) => { if (alive && d && d.ok !== false) setData(d) }).catch(() => {})
    }
    load()
    const timer = setInterval(load, POLL_MS)
    return () => { alive = false; clearInterval(timer) }
  }, [range, customFrom, customTo, provider, model, priceRevision, reload])

  const pills = h('div', { key: 'pills', className: 'sm-bill-pills' }, PRESETS.map((p) =>
    h('button', {
      key: p.id, type: 'button', className: 'sm-bill-pill' + (range === p.id ? ' active' : ''),
      onClick: () => setRange(p.id),
    }, p.label)
  ))

  const filters = h('div', { key: 'filters', className: 'sm-bill-filters' }, [
    range === 'custom' ? h('input', {
      key: 'cf', type: 'date', className: 'sm-bill-date', value: customFrom,
      onChange: (e) => setCustomFrom(e.target.value),
    }) : null,
    range === 'custom' ? h('span', { key: 'sep', className: 'sm-bill-rank-sub' }, '至') : null,
    range === 'custom' ? h('input', {
      key: 'ct', type: 'date', className: 'sm-bill-date', value: customTo,
      onChange: (e) => setCustomTo(e.target.value),
    }) : null,
    h('select', {
      key: 'pv', className: 'sm-bill-select', value: provider,
      onChange: (e) => setProvider(e.target.value),
    }, [h('option', { key: 'all', value: '' }, '全部提供商')].concat(
      ((data && data.providers) || []).map((p) => h('option', { key: p, value: p }, p))
    )),
    h('select', {
      key: 'md', className: 'sm-bill-select', value: model,
      onChange: (e) => setModel(e.target.value),
    }, [h('option', { key: 'all', value: '' }, '全部模型')].concat(
      [...new Set(((data && data.models) || []).map(m => m.model))].map(id => h('option', { key: id, value: id }, id))
    )),
  ])

  if (!data || data.enabled === false) {
    return h('div', { key: 'bill', className: 'sm-usage-bill' }, [
      h('h4', { key: 'h', className: 'sm-bill-h' }, '计费统计（人民币参考价）'), pills, filters,
      h('p', { key: 'load', className: 'sm-panel-muted' }, '正在读取账本…'),
    ])
  }

  const currency = Number.isFinite(data.totals?.CNY) ? 'CNY' : null
  return h('div', { key: 'bill', className: 'sm-usage-bill' }, [
    h('h4', { key: 'h', className: 'sm-bill-h' }, '计费统计（人民币参考价）'),
    pills,
    filters,
    kpiTiles(data),
    h(Insights,{key:'insights',data,billing,onSaved,refresh:()=>setReload(x=>x+1)}),
    h('div',{className:'sm-bill-pills',key:'mode'},['','日','月','模型'].map(m=>
      h('button',{key:m||'auto',type:'button',className:'sm-bill-pill'+(mode===m?' active':''),onClick:()=>setMode(m)},m?'按'+m:'自动'))),
    costChart(data.byDay, data.totals, currency, mode, data.byModel) || h('p', { key: 'cnone', className: 'sm-panel-muted' }, '该区间暂无人民币计价记录。'),
    currency ? h('h4', { key: 'mh', className: 'sm-bill-h' }, '模型费用排行') : null,
    currency ? modelRank(data.byModel, data.totals, currency) : null,
    h('h4', { key: 'dh', className: 'sm-bill-h' }, '每日明细（最新在上）'),
    dayTable(data.byDay),
  ])
}

module.exports = { BillingStats }