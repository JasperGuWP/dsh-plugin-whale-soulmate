const css=require('./observatory-style.mjs')
const {nodeTint}=require('./palette.mjs')
const {neuronViewOf,resetView,flyTo,MAX_ZOOM,MIN_ZOOM}=require('./camera.mjs')
const {drawNeurons}=require('./render.mjs')
const {noteEvents,progressActive}=require('./process.mjs')
const {labels,hidden,dayOf,important,anniversary,filterSky,animateSky}=require('./explore.mjs')

const paths={
  star:'M12 1Q13 11 22 12Q13 13 12 23Q11 13 2 12Q11 11 12 1 M19 2v5M16.5 4.5h5 M4 17v4M2 19h4',
  search:'M17 9.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0M15 15l7 7',
  open:'M12 4H4v16h16v-8M13 11l8-8m-7 0h7v7',
  close:'M5 5l14 14M19 5L5 19',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  home:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  links:'M7 6a2 2 0 1 1-4 0a2 2 0 1 1 4 0M21 8a2 2 0 1 1-4 0a2 2 0 1 1 4 0M12 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0M6 8l3 9M12 17l6-7M7 6l10 2',
  pause:'M8 5v14M16 5v14',play:'M6 4l13 8-13 8z',power:'M4 18C0 4 14 8 20 3c1 17-8 18-14 16M3 22l11-11',
}
const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>'
const btn=(id,text,show=false)=>'<button type="button" id="'+id+'" title="'+text+'" aria-label="'+text+'">'+icon(id)+(show?'<span>'+text+'</span>':'')+'</button>'
const html=`<style>${css}</style><main>
<canvas aria-label="记忆星图，拖动旋转、滚轮缩放、单击固定、双击飞近"></canvas>
<header>${icon('star')}<div><h1>记忆星海</h1><small id="count">正在点亮星空…</small></div>
<label>${icon('search')}<input type="search" aria-label="搜索记忆" placeholder="搜索记忆，回车定位"></label>
${btn('open','独立窗口',true)}${btn('close','关闭星海 · Esc')}</header>
<nav aria-label="记忆类型"></nav>
<aside hidden><div class="row"><i></i><small id="type"></small></div><h2></h2><p></p><small id="dateText"></small><div class="row browse" hidden><button id="prev" aria-label="上一条">‹</button><small id="page"></small><button id="next" aria-label="下一条">›</button></div><button id="fly">飞近这颗星　↗</button></aside>
<output aria-live="polite"></output>
<section>${btn('minus','缩小')}${btn('home','全景',true)}${btn('plus','放大')}${btn('links','关联线',true)}${btn('pause','暂停动画')}${btn('power','低功耗',true)}</section>
<footer>${btn('play','回放成长')}<input id="date" type="date" aria-label="查看截至指定日期的记忆">
<div class="track"><div id="bars"></div><input id="time" type="range" min="0" aria-label="按有新增记忆的日期回放"></div>
<small id="daily"></small><button id="now">现在</button></footer></main>`

