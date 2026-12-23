import {settings} from './speech-engine.mjs'
import {join} from 'node:path'
import {readFile,stat} from 'node:fs/promises'
import {petStyle,setFeeling} from '../companionship.mjs'
import {getEffectiveTraits,loadSoulmateState} from '../persona.mjs'
import {loadConfig,atomicWriteJson} from '../state.mjs'
import {localDateKey} from '../usage.mjs'

const flags={tasks:true,follow:true,stickers:true,roam:true,quiet:false,smartQuiet:true,external:false}
const defaults={...flags,actions:{},dates:[]}
const actions=['idle','walk','sit','sleep','think','eureka','wave','drag','happy','heart','pout','eat','game','ski','run']
export const jobs={
  think:['思考中','think'],read:['阅读文件','sit'],write:['编辑代码','game'],search:['查找资料','think'],
  shell:['执行命令','game'],wait:['等待审批','wave'],done:['任务完成','eureka'],cancel:['已停止','idle'],
  error:['执行失败','pout'],other:['使用工具','think']
}
function tool(name){
  if(/search|grep|find|web/i.test(name))return 'search'
  if(/read|view|list|open/i.test(name))return 'read'
  if(/edit|write|patch|replace/i.test(name))return 'write'
  if(/shell|exec|command|terminal|bash/i.test(name))return 'shell'
  return 'other'
}
export function endKind(reason){
  const s=String(reason?.kind||reason?.type||reason||'')
  if(/abort|cancel|interrupt|stop_by_user/i.test(s))return 'cancel'
  if(/error|fail|block|reject|limit|timeout/i.test(s))return 'error'
  return /^(completed?|success|done|end_turn|stop|finished)$/i.test(s)?'done':'cancel'
}
const goals=[['touch','摸摸头或碰一碰'],['work','一起完成一个任务'],['game','完成一局小游戏']]
const awards=[['初次相遇','touch',1],['好朋友','touch',30],['并肩工作','work',1],['默契搭档','work',50],['游戏新星','game',1],['常胜将军','game',20],['七日相伴','days',7],['一个月的星光','days',30],['相伴百日','days',100],['一年之约','days',365]]
export function createLife(home,pushEvent,warn=()=>{}){
  const path=join(home.rootDir,'life.json')
  const first=stat(home.rootDir).then(s=>localDateKey(s.birthtimeMs||s.mtimeMs)).catch(()=>localDateKey(Date.now()))
  let state,queue=Promise.resolve(),quietUntil=0,latest,navigate,notice,emotion,serial=0
  let cached,refreshAt=0
  function feel(name,until){
    emotion={name,until}
    setFeeling(home,name,until)
    refreshAt=0
  }
  async function currentStyle(){
    if(Date.now()>=refreshAt){
      refreshAt=Date.now()+15000
      try{
        const [conf,body]=await Promise.all([loadConfig(home),loadSoulmateState(home)])
        cached=petStyle(getEffectiveTraits(conf.persona),body)
      }catch{refreshAt=0}
    }
    return cached
  }
  const active=new Map(),pending=new Map(),recent=[],seen=new Map()
  const ready=load().catch(e=>warn('读取陪伴设置失败',e))
  const opts=()=>({...defaults,...state?.options})
  const quiet=()=>opts().quiet||(opts().smartQuiet&&quietUntil>Date.now())
  const typing=()=>{quietUntil=Date.now()+20000}
  async function load(){
    if(!state){
      const raw=await readFile(path,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return '{}'})
      state??=JSON.parse(raw)
    }
    return state
  }
  function change(fn){
    const run=queue.then(async()=>{
      await load()
      const next=structuredClone(state)
      fn(next)
      await atomicWriteJson(path,next,{mode:0o600})
      state=next
    })
    queue=run.catch(e=>warn('陪伴进度写入失败',e))
    return run
  }
  function save(patch){
    return change(s=>{
      const options=s.options??={}
      for(const flag of Object.keys(flags))if(typeof patch[flag]==='boolean')options[flag]=patch[flag]
      if(patch.media)options.media=settings(patch.media)
      if(patch.actions){
        const map=options.actions??={}
        for(const k of [...Object.keys(jobs),'head','face','hand','body','combo']){
          if(actions.includes(patch.actions[k]))map[k]=patch.actions[k]
          if(patch.actions[k]==='')delete map[k]
        }
      }
      if(Array.isArray(patch.dates)){
        if(patch.dates.length>32||patch.dates.some(d=>!d?.title?.trim()||!/^\d{4}-\d\d-\d\d$/.test(d.date)||!Number.isFinite(Date.parse(d.date))||new Date(d.date).toISOString().slice(0,10)!==d.date))throw Error('日期或名称无效')
        options.dates=patch.dates.map(d=>({date:d.date,title:d.title.trim().slice(0,32)}))
      }
    })
  }
  function credit(s,key,day){
    if(s.day!==day){s.day=day;s.daily={};s.days=(s.days||0)+1}
    s.daily[key]=(s.daily[key]||0)+1
    s[key]=(s[key]||0)+1
    const bonus=s.daily[key]===1?10:0
    s.xp=(s.xp||0)+bonus
    return bonus
  }
  async function recordGame(key,score,won,level){
    const out={xp:0,bonus:0}
    await change(s=>{
      const records=s.records??={}
      out.record=score>(records[key]||0)
      out.best=records[key]=Math.max(records[key]||0,score)
      if(won){
        out.bonus=credit(s,'game',localDateKey(Date.now()))
        out.xp=(level+1)*5
        s.xp+=out.xp
      }
    })
    if(won)feel('开心',Date.now()+120000)
    return out
  }
  function earn(key,zone){
    if(!goals.some(([k])=>k===key))throw Error('任务不存在')
    const day=localDateKey(Date.now())
    if(key==='touch')feel(({face:'害羞',body:'嘟嘴',combo:'兴奋'})[zone]||'开心',Date.now()+120000)
    return change(s=>credit(s,key,day))
  }
  function publish(id,key,source='DSH'){
    const at=Date.now()
    const [label,action]=jobs[key]
    const row={id,key,source,label,action,at,seq:++serial}
    const final=['done','cancel','error'].includes(key)
    if(final){
      active.delete(id)
      pending.delete(id)
      if(key==='done')void earn('work').catch(()=>{})
      recent.unshift(row);recent.splice(12)
      if(key!=='cancel')feel(key==='done'?'得意':'委屈',at+90000)
    }else {
      active.set(id,row)
      if(active.size>100){const first=active.keys().next().value;active.delete(first);pending.delete(first)}
    }
    if(notice?.id===id)notice=null
    latest=row
    if(key==='wait'||key==='done'||key==='error'){
      notice=row
      if(opts().tasks&&(!quiet()||key==='wait'))pushEvent('task-alert',{sessionId:source==='DSH'?id:'',text:source+' · '+label})
    }
  }
  function event(session,e){
    const id=session?.id||session?.sessionId
    if(!id||!e)return
    const d=e.data||{}
    const now=active.get(id)
    if(e.type==='turn/start'){pending.delete(id);publish(id,'think')}
    if(e.type==='turn/end')publish(id,endKind(d.reason))
    if(e.type==='approval/asked'){
      const ids=pending.get(id)||new Set()
      ids.add(d.id);pending.set(id,ids)
      if(now?.key!=='wait')publish(id,'wait')
    }
    if(e.type==='approval/decided'&&pending.has(id)){
      const ids=pending.get(id);ids.delete(d.id)
      if(!ids.size){pending.delete(id);publish(id,'think')}
    }
    if(!pending.has(id)){
      if(e.type==='tool/call'||e.type==='command/run')publish(id,e.type==='command/run'?'shell':tool(d.name))
      if(now&&(e.type==='tool/result'||e.type==='command/done'))publish(id,'think')
    }
  }
  async function hooks(){
    if(!opts().external)return
    for(const source of ['Codex','Claude','Cursor']){
      const file=join(home.rootDir,'hooks',source+'.json')
      const info=await stat(file).catch(()=>null)
      if(!info||info.size>512||seen.get(source)===info.mtimeMs||Date.now()-info.mtimeMs>60000)continue
      try{
        const {status}=JSON.parse(await readFile(file,'utf8'))
        if(!Object.hasOwn(jobs,status))continue
        if(seen.get(source)===info.mtimeMs)continue
        seen.set(source,info.mtimeMs)
        publish('external:'+source,status,source)
      }catch{}
    }
  }
  function jump({id,tab}){
    if(tab&&!['life','companion','usage','identity','neurons','douyin'].includes(tab))throw Error()
    if(!tab&&(!id||![...active.values(),...recent].some(r=>r.id===id&&r.source==='DSH')))throw Error()
    navigate={id:tab?'':id,tab,at:Date.now()}
  }
  let suggestion=0
  function suggestDouyin(){if(!quiet())suggestion=Date.now()}
  let visual
  function reactToImage(action,label){
    if(quiet())return
    visual={action,label,at:Date.now()}
    feel(({pout:'委屈',happy:'开心',sit:'放松',heart:'温暖',eat:'饿了',think:'好奇'})[action]||'专注',visual.at+45000)
  }
  async function snapshot(){
    await ready;await load()
    await hooks()
    const day=localDateKey(Date.now())
    const options=opts()
    for(const [id,v] of active)if((v.source!=='DSH'&&!options.external)||Date.now()-v.at>(v.source==='DSH'?86400000:3600000)){active.delete(id);pending.delete(id)}
    const tasks=[...active.values()].sort((a,b)=>Number(b.key==='wait')-Number(a.key==='wait')||b.at-a.at)
    const daily=goals.map(([key,title])=>({key,title,done:state.day===day&&!!state.daily?.[key]}))
    const badges=awards.map(([title,key,goal])=>({title,goal,count:state[key]||0}))
    const met=options.dates.find(d=>d.title==='初遇')?.date||await first
    const hundred=new Date(Date.parse(met)+99*86400000).toISOString().slice(0,10)
    const anniversaries=options.dates.filter(d=>day>=d.date&&day.slice(5)===d.date.slice(5))
    if(day===hundred)anniversaries.push({title:'相伴百日',date:hundred})
    if(day>met&&day.slice(5)===met.slice(5))anniversaries.push({title:'相伴 '+(Number(day.slice(0,4))-Number(met.slice(0,4)))+' 周年',date:met})
    return {style:await currentStyle(),douyinAt:Date.now()-suggestion<15000?suggestion:undefined,visual:Date.now()-visual?.at<12000?visual:undefined,records:state.records||{},met,hundred,options,quiet:quiet(),tasks,recent:[...recent],notice,navigate,daily,badges,xp:state.xp||0,
      mood:emotion?.until>Date.now()?emotion.name:'',signal:tasks[0]?.key==='wait'?tasks[0]:latest,
      today:day,anniversaries}
  }
  return {suggestDouyin,reactToImage,event,save,earn,recordGame,typing,jump,snapshot,quiet}
}
