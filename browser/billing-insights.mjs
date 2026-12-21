const React = require('react')
const h = React.createElement
const { Review, recommendation } = require('./billing-review.mjs')
const { api } = require('./util.mjs')
const yuan = n => '¥' + Number(n || 0).toFixed(4).replace(/\.?0+$/, '')
const button = (text, onClick, disabled) => h('button', { type:'button', className:'sm-bill-pill', disabled, onClick },text)

function csv(lines) {
  const rows = [['日期','提供商','模型','调用次数','Token','API 估算（元）','套餐等值（元）','缓存节省（元）','平价时段节省（元）','未计价次数'],
    ...lines.map(r=>[r.day,r.provider,r.model,r.calls,r.tokens,r.api,r.plan,r.saved,r.off||0,r.missing])]
  const cell = v => '"' + String(v).replace(/^(\s*[=+\-@\t\r])/, "'$1").replaceAll('"','""') + '"'
  return '\ufeff' + rows.map(row=>row.map(cell).join(',')).join('\r\n')
}
function download(lines) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv(lines)],{ type:'text/csv;charset=utf-8' }))
  a.download = 'Soulmate-' + lines[0].day + '-' + lines.at(-1).day + '.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href), 5000)
}

function SessionBill({sessionId}) {
  const [data,set] = React.useState(null)
  React.useEffect(()=>{
    if (!sessionId) return
    let alive = true, id = 0
    const load = async () => {
      if (document.hidden) return
      const seq = ++id
      const value = await api('usage/session?sessionId='+encodeURIComponent(sessionId))
      if (alive && seq === id && value.ok) set({...value,sessionId})
    }
    load()
    window.addEventListener('soulmate:billing-saved',load)
    const timer = setInterval(load, 6000)
    return ()=>{alive=false;clearInterval(timer);window.removeEventListener('soulmate:billing-saved',load)}
  },[sessionId])
  if ((!data?.calls && !data?.inherited) || data?.sessionId !== sessionId) return null
  return h('div',{className:'sm-session-bill',title:'仅统计已入账调用。套餐按同等用量估算，实际扣费以服务商为准。'},
    '本会话 · ' + data.tokens.toLocaleString('zh-CN') + ' tokens',
    data.calls > data.missing && h('b',null,'API ≈ '+yuan(data.api)+' · 套餐等值 '+yuan(data.plan)),
    data.inherited > 0 && h('span',null,'继承 '+data.inherited+' 次，已在原会话计费'),
    data.saved > 0 && h('span',null,'缓存节省 '+yuan(data.saved)),
    data.missing > 0 && h('span',null,data.missing+' 次未计价'))
}

function alerts(s,balance) {
  if (!s) return []
  const messages = []
  if (s.budget && s.month.api >= s.budget*0.8) messages.push(s.month.api >= s.budget ? '本月 API 已达预算' : '本月 API 预算已用 80% 以上')
  if (s.threshold && Number.isFinite(balance) && balance <= s.threshold) messages.push('DeepSeek 余额偏低')
  if (s.change && s.change > Date.now()-86400000) messages.push('官方价格或时段有更新，详见用量统计')
  return messages
}

function changes(official) {
  return (official?.history || []).map(({until,rates},i,list)=>{
    const next = list[i+1]?.rates || official.rates
    if (!next) return null
    const diff = []
    const clock = n => [Math.floor(n),Math.round(n*60)%60].map(x=>String(x).padStart(2,'0')).join(':')
    const spans = r => r.peakWindows.map(w=>w.map(clock).join('–')).join('、')
    if (spans(rates)!==spans(next)) diff.push('峰时 '+spans(rates)+' → '+spans(next))
    for (const model of ['Flash','Pro']) for (const peak of [true,false]) {
      const pick = r => peak ? r[model.toLowerCase()] : r[model.toLowerCase()].offPeak
      for (const [k,label] of Object.entries({input:'输入',output:'输出',cacheRead:'缓存读取'})) {
        const a = pick(rates)[k], b = pick(next)[k]
        if (a!==b) diff.push(model+' '+(peak?'峰时':'平价')+label+' ¥'+a+' → ¥'+b+(a?'（'+(b>a?'+':'')+((b/a-1)*100).toFixed(1)+'%）':''))
      }
    }
    return diff.length ? h('details',{key:until},h('summary',null,new Date(until).toLocaleString('zh-CN')+' 检测到变更'),
      diff.map(line=>h('div',{key:line},line))) : null
  }).reverse()
}

