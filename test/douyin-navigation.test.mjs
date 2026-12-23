import test from 'node:test'
import assert from 'node:assert/strict'
import {chooseRoute} from '../packages/soulmate-douyin/planner.mjs'
import {limits} from '../packages/soulmate-douyin/conversation.mjs'
import nav from '../runtime/douyin-window/navigation.cjs'
const fixture=()=>{
 const calls=[],options={provider:'local',model:'demo'}
 const usage={meteredCall:async x=>{calls.push(x);return {out:await x.call()}},oneShotLlm:async x=>({text:'0'})}
 const plan=q=>chooseRoute({goal:'messages',page:'个人主页',reason:'原入口未找到',ways:['messages-label'],...q},{usage,load:async()=>({options}),closed:()=>false})
 return {plan,calls,usage,options}
}
test('DOM plans accept only bounded choices and never execute generated commands',async()=>{
 const {plan,calls,usage}=fixture()
 assert.equal(await plan({}),0)
 assert.equal(await plan({goal:'deliver'}),'stop')
 assert.equal(await plan({ways:['send']}),'stop')
 assert.equal(await plan({page:'untrusted page text'}),'stop')
 assert.equal(calls.length,1)
 usage.oneShotLlm=async()=>({text:'click(200,50)'})
 assert.equal(await plan({}),'stop')
 usage.oneShotLlm=async()=>({text:'5'})
 assert.equal(await plan({}),'stop')
})
test('vision fallback requires model, opt-in and a bounded icon crop',async()=>{
 const {plan,calls,options,usage}=fixture()
 const q={ways:['messages-icon'],icon:true}
 assert.equal(await plan(q),'stop')
 assert.equal(calls.length,0)
 options.visionAssist=true
 assert.equal(await plan(q),'capture')
 assert.equal(await plan({...q,image:'not-a-jpeg'}),'stop')
 usage.oneShotLlm=async x=>{assert.equal(x.image,'/9j/abc=');return {text:'0'}}
 assert.equal(await plan({...q,image:'/9j/abc='}),0)
 options.visionAssist=false
 assert.equal(await plan({...q,image:'/9j/abc='}),'stop')
 assert.equal(calls.length,1)
})
test('failed actions refresh controls and verify outcome without retrying sends',async()=>{
 let action=0,reads=0
 const state={page:'个人主页',id:'',candidates:[{token:'A',kind:'messages',how:'label'},{token:'B',kind:'messages',how:'text'}]}
 const win={webContents:{executeJavaScriptInIsolatedWorld:async(_,data)=>{
   const code=data[0].code
   if(code.endsWith('null])')){reads++;return {...state,inbox:action===2}}
   action++
   return {stale:action===1}
 }}}
 const attempts=[]
 const result=await nav.recover(win,'messages',async q=>{attempts.push(q);return 0})
 assert.ok(result.ok)
 assert.equal(attempts.length,2)
 assert.equal(attempts[1].ways.length,1)
 assert.match(attempts[1].reason,/失效/)
 assert.ok(reads>=3)
 assert.equal(nav.complete({id:'video',playing:true},'next','video'),false)
 assert.equal(nav.complete({id:'changed',playing:true},'next','video'),true)
 assert.equal(nav.complete({id:'other',sharePanel:true},'share','video'),false)
})
test('login or changed work stops recovery without model selection',async()=>{
 for(const state of [{blocked:true},{focused:true},{id:'unexpected'}]){
   const win={webContents:{executeJavaScriptInIsolatedWorld:async()=>state}}
   const result=await nav.recover(win,'share',()=>assert.fail('must not call model'),'expected')
   assert.ok(result.issue)
 }
})
test('custom surf interval keeps the original chat interval and migrates old preferences',()=>{
 assert.equal(limits({minutes:60}).surfMinutes,60)
 assert.equal(limits({minutes:120,surfMinutes:43}).minutes,120)
 assert.equal(limits({surfMinutes:1440}).surfMinutes,1440)
 for(const n of [0,1.5,-10,1441,'33'])assert.throws(()=>limits({surfMinutes:n}))
})