function mountSky(host,{api,close,openWindow,until=Infinity}){
  const root=host.shadowRoot||host.attachShadow({mode:'open'})
  root.innerHTML=html
  const $=s=>root.querySelector(s)
  const canvas=$('canvas'),view=neuronViewOf(canvas),search=$('input[type=search]')
  const range=$('#time'),date=$('#date'),notice=$('output')
  view.externalCard=true
  let full,graph,kind='',days=[],cutoff=until,selected,playing=false,lastStep=0
  let cursor=0,dead=false,busy=false,toast='',expire=0,lastText='',showerDay=''
  const status=text=>{toast=text;expire=Date.now()+4000}
  function resize(){
    const dpr=Math.min(view.lowPower?1:2,window.devicePixelRatio||1)
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr)
    if(!w||!h)return
    view.panX*=w/canvas.width
    view.panY*=h/canvas.height
    canvas.width=w
    canvas.height=h
  }
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const color=k=>'rgb('+nodeTint(k).join(',')+')'
  function categories(){
    const nav=$('nav')
    const counts=new Map()
    for(const n of full.nodes){
      if(Date.parse(n.createdAt)>cutoff||hidden(n))continue
      counts.set(n.kind,(counts.get(n.kind)||0)+1)
      if(important(n))counts.set('important',(counts.get('important')||0)+1)
    }
    const keys=['',...Object.keys(labels).filter(k=>k!=='private_shielded'&&(counts.has(k)||kind===k)),'important']
    for(const el of Array.from(nav.children))if(!keys.includes(el.dataset.kind))el.remove()
    keys.forEach((k,index)=>{
      let b=nav.children[index]
      if(!b||b.dataset.kind!==k){
        b=document.createElement('button')
        b.dataset.kind=k
        const dot=document.createElement('i')
        dot.style.color=k==='important'?'#ffda94':k?color(k):'#eafaff'
        b.append(dot,k==='important'?'重要星座':labels[k]||'全部',document.createElement('small'))
        b.onclick=()=>{kind=k;apply(true)}
        nav.insertBefore(b,nav.children[index]||null)
      }
      b.setAttribute('aria-pressed',String(k===kind))
      b.lastChild.textContent=k?counts.get(k)||0:full.nodes.filter(n=>!(Date.parse(n.createdAt)>cutoff)).length
    })
  }
  function timeline(){
    const byDay=new Map()
    let estimated=0,undated=0
    for(const n of full.nodes){
      if(hidden(n))continue
      const day=dayOf(n.createdAt)
      if(!day){undated++;continue}
      if(n.dateEstimated)estimated++
      byDay.set(day,(byDay.get(day)||0)+1)
    }
    days=[...byDay.keys()].sort()
    const peak=Math.max(1,...byDay.values())
    $('#bars').replaceChildren(...days.map(d=>{
      const b=document.createElement('b')
      b.style.height=(15+85*Math.sqrt(byDay.get(d)/peak))+'%'
      return b
    }))
    range.max=days.length
    range.disabled=$('#play').disabled=!days.length
    date.max=dayOf(Date.now())
    $('footer').title='按记录日期累计显示现有记忆，摘要为当前内容。'+estimated+' 条按更新时间估算，'+undated+' 条无日期，始终保留。'
  }
  function apply(reset=false){
    if(!full)return
    if(reset)resetView(view)
    graph=filterSky(full,{kind,query:search.value,until:cutoff})
    view.constellation=kind==='important'
    view.history=Number.isFinite(cutoff)
    view.liveGraph=full
    const day=view.history?dayOf(cutoff):dayOf(Date.now())
    date.value=day
    range.value=view.history?Math.max(0,days.filter(d=>d<=day).length-1):days.length
    range.setAttribute('aria-valuetext',view.history?day:'现在')
    const added=graph.nodes.filter(n=>!hidden(n)&&dayOf(n.createdAt)===day).length
    $('#daily').textContent=(view.history?'当日':'今日')+' +'+added
    $('#now').setAttribute('aria-pressed',String(!view.history))
    const locked=graph.nodes.filter(hidden).length
    $('#count').textContent=graph.nodes.length+' 颗星 · '+graph.synapses.length+' 条关联'+(locked?' · '+locked+' 颗已锁定':'')
    if(!graph.nodes.some(n=>n.id===view.pinned)){view.pinned=null;view.flying=null}
    if(!graph.nodes.some(n=>n.id===view.hoverId))view.hoverId=null
    const celebrate=anniversary(graph.nodes,day)
    if(celebrate&&day!==showerDay){
      showerDay=day
      view.showerAt=performance.now()
      status('里程碑纪念日 · '+day)
    }else if(!celebrate){view.showerAt=null;showerDay=''}
    categories()
    selected=null
    detail()
  }
  function detail(){
    if(!graph)return
    const id=view.hoverId||view.pinned
    const node=(id&&graph.nodes.find(n=>n.id===id))||((search.value||kind)&&graph.nodes.find(n=>!hidden(n)))
    if(node===selected)return
    selected=node
    $('aside').hidden=!node||hidden(node)
    if($('aside').hidden)return
    const browse=!!(search.value||kind)&&graph.nodes.length>1
    $('.browse').hidden=!browse
    if(browse)$('#page').textContent=(graph.nodes.indexOf(node)+1)+' / '+graph.nodes.length
    $('aside i').style.color=color(node.kind)
    const degree=graph.synapses.filter(l=>l.source===node.id||l.target===node.id).length
    $('#type').textContent=(labels[node.kind]||'记忆')+' · '+degree+' 条关联'
    $('h2').textContent=node.label||'未命名记忆'
    $('aside p').textContent=String(node.summary||node.content||'').slice(0,220)
    $('#dateText').textContent=(dayOf(node.createdAt)||'日期未知')+(node.dateEstimated?'（估算）':'')+' · 回忆 '+(node.recallCount||0)+' 次'
  }
  function play(value){
    playing=value
    $('#play').innerHTML=icon(value?'pause':'play')
    $('#play').title=value?'暂停回放':'回放成长'
    $('#play').setAttribute('aria-label',$('#play').title)
  }
  function seek(d){
    cutoff=d?Date.parse(d+'T23:59:59.999'):Infinity
    apply(true)
  }
  $('#play').onclick=()=>{
    play(!playing)
    if(playing){
      if(Number(range.value)>=days.length-1)seek(days[0])
      lastStep=performance.now()
    }
  }
  date.onchange=()=>{play(false);seek(date.value)}
  range.oninput=()=>{play(false);seek(days[Number(range.value)])}
  $('#now').onclick=()=>{play(false);seek('')}
  search.oninput=()=>{play(false);apply(true)}
  function fly(){
    if(selected&&!hidden(selected)){view.hoverId=null;flyTo(view,selected.id)}
  }
  search.onkeydown=e=>{if(e.key==='Enter')fly()}
  $('#fly').onclick=fly
  for(const [selector,step] of [['#prev',-1],['#next',1]]){
    $(selector).onclick=()=>{
      const list=graph.nodes
      const next=list[(list.indexOf(selected)+step+list.length)%list.length]
      if(next&&!hidden(next)){
        resetView(view)
        view.pinned=next.id
        detail()
        fly()
      }
    }
  }
  $('#home').onclick=()=>{search.value='';kind='';apply(true)}
  for(const [id,factor] of [['#minus',.8],['#plus',1.25]]){
    $(id).onclick=()=>{
      view.flying=null
      view.userFramed=true
      const next=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,view.zoom*factor))
      view.panX*=next/view.zoom
      view.panY*=next/view.zoom
      view.zoom=next
    }
  }
  function toggle(id,key,inverse=false){
    const b=$(id)
    function update(){
      b.setAttribute('aria-pressed',String(inverse?!view[key]:!!view[key]))
      if(key==='paused'){
        b.innerHTML=icon(view.paused?'play':'pause')
        b.title=view.paused?'继续动画':'暂停动画'
        b.setAttribute('aria-label',b.title)
      }
    }
    b.onclick=()=>{view[key]=!view[key];update();if(key==='lowPower')resize()}
    update()
  }
  toggle('#links','hideLinks',true)
  toggle('#power','lowPower')
  toggle('#pause','paused')
  $('#close').onclick=close
  $('#open').hidden=!openWindow
  $('#open').onclick=async()=>{
    const r=await openWindow(Number.isFinite(cutoff)?cutoff:null)
    status(r?.already?'独立窗口已在运行，保留原视图':r?.ok?'已打开独立窗口':r?.error||'独立窗口打开失败')
  }
  function key(e){
    if(e.key==='Escape'){
      e.preventDefault()
      if(search.value){search.value='';apply(true)}
      else close()
    }
  }
  window.addEventListener('keydown',key)
  async function poll(){
    if(dead||busy||document.hidden)return
    busy=true
    try{
      const g=await api('neural-graph?since='+cursor)
      if(dead)return
      if(!Array.isArray(g?.nodes))throw Error()
      if(full&&g.events?.length)noteEvents(canvas,g.events,Date.now())
      cursor=g.eventSeq||cursor
      full=g
      timeline()
      apply()
    }catch{status('暂时无法读取记忆，稍后自动重试')}
    finally{busy=false}
  }
  poll()
  const timer=setInterval(poll,8000)
  document.addEventListener('visibilitychange',poll)
  const stop=animateSky(canvas,view,t=>{
    if(playing&&t-lastStep>=1350){
      lastStep=t
      const next=days[Number(range.value)+1]
      seek(next)
      if(!next)play(false)
    }
    drawNeurons(canvas,graph,t)
    detail()
    const text=Date.now()<expire?toast:!graph?'正在连接星海…':!graph.nodes.length?'当前范围没有匹配的记忆':
      [view.history?'回看至 '+new Date(cutoff).toLocaleString():progressActive(canvas)?'正在整理记忆…':'',
        view.omitted?'已按重要程度隐藏 '+view.omitted+' 颗，搜索或筛选可定位':'',
        kind==='important'?'里程碑与五星事实 · 金线按记录日期相连':search.value?'匹配 '+graph.nodes.length+' 颗星，按回车飞近首项':''].filter(Boolean).join(' · ')
    if(text!==lastText){notice.textContent=text;lastText=text}
  })
  return ()=>{
    dead=true
    stop()
    clearInterval(timer)
    observer.disconnect()
    document.removeEventListener('visibilitychange',poll)
    window.removeEventListener('keydown',key)
    root.replaceChildren()
  }
}
module.exports={mountSky}
