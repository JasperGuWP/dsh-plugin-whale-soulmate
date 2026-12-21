import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import {lifeRoutes} from '../packages/soulmate-core/routes/life-routes.mjs'
import {createLife} from '../packages/soulmate-core/runtime/life-runtime.mjs'
import {createUsageRuntime} from '../packages/soulmate-core/runtime/usage-runtime.mjs'
import {visionTotals,capability,saveVisionImage} from '../packages/soulmate-core/runtime/vision.mjs'
import {readUsageRows} from '../packages/soulmate-core/usage.mjs'

test('missing or invalid attachment service fails closed without leaking image data',async()=>{
 await assert.rejects(saveVisionImage(undefined,'/9j/AAAA'),/^Error: VISION_STORE_UNAVAILABLE$/)
 await assert.rejects(saveVisionImage({saveImage:()=>({})},'/9j/AAAA'),/^Error: VISION_SAVE_FAILED$/)
 await assert.rejects(saveVisionImage({saveImage:()=>{throw Error('private data')}},'/9j/AAAA'),/^Error: VISION_SAVE_FAILED$/)
})
test('vision catalog excludes non-chat and explicit text models',()=>{
 for(const id of ['qwen-audio-3.1-asr-flash','wan3.0-video','qwen-image-3.0-pro','tts','embedding'])assert.equal(capability({},id),'excluded')
 assert.equal(capability({inputModalities:['text']},'vision'),'excluded')
 assert.equal(capability({capabilities:{vision:false}},'vl'),'excluded')
 assert.equal(capability({modalities:{input:['text','image']}},'abc'),'declared')
 assert.equal(capability({},'abc'),'unknown')
})
test('CNY subtotals separate automatic, manual and test calls, ignoring blocked attempts',()=>{
 const row={kind:'screen',totalTokens:19,cost:{amount:.3,currency:'CNY'}}
 const totals=visionTotals([row,{...row,trigger:'auto'},{...row,kind:'screen-test',cost:null},{...row,blocked:true},{...row,kind:'chat'}])
 assert.deepEqual(totals.manual,{calls:1,tokens:19,amount:.3})
 assert.deepEqual(totals.auto,totals.manual)
 assert.equal(totals.test.unknown,1)
})
test('image challenge is metered, pinned, private, persisted and separate from pet reactions',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sm-vision-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=resolveSoulmateHome(dir),life=createLife(home,()=>{}),calls=[]
 let reply='00000'
 const usage=createUsageRuntime({home,cfg:{listLlmModels:()=>[{provider:'p',id:'candidate'},{provider:'q',id:'candidate'}],
   llmOneShot:async x=>{calls.push(x);return {text:reply,usage:{promptTokens:100,completionTokens:3}}}},
   sessionController:()=>null,warn:()=>{},pushEvent:()=>{}})
 t.after(()=>usage.dispose())
 let routes=lifeRoutes({home,life,usage})
 const ask=async(path,body)=>JSON.parse((await routes.find(r=>r.method===(body?'POST':'GET')&&r.paths[0].endsWith('/'+path)).handler({body})).body)
 const target={model:'candidate',provider:'p'},b={...target,image:'/9j/AAAA',expected:'82719',confirm:true}
 assert.equal((await ask('media',target)).ok,false)
 assert.equal((await ask('vision/test',{...b,confirm:false})).ok,false)
 assert.equal(calls.length,0)
 assert.equal((await ask('vision/test',b)).passed,false)
 assert.equal(calls[0].prompt.includes(b.expected),false)
 assert.equal(calls[0].provider,'p')
 assert.equal((await ask('media')).models.length,0)
 reply=b.expected
 assert.equal((await ask('vision/test',b)).passed,true)
 assert.equal((await life.snapshot()).visual,undefined)
 routes=lifeRoutes({home,life,usage})
 assert.equal((await ask('media')).models.length,1)
 assert.equal((await ask('media',target)).ok,true)
 reply='已完成私密任务'
 assert.equal((await ask('ask',{...b,observe:true,text:'看看画面'})).text,reply)
 assert.equal((await life.snapshot()).visual.action,'happy')
 const status=await ask('vision')
 assert.equal(status.history.length,3)
 assert.equal(status.totals.auto.calls,1)
 assert.equal(status.totals.test.calls,2)
 const disk=await readFile(join(home.rootDir,'vision.json'),'utf8')
 for(const s of [b.expected,b.image,reply,'看看画面'])assert.ok(!disk.includes(s))
 assert.deepEqual((await readUsageRows(home.usagePath)).map(x=>x.kind),['screen-test','screen-test','screen'])
 await ask('vision/watch',{id:'screen1',count:2})
 assert.equal((await ask('vision')).watch.count,2)
 await ask('vision/watch',{id:'screen1',stop:true})
 assert.equal((await ask('vision')).watch,null)
 await ask('vision/clear',{confirm:true})
 assert.equal((await ask('vision')).history.length,0)
 assert.equal((await ask('media')).models.length,1)
})
