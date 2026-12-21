import {randomUUID} from 'node:crypto'
import {reviewFacts} from '../memory-engine.mjs'
import {getDisplayName,getEffectiveTraits} from '../persona.mjs'
import {loadConfig} from '../state.mjs'

const levels={
  flip:[[60,4],[55,6],[48,8]],
  catch:[[32,8],[30,14],[28,20]],
  mind:[[55,3],[48,5],[42,7]]
}
const traitNames={tsundere:'傲娇',clinginess:'黏人',sassiness:'俏皮',curiosity:'好奇',brevity:'简洁'}
function shuffle(list){
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list
}
// Only aggregates and predefined choices leave the local memory store.
async function questions(home,persona,level){
  const facts=await reviewFacts(home)
  const traits=getEffectiveTraits(persona)
  const top=Object.keys(traits).sort((a,b)=>traits[b]-traits[a])[0]
  const pinned=facts.filter(f=>f.pinned).length
  const theme=[
    [/开发|代码|插件|项目/,'写代码','game'],[/咖啡|美食|早餐|晚饭/,'吃点心','eat'],
    [/睡觉|熬夜|作息/,'补觉','sleep'],[/旅行|出行|散步/,'去散步','walk']
  ].find(([rx])=>facts.some(f=>rx.test(f.text)))
  const numeric=(prompt,n)=>[prompt,String(n),[String(n+3),String(n+8),String(n+1)],'think']
  const personal=[
    ['我的性格里，哪一项分值最高？'+(Object.values(traits).filter(v=>v===traits[top]).length>1?'（并列也算）':''),traitNames[top],Object.keys(traits).filter(k=>traits[k]<traits[top]).map(k=>traitNames[k]),'wave'],
    numeric('猜猜我的好奇心有多少分？',traits.curiosity),
    numeric('我记住了多少条公开事实？',facts.length),
    numeric('其中有几条被你置顶了？',pinned)
  ].filter(q=>q[2].length>=3)
  const scenes=[
    ['刚才还在打哈欠，现在眼皮打架了…','睡觉',['散步','滑雪','挥手'],'sleep'],
    ['把两只手弯起来，拼成一份给你的礼物！','比心',['吃点心','思考','散步'],'heart'],
    ['山坡铺满白雪，我正踩着两块长板。','滑雪',['睡觉','打游戏','吃饭'],'ski'],
    ['卡了好久的那道题，突然有了答案！','灵光一闪',['闹别扭','午睡','吃饭'],'eureka'],
    ['烤箱叮了一声，草莓蛋糕出炉啦。','吃点心',['滑雪','奔跑','打招呼'],'eat'],
    ['手柄握好了，要不要一起闯关？','打游戏',['散步','睡觉','挥手'],'game'],
    ['刚看到你从街角走过来，我举起了手。','挥手',['滑雪','吃点心','睡觉'],'wave']
  ]
  if(theme)scenes.unshift(['我在回忆里看到「'+theme[0].source.split('|').find(w=>facts.some(f=>f.text.includes(w)))+'」，猜猜我想做什么？',theme[1],theme[1]==='写代码'?['补觉','吃点心','去散步']:['滑雪','挥手','比心'],theme[2]])
  const pool=[personal[0],theme?scenes.shift():personal[2],...shuffle([...personal.slice(1).filter(q=>theme||q!==personal[2]),...scenes])]
  return shuffle(pool.slice(0,levels.mind[level][1]+2)).map(([prompt,answer,wrong,pose])=>({
    prompt,answer,pose,choices:shuffle([answer,...shuffle(wrong).slice(0,level+1)])
  }))
}
export function createArcade({home,life,memory}){
  const rounds=new Map()
  async function start({game,level}){
    if(!Object.hasOwn(levels,game)||![0,1,2].includes(level))throw Error()
    const [seconds,goal]=levels[game][level]
    const {persona}=await loadConfig(home)
    const quiz=game==='mind'?await questions(home,persona,level):[]
    const id=randomUUID(),name=getDisplayName(persona)
    for(const [k,v] of rounds)if(Date.now()-v.at>86400000)rounds.delete(k)
    if(rounds.size>=64)rounds.delete(rounds.keys().next().value)
    rounds.set(id,{game,level,seconds,goal,at:Date.now()})
    return {id,seconds,goal,name,quiz}
  }
  async function settle(r,hits){
    const {game,level,goal}=r
    if(!Array.isArray(hits)||hits.length>250||hits.some(b=>typeof b!=='boolean'))throw Error()
    if(game==='mind'&&hits.length>goal+2)throw Error()
    let score=0,combo=0,count=0
    for(const hit of hits){
      if(count===goal)throw Error()
      if(!hit){combo=0;continue}
      count++;score+=100+Math.min(combo++,5)*20
    }
    const won=count===goal
    const result=await life.recordGame(game+level,score,won,level)
    if(won){
      try{
        const before=await memory.getState()
        const after=await memory.interact('game')
        result.affinity=Math.max(0,after.affinity-before.affinity)
      }catch{result.affinity=null}
    }
    return {...result,won,score}
  }
  function finish({id,hits}){
    const r=rounds.get(id)
    if(!r||Date.now()-r.at>86400000)throw Error()
    return r.result??=settle(r,hits)
  }
  return {start,finish}
}