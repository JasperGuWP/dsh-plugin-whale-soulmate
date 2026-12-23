import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,readFile,writeFile,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createDouyin} from '../packages/soulmate-douyin/index.mjs'
import urls from '../packages/soulmate-douyin/links.cjs'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
const url='https://www.douyin.com/video/7344567890123456789'
async function setup(t){
 const dir=await mkdtemp(join(tmpdir(),'sm-douyin-')),home=resolveSoulmateHome(dir)
 const calls=[],reactions=[],remembered=[],commands=[]
 let auto,disposed=false
 const deps={home,life:{reactToImage:(...a)=>reactions.push(a),suggestDouyin:()=>reactions.push('share')},
   usage:{listHostModels:()=>[{id:'m',provider:'p'}],meteredCall:async d=>{calls.push(d);return {out:await d.call()}},oneShotLlm:async x=>{calls.push(x);return {text:'这只猫玩得真开心'}}},
   memory:{retainFact:async x=>{remembered.push(x);return {ok:true}}},
   makeWindow:(_,fn)=>{auto=fn;return {status:()=>({}),dispose:()=>{disposed=true},command:async(...x)=>{commands.push(x);return {url,title:'猫'}}}}}
 const d=createDouyin(deps)
 t.after(async()=>{d.dispose();await rm(dir,{recursive:true,force:true})})
 const request=async (body,headers={})=>JSON.parse((await d.routes[body?1:0].handler({body,req:{headers}})).body)
 const post=(action,data={})=>request({action,confirm:true,...data})
 return {post,request,home,auto,calls,commands,remembered,reactions,d,disposed:()=>disposed}
}
test('Douyin share text, private query stripping and navigation stay on site',()=>{
 assert.equal(urls.link('分享 '+url+'?utm=xyz 复制').url,url)
 assert.equal(urls.link('https://v.douyin.com/aB-123/').id,'short:aB-123')
 assert.equal(urls.link('https://www.douyin.com/?modal_id=7344567890123456789').url,url)
 for(const x of ['https://www.douyin.com.evil.invalid/video/123456','https://www.bilibili.com/video/123456','https://www.douyin.com@evil.invalid/video/123456','http://www.douyin.com/video/123456','file:///abc'])assert.equal(urls.link(x),null)
 assert.equal(urls.target('search','a/b'),'https://www.douyin.com/search/a%2Fb?type=video')
})
test('Douyin has independent ledger, options, dedupe, interests and local-only sharing',async t=>{
 const {post,request,home,auto,reactions,commands,calls}=await setup(t)
 const path=join(home.rootDir,'surf-log-bilibili.jsonl')
 await writeFile(path,'untouched')
 const options=(await request()).options
 assert.equal(options.suggest,false)
 assert.equal(options.watchLimit,180)
 for(const seconds of [9,1801,10.5,'20'])assert.equal((await post('watchLimit',{seconds})).ok,false)
 assert.equal((await post('watchLimit',{seconds:90})).ok,true)
 assert.equal((await request()).options.watchLimit,90)
 assert.equal((await request({action:'open',text:url})).ok,false)
 assert.equal((await request({action:'open',confirm:true,text:url},{'sec-fetch-site':'cross-site'})).ok,false)
 assert.equal((await post('open',{text:'https://www.bilibili.com/video/BV1'})).ok,false)
 assert.equal(commands.length,0)
 await post('search',{text:'旅行'})
 assert.match(commands[0][1].url,/douyin\.com\/search/)
 await post('options',{...options,suggest:true})
 await auto({url,title:'我家的猫'})
 await auto({url,title:'我家的猫'})
 assert.deepEqual(reactions,['share'])
 const {items}=await request()
 assert.equal(items.length,1)
 await post('favorite',{id:items[0].id})
 assert.deepEqual((await request()).interests,[['宠物',4]])
 await post('options',{...options,learn:false})
 assert.deepEqual((await request()).interests,[])
 await post('clear')
 assert.equal((await request()).items.length,0)
 assert.equal(await readFile(path,'utf8'),'untouched')
 assert.deepEqual((await readdir(home.rootDir)).sort(),['douyin','surf-log-bilibili.jsonl'])
 assert.equal(calls.length,0)
})
test('Douyin analysis pins model, requires explicit consent and does not write memory automatically',async t=>{
 const {home,post,request,calls,reactions,remembered,d,disposed}=await setup(t)
 const model={provider:'p',model:'m'}
 const params={url,...model,image:'/9j/AAAA',text:'一次旅行'}
 assert.equal((await post('analyze',params)).ok,false)
 await post('options',{...(await request()).options,...model})
 assert.equal((await post('analyze',{...params,confirm:false})).ok,false)
 assert.equal((await post('analyze',{...params,image:'bad'})).ok,false)
 assert.equal(calls.length,0)
 const result=await post('analyze',params)
 assert.equal(result.ok,true)
 assert.equal(calls[0].kind,'douyin')
 assert.match(calls[0].prompt,/声纹卡/)
 assert.match(calls[0].prompt,/"关系":"主人"/)
 assert.equal(calls[1].providerId,'p')
 assert.equal(calls[1].image,params.image)
 assert.equal(reactions[0][0],'happy')
 assert.equal(remembered.length,0)
 assert.equal((await post('remember',{id:result.item.id})).ok,true)
 assert.equal(remembered[0].visibility,'private')
 assert.equal((await post('remember',{id:result.item.id})).ok,false)
 const raw=await readFile(join(home.rootDir,'douyin','library.json'),'utf8')
 assert.ok(!raw.includes(params.image)&&!raw.includes(params.text))
 d.dispose();assert.ok(disposed())
})

