import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,synthesize,mediaRoutes} from '../packages/soulmate-core/runtime/speech-engine.mjs'
import {roles} from '../packages/soulmate-core/runtime/voice-packs.mjs'

test('ordinary installs need neither Python nor a GPU to request system speech',async()=>{
 assert.equal(settings({voice:'v14'}).tier,'light')
 assert.equal(settings({tier:'other',role:'invalid'}).role,'drama')
 assert.deepEqual(await synthesize({}, {text:'你好'},{}),{tier:'light',system:true})
})
test('studio uses predefined actor directions and never trusts arbitrary model paths',async()=>{
 assert.equal(Object.keys(roles).length,8)
 for(const role of Object.keys(roles)){
   let sent
   const r=await synthesize({studio:async req=>{sent=req;return {rate:24000,pcm:'test'}}},{tier:'studio',role,text:'试音',instruction:'bad'},{studio:true})
   assert.equal(r.tier,'studio')
   assert.equal(sent.speaker,roles[role][1])
   assert.equal(sent.instruction,roles[role][2])
 }
})
test('GPU failure and missing weights both retain the local lightweight voice',async()=>{
 for(const studio of [true,false]){
   let got
   const r=await synthesize({studio:async()=>{throw Error('GPU busy')},run:async b=>{got=b;return {rate:22050}}},{tier:'studio',text:'你好',voice:'chaowen'},{studio,chaowen:true})
   assert.equal(got.voice,'chaowen')
   assert.equal(r.tier,'light')
 }
})
test('inspecting voice packs cannot start a download',async()=>{
 let calls=0
 const routes=mediaRoutes((method,path,run)=>({method,path,run}),{speech:{installer:{status:()=>({phase:'idle'}),start:()=>calls++}}})
 const [get,post]=routes.filter(x=>x.path==='/packs')
 await get.run()
 await assert.rejects(post.run({tier:'studio'}))
 assert.equal(calls,0)
 await post.run({tier:'studio',confirm:true})
 assert.equal(calls,1)
})
test('Kokoro auto uses Chinese speakers, pitch compensation and validated saved voices',async()=>{
 const cfg=settings({favorites:['k3','k3','k2','k103','k102'],bindings:{winter:{voice:'k7',mix:20,second:'k60'},bad:{voice:'k0'}}})
 assert.deepEqual(cfg.favorites,['k3','k102'])
 assert.deepEqual(cfg.bindings,{winter:{voice:'k7',mix:20,second:'k60',pitch:0}})
 let seen
 const r=await synthesize({run:async b=>{seen=b;return {rate:24000}}},{voice:'auto',text:'好',pitch:2,mix:30,second:'k60'},{kokoro:true})
 assert.equal(r.engine,'kokoro')
 assert.equal(seen.sid,7);assert.equal(seen.mix,.3);assert.equal(seen.second,60)
 assert.ok(Math.abs(seen.speed*r.factor-1)<.0001)
})
test('a missing Kokoro pack falls back without downloading',async()=>{
 const result=await synthesize({run:async b=>({engine:b.voice})},{voice:'k63',text:'好'},{xiao_ya:true})
 assert.equal(result.engine,'xiao_ya')
})
