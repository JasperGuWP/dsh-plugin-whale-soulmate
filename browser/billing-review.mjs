const React=require('react')
const h=React.createElement
const money=n=>'¥'+n.toFixed(4)
function recommendation(g){
  if(!/^(aliyunbailian|aliyun|dashscope|qwen-token-plan(-cn)?)$/i.test(g.provider))return null
  if(/^(kimi\/)?kimi-k3$/i.test(g.model))return {label:'Kimi K3 · 输入 20，输出 100',values:{input:'20',output:'100'}}
  if(/^deepseek-v4-pro-0813$/i.test(g.model))return {label:'峰时 9 / 27，平价 4.5 / 13.5',values:{input:'9',output:'27'},
    extra:{offPeak:{input:4.5,output:13.5},weekdaysOnly:true,cnHolidays:true,peakWindows:[[9,12],[14,18]],tzOffsetMinutes:480}}
  return null
}
function Review({data}){
  const [month,setMonth]=React.useState('')
  const [focus,setFocus]=React.useState('')
  const [order,sort]=React.useState('api')
  const x=data.insights, c=data.reconciliation
  const months=[...new Set(x.lines.map(l=>l.day.slice(0,7)))].sort().reverse()
  const m=months.includes(month)?month:months[0]
  const days=new Map()
  for(const r of x.lines){
    if(!r.day.startsWith(m))continue
    const b=days.get(r.day)||{api:0,plan:0,missing:0,calls:0}
    for(const k of Object.keys(b))b[k]+=r[k]
    days.set(r.day,b)
  }
  const max=Math.max(0.000001,...[...days.values()].map(b=>b.api+b.plan))
  const picked=days.get(focus)
  const info=b=>'API '+money(b.api)+' · 套餐 '+money(b.plan)+' · '+b.calls+' 次，未计价 '+b.missing+' 次'
  const list=[...(data.ranking||[])].sort((a,b)=>b[order]-a[order]).slice(0,20)
  return h('div',null,
    h('details',null,h('summary',null,'DeepSeek 余额对账 · 本次登录期间'),
      c?h('div',null,h('p',null,'从 '+new Date(c.from).toLocaleString()+' 起，余额净减少 '+money(c.spent)+' · 本地估算 '+money(c.estimate)+' · 差额 '+money(c.delta)),
      h('p',null,'仅对比 DeepSeek 账号。充值、赠金、其他客户端和结算延迟会影响余额。未计价 '+c.missing+' 次。')):'等待账号余额'),
    h('p',null,'平价时段较峰时少 '+money(x.off||0)+'（同等缓存用量，含套餐等值）'),
    m&&h('details',null,h('summary',null,'消费日历 · 区间内参考合计'),
      h('select',{value:m,className:'sm-bill-select',onChange:e=>{setMonth(e.target.value);setFocus('')}},...months.map(v=>h('option',{key:v},v))),
      h('div',{className:'sm-spend-calendar'},...Array.from('一二三四五六日').map(s=>h('b',{key:s},s)),
        ...Array.from({length:new Date(Number(m.slice(0,4)),Number(m.slice(5)),0).getDate()},(_,i)=>{
          const k=m+'-'+String(i+1).padStart(2,'0'), b=days.get(k)
          const amount=b?b.api+b.plan:0
          return h('button',{type:'button',key:k,disabled:!b,title:b?k+' '+info(b):k,
            onClick:()=>setFocus(k),style:{gridColumnStart:i===0?(new Date(k).getUTCDay()||7):undefined,
            background:b?'rgba(77,107,254,'+(0.08+0.55*amount/max)+')':'transparent'}},
            i+1,h('small',null,b?(b.calls===b.missing?'未计价':amount.toFixed(2)):'—'))
        })),picked&&h('p',null,focus+' · '+info(picked))),
    h('details',null,h('summary',null,'会话消费排行 · 每次调用只计入来源会话'),
      h('select',{className:'sm-bill-select',value:order,onChange:e=>sort(e.target.value)},
        h('option',{value:'api'},'API 估算'),h('option',{value:'plan'},'套餐等值'),h('option',{value:'tokens'},'Token 用量')),
      list.length?list.map((s,i)=>h('p',{key:s.id,title:s.id},(i+1)+'. '+s.id.slice(-8)+' · '+s.tokens.toLocaleString()+' tokens · '+info(s))):'暂无会话，请先重算历史'))
}
module.exports={Review,recommendation}