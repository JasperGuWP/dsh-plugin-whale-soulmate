import test from 'node:test'
import assert from 'node:assert/strict'
import rules from '../packages/soulmate-douyin/mail.cjs'
import bridge from '../runtime/douyin-window/mail.cjs'
const a={url:'https://www.douyin.com/user/personA',name:'小风',number:'feng'}
const b={url:'https://www.douyin.com/user/personB',name:'小雨',number:'rain'}
const item={id:'123456',url:'https://www.douyin.com/video/123456',title:'海边日落'}
test('first visible follow, exact name, account and ambiguous follow',()=>{
 assert.deepEqual(rules.recipient([a,b],''),a)
 assert.deepEqual(rules.recipient([a,b],'小雨'),b)
 assert.deepEqual(rules.recipient([a,b],'@rain'),b)
 assert.deepEqual(rules.recipient([a,b],b.url),b)
 assert.equal(rules.recipient([a,{...b,name:a.name}],a.name),undefined)
 assert.equal(rules.recipient([{...a,name:''},b],''),undefined)
 assert.equal(rules.recipient([],'unknown'),undefined)
})
test('share only public Douyin links from this round, no old chats or summaries',()=>{
 const msg=rules.draft([{...item,summary:'private'},item,{url:'https://example.org'}],rules.settings())
 assert.equal(msg.match(/日落/g).length,1)
 assert.doesNotMatch(msg,/example|private/)
 assert.ok(rules.draft([],rules.settings()).length)
 assert.equal(rules.draft([],{results:true,chat:false}),'')
 assert.doesNotMatch(rules.draft([item],{chat:true,results:false}),/douyin/)
})
test('confirmation locks the profile and draft, no auto-send or double click',async()=>{
 let state,rows=[a,b],url,attempts=0
 const w={show(){},focus(){},async loadURL(u){url=u},webContents:{getURL:()=>url,executeJavaScriptInIsolatedWorld:async()=>{
   if(url.endsWith('self'))return {rows}
   attempts++;return {submitted:true}
 }}}
 const m=bridge.createMail(()=>w,x=>{state=x.mail})
 m.begin({});m.add(item);m.add(item);await m.resolve()
 assert.equal(state.count,1);assert.equal(state.phase,'ready');assert.equal(attempts,0)
 const nonce=state.nonce
 await assert.rejects(m.submit('wrong'))
 rows=[b,a]
 await m.submit(nonce)
 assert.equal(url,a.url);assert.equal(state.phase,'submitted')
 await assert.rejects(m.submit(nonce));assert.equal(attempts,1)
 m.begin({to:'missing'});await m.resolve()
 assert.equal(state.phase,'unresolved');assert.equal(attempts,1)
 m.cancel();assert.equal(state.phase,'idle')
})
test('recognition only resolves a target, never arms a draft',async()=>{
 let state,url
 const w={async loadURL(u){url=u},webContents:{getURL:()=>url,executeJavaScriptInIsolatedWorld:async()=>({rows:[a,b]})}}
 const m=bridge.createMail(()=>w,x=>{state=x.mail})
 await m.resolve({},false,true)
 assert.equal(state.phase,'identified')
 assert.deepEqual(state.target,a)
 assert.equal(state.nonce,undefined)
 assert.ok(!state.text)
 await assert.rejects(m.submit('fake'))
 await m.resolve({to:b.url+'/?from=share'},true,true)
 assert.deepEqual(state.target,b)
 assert.equal(rules.recipient([{...a,name:' '},b],''),undefined)
 assert.equal(rules.recipient([{...a,url:'https://www.douyin.com/user/self'},b],''),undefined)
})
