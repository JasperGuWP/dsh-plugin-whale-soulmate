import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveSoulmateHome} from '../packages/soulmate-core/state.mjs'
import {createLife} from '../packages/soulmate-core/runtime/life-runtime.mjs'
import {createArcade} from '../packages/soulmate-core/runtime/arcade.mjs'
import {loadSoulmateState,applyInteraction} from '../packages/soulmate-core/persona.mjs'
async function setup(t){
 const dir=await mkdtemp(join(tmpdir(),'sm-arcade-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=resolveSoulmateHome(dir)
 const life=createLife(home,()=>{})
 const memory={getState:()=>loadSoulmateState(home),interact:a=>applyInteraction(home,a)}
 return {home,life,memory,...createArcade({home,life,memory})}
}
test('all nine modes have distinct targets and playable quizzes',async t=>{
 const {start}=await setup(t)
 for(const game of ['flip','catch','mind']){
   let last=0
   for(const level of [0,1,2]){
     const {goal,quiz,seconds}=await start({game,level})
     assert.ok(goal>last&&seconds>0);last=goal
     if(game!=='mind')continue
     assert.equal(quiz.length,goal+2)
     for(const q of quiz){
       assert.equal(new Set(q.choices).size,level+2)
       assert.ok(q.choices.includes(q.answer))
     }
   }
 }
 await assert.rejects(start({game:'unknown',level:0}))
 await assert.rejects(start({game:'flip',level:-1}))
})
test('settling the same round twice credits once and keeps high scores across restarts',async t=>{
 const {home,start,finish,memory,life}=await setup(t)
 const before=await memory.getState()
 const {id}=await start({game:'flip',level:0})
 const result=await Promise.all([1,2].map(()=>finish({id,hits:[true,true,false,true,true]})))
 assert.deepEqual(result[0],result[1])
 assert.equal(result[0].score,440)
 assert.equal(result[0].bonus,10)
 assert.equal((await memory.getState()).affinity,before.affinity+2)
 const second=await start({game:'flip',level:0})
 const lost=await finish({id:second.id,hits:[false,true]})
 assert.equal(lost.xp,0);assert.equal(lost.record,false)
 assert.equal((await life.snapshot()).xp,15)
 const fresh=await createLife(home,()=>{}).snapshot()
 assert.equal(fresh.records.flip0,440)
 assert.equal(fresh.daily.find(d=>d.key==='game').done,true)
})
test('invalid scores and missing rounds do not award anything',async t=>{
 const {life,start,finish}=await setup(t)
 for(const hits of [[1000],Array(6).fill(true),Array(251).fill(false)]){
   const {id}=await start({game:'flip',level:0})
   await assert.rejects(finish({id,hits}))
 }
 assert.throws(()=>finish({id:'unknown',hits:[]}))
 assert.equal((await life.snapshot()).xp,0)
})