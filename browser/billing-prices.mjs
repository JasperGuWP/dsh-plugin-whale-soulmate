const React = require('react')
const h = React.createElement
const { api } = require('./util.mjs')

function priceRows(rows) {
  return rows.map((row, i) => {
    const error = msg => { throw new Error('第 ' + (i + 1) + ' 条规则' + msg) }
    const pattern = String(row.pattern || row.match || '').trim()
    if (!pattern) error('需要填写模型匹配规则')
    try { new RegExp(pattern, 'i') } catch { error('的正则表达式无效') }
    const clean = { ...row, pattern, currency: 'CNY', vendor: String(row.vendor || '').trim() }
    for (const key of ['input', 'output', 'cacheRead']) {
      const value = String(row[key] ?? '').trim()
      if (key === 'cacheRead' && !value) { delete clean.cacheRead; continue }
      if (!value || !Number.isFinite(Number(value)) || Number(value) < 0) error('的单价需填写非负数字')
      clean[key] = Number(value)
    }
    return clean
  })
}

function OfficialPrices({ billing, onSaved }) {
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState('')
  const { hours, checked, issues, busy: syncing } = billing.sync
  const run = async toggle => {
    setBusy(true)
    setNote('')
    try {
      const res = toggle ? await api('usage', { billing: { autoSync: !billing.autoSync } })
        : await api('usage/sync-prices', {})
      const updated = toggle ? res.config?.billing : res.billing
      if (!res.ok || !updated) throw new Error(res.error || '同步失败')
      onSaved(updated)
      window.dispatchEvent(new Event('soulmate:billing-saved'))
      if (!toggle && !updated.sync.issues.length) setNote('已同步')
    } catch (err) { setNote(err.message) }
    finally { setBusy(false) }
  }
  const clock = n => [Math.floor(n), Math.round(n*60)%60].map(v => String(v).padStart(2,'0')).join(':')
  const rates = billing.official?.rates
  const years = Object.keys(checked).filter(k => k !== 'rates')
  return h('div', { className: 'sm-price-editor' },
    h('div', { className: 'sm-price-actions' },
      h('b', null, 'DeepSeek 官方价格'),
      h('label', null, h('input', { type: 'checkbox', checked: billing.autoSync, disabled: busy,
        onChange: () => run(true) }), ' 每 ' + hours + ' 小时自动同步'),
      h('button', { className: 'sm-bill-pill', type: 'button', disabled: busy || syncing,
        onClick: () => run(false) }, busy || syncing ? '同步中…' : '立即同步')),
    h('p', { className: 'sm-panel-muted' }, checked.rates ? '价格与时段更新于 ' +
      new Date(checked.rates).toLocaleString('zh-CN') : '价格与时段使用内置规则',
      ' · ', years.length ? years.join('、') + ' 年假期已同步' : '使用内置假期'),
    rates && h('details', null, h('summary', null, '北京时间峰时 ' +
      rates.peakWindows.map(w => w.map(clock).join('–')).join('、')),
      h('p', null, '周末和法定节假日全天平价。以下依次为输入、输出、缓存命中，单位为元／百万 Token。'),
      ['Flash','Pro'].map(name => {
        const r = rates[name.toLowerCase()]
        const line = s => [s.input,s.output,s.cacheRead].join(' / ')
        return h('p', { key: name }, name + '　峰时 ' + line(r) + '　平价 ' + line(r.offPeak))
      })),
    h('span', { role: 'status' }, issues.length ? issues.join('、') + ' 未更新，沿用已有规则' : note))
}

function BillingPrices({ billing, prices = [], onSaved }) {
  const [draft, setDraft] = React.useState(null)
  const [busy, setBusy] = React.useState(false)
  const [note, setNote] = React.useState('')
  const hidden = prices.filter(row => row.currency && row.currency !== 'CNY')
  const rows = draft || prices.filter(row => !row.currency || row.currency === 'CNY')
  const change = next => { setDraft(next); setNote('') }
  const save = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await api('usage', { billing: { displayCurrency: 'CNY', prices: [...priceRows(rows), ...hidden] } })
      if (!res?.ok || !res.config?.billing) throw new Error(res?.error || '保存失败，请重试')
      setDraft(null)
      setNote('已保存，历史费用已按新规则重算')
      onSaved(res.config.billing)
      window.dispatchEvent(new Event('soulmate:billing-saved'))
    } catch (err) {
      setNote(err.message)
    } finally {
      setBusy(false)
    }
  }
  const button = (text, onClick, disabled = false) => h('button', {
    key: text, type: 'button', disabled: busy || disabled, onClick, className: 'sm-bill-pill',
  }, text)
  const editor = (row, i) => {
    const update = (key, value) => change(rows.map((r, j) => j === i ? { ...r, [key]: value } : r))
    const field = (key, label, placeholder, numeric = false) => {
      const props = {
        value: row[key] ?? (key === 'pattern' ? row.match || '' : ''),
        onChange: e => update(key, e.target.value), disabled: busy, className: 'sm-bill-select',
      }
      return h('label', { key }, label, h('input', { ...props, placeholder, ...(numeric ? { type: 'number', min: 0, step: 'any' } : { type: 'text' }) }))
    }
    return h('div', { key: i, className: 'sm-price-rule' }, [
      h('div', { key: 'head', className: 'sm-price-actions' }, [
        h('b', { key: 'n' }, '规则 ' + (i + 1) + (row.label ? ' · ' + row.label : '')),
        row.offPeak ? h('span', { key: 'peak' }, '以下为峰时单价，保留原有分时设置') : null,
        button('删除', () => change(rows.filter((_, j) => i !== j))),
      ]),
      field('pattern', '模型匹配（正则）', '^gpt-4o$'),
      field('vendor', '厂商（可选）', '例如 aliyun'),
      field('input', '输入', '必填', true),
      field('output', '输出', '必填', true),
      field('cacheRead', '缓存读取', '同输入', true),
    ])
  }
  return h(React.Fragment, null,
    billing?.sync && h(OfficialPrices, { billing, onSaved }),
    h('details', { className: 'sm-price-editor' }, [
    h('summary', { key: 'title' }, '自定义单价（' + rows.length + '）'),
    h('p', { key: 'hint', className: 'sm-panel-muted' },
      '单价单位为元／百万 Token。按顺序匹配模型名或提供商/模型名，首条匹配优先于内置价格。保存后会重算历史费用。'),
    ...rows.map(editor),
    h('div', { key: 'actions', className: 'sm-price-actions' }, [
      button('添加规则', () => change([...rows, { pattern: '', currency: 'CNY' }]), rows.length + hidden.length >= 100),
      button('撤销修改', () => change(null), !draft),
      button(busy ? '保存中…' : '保存单价', save, !draft),
      h('span', { key: 'note', role: 'status' }, note),
    ]),
  ]))
}

module.exports = { BillingPrices, priceRows }
