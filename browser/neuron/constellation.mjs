// Real themes anchor the nucleus. Memory groups follow two interleaved arms.
// The arms are spatial guides, never stored as memory links.
/** Topic shell radius grows with the number of topics, but saturates. */
const TOPIC_SHELL_MIN = 9
const TOPIC_SHELL_GAIN = 2.0
const TOPIC_SHELL_MAX = 24
/** Fact cloud radius around its topic: small clusters stay tight, big ones spread. */
const CLOUD_MIN = 1.6
const CLOUD_GAIN = 0.9
const CLOUD_MAX = 6.2
const PRIVATE_DISTANCE = 34


const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

/** Radius of the gold shell for `n` topics. */
function topicShell(n) {
  return clamp(TOPIC_SHELL_MIN + TOPIC_SHELL_GAIN * Math.sqrt(Math.max(1, n)), TOPIC_SHELL_MIN, TOPIC_SHELL_MAX)
}

/** Radius of the fact cloud for `k` facts hanging off one topic. */
function cloudShell(k) {
  return clamp(CLOUD_MIN + CLOUD_GAIN * Math.sqrt(Math.max(1, k)), CLOUD_MIN, CLOUD_MAX)
}

function armPoint(r,side){
  const angle=.32*r-1.4+side*Math.PI
  return {x:r*Math.cos(angle),y:0,z:r*Math.sin(angle)}
}

const layouts = new WeakMap()
/** Empty layout for a null/graphless canvas. `world` must be fresh per call: sharing one
 * Map would let two renders mutate each other's positions. */
const emptyLayout = () => ({ world: new Map(), halfDepth: 1, extent: 3 })

