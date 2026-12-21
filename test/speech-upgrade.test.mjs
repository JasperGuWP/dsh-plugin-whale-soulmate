import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import {lifeRoutes} from '../packages/soulmate-core/routes/life-routes.mjs'
import {createLife} from '../packages/soulmate-core/runtime/life-runtime.mjs'
import {createUsageRuntime} from '../packages/soulmate-core/runtime/usage-runtime.mjs'
import {settings} from '../packages/soulmate-core/runtime/speech-engine.mjs'
async function setup(t){
 const dir=await mkdtemp(join(tmpdir(),'sm-media-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=resolveSoulmateHome(dir),life=createLife(home,()=>{}),calls=[]
 const usage={
  listHostModels:()=>[{provider:'p',id:'vision',supportsVision:true}],
  meteredCall:async d=>{calls.push(d);return {out:await d.call()}},
  oneShotLlm:async options=>{calls.push(options);return {text:'ok'}}
 }
 const routes=lifeRoutes({home,life,usage})
 async function ask(path,body){
   const route=routes.find(r=>r.method===(body?'POST':'GET')&&r.paths[0].endsWith('/'+path))
   return JSON.parse((await route.handler({body})).body)
 }
 return {home,life,calls,ask}
}
test('media preferences never start capture and reject invalid models',async t=>{
 const {ask,home}=await setup(t)
 assert.equal((await ask('media')).options.hotkey,false)
 assert.equal((await ask('media',{provider:'p',model:'bogus'})).ok,false)
 await ask('media',{hotkey:true,voice:'v14',speed:1.2,model:'vision',provider:'p'})
 assert.equal((await createLife(home,()=>{}).snapshot()).options.media.voice,'v14')
 assert.equal(settings({speed:0,voice:'v999'}).voice,'auto')
})
test('screen analysis requires consent, pins the vision provider, and respects auto budgets',async t=>{
 const {ask,calls}=await setup(t)
 const b={model:'vision',provider:'p',image:'/9j/AA==',observe:true,text:'测试'}
 assert.equal((await ask('ask',b)).ok,false)
 b.confirm=true
 assert.equal((await ask('ask',b)).ok,false)
 await ask('media',{model:'vision',provider:'p'})
 assert.equal((await ask('ask',b)).ok,true)
 assert.equal(calls[0].trigger,'auto')
 assert.equal(calls[1].providerId,'p')
 assert.equal(calls[1].modelId,'vision')
 assert.equal((await ask('ask',{...b,provider:'other'})).ok,false)
 await ask('ask',{text:'你好',confirm:true})
 assert.equal(calls[3].providerId,undefined)
})
test('lip frames are bounded and outdated stops do not silence newer replies',async t=>{
 const {ask}=await setup(t)
 assert.equal((await ask('playback',{frames:[101],id:'old'})).ok,false)
 await ask('playback',{frames:[10,90,20],id:'new'})
 await ask('playback',{id:'old',stop:true})
 assert.equal((await ask('playback')).playback.id,'new')
 await ask('playback',{id:'new',stop:true})
 assert.equal((await ask('playback')).playback,null)
})
test('independent vision route actually bypasses live provider and its session',async t=>{
 const {home}=await setup(t)
 let seen,saved
 const attachment={attachmentId:'sha256:fixture',mediaType:'image/jpeg',width:400,height:144,bytes:4}
 const runtime=createUsageRuntime({home,cfg:{},getAttachments:()=>({saveImage:async input=>{saved=input;return attachment}}),warn:()=>{},pushEvent:()=>{},sessionController:()=>null,
   desktopSelection:{current:()=>({provider:'chat',model:'text'}),currentSessionId:()=>'private'},
   getLlm:()=>({async *stream(input){seen=input;yield {type:'text-delta',text:'ok'}}})})
 t.after(()=>runtime.dispose())
 await runtime.oneShotLlm({kind:'screen',prompt:'test',providerId:'vision',modelId:'photo',image:'/9j/AA=='})
 assert.equal(seen.provider,'vision')
 assert.equal(seen.model,'photo')
 assert.equal(seen.sessionId,undefined)
 assert.deepEqual(seen.messages[0].content[1],{type:'image',attachment})
 assert.deepEqual(saved,{data:Buffer.from('/9j/AA==','base64'),mediaType:'image/jpeg'})
})