test('automatic DM binds the saved account, pins its profile and honors stop',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sm-auto-dm-')),home=resolveSoulmateHome(dir)
 let mail,who={name:'测试对象',url:'https://www.douyin.com/user/personA'}
 const commands=[]
 const d=createDouyin({home,makeWindow:()=>({
   status:()=>({mail,open:true}),dispose(){},
   async command(action){
     commands.push(action)
     if(action==='primary')mail={phase:'identified',target:who}
     if(action==='openPeer')return {verified:true}
     if(action==='identify')return {target:who}
     if(action==='read')return {id:'baseline'}
     return {}
   }
 })})
 t.after(async()=>{d.dispose();await rm(dir,{recursive:true,force:true})})
 const ask=async(action,params={})=>JSON.parse((await d.routes[action?1:0].handler({body:{action,confirm:true,...params}})).body)
 await ask('prefs',{to:''})
 assert.deepEqual(commands,[])
 await ask('prefs',{to:who.name})
 const r=await ask()
 assert.equal(r.chat.active,true)
 assert.equal(r.chat.auto,true)
 assert.equal(r.prefs.pinned,who.url)
 assert.equal(r.chat.primary,true)
 assert.equal(r.chat.role,'owner')
 assert.equal((await ask('chatRole',{url:who.url,role:'friend'})).ok,false)
 await ask('options',{suggest:true})
 assert.equal((await ask()).chat.active,true)
 assert.deepEqual(commands,['primary','openPeer','identify','read'])
 await ask('chatStop')
 assert.equal((await ask()).prefs.autoDM,false)
 who={...who,url:'https://www.douyin.com/user/personB'}
 await ask('prefs',{to:who.name,autoDM:true})
 assert.equal((await ask()).chat.active,false)
 assert.equal(commands.filter(x=>x==='openPeer').length,1)
})

test('DSH agent locates the inbox and shares only one validated work from this trip',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sm-dy-agent-')),home=resolveSoulmateHome(dir)
 const who={name:'测试联系人',url:'https://www.douyin.com/user/AAA'}
 let mail,notify,cards=0,advances=0
 const sent=[],strategies=[],prompts=[]
 const d=createDouyin({home,usage:{listHostModels:async()=>[{provider:'test',id:'vision'}],meteredCall:async x=>{prompts.push(x.prompt);return {out:await x.call()}},oneShotLlm:async x=>({text:x.image?'海面倒映橙色霞光':x.prompt.includes('header')?'header':'海边散步好惬意，你喜欢看海吗？'})},
   makeWindow:()=>{
     notify=m=>{mail=m}
     return {status:()=>({mail,open:true}),dispose(){},command:async(op,p)=>{
       if(op==='primary')notify({phase:'identified',target:who})
       if(op==='openPeer')return {choices:['header','stop'],issue:'未找到消息入口'}
       if(op==='findPeer'){strategies.push(p.strategy);return {verified:true}}
       if(op==='identify')return {target:who}
       if(op==='read')return cards?{id:'new-card',card:true}:{id:'existing'}
       if(op==='feedBegin')return {ready:true}
       if(op==='feedItem')return {id:'7344567890123456789',url,title:'海边',position:1,duration:1,ended:true}
       if(op==='feedSample')return {id:p.videoId,image:'/9j/AAAA'}
       if(op==='feedPause')return {ok:true}
       if(op==='feedCheck')return {verified:true}
       if(op==='feedCommit'){cards++;return {clicked:true}}
       if(op==='feedNext')advances++
       if(op==='discard')notify({phase:'idle'})
       if(op==='deliver'){sent.push(p);return {submitted:true}}
       return {}
     }}
   }})
 t.after(async()=>{d.dispose();await rm(dir,{recursive:true,force:true})})
 const post=async body=>JSON.parse((await d.routes[1].handler({body:{...body,confirm:true}})).body)
 await post({action:'prefs',to:who.name})
 await post({action:'chatSettings',options:{start:'00:00',end:'00:00'}})
 const model={provider:'test',model:'vision'}
 assert.equal((await post({action:'options',...model})).ok,true)
 assert.equal((await post({action:'companionOptions',key:'videoMode',value:'full',...model})).ok,true)
 assert.equal((await d.agent('surfShare')).ok,true)
 assert.equal((await d.agent('surfShare')).ok,false)
 for(let i=0;i<200&&!advances;i++)await new Promise(r=>setTimeout(r,10))
 assert.equal(cards,1)
 assert.match(prompts.at(-1),/声纹卡/)
 assert.match(prompts.at(-1),/海面倒映橙色霞光/)
 assert.match(prompts.at(-1),/第一人称/)
 assert.match(prompts.at(-1),/"关系":"主人"/)
 assert.doesNotMatch(prompts[0],/声纹卡/)
 assert.ok(advances>0)
 assert.equal(sent.length,1)
 assert.equal(sent[0].target.url,who.url)
 assert.equal(sent[0].text,'海边散步好惬意，你喜欢看海吗？')
 assert.deepEqual(strategies,['header'])
 assert.equal((await d.agent('status')).used,2)
})