/** Deterministic layout of a neural graph as a scattered memory galaxy. */
function layoutMemoryGalaxy(graph) {
  // A WeakMap needs an object key. `graph` is legitimately null before the first engine
  // poll lands (and on a fresh install with no memories), so returning an empty layout is
  // the only thing that keeps the rAF loop alive — otherwise every frame throws on the
  // WeakMap lookup and the tab stays a black rectangle forever.
  if (!graph || typeof graph !== 'object') return emptyLayout()
  const cached = layouts.get(graph)
  if (cached) return cached

  const nodes = (graph && graph.nodes) || []
  const links = (graph && graph.synapses) || []
  const world = new Map()

  // A dated spiral for the important-memory view. Its golden trail is chronological.
  if(graph.chronological && nodes.length>1){
    const timeline=nodes.slice().sort((a,b)=>(Date.parse(a.createdAt)||Infinity)-(Date.parse(b.createdAt)||Infinity))
    timeline.forEach((n,i)=>{
      const u=i/(timeline.length-1)
      const angle=0.6+u*Math.PI*Math.max(1.6,Math.sqrt(timeline.length)*.8)
      const r=4+10*u+Math.sin(i*2.1)*1.6
      world.set(n.id,{x:Math.cos(angle)*r,y:Math.cos(i*2.3)*2,z:Math.sin(angle)*r})
    })
    const result={world,extent:16,coreExtent:16,halfDepth:8}
    layouts.set(graph,result)
    return result
  }
  const topics = nodes.filter((n) => n && n.kind === 'wiki_star')
  const facts = nodes.filter((n) => n && n.kind === 'fact_neuron')
  const episodes = nodes.filter((n) => n && n.kind === 'episode_crystal')
  const sessionStars = nodes.filter((n) => n && n.kind === 'session_star')
  const transcripts = nodes.filter((n) => n && n.kind === 'transcript_star')
  const shielded = nodes.filter((n) => n && n.kind === 'private_shielded')
  const others = nodes.filter((n) => n && !['wiki_star', 'fact_neuron', 'episode_crystal', 'session_star', 'transcript_star', 'private_shielded'].includes(n.kind))

  // Dream pages are diaries, not themes (a sky of "soulmate的梦" gold suns reads as
  // clutter), and they never own children: the facts came first, the dream was written
  // *from* them. Themes keep the spiral arms.
  const dreamTopics = topics.filter((n) => String(n.id).startsWith('wiki:dream-') || /梦/.test(String(n.label || '')))
  const themeTopics = topics
    .filter((n) => !dreamTopics.includes(n))
    .sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1))
  const themeIds = new Map(themeTopics.map((n, i) => [n.id, i]))
  const mementos = others.filter((n) => n.kind === 'memento_relic')
  const cloud = others.filter((n) => n.kind !== 'memento_relic')

  // Stable per-id randomness: a star's place must not jump when its neighbours change.
  // The old (h*31 + c) % 1000 hash mapped `fact:1 … fact:60` to nearly the same value
  // (measured: every angle inside a 3% band), which piled each cluster into one arc.
  // FNV-1a plus an avalanche finaliser spreads sequential ids uniformly.
  const hashNum = (s) => {
    let h = 2166136261
    const t = String(s || '')
    for (let i = 0; i < t.length; i += 1) {
      h ^= t.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return h >>> 0
  }
  const h01 = (id, salt = 0) => {
    let x = (hashNum(id) ^ Math.imul(salt + 1, 0x9e3779b9)) >>> 0
    x ^= x >>> 16
    x = Math.imul(x, 0x7feb352d)
    x ^= x >>> 15
    x = Math.imul(x, 0x846ca68b)
    x ^= x >>> 16
    return (x >>> 0) / 4294967296
  }
  themeTopics.forEach((node,i)=>{
    const r=themeTopics.length===1?0:Math.min(4.8,1.55*Math.sqrt(i+1))
    const angle=2.399963*i+.7
    world.set(node.id,{x:r*Math.cos(angle),y:0,z:r*Math.sin(angle)})
  })

  // --- facts orbit ONLY real themes; dream pages never own children ---
  const parentOfFact = new Map()
  for (const link of links) {
    if (!link || (link.kind && link.kind !== 'topic_cluster')) continue
    const a = link.source
    const b = link.target
    if (themeIds.has(b) && !themeIds.has(a)) parentOfFact.set(a, b)
    else if (themeIds.has(a) && !themeIds.has(b)) parentOfFact.set(b, a)
  }
  // Facts the graph never linked no longer get round-robined onto an arbitrary sun —
  // that fabricated a relationship. Same-topic strays gather into their own small
  // drift constellation between the arms and the diary band.
  const driftBuckets = new Map()
  for (const f of facts) {
    if (parentOfFact.has(f.id)) continue
    const key = String(f.label || '').trim() || '零散'
    if (!driftBuckets.has(key)) driftBuckets.set(key, [])
    driftBuckets.get(key).push(f)
  }

  const around=new Map()
  function cluster(group,centre,radius){
    group.sort(byId).forEach((node,i)=>{
      const a=i*2.399963+1
      const r=radius*Math.sqrt((i+.4)/group.length)
      world.set(node.id,{x:centre.x+r*Math.cos(a),y:centre.y+h01(node.id,5)-.5,z:centre.z+r*Math.sin(a)})
    })
  }
  function byId(a,b){return a.id<b.id?-1:a.id>b.id?1:0}
  for(const f of facts){
    const parent=parentOfFact.get(f.id)
    if(!parent)continue
    if(!around.has(parent))around.set(parent,[])
    around.get(parent).push(f)
  }
  for(const [id,group] of around)cluster(group,world.get(id),cloudShell(group.length))
  const milestones=cloud.filter(n=>n.kind==='milestone_spark').sort(byId)
  milestones.forEach((n,i)=>{
    const a=2.399963*i-.85
    const r=themeTopics.length?3.3:1.5
    world.set(n.id,{x:r*Math.cos(a),y:.7,z:r*Math.sin(a)})
  })
  // Keep neighbouring dates together on the outer arms. Sort each kind explicitly
  // so the same data in a different response order produces the same sky.
  const singles=list=>list.slice().sort(byId).map(n=>[n])
  const groups=[...driftBuckets].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,g])=>g)
  const outer=[...singles(mementos),...singles(episodes),...singles(sessionStars),
    ...singles(transcripts),...singles(cloud.filter(n=>n.kind!=='milestone_spark'))]
  const dreams=singles(dreamTopics)
  const radius=20
  const lanes=[[],[]]
  groups.concat(outer).forEach((g,i)=>lanes[i%2].push(g))
  lanes.forEach((lane,side)=>{
    // Insert the bright dream pages at regular intervals on both arms.
    const highlights=dreams.filter((_,i)=>i%2===side)
    const start=Math.ceil(lane.length*.18)
    const space=lane.length-start+highlights.length
    highlights.forEach((g,i)=>lane.splice(start+Math.floor((i+.5)*space/highlights.length),0,g))
    let cursor=0
    const weight=g=>Math.sqrt(g.length)
    const sum=lane.reduce((s,g)=>s+weight(g),0)
    lane.forEach(group=>{
      const t=(cursor+weight(group)*.5)/sum
      cursor+=weight(group)
      const r=4.7+(radius-4.7)*Math.pow(t,.78)
      const centre=armPoint(r,side)
      const id=group.sort(byId)[0].id
      if(group.length===1){
        const spread=lane.length<5 ? .18 : 1.45
        centre.x+=(h01(id,6)-.5)*spread
        centre.z+=(h01(id,7)-.5)*spread
        centre.y=(h01(id,8)-.5)*1.5
        world.set(id,centre)
      }else cluster(group,centre,Math.min(3,.79*Math.sqrt(group.length)))
    })
  })
  if(nodes.length===1&&!shielded.length)world.set(nodes[0].id,{x:0,y:0,z:0})
  let extent=6
  for(const p of world.values())extent=Math.max(extent,Math.hypot(p.x,p.y,p.z))
  const visibleExtent=extent
  shielded.slice().sort(byId).forEach((node,i)=>{
    const a=i*2.399963
    world.set(node.id,{x:-PRIVATE_DISTANCE-i%3,y:Math.sin(a)*5,z:Math.cos(a)*5})
    extent=Math.max(extent,PRIVATE_DISTANCE+3)
  })
  const out = { world, halfDepth: visibleExtent / 3, extent, coreExtent:visibleExtent, spiral:groups.length+outer.length+dreams.length>=6 }
  layouts.set(graph, out)
  return out
}

module.exports = { armPoint, layoutMemoryGalaxy, topicShell, cloudShell }