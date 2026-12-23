import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createDouyin} from '../packages/soulmate-douyin/index.mjs'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import rules from '../packages/soulmate-douyin/mail.cjs'
import identity from '../runtime/douyin-window/identity.cjs'
const root='https://www.douyin.com/user/'
const a={name:'小蓝',number:'blue.7',url:root+'blueA',avatar:'pic1'}
const b={name:'小蓝',number:'blue.9',url:root+'blueB',avatar:'pic2'}

test('primary identity supports IDs, canonical links, handles and names without ambiguous fallback',()=>{
 for(const input of ['blueA','sec_uid:blueA',a.url+'/?from=share','blue.7','@blue.7','小蓝'])assert.equal(rules.recipient([a],input).url,a.url)
 assert.equal(rules.recipient([a,b],'小蓝'),undefined)
 assert.equal(rules.recipient([a,{...b,name:a.number}],a.number),undefined)
 assert.equal(rules.profileUrl('https://www.douyin.com.evil.invalid/user/blueA'),'')
 assert.equal(rules.profileUrl(root+'self'),'')
})

function fixture(following,inbox,profiles){
 let url
 return {loadURL:async u=>{url=u},webContents:{executeJavaScriptInIsolatedWorld:async(_,scripts)=>{
   const code=scripts[0].code
   if(code.includes('function following('))return {rows:following}
   if(code.includes('function inboxRows('))return inbox
   return profiles.find(p=>p.url===url)
 }}}
}
test('profile fills hidden numbers and collects distinct same-name candidates from both sources',async()=>{
 const win=fixture([{...a,number:''}],[b],[a,b])
 assert.equal((await identity.lookup(win,{to:'blue.7'})).target.url,a.url)
 assert.equal((await identity.lookup(win,{to:'blue.9'})).target.url,b.url)
 const duplicate=await identity.lookup(win,{to:'小蓝'})
 assert.equal(duplicate.target,undefined)
 assert.equal(duplicate.candidates.length,2)
 assert.equal((await identity.lookup(win,{to:'old name',pinned:a.url})).target.name,a.name)
 assert.equal((await identity.lookup(win,{to:'小蓝',pinned:root+'other'})).target,undefined)
})

test('only verified candidate URLs bind, persisted ID survives rename, unbinding disables sends',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'dy-primary-')),home=resolveSoulmateHome(dir)
 let m,who=a
 const commands=[]
 const deps={home,makeWindow:()=>({status:()=>({mail:m,open:true}),dispose(){},async command(op,{prefs}={}){
   commands.push(op)
   if(op==='discard')m=null
   if(op==='primary')m=prefs.to===a.name?{phase:'unresolved',identify:true,candidates:[a,b]}:{phase:'identified',target:who}
   return {}
 }})}
 let d=createDouyin(deps)
 t.after(async()=>{d.dispose();await rm(dir,{recursive:true,force:true})})
 const request=async(action,body={})=>JSON.parse((await d.routes[action?1:0].handler({body:{...body,action,confirm:true}})).body)
 await request('prefs',{to:a.name,autoDM:false})
 assert.equal((await request('choosePrimary',{url:root+'forged'})).ok,false)
 await request('choosePrimary',{url:a.url})
 assert.equal((await request()).prefs.identity.secUid,'blueA')
 d.dispose()
 d=createDouyin(deps)
 who={...a,name:'改名',avatar:'pic3'}
 await request('primary')
 assert.equal((await request()).prefs.identity.name,'改名')
 assert.equal((await request()).prefs.identity.avatar,'pic3')
 who=b
 await request('primary')
 assert.equal((await request()).prefs.pinned,a.url)
 await request('unbindPrimary')
 const {prefs}=await request()
 assert.equal(prefs.pinned,'')
 assert.equal(prefs.identity,null)
 assert.equal(prefs.autoDM,false)
 assert.ok(commands.every(op=>['primary','discard'].includes(op)))
})