test('agent and background loop share the same authorized per-contact deadline across restart',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sm-dy-cycle-')),home=resolveSoulmateHome(dir)
 const who={name:'指定联系人',url:'https://www.douyin.com/user/verified'}
 let time=Date.parse('2026-12-22T10:00:00+08:00'),mail,wake,starts=0
 const deps={home,now:()=>time,makeWindow:()=>({
   status:()=>({mail,open:true}),dispose(){},watch:(_,id,cb)=>{wake=cb;return ()=>{}},
   async command(op){
     if(op==='primary')mail={phase:'identified',target:who}
     if(op==='openPeer')return {verified:true}
     if(op==='identify')return {target:who}
     if(op==='read')return {id:'baseline'}
     if(op==='feedBegin'){starts++;return {ready:true}}
     return {}
   }
 })}
 let d=createDouyin(deps)
 t.after(async()=>{d.dispose();await rm(dir,{recursive:true,force:true})})
 const post=async body=>JSON.parse((await d.routes[1].handler({body:{...body,confirm:true}})).body)
 await post({action:'prefs',to:who.name})
 assert.equal((await d.agent('autoSurf')).ok,false)
 assert.equal((await d.agent('status')).scheduled,true)
 assert.equal((await post({action:'chatSurf',enabled:'false'})).ok,false)
 await post({action:'chatSurf',enabled:false})
 assert.equal((await d.agent('status')).scheduled,false)
 d.dispose()
 d=createDouyin(deps)
 assert.equal((await post({action:'surfShare'})).ok,true)
 assert.equal((await d.agent('status')).scheduled,false)
 assert.equal((await d.agent('status')).running,true)
 await post({action:'chatSurf',enabled:true})
 assert.equal((await d.agent('status')).running,true)
 await post({action:'chatSurf',enabled:false})
 assert.equal((await d.agent('status')).scheduled,false)
 assert.equal((await d.agent('status')).running,true)
 await post({action:'stop'})
 assert.equal(starts,1)
 starts=0
 await post({action:'chatSurf',enabled:true})
 await post({action:'chatSettings',options:{share:true,minutes:120}})
 assert.equal((await post({action:'companionOptions',key:'adaptive',value:false})).ok,true)
 const due=time+7200000
 assert.equal((await d.agent('status')).nextSurf,due)
 assert.equal((await d.agent('autoSurf')).ok,false)
 time=due
 assert.equal((await d.agent('status')).due,true)
 const result=await Promise.all([d.agent('autoSurf'),d.agent('autoSurf')])
 assert.equal(result.filter(x=>x.ok).length,1)
 assert.equal(starts,1)
 await post({action:'stop'})
 d.dispose()
 d=createDouyin(deps)
 await d.agent('autoConnect')
 assert.equal((await d.agent('status')).nextSurf,due+7200000)
 assert.equal((await d.agent('autoSurf')).ok,false)
 time+=7200000
 wake(true)
 for(let i=0;starts<2&&i<60;i++)await new Promise(resolve=>setTimeout(resolve,40))
 assert.equal(starts,2)
 await post({action:'stop'})
 time=Date.parse('2026-12-22T23:00:00+08:00')
 assert.equal((await d.agent('autoSurf')).ok,false)
 assert.equal((await d.agent('status')).due,false)
 assert.equal(starts,2)
})
