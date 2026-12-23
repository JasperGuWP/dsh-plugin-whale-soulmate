import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createConversation,limits,blocked} from '../packages/soulmate-douyin/conversation.mjs'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
const at=Date.parse('2026-12-22T10:00:00+08:00')
const a={name:'阿青',url:'https://www.douyin.com/user/AAA'}
const b={name:'小夏',url:'https://www.douyin.com/user/BBB'}
async function setup(t,workspace){
 const dir=await mkdtemp(join(tmpdir(),'dy-chat-'))
 const env={peer:a,at,last:{id:'initial',incoming:'不要回复旧消息'},items:[],sent:[],prompts:[]}
 const deps={workspace,home:resolveSoulmateHome(dir),now:()=>env.at,
  library:async()=>({prefs:{to:env.to,pinned:env.pinned},options:{},items:env.items}),
  usage:{meteredCall:async r=>{assert.equal(r.trigger,'auto');return {out:await r.call()}},oneShotLlm:async r=>{env.prompts.push(r.prompt);return {text:'今天怎么样？'}}},
  win:{status:()=>({}),command:async (op,p)=>{
    if(op==='identify')return {target:env.peer}
    if(p.target.url!==env.peer.url)throw Error()
    if(op==='read')return env.last
    assert.equal(op,'deliver')
    if(p.expected!==env.last.id)throw Error()
    env.sent.push(p.text);return {submitted:true}
  }}}
 const chat=createConversation(deps)
 t.after(async()=>{chat.dispose();await rm(dir,{recursive:true,force:true})})
 const run=(action,extra)=>chat.command({action:'chat'+action,url:env.peer.url,...extra})
 await run('Bind')
 return {env,run,chat,deps}
}
test('manual approval is exact, inbound messages deduplicate and history is scoped to peer',async t=>{
 const {env,chat,run,deps}=await setup(t)
 await run('Relation',{relation:'一起旅行'})
 await run('Start')
 await chat.tick();assert.equal(env.prompts.length,0)
 env.last={id:'m1',incoming:'去哪里旅行呢'}
 await chat.tick();await chat.tick()
 const {pending}=await chat.snapshot()
 assert.equal(env.sent.length,0);assert.equal(env.prompts.length,1)
 await assert.rejects(run('Approve',{id:'wrong'}))
 await run('Approve',{id:pending.id})
 await assert.rejects(run('Approve',{id:pending.id}))
 env.last={id:'m2',incoming:'星期五见'}
 await chat.tick()
 assert.match(env.prompts[1],/去哪里旅行呢/)
 assert.match(env.prompts[1],/一起旅行/)
 assert.equal(env.sent.length,1)
 await run('Stop')
 env.peer=b;await run('Bind')
 assert.equal((await chat.snapshot()).history.length,0)
 env.peer=a;chat.dispose()
 const re=createConversation(deps)
 await re.command({action:'chatBind'})
 assert.equal((await re.snapshot()).turns,1)
 assert.equal((await re.snapshot()).auto,false)
 await re.command({action:'chatForget',url:a.url})
 assert.equal((await re.snapshot()).peer,null);re.dispose()
})
test('with auto surf off, automatic link sharing and timed conversation honor budget and contact switch',async t=>{
 const {env,run,chat}=await setup(t)
 env.items=[{id:'123456',url:'https://www.douyin.com/video/123456',title:'海边',watched:true,at}]
 await run('Settings',{options:{surf:false,minutes:15,limit:2}})
 await run('Start',{auto:true});await chat.tick()
 assert.equal(env.sent.length,0)
 env.at+=900000;await chat.tick();assert.match(env.sent[0],/海边/)
 env.at+=900000;await chat.tick()
 assert.equal(env.sent.length,1)
 assert.match((await chat.snapshot()).notice,/等对方接话/)
 env.last={id:'next',incoming:'hi'};await chat.tick()
 assert.equal(env.sent[1],'今天怎么样？')
 await chat.tick()
 assert.match((await chat.snapshot()).notice,/上限/)
 env.at+=86400000;env.peer=b;await chat.tick()
 assert.equal(env.sent.length,2);assert.equal((await chat.snapshot()).active,false)
})
test('quiet times follow Beijing across midnight and reject invalid input',()=>{
 assert.equal(blocked(limits(),{},Date.parse('2026-12-22T15:00:00Z')),'免打扰时段')
 assert.equal(blocked(limits(),{},at),'')
 assert.throws(()=>limits({limit:-1}));assert.throws(()=>limits({start:'24:19'}))
})
test('recipient change and stale draft cannot send',async t=>{
 const {env,run,chat}=await setup(t)
 await run('Start');await run('Hello')
 const p=(await chat.snapshot()).pending
 env.last={id:'m5',incoming:'hi'}
 await run('Approve',{id:p.id})
 assert.equal(env.sent.length,0)
 assert.equal((await chat.snapshot()).used,0)
 assert.equal((await chat.snapshot()).active,false)
 env.to='别人';await assert.rejects(run('Bind'))
 assert.equal((await chat.snapshot()).peer,null)
})

