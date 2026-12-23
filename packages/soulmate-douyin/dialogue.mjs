import {rapport} from '../soulmate-core/companionship.mjs'
const asked=text=>/[?？]|[吗么呢][。！!…~～]*$/u.test(String(text||'').replace(/https?:\/\/\S+/g,'').trim())
const normalized=text=>String(text||'').normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase()

// Count the sender's words, without treating a card and its caption as two overtures.
export function rhythm(messages,now){
 const recent=messages.filter(m=>m.at<=now&&now-m.at<86400000)
 const last=recent.findLast(m=>m.role==='已提交')
 const unanswered=recent.slice(recent.findLastIndex(m=>m.role==='对方')+1).filter(m=>m.role==='已提交')
 const hour=new Date(now+28800000).getUTCHours()
 const phase=hour<6?'凌晨':hour<11?'上午':hour<14?'中午':hour<18?'下午':'晚上'
 const incoming=recent.filter(m=>m.role==='对方').at(-1)
 const pause=!!incoming&&now-incoming.at<4*3600000&&rapport([incoming.text]).pause
 return {phase,asked:asked(last?.text),pause,quiet:pause||unanswered.length>=2||unanswered.some(m=>m.kind==='问候'||asked(m.text))}
}

export function direction(kind,messages,now){
 const pace=rhythm(messages,now)
 const style='现在是北京时间的'+pace.phase+'。用平时发私信的口气，随心情和精力决定长短，几字也行。不要播报时间、心理参数或动作，不堆语气词、称呼和表情。'
 const end=pace.asked||pace.quiet?'上次已主动开口，这次不追问，不催回。':'有真想知道的事才问，最多一个问题。'
 if(kind==='回复')return style+'接对方最后一句的情绪和意思。对方在开玩笑就接梗，有心事先听，问了事直接答，表示要忙或晚安就轻轻收尾。只有话题相关时才接上次的分享，不强拐回视频。'+end
 if(kind==='问候')return style+'从最近真实聊过的小事里挑一个现在仍惦记的细节，或说一个符合你兴趣的小念头。不要查岗、群发式寒暄、编造线下经历或重复上次的话。没有自然的话头只输出 SKIP。'+end
 return style+'只挑一个让你有反应的细节，用第一人称说出当下的感受，可以省略“我”。有片段就优先抓动作、语气或反差，别照念标题、交代剧情、解释笑点或总结意义。像顺手发给熟人的一句话，通常十几字，最多60字。'+end
}

// Keep the model's words intact. Drop a redundant follow-up only when a complete reaction remains.
export function spontaneousLine(text,messages,now,title=''){
 let line=text.trim()
 if(!line||/^SKIP[。.!！]*$/i.test(line))return ''
 const pace=rhythm(messages,now)
 if(asked(line)&&(pace.asked||pace.quiet||/[?？].+[?？]/u.test(line))){
   const reaction=line.match(/[^？?。！!…]+[。！!…]+/gu)?.filter(s=>!asked(s)).join('').trim()
   if(!reaction||normalized(reaction).length<4)return ''
   line=reaction
 }
 const key=normalized(line)
 if(!key||title&&normalized(title).includes(key))return ''
 if(messages.slice(-10).some(m=>m.role==='已提交'&&normalized(m.text)===key))return ''
 return line
}
