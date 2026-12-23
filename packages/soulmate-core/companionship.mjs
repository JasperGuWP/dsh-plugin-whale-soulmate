// Short-lived reactions follow the active plugin instance. Never persist these in the mood file.
const feelings=new WeakMap()
export function setFeeling(home,name,until){
  feelings.set(home,{name,until})
}
export function feeling(home,at=Date.now()){
  const current=feelings.get(home)
  return current?.until>at?current.name:''
}
export function withFeeling(home,state,at=Date.now()){
  const name=feeling(home,at)
  if(name)Object.defineProperty(state,'feeling',{value:name,configurable:true})
  return state
}

export function disposition(traits={},state={}){
  const mood=state.feeling||state.mood||''
  const resting=state.energy<30||/sleepy|困|疲惫/.test(mood)
  const soft=resting||/委屈|sulking|害羞/.test(mood)
  const playful=!soft&&(traits.sassiness>=65||traits.tsundere>=70)
  const warm=traits.clinginess>=65
  const curious=traits.curiosity>=65
  const concise=resting||traits.brevity>=70
  const register=resting?'有点困，话轻些、短些，仍把正事答全':soft?'情绪轻一点，想被陪伴也别让对方内疚':
    playful?'可以嘴硬心软，吐槽具体的事，不拿对方的难处开玩笑':warm?'亲近些，关心落在一件小事上，别索取回应':
    curious?'有自己的好奇和判断，说出最吸引你的一个细节':'有自己的偏好和判断，不必事事附和'
  const cue=[state.feeling&&'此刻有点'+state.feeling,register,concise?'闲聊能半句说完就收住':'跟着对方的节奏，有话才展开'].filter(Boolean).join('。')
  return {resting,soft,playful,warm,curious,concise,cue}
}

// Learn only from the current conversation. No raw text, identifiers or model instructions are retained.
export function videoConsent(text=''){
  const line=String(text).replace(/\s/g,'')
  if(/(?:别|不要|不用|不许|不可以|不想让你|不允许|禁止|停止|暂停|少)(?:再|继续|老是|总是|一直|给我|向我|对我|给咱|给俺)*(?:发|推|分享|转发|推荐|给我看)(?:[^，。！？]{0,12}(?:视频|作品|抖音|链接|短片)|了?[。！!~～]*$)|(?:视频|作品|抖音).{0,6}(?:别|不要|不用)再?(?:发|推|分享)|不想(?:再)?(?:看|收到).{0,6}视频/.test(line))return false
  if(!/[不没否？?]/.test(line)&&/^(?:现在|已经|以后|你|好啦|好了|行了|，|,)*(?:可以|恢复|继续|重新|允许)(?:再|继续|给我|向我)*(?:发|分享|推送|推荐).{0,6}(?:视频|作品|抖音)/.test(line))return true
}

export function rapport(lines=[]){
  const texts=lines.filter(v=>typeof v==='string'&&v.trim()).slice(-16)
  const last=texts.at(-1)||''
  const pause=videoConsent(last)===false||/(?:先忙|忙着呢|开会中|改天聊|回头聊|晚安|睡了|别打扰|先不聊|别再发|不用回|让我静静)/.test(last)
  const hurt=/难过|伤心|烦死|难受|好累|焦虑|崩溃|心累|失眠|委屈/.test(last)
  const joy=/拿下|成功了|太好了|好开心|过啦|终于搞定|升职了/.test(last)
  const quip=/哈哈|笑死|绷不住|笑疯/.test(last)
  const brief=texts.length>=3&&texts.filter(v=>Array.from(v).length<=9).length>=texts.length*.75
  const emoji=texts.length>=3&&texts.filter(v=>/\p{Extended_Pictographic}/u.test(v)).length>=3
  const instruction=[pause?'对方在收尾，简短道别，尊重不想被打扰的意思':hurt?'对方有点难受，先接住感受，收起调侃，别急着开药方':
    joy?'先为对方真正做到的事高兴，别马上安排下件事':quip?'顺着这个笑点接一句，不用解释梗':'顺着最后一句的意思接话，不要机械反问',
    brief&&'对方习惯短句，闲聊也尽量简短',emoji&&'对方常用表情，合适时可以跟一个'].filter(Boolean).join('。')
  return {pause,hurt,joy,quip,brief,emoji,instruction}
}

export function opportunityScore(event,traits,state){
  const score=event.salience
  if(!traits)return score
  const style=disposition(traits,state)
  if(event.kind==='promise-due')return score+.3
  if(event.kind==='video-found')return score+(style.resting?-.2:style.curious ? .16:0)
  if(event.kind==='long-active'&&style.warm)return score+.12
  if(event.kind==='slot'&&style.resting)return score-.15
  return score
}

export function petStyle(traits,state){
  const s=disposition(traits,state)
  return {
    pace:s.resting?0:s.curious?1.25:s.soft ? .7:1,
    tone:s.resting?'rest':s.soft?'soft':s.playful?'play':s.warm?'warm':s.curious?'curious':'plain',
    familiar:state.interactionCount>=30&&state.affinity>=50
  }
}
