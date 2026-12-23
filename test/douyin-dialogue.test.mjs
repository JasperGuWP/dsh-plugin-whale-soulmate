import {test} from 'node:test'
import assert from 'node:assert/strict'
import {direction,rhythm,spontaneousLine} from '../packages/soulmate-douyin/dialogue.mjs'
const at=Date.parse('2026-12-23T14:00:00+08:00')
const prior=[{role:'已提交',at,text:'周末想去哪儿？'}]
test('leave space after a question or a greeting, resume after an answer',()=>{
 assert.equal(rhythm(prior,at).quiet,true)
 assert.equal(rhythm([...prior,{role:'对方',text:'海边',at}],at).quiet,false)
 assert.equal(rhythm([{role:'已提交',kind:'问候',text:'午安',at}],at).quiet,true)
 assert.equal(rhythm(prior,at+86400000).quiet,false)
 assert.match(direction('回复',prior,at),/不追问/)
 assert.match(direction('分享',[],at),/下午/)
})
test('a concrete reaction survives redundant questions, filler and duplicate titles do not',()=>{
 assert.equal(spontaneousLine('敌人在外头？我先替队友心疼一秒。你呢？',prior,at),'我先替队友心疼一秒。')
 assert.equal(spontaneousLine('你猜呢？',prior,at),'')
 assert.equal(spontaneousLine('这脚我躲了三次。',[],at),'这脚我躲了三次。')
 assert.equal(spontaneousLine('海边日落！',[],at,'海边日落'),'')
 assert.equal(spontaneousLine('周末想去哪儿！',prior,at),'')
 assert.equal(spontaneousLine('SKIP。',[],at),'')
})
