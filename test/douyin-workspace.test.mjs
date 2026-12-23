import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createDouyinWorkspace} from '../packages/soulmate-douyin/workspace.mjs'

test('Douyin transcript uses a separate workspace, survives replay and respects archive',async t=>{
 const rootDir=await mkdtemp(join(tmpdir(),'dy-'))
 const rows=[],logs=new Map(),archivedSessionIds=[]
 const host={
   workspaceRegistry:{list:()=>rows,archivedSessionIds,archiveSession(id){archivedSessionIds.push(id)},create(path,title){
     rows.push({id:'ws',path,title,sessionIds:[]})
     return rows[0]
   }},
   sessions:{get:id=>logs.get(id),flush(){}},
   sessionController:{
     resolveAgent(id){logs.set(id,saved);return {agent:{}}},
     create({sessionId,workspaceId}){
       assert.equal(workspaceId,'ws')
       rows[0].sessionIds.push(sessionId)
       const events=[]
       logs.set(sessionId,{header:{cwd:rows[0].path},ownEvents:()=>events,append(batch){
         for(const [type,data,opts] of batch)events.push({type,data,seq:events.length+1,...opts})
       }})
       return {sessionId}
     },rename(){}
   }
 }
 const start=()=>createDouyinWorkspace({home:{rootDir},services:()=>host,now:()=>999})
 let again
 const mirror=start()
 t.after(async()=>{again?.dispose();mirror.dispose();await rm(rootDir,{recursive:true,force:true})})
 const messages=['对方','已提交','已分享视频'].map((role,i)=>({role,at:123+i,text:'内容'+i,videoId:i===1?undefined:'123456'}))
 await mirror.push('a','同名',messages)
 const id=rows[0].sessionIds[0]
 assert.equal(rows[0].title,'抖音')
 const log=logs.get(id).ownEvents()
 assert.deepEqual(log.filter(x=>x.surfaceOp).map(x=>x.type),['user/message','assistant/message','assistant/message'])
 assert.ok(log.filter(e=>e.type==='assistant/message').every(e=>Array.isArray(e.data.stream)))
 assert.match(log[12].data.message.content[0].text,/https:\/\/www.douyin.com\/video\/123456/)
 assert.doesNotMatch(log[2].data.content[0].text,/douyin.com/)
 messages[1].videoId='123456'
 await mirror.push('a','同名',messages)
 assert.deepEqual(mirror.videos[id],{6:'123456'})
 const saved=logs.get(id)
 logs.delete(id)
 again=start()
 await again.push('a','同名',messages)
 assert.equal(again.status('a'),'已同步')
 assert.equal(log.length,15)
 await again.push('b','同名',messages)
 assert.equal(logs.size,2)
 again.configure({days:0,cap:3})
 const more=[...messages,{role:'对方',at:333,text:'换卷'}]
 await again.push('b','同名',more)
 assert.equal(logs.size,3)
 assert.ok(archivedSessionIds.includes(rows[0].sessionIds[1]))
 assert.equal(again.sessionId('b'),rows[0].sessionIds[2])
 assert.equal(again.search({peer:'b'}).total,4)
 assert.equal(again.search({keyword:'换卷'}).rows[0].part,2)
 archivedSessionIds.push(id)
 await again.push('a','同名',[...messages,{role:'对方',at:345,text:'收到'}])
 assert.equal(again.status('a'),'已归档')
 assert.equal(log.length,15)
})

test('backfill short time window and unique previously shared ID only',async()=>{
 const {restoreVideoIds}=await import('../packages/soulmate-douyin/conversation.mjs')
 const h={shared:['123456','654321'],messages:[{role:'已分享视频',text:'夏日',at:10000},{role:'已提交',text:'好凉快',at:12000}]}
 const item={id:'123456',title:'夏日',at:5000}
 assert.equal(restoreVideoIds(h,[item,{...item,id:'654321'}]),false)
 assert.equal(restoreVideoIds(h,[{...item,id:'999999'}]),false)
 assert.equal(restoreVideoIds(h,[item]),true)
 assert.deepEqual(h.messages.map(m=>m.videoId),['123456','123456'])
})
