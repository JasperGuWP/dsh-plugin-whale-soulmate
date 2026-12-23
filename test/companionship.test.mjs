import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import {createLife} from '../packages/soulmate-core/runtime/life-runtime.mjs'
import {disposition,rapport,petStyle,feeling} from '../packages/soulmate-core/companionship.mjs'
import {getEffectiveTraits,buildPersonaSystemPrompt,loadSoulmateState} from '../packages/soulmate-core/persona.mjs'
import {personaVoiceBrief} from '../packages/soulmate-core/persona-voice.mjs'
import {composeImPersonaPrompt} from '../packages/soulmate-core/im-reply.mjs'
import {makeIntentEvent,evaluateIntentGate} from '../packages/soulmate-core/intent.mjs'
import {rhythm} from '../packages/soulmate-douyin/dialogue.mjs'
const persona={preset:'dark-hunter',name:'小星',callUser:'船长',traits:{sassiness:40,tsundere:30,curiosity:80},traitDeltas:{sassiness:40}}
const at=Date.parse('2026-12-23T14:00:00+08:00')
test('effective personality reaches voice, chat, IM and pet, energy softens it',()=>{
 const traits=getEffectiveTraits(persona)
 assert.equal(petStyle(traits,{energy:80}).tone,'play')
 assert.equal(petStyle(traits,{energy:15}).pace,0)
 assert.equal(disposition(traits,{energy:15}).playful,false)
 assert.match(personaVoiceBrief(persona,{}),/吐槽犀利/)
 assert.match(buildPersonaSystemPrompt({persona},{energy:15}),/话轻些/)
 assert.match(composeImPersonaPrompt({persona,state:{energy:15}}),/sassiness:80.*\n[\s\S]*话轻些/)
})
test('temporary mood is shared only inside one home, expires and stays off disk',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'feel-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=resolveSoulmateHome(dir),life=createLife(home,()=>{})
 await life.earn('touch','face')
 const body=await loadSoulmateState(home)
 assert.equal(body.feeling,'害羞')
 assert.match(buildPersonaSystemPrompt({persona},body),/此刻有点害羞/)
 assert.equal(feeling({}),'')
 assert.equal(feeling(home,Date.now()+180000),'')
 assert.doesNotMatch(await readFile(home.statePath,'utf8'),/害羞/)
 assert.equal((await life.snapshot()).style.tone,'soft')
})
test('recent private details remain scoped and group members get no owner address',()=>{
 const thread=[{role:'user',text:'周末爬山'},{role:'bot',text:'带件雨衣'}]
 const p=composeImPersonaPrompt({persona,thread,text:'我有点难过',speaker:{isOwner:true}})
 assert.match(p,/周末爬山/);assert.match(p,/收起调侃/)
 const g=composeImPersonaPrompt({persona,thread,speaker:{isGroup:true,isOwner:false},memories:{facts:[{topic:'私密',content:'不能外传'}]}})
 assert.doesNotMatch(g,/雨衣|船长|不能外传/)
 assert.equal(rapport(['好','行']).brief,false)
 assert.equal(rapport(['好','行','知道啦']).brief,true)
})
test('repeated feedback changes opportunity ranking only for matching time and minimum evidence',()=>{
 const events=['slot','video-found'].map(kind=>makeIntentEvent(kind,{nowMs:at,salience:.5}))
 const rank=(evidence,period='day',energy=80,days=0)=>evaluateIntentGate({nowMs:at,config:{intentEnabled:true},traits:getEffectiveTraits(persona),state:{energy},events,
 lessons:[{key:'video-found|'+period,evidence,updatedAt:new Date(at-days*86400000).toISOString(),tone:'restraint'}]}).events[0].kind
 assert.equal(rank(2),'video-found');assert.equal(rank(3),'slot')
 assert.equal(rank(4,'night'),'video-found');assert.equal(rank(5,'day',80,31),'video-found')
 assert.equal(rank(0,'day',15),'slot')
})
test('busy cues suppress outreach, new incoming message or time releases hold',()=>{
 const ms=[{role:'对方',text:'我先忙一会',at}]
 assert.equal(rhythm(ms,at).pause,true)
 assert.equal(rhythm(ms,at+14400000).pause,false)
 ms.push({role:'对方',text:'回来啦',at:at+30000})
 assert.equal(rhythm(ms,at+30000).pause,false)
})

test('short-term emotion overrides the base mood in chat, voice and IM',()=>{
 const state={mood:'happy',feeling:'委屈',energy:80}
 for(const txt of [buildPersonaSystemPrompt({persona},state),personaVoiceBrief(persona,state),composeImPersonaPrompt({persona,state})]){
   assert.match(txt,/委屈/)
   assert.doesNotMatch(txt,/心情[：:]?(开心|happy)/)
 }
 assert.equal(rapport(['别给我发视频了']).pause,true)
 assert.equal(rapport(['不要再给我分享视频了']).pause,true)
})
test('mixed interests apply to their own clauses only',async()=>{
 const {companionMemory}=await import('../packages/soulmate-douyin/persona.mjs')
 for(const text of ['喜欢猫，不喜欢游戏','游戏不喜欢，但是猫喜欢','讨厌游戏，不过喜欢猫']){
   assert.deepEqual(companionMemory([{role:'对方',text}]).偏好,{宠物:1,游戏:-1})
 }
})
