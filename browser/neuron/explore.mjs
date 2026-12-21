const labels = {
  wiki_star:'主题', fact_neuron:'事实', episode_crystal:'日记', session_star:'会话',
  transcript_star:'对话摘录', memento_relic:'纪念物', milestone_spark:'里程碑',
  remote_cloud:'云端', remote_capability:'能力', private_shielded:'已锁定'
}
function hidden(n) {
  return n.shielded || n.locked || n.kind === 'private_shielded' || n.zone === 'private_vault'
}
function dayOf(value) {
  const d = new Date(value)
  if (!value || !Number.isFinite(+d)) return ''
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function important(n) {
  return !hidden(n) && (n.kind === 'milestone_spark' || (n.importance >= 5 && n.kind === 'fact_neuron'))
}
function anniversary(nodes,day) {
  return nodes.some(n=>{
    if (n.kind !== 'milestone_spark' || hidden(n)) return false
    const date = dayOf(n.createdAt)
    return date && date <= day && date.slice(5) === day.slice(5)
  })
}
function filterSky(graph,{kind='',query='',until=Infinity}={}) {
  const q = query.trim().toLowerCase()
  const nodes = graph.nodes.filter(n=>{
    if (Date.parse(n.createdAt)>until) return false
    if (hidden(n)) return !kind && !q
    if (kind==='important' ? !important(n) : kind && kind!==n.kind) return false
    return !q || [n.label,n.summary,n.content].some(s=>typeof s==='string' && s.toLowerCase().includes(q))
  })
  const ids = new Set(nodes.filter(n=>!hidden(n)).map(n=>n.id))
  return {nodes,chronological:kind==='important',synapses:(graph.synapses||[]).filter(l=>ids.has(l.source)&&ids.has(l.target))}
}
function frameRate(view,slow,idle) {
  if (view.lowPower) return 12
  if (view.flying || !idle) return slow ? 24 : 48
  return slow || view.paused ? 10 : 24
}
function animateSky(canvas,view,paint) {
  let last=0,active=0,raf,slow=false,visible=true,closed=false
  const wake=()=>{ active=performance.now() }
  const events=['pointerdown','pointermove','wheel','keydown']
  for(const e of events)canvas.addEventListener(e,wake,{passive:true})
  function frame(now) {
    raf=requestAnimationFrame(frame)
    if(now-last < 1000/frameRate(view,slow,now-active>5000)-1)return
    last=now
    const start=performance.now()
    paint(now)
    const cost=performance.now()-start
    if(cost>22)slow=true
    else if(cost<12)slow=false
  }
  function sync(){
    cancelAnimationFrame(raf)
    if(!closed && visible && !document.hidden)raf=requestAnimationFrame(frame)
  }
  const observer=typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting
    sync()
  }) : null
  observer?.observe(canvas)
  document.addEventListener('visibilitychange',sync)
  sync()
  return ()=>{
    closed=true
    observer?.disconnect()
    document.removeEventListener('visibilitychange',sync)
    for(const e of events)canvas.removeEventListener(e,wake)
    cancelAnimationFrame(raf)
  }
}
module.exports={labels,hidden,dayOf,important,anniversary,filterSky,animateSky,frameRate}
