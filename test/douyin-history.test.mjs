import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openHistory,normalize,day,cutoff} from '../packages/soulmate-douyin/history.mjs'

async function setup(t){
 const rootDir=await mkdtemp(join(tmpdir(),'dy-month-'))
 let at=Date.parse('2026-12-31T15:59:59.999Z')
 const db=openHistory({rootDir},rootDir,()=>at)
 t.after(async()=>{db.close();await rm(rootDir,{recursive:true,force:true})})
 return {db,at,advance:n=>{at+=n}}
}
const msg=(at,text)=>({role:'对方',at,text})
test('Beijing calendar crosses year, replay is idempotent and search includes both ends',async t=>{
 const {db,at,advance}=await setup(t)
 const one=normalize('a',[msg(at-1000,'你好'),msg(at,'测试123')])
 assert.equal(db.record('a','第一位',one,'legacy'),'legacy')
 advance(1)
 const two=normalize('a',[msg(at+1,'测试ABC')])
 const current=db.record('a','第一位',[...one,...two])
 assert.notEqual(current,'legacy')
 assert.equal(db.record('a','改名',[...one,...two]),current)
 assert.deepEqual(db.volumes('a').map(v=>v.month),['2026-12','2027-01'])
 db.record('b','第二位',normalize('b',[msg(at+1,'测试abc')]))
 assert.equal(db.search({keyword:'abc'}).total,2)
 assert.equal(db.search({keyword:'测试',peer:'a',from:'2027-01-01',to:'2027-01-01'}).total,1)
 assert.equal(db.search({keyword:'%',peer:'a'}).total,0)
 assert.equal(db.search({from:'2026-12-31',to:'2026-12-31'}).total,2)
 assert.throws(()=>db.search({from:'2026-02-30'}))
})
test('500 message pages, pagination, export order, expiration and no expired backfill',async t=>{
 const {db,at}=await setup(t)
 const rows=normalize('a',Array.from({length:501},(_,i)=>msg(at-500+i,'第'+i+'条')))
 db.record('a','甲',rows)
 assert.deepEqual(db.volumes('a').map(v=>v.n),[500,1])
 assert.equal(db.search({page:1}).rows.length,30)
 assert.equal(db.search({exportAll:true}).rows[0].text,'第0条')
 const d=cutoff(at,30)
 assert.equal(day(d),'2026-12-02')
 const old=normalize('b',[msg(d-1,'旧消息'),msg(d,'保留')])
 db.record('b','乙',old)
 assert.throws(()=>db.configure({days:2,cap:500}))
 db.configure({days:30,cap:500})
 db.record('b','乙',old)
 assert.deepEqual(db.search({peer:'b'}).rows.map(x=>x.text),['保留'])
})
