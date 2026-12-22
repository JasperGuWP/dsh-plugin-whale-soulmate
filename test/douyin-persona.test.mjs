import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolveSoulmateHome,saveConfigAuto} from '../packages/soulmate-core/state.mjs'
import {createDouyinPersona} from '../packages/soulmate-douyin/persona.mjs'
import mail from '../packages/soulmate-douyin/mail.cjs'

test('Douyin reuses the live persona without copying private notes or external identities',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sm-douyin-persona-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=resolveSoulmateHome(dir)
 await saveConfigAuto(home,{persona:{name:'蓝星',preset:'rice-whale',callUser:'船长专称',selfRef:'小星',
   traits:{curiosity:35},traitDeltas:{curiosity:10},customBody:'偏爱旅行，口吻温柔。机密私事不公开。',
   evolvedTraits:['逐渐变得俏皮，绝密经历'],traitScheme:'mbti',mbti:{type:'INFP'}}})
 const calls=[]
 const memory={recall:async(...args)=>{
   calls.push(args)
   return {ok:true,facts:[
     {visibility:'syncable',actor:'companion',text:'喜欢旅行，原文甲'},
     {visibility:'private',actor:'companion',text:'喜欢宠物，原文乙'},
     {visibility:'syncable',actor:'user',text:'喜欢科技，原文丙'}]}
 }}
 let mood='开心'
 const p=createDouyinPersona({home,life:{snapshot:async()=>({mood})},memory,
   library:async()=>({options:{learn:true},items:[{tags:['动漫','陌生标签'],favorite:true}]})})
 const context=await p.context({history:{role:'friend',messages:[{role:'对方',text:'周末去哪玩'}]},subject:'旅行宠物科技'})
 for(const part of ['蓝星','小星','口吻参考','MBTI INFP','声纹卡','"curiosity":45','温柔','俏皮','开心','动漫','朋友','周末去哪玩','"伙伴相关兴趣":["旅行"]'])assert.ok(context.includes(part),part)
 assert.doesNotMatch(context,/船长专称|原文|机密私事|绝密经历|陌生标签/)
 assert.equal(calls[0][1].channel,'im')
 assert.equal(calls[0][1].includePrivate,false)
 assert.equal(calls[0][1].reinforce,false)
 assert.equal(calls[0][1].pulse,false)
 assert.ok(await p.watchFraction('旅行日记')>await p.watchFraction('一个故事'))
 mood='犯困'
 const owner=await p.context({history:{role:'owner'}})
 assert.match(owner,/船长专称/)
 assert.doesNotMatch(owner,/周末去哪玩/)
 assert.match(owner,/犯困/)
 assert.equal(await p.draftTone(),'soft')
 assert.match(mail.draft([],{tone:await p.draftTone(),chat:true}),/过得还顺利/)
 await saveConfigAuto(home,{persona:{name:'新名字'}})
 assert.match(await p.context(),/新名字/)
})
