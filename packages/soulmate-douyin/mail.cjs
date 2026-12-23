const {link}=require('./links.cjs')
const clean=(s,n)=>String(s||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n)
function settings(value={}){
 return {to:clean(value.to,512),autoDM:value.autoDM!==false,pinned:value.pinned||'',identity:value.identity?.url&&value.identity.url===value.pinned?value.identity:null,results:value.results!==false,chat:value.chat!==false}
}
function profileUrl(value){
 const s=clean(value,512)
 const id=s.match(/^https:\/\/www\.douyin\.com\/user\/([\w-]{3,200})\/?(?:[?#].*)?$/)?.[1]||
   s.match(/^sec_uid[:：]\s*([\w-]{3,200})$/i)?.[1]||(/^MS4wLjAB[\w-]{10,190}$/.test(s)?s:'')
 return id&&id!=='self'?'https://www.douyin.com/user/'+id:''
}
function recipient(rows,to){
 to=clean(to,512)
 const seen=new Map()
 for(const r of rows){
   const url=profileUrl(r?.url)
   if(!url||!clean(r?.name,64))continue
   if(!seen.has(url))seen.set(url,{name:clean(r.name,64),number:clean(r.number,64),url})
 }
 const all=[...seen.values()]
 if(!to)return rows[0]?.name&&all[0]?.url===rows[0]?.url?all[0]:undefined
 const direct=profileUrl(to)
 if(direct)return seen.get(direct)
 if(/^https?:|^sec_uid[:：]/i.test(to))return
 const byId=all.find(r=>r.url.split('/').pop()===to)
 if(byId)return byId
 const numbers=all.filter(r=>r.number&&r.number===to.replace(/^@/,''))
 const names=all.filter(r=>r.name===to)
 const matches=new Set([...numbers,...names])
 if(matches.size===1)return numbers[0]||names[0]
}
const voices={
 short:['刷到这个，给你看看。','你觉得呢？','今天还好吗？'],
 playful:['就看一眼，看看咱俩眼光是不是一样。','有没有哪条戳中你？','今天有没有什么值得吐槽的小事？'],
 curious:['刷到这些，我有点好奇你的看法。','你最想点开哪一条？','最近有什么让你好奇的新鲜事？'],
 soft:['慢慢看，不着急回。','有喜欢的再跟我说呀。','今天过得还顺利吗？'],
 warm:['看到这些就想和你分享。','要不要一起聊聊你最喜欢的那条？','想听听你今天的小故事。']
}
function draft(rows,options){
 const voice=Object.hasOwn(voices,options.tone)?voices[options.tone]:null
 const lines=[],seen=new Set()
 if(options.results){
   for(const r of rows){
     const ref=link(r.url)
     if(!ref||seen.has(ref.id))continue
     seen.add(ref.id)
     const name=clean(r.title,42).replace(/https?:\/\/\S+|@[^ ]+|\d{7,}/gi,'').trim()
     lines.push((name?'《'+name+'》 ':'')+ref.url)
     if(lines.length===3)break
   }
   if(lines.length)lines.unshift(voice?.[0]||'刚刚刷到这几条，想分享给你：')
 }
 if(options.chat){
   const hour=new Date().getHours()
   lines.push(voice?voice[lines.length?1:2]:lines.length?'你平时也会刷到这类视频吗？最近有没有特别喜欢的？':(hour<11?'早上好':hour<18?'下午好':'晚上好')+'呀，最近有什么让你开心的小事吗？')
 }
 return lines.join('\n')
}
module.exports={settings,recipient,draft,profileUrl}
