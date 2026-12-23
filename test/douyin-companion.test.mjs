import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import {createUsageRuntime} from '../packages/soulmate-core/runtime/usage-runtime.mjs'
import {createDouyinPersona,companionMemory,cadence} from '../packages/soulmate-douyin/persona.mjs'
import {understand} from '../packages/soulmate-douyin/sample.mjs'
import {createConversation} from '../packages/soulmate-douyin/conversation.mjs'

async function scratch(t){
 const dir=await mkdtemp(join(tmpdir(),'dy-companion-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 return resolveSoulmateHome(dir)
}
test('adaptive cadence is bounded and responds to curiosity, energy and mood',()=>{
 assert.equal(cadence(120,{traits:{curiosity:50},energy:85,mood:'专注'}),120)
 assert.equal(cadence(120,{traits:{curiosity:100},energy:85,mood:'开心'}),90)
 assert.equal(cadence(120,{traits:{curiosity:0},energy:15,mood:'困'}),180)
})
test('feedback is scoped to transcript, survives ten newer messages and respects learning toggle',async t=>{
 const home=await scratch(t)
 const messages=[{role:'已分享视频',text:'游戏通关',at:1},{role:'已提交',text:'我看得紧张',at:2},{role:'对方',text:'别发游戏了',at:3},...Array(11).fill({role:'已提交',text:'其他',at:4})]
 const p=createDouyinPersona({home,library:async()=>({options:{learn:true},items:[]})})
 assert.equal(await p.watchFraction('游戏',messages),.4)
 assert.match(await p.context({history:{messages}}),/我看得紧张/)
 assert.doesNotMatch(await p.context({history:{messages:[]}}),/我看得紧张/)
 assert.deepEqual(companionMemory(messages,false).偏好,{})
 messages.push({role:'对方',text:'我喜欢游戏',at:5})
 assert.ok(await p.watchFraction('游戏',messages)>.85)
})
test('recommendation media combines captions, voice and frames and rejects stale or revoked samples',async()=>{
 let calls=0,asr=0
 const args={sample:{id:'a',image:'/9j/AAAA',subtitle:'投篮',pcm:'audio'},item:{id:'a'},options:{videoMode:'full'},valid:()=>true,
 transcribe:async()=>{asr++;return {text:'最后一秒'}},usage:{meteredCall:r=>r.call().then(out=>({out})),oneShotLlm:async r=>{
 calls++;assert.match(r.prompt,/最后一秒/);assert.match(r.prompt,/投篮/);assert.equal(r.image,'/9j/AAAA');return {text:'压哨得分'}}}}
 assert.match(await understand(args),/压哨得分/)
 assert.equal(await understand({...args,item:{id:'b'}}),'')
 assert.equal(await understand({...args,valid:()=>false}),'')
 assert.equal(await understand({...args,options:{videoMode:'subtitle'}}),'字幕 投篮')
 assert.equal(asr,1);assert.equal(calls,1)
})
test('independent greeting waits during surf, respects skip and maintains listener at cap',async t=>{
 const home=await scratch(t),peer={name:'测试',url:'https://www.douyin.com/user/AAA'}
 let at=Date.parse('2026-12-22T10:00:00+08:00'),running=true,calls=0,sent=0
 const chat=createConversation({home,now:()=>at,surfing:()=>running,library:async()=>({prefs:{autoDM:true,pinned:peer.url,to:peer.name,results:true,chat:true},options:{adaptive:true},items:[]}),
 usage:{meteredCall:async r=>{assert.match(r.prompt,/"关系":"主人"/);calls++;return calls===1?{out:{text:'SKIP'}}:calls===2?{blocked:true}:{out:{text:'今天太阳真好'}}}},
 win:{status:()=>({}),command:async op=>{if(op==='identify')return {target:peer};if(op==='read')return {id:'one'};if(op==='deliver'){sent++;return {submitted:true}}throw Error(op)}}})
 t.after(()=>chat.dispose())
 const run=(action,b)=>chat.command({action:'chat'+action,url:peer.url,...b})
 await run('Bind');await run('Settings',{options:{minutes:15,surfMinutes:120}});await run('Start',{auto:true})
 at+=900000;await chat.tick();assert.equal(calls,0)
 running=false;await chat.tick();assert.equal(sent,0)
 at+=900000;await chat.tick();assert.equal((await chat.snapshot()).active,true);assert.equal(sent,0)
 at+=900000;await chat.tick();assert.equal(sent,1)
 at+=7200000;assert.equal(await chat.claimSurf(peer.url,true),true)
 const delay=((await chat.snapshot()).surf.nextSurf-at)/60000
 assert.ok(delay>=90&&delay<=180)
})
test('reserve defers background calls, allows chat, and honors full daily cap',async t=>{
 const home=await scratch(t)
 const usage=createUsageRuntime({home,companionActive:()=>true,cfg:{},sessionController:()=>null,warn:()=>{},pushEvent:()=>{}})
 t.after(()=>usage.dispose())
 await usage.setUsageConfig({dailyAutoTokenCap:100,onCapReached:'block'})
 const call=(n,background)=>usage.meteredCall({kind:'douyin',trigger:'auto',background,call:async()=>({text:'ok',usage:{promptTokens:n-1,completionTokens:1}})})
 assert.ok((await call(91,true)).ok)
 assert.equal((await call(9,true)).reason,'companion-reserve')
 assert.ok((await call(9,false)).ok)
 assert.equal((await call(2,false)).reason,'daily-token-cap')
})