test('newer message cancels a generated reply before reserving quota',async t=>{
 const {env,run,chat,deps}=await setup(t)
 await run('Start',{auto:true})
 env.last={id:'one',incoming:'你好'}
 deps.usage.oneShotLlm=async()=>{env.last={id:'two',incoming:'今天忙吗'};return {text:'你好呀'}}
 await chat.tick()
 assert.equal((await chat.snapshot()).used,0)
 assert.equal(env.sent.length,0)
 await chat.tick()
 assert.equal(env.sent.length,1)
 assert.equal((await chat.snapshot()).used,1)
})
test('drafts and non-text items do not trigger replies or consume quota',async t=>{
 const {env,run,chat}=await setup(t)
 await run('Start',{auto:true})
 env.last={id:'draft',incoming:'你好',composing:true}
 await chat.tick()
 assert.match((await chat.snapshot()).notice,/草稿/)
 env.last={id:'image',nonText:true}
 await chat.tick()
 assert.equal(env.prompts.length,0)
 assert.equal((await chat.snapshot()).active,true)
 assert.equal((await chat.snapshot()).used,0)
})
test('live settings preserve the peer and check identity even in quiet hours',async t=>{
 const {env,run,chat}=await setup(t)
 await run('Start',{auto:true})
 await run('Settings',{options:{minutes:30,start:'09:00',end:'11:00'}})
 const snap=await chat.snapshot()
 assert.equal(snap.auto,true)
 assert.equal(snap.next,env.at+1800000)
 assert.equal(snap.hold,'免打扰时段')
 env.at+=12000
 await chat.tick()
 assert.equal((await chat.snapshot()).checkedAt,env.at)
 env.peer=b
 await chat.tick()
 assert.equal((await chat.snapshot()).active,false)
 assert.equal(env.sent.length,0)
})

test('Douyin empty editor marker does not hide real drafts or attachments',async()=>{
 const {inspectChat}=await import('../runtime/douyin-window/conversation.cjs')
 const visible={getClientRects:()=>[{}]}
 const box={...visible,innerText:'\u200b',querySelector:()=>null}
 const anchor={...visible,href:a.url,innerText:a.name}
 const panel={...visible,querySelector:()=>null,querySelectorAll:q=>q.startsWith('textarea')?[box]:q.startsWith('header')?[anchor]:[]}
 const doc={querySelectorAll:()=>[panel]}
 const read=Function('document','location','getComputedStyle','return ('+inspectChat.toString()+')')(doc,{origin:'https://www.douyin.com'},()=>({visibility:'visible'}))
 assert.equal(read('read',a).composing,false)
 box.innerText='\u200b草稿'
 assert.equal(read('read',a).composing,true)
 box.innerText=''
 box.querySelector=()=>({})
 assert.equal(read('read',a).composing,true)
})

test('inbox only selects a unique exact title with the same profile avatar',async()=>{
 const {openInbox}=await import('../runtime/douyin-window/conversation.cjs')
 const visible={getClientRects:()=>[{}]}
 const avatar={...visible,currentSrc:'https://example.org/avatar~small',closest:()=>null}
 const title={...visible,innerText:a.name,getBoundingClientRect:()=>({x:0,y:0,width:40,height:24}),contains:n=>n===title}
 const row={...visible,querySelectorAll:q=>q==='img'?[avatar]:[title],querySelector:()=>title}
 let opened=false,rows=[row],profile={...avatar}
 const dialog={...visible,querySelectorAll:()=>rows}
 const entry={...visible,querySelectorAll:()=>[{...visible,innerText:'消息',click(){opened=true}}]}
 const doc={elementFromPoint:()=>title,querySelectorAll:q=>q.includes('im-dialog')?(opened?[dialog]:[]):q.includes('im-entry')?[entry]:[profile]}
 const check=Function('document','location','getComputedStyle','setTimeout','return ('+openInbox.toString()+')')(doc,{origin:'https://www.douyin.com',pathname:'/user/AAA'},()=>({visibility:'visible'}),cb=>cb())
 assert.deepEqual(await check(a),{selected:true,x:20,y:12})
 assert.ok(opened)
 rows=[row,row]
 assert.match((await check(a)).issue,/同名/)
 rows=[row];profile={...avatar,currentSrc:'https://example.org/different'}
 assert.match((await check(a)).issue,/头像/)
 title.innerText=a.name+'的朋友'
 assert.match((await check(a)).issue,/未找到/)
})

