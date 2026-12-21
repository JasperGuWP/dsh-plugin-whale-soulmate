const React=require('react')
const {api}=require('./util.mjs')
const h=React.createElement
const labels={flip:'翻牌',catch:'接星星',mind:'猜心思'}
const intro={
 flip:['星光配对','翻开卡片，找出动作相同的伙伴。'],
 catch:['接住流星','移动鼠标、拖动或按 ← →，带我接住落下的星星。'],
 mind:['默契考验','看动作、读提示，猜猜我的小心思。最多可错两题。']
}
const poses={heart:'比心',wave:'挥手',sleep:'睡觉',eat:'吃饭',ski:'滑雪',game:'游戏',think:'思考',happy:'开心'}
const button=(text,fn,props={})=>h('button',{type:'button',onClick:fn,...props},text)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function mix(a){
 for(let i=a.length-1;i;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
function createRound(game,level,info){
 const cards=Object.keys(poses).slice(0,info.goal)
 return {...info,game,level,deck:mix([...cards,...cards]),matched:[],pair:[],hits:[],score:0,combo:0,count:0,
   t:0,delay:0,x:50,stars:[],spawn:0,serial:0,bursts:[],direction:0,phase:'play'}
}
function falling(r,dt,hit){
 const speed=[35,46,60][r.level]
 r.x=clamp(r.x+r.direction*dt*76,6,94)
 if(r.t>=r.spawn){
   const x=10+Math.random()*80
   r.stars.push({x,y:-4,id:++r.serial,phase:Math.random()*6})
   r.spawn=r.t+[1.43,1.08,.82][r.level]
 }
 for(const star of r.stars){
   star.y+=dt*speed
   star.x+=Math.sin(star.phase+star.y/23)*dt*5
   if(star.y>=73&&!star.tested){
     star.tested=true
     const ok=Math.abs(star.x-r.x)<[14,11,9][r.level]
     hit(ok,star.x,74)
     if(ok)star.gone=true
     if(r.phase!=='play')break
   }
 }
 r.stars=r.stars.filter(s=>s.y<104&&!s.gone)
}
function Pet({m,pose,animate=true}){
 const [broken,fail]=React.useState('')
 const state=m?.states?.[pose]?pose:'idle'
 const frame=m?.states?.[state]?.frames?.[0]
 const url=m?.frameUrls?.[frame?.id||frame],movie=m?.videoUrls?.[state]
 if(animate&&movie&&broken!==movie)return h('video',{key:movie,src:movie,poster:url,autoPlay:true,loop:true,muted:true,playsInline:true,onError:()=>fail(movie)})
 return url?h('img',{src:url,alt:poses[pose]||'伙伴',draggable:false}):h('span',null,'✦')
}
const sky=h('div',{className:'arc-sky','aria-hidden':true},
 ...Array.from({length:78},(_,i)=>h('i',{key:i,style:{left:(i*39.37%100)+'%',top:(i*i*1.57%96)+'%',animationDelay:-(i%13)*.36+'s',fontSize:8+i%8}} ,i%9===0?'✦':'·')),
 h('svg',{viewBox:'0 0 800 150',preserveAspectRatio:'none'},
 h('path',{d:'M0 38Q112 77 210 120T542 107T800 20V150H0Z',fill:'#aca9ff33'}),
 h('path',{d:'M0 87Q115 52 285 119T640 112T800 74V150H0Z',fill:'#9ccef939'}),
 h('path',{d:'M0 132Q122 84 301 135T800 109V150H0Z',fill:'#15195166'})))
function Games({skin,records,reload}){
 const [game,choose]=React.useState('flip'),[level,difficulty]=React.useState(1)
 const [m,set]=React.useState(),[note,report]=React.useState(''),[,paint]=React.useReducer(x=>x+1,0)
 const ref=React.useRef(null),sound=React.useRef(null),active=React.useRef(true),loading=React.useRef(false)
 const [audio,toggle]=React.useState(()=>{try{return localStorage.getItem('soulmate.game.sound')==='1'}catch{return false}})
 const enabled=React.useRef(audio)
 const r=ref.current
 function tone(pitch){
   if(!enabled.current||!window.AudioContext)return
   try{
     const ctx=sound.current??=new AudioContext()
     if(ctx.state==='suspended')void ctx.resume()
     const osc=ctx.createOscillator(),gain=ctx.createGain()
     osc.frequency.value=pitch;gain.gain.setValueAtTime(.045,ctx.currentTime)
     gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.22)
     osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.23)
   }catch{}
 }
 React.useEffect(()=>{
   let live=true
   api('pet/manifest?skin='+encodeURIComponent(skin||'winterboy-chibi')).then(res=>{if(live)set(res)})
   return()=>{live=false}
 },[skin])
 function reset(){
   ref.current=null;loading.current=false;report('');paint()
 }
 async function start(){
   if(loading.current)return
   tone(520)
   const ticket=loading.current={}
   report('准备中…')
   const info=await api('life/arcade/start',{game,level})
   if(!active.current||ticket!==loading.current)return
   loading.current=false
   if(!info.ok){report(info.error);return}
   ref.current=createRound(game,level,info)
   if(document.hidden)ref.current.phase='pause'
   report('');paint()
 }
 async function settle(a){
   a.saving=true
   const result=await api('life/arcade/finish',{id:a.id,hits:a.hits})
   a.saving=false;a.result=result
   if(active.current){paint();if(result.ok)reload()}
 }
 function finish(a){
   if(a.phase!=='play')return
   a.phase='end';a.won=a.count===a.goal
   tone(a.won?1047:220)
   void settle(a)
 }
 function hit(a,ok,x=50,y=44){
   if(a.phase!=='play')return
   a.hits.push(ok)
   a.combo=ok?a.combo+1:0
   const points=ok?100+Math.min(a.combo-1,5)*20:0
   a.score+=points
   if(ok)a.count++
   tone(ok?523+Math.min(5,a.combo)*52:196)
   a.bursts.push({key:a.hits.length,x:clamp(x,12,88),y,at:a.t,points})
   if(a.game==='catch'&&a.count>=a.goal)finish(a)
 }
 function pause(){
   const a=ref.current
   if(a?.phase==='play'){a.phase='pause';a.direction=0;paint()}
 }
 React.useEffect(()=>{
   active.current=true
   let id,last=performance.now()
   function tick(now){
     id=requestAnimationFrame(tick)
     const a=ref.current
     if(!a||a.phase!=='play'){last=now;return}
     const dt=(now-last)/1000
     if(dt<.025)return
     last=now
     if(dt>.7){pause();return}
     a.t+=dt
     a.bursts=a.bursts.filter(b=>a.t-b.at<.72)
     if(a.t>=a.seconds){finish(a);paint();return}
     if(a.game==='catch')falling(a,dt,(ok,x,y)=>hit(a,ok,x,y))
     if(a.delay&&a.t>=a.delay){
       a.delay=0;a.dirty=true
       if(a.game==='flip'){
         if(a.good)a.matched.push(...a.pair)
         a.pair=[]
       }
       if(a.count===a.goal||(a.game==='mind'&&a.hits.length>=a.quiz.length))finish(a)
     }
     if(a.game==='catch'||a.delay||a.bursts.length||Math.floor(a.t)!==Math.floor(a.t-dt)||a.phase==='end'||a.dirty)paint()
     a.dirty=false
   }
   function key(e){
     const a=ref.current
     if(a?.phase!=='play')return
     if(e.key==='Escape'){pause();return}
     if(a.game!=='catch'||!['ArrowLeft','ArrowRight'].includes(e.key))return
     e.preventDefault()
     a.direction=e.type==='keyup'?0:e.key==='ArrowLeft'?-1:1
     if(a.direction&&!e.repeat)a.x=clamp(a.x+a.direction*4,6,94)
   }
   const hide=()=>{if(document.hidden)pause()}
   id=requestAnimationFrame(tick)
   document.addEventListener('visibilitychange',hide)
   window.addEventListener('blur',pause)
   window.addEventListener('keydown',key);window.addEventListener('keyup',key)
   return()=>{active.current=false;cancelAnimationFrame(id);sound.current?.close()
     document.removeEventListener('visibilitychange',hide);window.removeEventListener('blur',pause)
     window.removeEventListener('keydown',key);window.removeEventListener('keyup',key)}
 },[])
 function flip(i){
   if(r.phase!=='play'||r.delay||r.matched.includes(i)||r.pair.includes(i))return
   r.pair.push(i);tone(380)
   if(r.pair.length===2){
     r.good=r.deck[r.pair[0]]===r.deck[i]
     r.delay=r.t+(r.good ? .5 : .85)
     hit(r,r.good,(i%4+.5)*25,Math.floor(i/4)*400/r.deck.length+9)
   }
   paint()
 }
 function move(e){
   if(game!=='catch'||r?.phase!=='play')return
   const b=e.currentTarget.querySelector('.arc-stage').getBoundingClientRect()
   r.x=clamp((e.clientX-b.left)/b.width*100,6,94)
 }
 function answer(q,value){
   if(r.phase!=='play'||r.delay)return
   r.good=q.answer===value;r.delay=r.t+1.15
   hit(r,r.good,50,25);paint()
 }
 function scene(){
   if(game==='flip')return h('div',{className:'arc-cards',style:{gridTemplateRows:'repeat('+r.deck.length/4+',minmax(0,1fr))'}},
     ...r.deck.map((pose,i)=>{
       const matched=r.matched.includes(i),up=matched||r.pair.includes(i)
       return button(h('span',null,h('i',null,'✦'),h('b',null,h(Pet,{m,pose,animate:false}),h('em',null,poses[pose]))),()=>flip(i),{
         key:i,className:(up?'up ':'')+(matched?'matched':''),disabled:up||!!r.delay,'aria-label':up?poses[pose]:'翻开第 '+(i+1)+' 张'})
     }))
   if(game==='catch')return h(React.Fragment,null,
     ...r.stars.map(s=>h('div',{key:s.id,className:'arc-star',style:{left:s.x+'%',top:s.y+'%'}},'★')),
     h('div',{className:'arc-player',style:{left:r.x+'%'}},h(Pet,{m,pose:r.combo>1?'happy':'idle'})),
     h('div',{className:'arc-net',style:{left:r.x+'%',width:[28,22,18][level]+'%'}}))
   const q=r.quiz[r.hits.length-(r.delay?1:0)]
   if(!q)return null
   return h('div',{className:'arc-quiz'},
     h('div',{className:'arc-bubble'},r.delay?(r.good?'答对啦！':'我想的是「'+q.answer+'」'):q.prompt),
     h(Pet,{m,pose:r.delay?(r.good?'happy':'pout'):q.pose}),
     h('div',null,...q.choices.map(v=>button(v,()=>answer(q,v),{key:v,disabled:!!r.delay,className:r.delay&&q.answer===v?'correct':''}))))
 }
 const best=Math.max(records?.[game+level]||0,r?.result?.best||0)
 const playing=r?.phase==='play',paused=r?.phase==='pause'
 const result=r?.result
 function cover(){
   const end=r?.phase==='end'
   const msg=!r?intro[game][1]:paused?'进度已保留，准备好了再继续。':r.name+' · '+(r.won?{catch:'看！星星都落在我们手心里了。',flip:'你把我的每个小动作都记住啦！',mind:'我的心思都被你猜中了。'}[game]:'差一点点，下次我也陪你！')
   return h('div',{className:'arc-cover',key:r?.phase||game},
     h('div',{className:'arc-orbit'},h(Pet,{m,pose:!r?['wave','happy','think'][Object.keys(labels).indexOf(game)]:paused?'sit':r.won?'heart':'pout'})),
     h('b',null,!r?intro[game][0]:paused?'已暂停':(r.won?'挑战成功':'本局结束')+' · '+r.score+' 分'),
     h('div',null,msg),
     end&&h('div',{className:'arc-reward','aria-live':'polite'},r.saving?'正在结算…':!result?.ok?button('重新结算',()=>settle(r)): (result.record?'新纪录  ✦  ':'')+(r.won?'星光 +'+result.xp+(result.bonus?' · 每日 +10':'')+(result.affinity===null?' · 亲密度未确认':result.affinity?' · 亲密度 +'+result.affinity:' · 亲密度已满'):'完成 '+r.count+' / '+r.goal)),
     note&&h('div',null,note),
     button(!r?'开始游戏':paused?'继续游戏':'再来一局',paused?()=>{r.phase='play';paint()}:start,{className:'arc-primary',disabled:!!r?.saving||!!loading.current}))
 }
 return h('section',{className:'arcade'},
   h('div',{className:'arc-row'},h('strong',null,'✦ 星光游乐场'),button(audio?'音效开':'音效关',()=>{
     enabled.current=!audio;toggle(!audio);try{localStorage.setItem('soulmate.game.sound',audio?'0':'1')}catch{};tone(660)
   },{'aria-pressed':audio})),
   h('div',{className:'arc-row'},h('nav',null,...Object.keys(labels).map(k=>button(labels[k],()=>{if(game!==k){reset();choose(k)}},{key:k,'aria-pressed':game===k}))),
   h('nav',null,...['简单','普通','困难'].map((v,i)=>button(v,()=>{if(level!==i){reset();difficulty(i)}},{key:v,'aria-pressed':level===i})))),
   h('div',{className:'arc-field '+(playing&&game==='catch'?'catching':''),onPointerMove:move,onPointerDown:move},
    sky,
    h('div',{className:'arc-hud'},
      h('span',null,'★  '+(r?.score||0)+' 分'),h('span',null,'最高 '+best),
      r&&h('span',null,r.count+' / '+r.goal),r&&h('span',null,'连击 ×'+r.combo),
      r&&h('span',null,Math.max(0,Math.ceil(r.seconds-r.t))+' 秒')),
    r&&h('div',{className:'arc-time'},h('i',{style:{width:Math.max(0,100-r.t/r.seconds*100)+'%'}})),
    h('div',{className:'arc-stage'},playing?scene():cover(),
      playing&&r.bursts.map(b=>h('div',{key:b.key,className:'arc-burst',style:{left:b.x+'%',top:b.y+'%'}},b.points?'✦ +'+b.points:'未命中',b.points?Array.from({length:8},(_,i)=>h('i',{key:i,style:{'--a':i*45+'deg'}},'✧')):null)))),
   h('div',{className:'arc-row'},h('small',null,'通关 · '+(level+1)*5+' 星光  +  2 亲密度'),
    h('nav',null,playing&&button('暂停',pause),(paused||playing)&&button('重新开始',start,{disabled:!!r.saving}))))
}
module.exports={Games,falling,createRound}