function Insights({data,billing,onSaved,refresh}) {
  const [busy,setBusy] = React.useState(false)
  const [note,setNote] = React.useState('')
  const [draft,setDraft] = React.useState({})
  const [gap,setGap] = React.useState(null)
  const [rates,setRates] = React.useState({})
  const x = data.insights
  if (!x || !billing) return null
  const run = async (patch) => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      const res = patch ? await api('usage',{billing:patch}) : await api('usage/rebuild',{})
      if (!res.ok) throw new Error(res.error || '操作失败')
      if (patch) {
        onSaved(res.config.billing)
        if (patch.prices) setGap(null)
        else setDraft({})
      }
      setNote(patch ? (patch.prices ? '已补价，统计已重新计算' : '提醒设置已保存') :
        '扫描 '+res.sessions+' 份会话，补回 '+res.added+' 次调用，全部历史仍有 '+res.unpriced+' 次未计价')
      refresh()
      window.dispatchEvent(new Event('soulmate:billing-saved'))
      window.dispatchEvent(new Event('soulmate:prices-changed'))
    } catch (err) {setNote(err.message)}
    finally {setBusy(false)}
  }
  const field = (label,value,change) => h('label',null,label,h('input',{type:'number',min:0,step:'any',
    className:'sm-bill-select',value:value ?? '',onChange:e=>change(e.target.value)}))
  const limit = (key,label) => field(label,draft[key] ?? billing[key] ?? 0,v=>setDraft({...draft,[key]:v}))
  const rate = (key,label) => field(label,rates[key],v=>setRates({...rates,[key]:v,suggested:key==='cacheRead'&&rates.suggested}))
  const applyRate = () => {
    if (!rates.input || !rates.output || ['input','output','cacheRead'].some(k=>Number(rates[k])<0)) return setNote('请填写非负的输入和输出单价')
    const escape = s => s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')
    const pattern = '^'+escape(gap.provider)+'/'+escape(gap.model)+'$'
    const rule = { pattern,currency:'CNY',input:Number(rates.input),output:Number(rates.output) }
    if (rates.suggested) Object.assign(rule,recommendation(gap)?.extra)
    if (rates.cacheRead) rule.cacheRead = Number(rates.cacheRead)
    run({prices:[rule,...billing.prices.filter(p=>p.pattern!==pattern || p.currency==='USD')]})
  }
  const s = data.spending
  const warning = alerts(s,data.balance).concat(data.extras?.alerts || [])
  return h('div',{className:'sm-price-editor'},
    h('div',{className:'sm-insight-grid'},[['API 估算',x.api],['套餐等值',x.plan],['缓存节省估算',x.saved]].map(([name,n])=>
      h('div',{key:name},name,h('b',null,x.calls===x.missing?'—':yuan(n))))),
    h('p',{className:'sm-panel-muted'},'按调用模式或提供商名称分类。缓存节省为命中与普通输入的价差，套餐等值不计入预算。'),
    h('div',{className:'sm-price-actions'},button('导出区间 CSV',()=>download(x.lines),!x.lines.length),
      button(busy?'处理中…':'重算全部历史',()=>run(null),busy)),
    h('p',{role:'status'},note),
    h(Review,{data}),
    x.gaps.length > 0 && h('details',null,h('summary',null,'未计价诊断 · '+x.missing+' 次'),
      x.gaps.map(g=>h('div',{key:JSON.stringify(g),className:'sm-price-actions'},
        h('span',null,g.provider+' / '+g.model+' · '+g.calls+' 次 · '+g.reason),
        g.editable && button('补价',()=>{setGap(g);setRates({})},busy))),
      gap && h('div',null,h('p',null,gap.provider+' / '+gap.model+' · 元／百万 Token，应用于该线路全部历史'),
        recommendation(gap)&&h('p',null,
          h('a',{href:'https://help.aliyun.com/zh/model-studio/model-pricing',target:'_blank',rel:'noopener noreferrer'},'百炼北京参考价 ↗'),
          ' · '+recommendation(gap).label+'。请核实线路和计费日期，未计免费额度与缓存折扣。',
          button('填入建议单价',()=>setRates({...recommendation(gap).values,suggested:true}))),
        rates.suggested && recommendation(gap)?.extra && h('p',null,'将同时应用平价时段和法定假日规则'),
        h('div',{className:'sm-price-actions'},rate('input','输入'),rate('output','输出'),rate('cacheRead','缓存读取（可选）'),
          button('保存并重算',applyRate,busy),button('取消',()=>setGap(null))))),
    warning.length > 0 && h('p',{role:'alert',className:'sm-bill-alert'},warning.join(' · ')),
    s && h('details',null,h('summary',null,'本月 API 预算 · '+yuan(s.month.api)+' / '+(s.budget?yuan(s.budget):'未设置')),
      h('p',null,'按全部线路已计价 API 估算，达到 80% 和 100% 时提醒，0 表示关闭。'),
      h('div',{className:'sm-price-actions'},limit('monthlyBudget','月预算（元）'),limit('lowBalance','余额低于或等于（元）'),limit('turnLimit','单轮 API（元）'),limit('burstLimit','5 分钟 API（元）'),
        button('保存提醒',()=>run({monthlyBudget:Number(draft.monthlyBudget ?? billing.monthlyBudget),lowBalance:Number(draft.lowBalance ?? billing.lowBalance),turnLimit:Number(draft.turnLimit??billing.turnLimit??0),burstLimit:Number(draft.burstLimit??billing.burstLimit??0)}),busy)),
      h('p',null,Number.isFinite(data.balance)?'DeepSeek 余额 '+yuan(data.balance)+(s.daily>0?' · 按近 7 天日均估算可用 '+Math.max(0,data.balance/s.daily).toFixed(1)+' 天':' · 近 7 天用量不足'):'暂无可用余额')),
    s?.change > 0 && h('details',null,h('summary',null,'官方调价记录 · 元／百万 Token'),changes(billing.official)))
}
module.exports = { Insights, SessionBill, alerts, changes, csv }
