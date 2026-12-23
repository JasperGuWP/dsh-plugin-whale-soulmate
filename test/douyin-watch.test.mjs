import test from 'node:test'
import assert from 'node:assert/strict'
import {planWatch,watchVideo,continueLong} from '../packages/soulmate-douyin/watch.mjs'

test('interest tiers respect the actual length and the user cap',()=>{
 for(const score of [.4,.5,.61]){
   const p=planWatch(score,60,180)
   assert.ok(p.seconds>=3&&p.seconds<=8)
   assert.equal(p.share,false)
 }
 for(const score of [.62,.75,.84]){
   const p=planWatch(score,100,180)
   assert.ok(p.seconds>=30&&p.seconds<=70)
 }
 assert.equal(planWatch(.9,59,180).seconds,59)
 assert.equal(planWatch(.99,59,180).replay,true)
 assert.equal(planWatch(.99,59,20).replay,false)
 assert.equal(planWatch(.99,120,180).ask,true)
 assert.equal(planWatch(.99,120,10).ask,false)
 assert.equal(planWatch(.4,2,180).seconds,2)
 assert.equal(planWatch(.99,Infinity,180).seconds,30)
})

async function simulate(frames,{score=1,duration=10,limit=180,decision=true,cancel=false,onSample}={}){
 let now=0,active=true,decisions=0
 const actions=[],item={id:'a',position:0,duration}
 const result=await watchVideo({item,onSample,plan:planWatch(score,duration,limit),limit,valid:()=>active,
   now:()=>now,note:()=>{},wait:async ms=>{now+=ms},
   decide:async()=>{decisions++;if(cancel)active=false;return decision},
   win:{command:async(op,args)=>{
     if(op==='feedItem'){
       const f=frames.shift()??0
       return typeof f==='number'?{...item,position:f}:{...item,...f}
     }
     assert.equal(args.videoId,item.id);actions.push(op);return {ok:true}
   }}})
 return {result,actions,decisions}
}

test('natural looping and ended events allow only one replay',async()=>{
 assert.deepEqual((await simulate([9.9,.1,9.9,.1])).actions,[])
 const ended={ended:true,position:10}
 assert.deepEqual((await simulate([ended,ended])).actions,['feedReplay'])
 assert.equal((await simulate([9.9,.1,5],{limit:15})).result,'limit')
 assert.deepEqual((await simulate([ended],{score:.9})).actions,[])
 assert.equal((await simulate([0,0,0])).result,'stalled')
 assert.equal((await simulate([{id:'other'}])).result,'changed')
})

test('long videos pause for a single decision and never resume after cancellation',async()=>{
 const opts={duration:150,score:.9}
 const yes=await simulate([12,30,149,150],opts)
 assert.deepEqual(yes,{result:'done',actions:['feedPause','feedResume'],decisions:1})
 const no=await simulate([12],{...opts,decision:false})
 assert.deepEqual(no,{result:'skip',actions:['feedPause'],decisions:1})
 assert.deepEqual((await simulate([12],{...opts,cancel:true})).actions,['feedPause'])
})

test('long video decisions are metered and require an explicit CONTINUE',async()=>{
 const request={options:{provider:'test',model:'model'},item:{title:'海边旅行',duration:200},kind:'感兴趣'}
 for(const text of ['CONTINUE','SKIP','invalid']){
   const usage={meteredCall:async p=>{assert.equal(p.kind,'douyin');assert.equal(p.trigger,'auto');return {out:await p.call()}},
     oneShotLlm:async p=>{assert.equal(p.modelId,'model');assert.match(p.prompt,/海边旅行/);return {text}}}
   assert.equal(await continueLong({...request,usage}),text==='CONTINUE')
 }
 assert.equal(await continueLong({...request,usage:{meteredCall:async()=>({blocked:true})}}),false)
})

test('long video samples track watched time, skip and changes cancel later samples',async()=>{
 const samples=[],opts={duration:400,score:.9,onSample:p=>samples.push(p)}
 await simulate([12,89,90,91,162,170,180],opts)
 assert.deepEqual(samples,[90,162])
 samples.length=0
 await simulate([12,90],{...opts,decision:false})
 await simulate([12,{id:'other',position:90}],opts)
 assert.deepEqual(samples,[])
})
