// Keep shares and chart scales in a single unit. Never infer a currency conversion.
function rankModels(models, totals, currency) {
  const total = Number(totals?.[currency]) || 0
  if (!total) return []
  return (models || []).map(m => {
    const amount = Number(m.cost?.[currency]) || 0
    return { ...m, amount, pct: Math.round(100 * amount / total) }
  }).filter(m => m.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 6)
}

// The API supplies sorted local date keys. Use UTC for calendar arithmetic so client
// timezone and daylight saving never move a ledger day to a different week.
function trendSeries(days, currency, mode) {
  const list = days || []
  const span = list.length ? (Date.parse(list[list.length - 1].dateKey) - Date.parse(list[0].dateKey)) / 86400000 : 0
  const unit = mode || (span >= 280 ? '月' : span >= 40 ? '周' : '日')
  const buckets = new Map()
  for (const day of list) {
    let key = day.dateKey
    if (unit === '月') key = key.slice(0, 7)
    if (unit === '周' && Number.isFinite(Date.parse(key))) {
      const monday = new Date(key)
      monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
      key = monday.toISOString().slice(0, 10) + ' 当周'
    }
    const bucket = buckets.get(key) || { key, amount: 0 }
    bucket.amount += Number(day.cost?.[currency]) || 0
    buckets.set(key, bucket)
  }
  return { unit, bars: [...buckets.values()] }
}

module.exports = { rankModels, trendSeries }