test('message events wake the chat, combine a burst once and detach on stop',async t=>{
 const {env,run,chat,deps}=await setup(t)
 let notify,detached=false
 deps.win.watch=(peer,id,fn)=>{notify=fn;return ()=>{detached=true}}
 await run('Start',{auto:true})
 assert.equal((await chat.snapshot()).listening,true)
 env.last={id:'m2',incoming:'后天呢',batch:[{id:'m1',text:'周末有空吗'},{id:'m2',text:'后天呢'}]}
 notify(true)
 for(let i=0;i<60&&(!env.sent.length||(await chat.snapshot()).busy);i++)await new Promise(r=>setTimeout(r,50))
 assert.equal(env.sent.length,1)
 assert.match(env.prompts[0],/周末有空吗.*后天呢/)
 await chat.tick()
 assert.equal(env.sent.length,1)
 await run('Stop')
 assert.equal(detached,true)
 assert.equal((await chat.snapshot()).listening,false)
})

test('late watcher replies do not write to a closed Electron IPC channel',async()=>{
 const {runInNewContext}=await import('node:vm')
 const {readFile}=await import('node:fs/promises')
 const {EventEmitter}=await import('node:events')
 const source=await readFile(new URL('../runtime/douyin-window/main.cjs',import.meta.url),'utf8')
 const proc=new EventEmitter(),app=new EventEmitter()
 let quits=0,writes=0
 Object.assign(app,{getPath:()=>'.',setPath(){},whenReady:()=>new Promise(()=>{}),quit(){quits++}})
 proc.connected=true
 proc.send=(_,cb)=>{writes++;proc.connected=false;cb(new Error('channel closed'))}
 const ctx={process:proc,clearTimeout,require:id=>id==='electron'?{app}:id==='node:path'?{join}:id==='./mail.cjs'?{createMail:()=>({})}:{}}
 runInNewContext(source,ctx)
 ctx.send({event:'status'})
 proc.emit('disconnect')
 ctx.send({event:'late'})
 assert.equal(writes,1)
 assert.equal(quits,1)
})

test('compact inbox uses visual order for the newest private message and receipt',async()=>{
 const {inspectChat}=await import('../runtime/douyin-window/conversation.cjs')
 const node={getClientRects:()=>[{}],closest:()=>null}
 const avatar={...node,currentSrc:'https://example.org/person~small'}
 const box={...node,innerText:'',querySelector:()=>null}
 const row=(id,y,mine,innerText)=>({...node,innerText,getBoundingClientRect:()=>({top:y}),
   classList:{contains:()=>false},matches:()=>false,getAttribute:k=>k==='data-message-server-id'?id:null,
   querySelector:q=>q.includes('isFromMe')?mine:q.includes('columnBox')?true:{innerText}})
 const rows=[row('3',420,false,'最近一条'),row('2',250,true,'发出记录'),row('1',20,false,'旧消息')]
 const panel={...node,querySelectorAll:q=>q.includes('contenteditable')?[box]:q.includes('Headertitle')?[{...node,innerText:a.name}]:q.includes('Headeruser')?[avatar]:q.includes('message-server-id')?rows:[]}
 const doc={querySelectorAll:q=>q.includes('StackLayoutpagespageRoot')?[panel]:q.includes('live-avatar')?[avatar]:[]}
 const read=Function('document','location','getComputedStyle','return ('+inspectChat.toString()+')')(doc,new URL(a.url),()=>({visibility:'visible'}))
 assert.equal(read('read',a).id,'3')
 assert.equal(read('read',a).incoming,'最近一条')
 assert.equal(read('receipt',a,'发出记录').observed,true)
 assert.equal(read('receipt',a,'最近一条').observed,false)
})

test('incoming replies keep the surf clock and reserve two units before scheduling',async t=>{
 const {env,run,chat}=await setup(t)
 await run('Settings',{options:{surf:true,minutes:120,limit:2}})
 await run('Start',{auto:true})
 const deadline=(await chat.snapshot()).surf.nextSurf
 env.at+=3600000
 env.last={id:'m1',incoming:'最近过得怎么样'}
 await chat.tick()
 env.at=deadline
 const c=await chat.snapshot()
 assert.equal(c.surf.nextSurf,deadline)
 assert.equal(c.surf.due,false)
 assert.match(c.surf.surfHold,/不足/)
 assert.equal(await chat.claimSurf(a.url,true),false)
})

test('contact identity and voice are isolated by profile across greetings, replies and links',async t=>{
 const {env,run,chat}=await setup(t)
 await run('Start')
 await run('Role',{role:'owner'})
 await run('Hello')
 assert.match(env.prompts.at(-1),/"关系":"主人"/)
 await run('Skip')
 await run('Stop')
 env.peer=b
 await run('Bind')
 assert.equal((await chat.snapshot()).role,'contact')
 await run('Start')
 await assert.rejects(run('Role',{role:'owner',url:a.url}))
 await run('Role',{role:'friend'})
 env.last={id:'hello',incoming:'看看海边日落吧'}
 await chat.tick()
 assert.match(env.prompts.at(-1),/"关系":"朋友"/)
 assert.match(env.prompts.at(-1),/看看海边日落吧/)
 await run('Skip')
 env.items=[{id:'123456',url:'https://www.douyin.com/video/123456',title:'海边日落',watched:true,at}]
 await run('Share')
 assert.match(env.prompts.at(-1),/声纹卡/)
 await run('Stop')
 env.peer=a
 await run('Bind')
 assert.equal((await chat.snapshot()).role,'owner')
 assert.equal((await chat.snapshot()).history.length,0)
 assert.equal(env.sent.length,0)
})

test('primary follows verified binding, preserves separate roles and never promotes blank fallback',async t=>{
 const {env,run,chat,deps}=await setup(t)
 await run('Role',{role:'friend'})
 env.to=a.name;env.pinned=a.url
 await run('Bind')
 assert.equal((await chat.snapshot()).role,'owner')
 await run('Start')
 await run('Hello')
 assert.match(env.prompts.at(-1),/"关系":"主人"/)
 await run('Stop')
 env.peer=b;env.to=b.name;env.pinned=b.url
 await run('Bind')
 assert.equal((await chat.snapshot()).role,'owner')
 env.peer=a;env.to='';env.pinned=''
 deps.win.status=()=>({mail:{target:a}})
 await run('Bind')
 assert.equal((await chat.snapshot()).role,'friend')
 assert.equal((await chat.snapshot()).primary,false)
 assert.equal(env.sent.length,0)
})

test('changing surf interval reschedules only surfing and survives restart',async t=>{
 const {env,run,chat,deps}=await setup(t)
 await run('Start',{auto:true})
 const next=(await chat.snapshot()).next
 await run('Interval',{minutes:37})
 const state=await chat.snapshot()
 assert.equal(state.next,next)
 assert.equal(state.surf.nextSurf,env.at+37*60000)
 await assert.rejects(run('Interval',{minutes:0}))
 chat.dispose()
 const other=createConversation(deps)
 t.after(()=>other.dispose())
 assert.equal((await other.snapshot()).options.surfMinutes,37)
})

test('DSH manual replies are bound, literal, deduplicated and synced without model calls',async t=>{
 const logs=[]
 const workspace={push:(_,name,rows)=>logs.push(rows),status:()=>'已同步',sessionId:()=> 'primary'}
 const {env,run,chat}=await setup(t,workspace)
 env.pinned=a.url;env.to=a.name
 await run('Bind')
 await run('Settings',{options:limits({reply:false})})
 await run('Start',{auto:true})
 const target=()=>chat.replyTarget({pinned:env.pinned})
 const request=()=>({action:'workspaceReply',sessionId:'primary',revision:target().revision,requestId:crypto.randomUUID(),text:'我会去的'})
 const old=request()
 env.last={id:'2',incoming:'周末见吗'}
 await chat.tick()
 assert.equal(logs.at(-1).at(-1).text,'周末见吗')
 await assert.rejects(chat.command(old),/更新/)
 await assert.rejects(chat.command({...request(),sessionId:'elsewhere'}),/核对/)
 await assert.rejects(chat.command({...request(),text:' '}),/普通文字/)
 const valid=request()
 assert.equal((await chat.command(valid)).submitted,true)
 await assert.rejects(chat.command(valid),/更新/)
 assert.deepEqual(env.sent,['我会去的'])
 assert.equal(logs.at(-1).at(-1).text,'我会去的')
 assert.equal((await chat.snapshot()).used,1)
 assert.equal(env.prompts.length,0)
 const changed=request()
 env.pinned=b.url
 await assert.rejects(chat.command(changed),/核对/)
 env.pinned=a.url
 env.last={id:'3',incoming:'新消息'}
 await assert.rejects(chat.command(request()))
 assert.equal(env.sent.length,1)
})

test('quiet hours and daily cap retain the listener and sync without replaying replies',async t=>{
 const pushed=[]
 const {env,chat,run,deps}=await setup(t,{status:()=>'',push:(_id,_name,rows)=>pushed.push(rows)})
 deps.win.watch=()=>()=>{}
 await run('Settings',{options:{surf:false,proactive:false,limit:1}})
 await run('Start',{auto:true})
 env.last={id:'one',incoming:'在吗'};await chat.tick()
 env.last={id:'two',incoming:'谢谢'};await chat.tick()
 assert.equal((await chat.snapshot()).listening,true)
 assert.equal(pushed.at(-1).at(-1).text,'谢谢')
 env.at+=14*3600000
 env.last={id:'three',incoming:'明天聊'};await chat.tick()
 assert.equal((await chat.snapshot()).listening,true)
 assert.equal(pushed.at(-1).at(-1).text,'明天聊')
 await run('Stop')
 env.last={id:'four',incoming:'晚安'}
 await run('Start',{auto:true})
 env.at+=9*3600000;await chat.tick()
 assert.equal(pushed.at(-1).at(-1).text,'晚安')
 assert.equal(env.sent.length,1);assert.equal(env.prompts.length,1)
})
test('turning both proactive switches off never sends a watched link',async t=>{
 const {env,chat,run}=await setup(t)
 env.items=[{id:'123456',url:'https://www.douyin.com/video/123456',title:'海边',watched:true,at}]
 await run('Settings',{options:{surf:false,proactive:false,share:true,minutes:15}})
 await run('Start',{auto:true});env.at+=901000;await chat.tick()
 assert.equal(env.sent.length,0);assert.equal(env.prompts.length,0)
})
test('video opt-out survives reconnect, ordinary messages and elapsed time until explicit consent',async t=>{
 const {env,chat,run}=await setup(t)
 await run('Start',{auto:true})
 env.last={id:'one',incoming:'别给我发视频了'};await chat.tick()
 assert.equal(env.prompts.length,0)
 await run('Stop');await run('Start',{auto:true})
 env.at+=5*3600000;env.last={id:'two',incoming:'今天好热'};await chat.tick()
 assert.equal((await chat.snapshot()).surf.due,false)
 assert.equal(await chat.claimSurf(a.url,false),false)
 env.last={id:'three',incoming:'可以继续给我发视频了'};await chat.tick()
 assert.equal((await chat.snapshot()).surf.due,true)
})
test('temporary generation failure backs off, retries once after recovery and never resends',async t=>{
 const {env,chat,run,deps}=await setup(t)
 let tries=0
 deps.usage.oneShotLlm=async()=>{if(!tries++)throw Error('offline');return {text:'在呢'}}
 await run('Start',{auto:true})
 env.last={id:'new',incoming:'你在吗'};await chat.tick()
 assert.equal((await chat.snapshot()).active,true)
 await chat.tick();assert.equal(tries,1)
 env.at+=31000;await chat.tick();await chat.tick()
 assert.deepEqual(env.sent,['在呢'])
})

test('inbound text before an outgoing card is retained without a delayed reply',async t=>{
 const {env,run,chat}=await setup(t)
 await run('Start',{auto:true})
 env.last={id:'card',card:true,batch:[{id:'one',text:'不要再给我发视频了'}]}
 await chat.tick()
 assert.equal((await chat.snapshot()).history.at(-1).text,'不要再给我发视频了')
 assert.equal(env.sent.length,0)
 assert.equal(await chat.claimSurf(a.url,false),false)
})
