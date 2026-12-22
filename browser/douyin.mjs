const React=require('react'),h=React.createElement,use=React.useState
const {api}=require('./util.mjs')
const {Chat}=require('./douyin-chat.mjs')
const {frames,transcript}=require('./douyin-media.mjs')
const key=m=>JSON.stringify([m.provider||'',m.model||''])
function Mail({prefs={},w,act,busy,active,auto,trip,surf}){
 const [value,set]=use(null)
 const selected=value||prefs,m=w.mail||{}
 const dirty=!!value,blocked=busy||trip||['browsing','resolving','sending'].includes(m.phase)
 const btn=(label,fn,off=false)=>h('button',{type:'button',onClick:fn,disabled:busy||off},label)
 const option=(label,k)=>h('label',null,label,h('input',{type:'checkbox',disabled:blocked,checked:selected[k]!==false,onChange:e=>set({...selected,[k]:e.target.checked})}))
 const send=()=>{if(window.confirm('确认发给 '+m.target.name+'？\\n'+m.target.url+'\\n\\n'+m.text))act('submit',{nonce:m.nonce,url:m.target.url,text:m.text})}
 return h('section',null,h('strong',null,'自主冲浪与私信'),
   h('label',null,'主私信人',h('input',{style:{width:'70%'},placeholder:'默认关注列表第一位',value:selected.to||'',disabled:blocked,maxLength:512,onChange:e=>set({...selected,to:e.target.value})})),
   h('small',null,'填写昵称、抖音号或主页链接，核对绑定后自动认作主人。留空取关注列表第一位，不自动认作主人。按本轮识别结果锁定收件人，发送前请核对。'),
   option('自动私信指定联系人（保存后开启，重启后恢复）','autoDM'),
   h('small',null,'开启后自动打开并核对聊天，按陪聊设置主动发送和回复，无需逐条确认。人格摘要、兴趣标签、当前联系人的近期对话和关系备注会交给所选模型处理，可能产生费用。留空不自动发送。'),
   option('允许分享冲浪作品','results'),
   option('主动发起聊天（附一句问候或提问）','chat'),
   h('footer',null,btn('保存私信设置',async()=>{if(await act('prefs',selected))set(null)},blocked||!dirty),
     prefs.to&&prefs.autoDM&&!active&&btn('重新连接自动私信',()=>act('autoConnect'),blocked||dirty||m.phase==='ready'||w.until>Date.now()),
     btn('识别主私信人',()=>act('primary'),active||blocked||dirty||m.phase==='ready'||w.until>Date.now()),
     btn('只冲浪并生成草稿',()=>act('round'),blocked||dirty||m.phase==='ready'),
     active&&auto&&prefs.results&&prefs.chat&&btn('自主冲浪 · 分享卡片并聊天',()=>act('surfShare'),blocked||dirty||trip),
     active&&auto&&prefs.results&&prefs.chat&&btn('发送最近作品链接和私信',()=>act('shareRecent'),blocked||dirty||trip),
     (trip||w.until>Date.now())&&btn('停止本轮',()=>act('stop'))),
   h('small',null,'自主冲浪按兴趣、好奇心与心情调整观看时间，每条最多 30 秒。前 3 条由 DSH 结合人格和标题判断，最多分享 1 张视频卡片和 1 句留言，占用两次额度。继续浏览到第 6 条后停止，私信保持监听。Esc 可提前结束。'),
   surf&&h('article',{role:'status'},h('strong',null,surf.message),h('div',null,'浏览 '+(surf.count||0)+' / 6 · 分享并留言 '+(surf.shared||0)+' 次')),
   m.phase==='browsing'&&h('article',null,'冲浪中 · 已识别 '+m.count+' 条'),
   m.phase==='resolving'&&h('article',null,'正在核对关注列表…'),
   m.target&&h('article',null,'收件人 · '+m.target.name+(m.target.number?' · '+m.target.number:''),h('br'),m.target.url),
   m.text&&m.count===0&&h('small',null,'本轮未识别到作品，仅生成问候。'),
   m.text&&h('article',{style:{whiteSpace:'pre-wrap'}},m.text),
   m.hint&&h('small',null,m.hint),
   h('footer',null,m.phase==='unresolved'&&!m.identify&&btn('重新识别关注列表',()=>act('resolve'),dirty),
     m.phase==='ready'&&btn('核对并发送',send,dirty),
     m.text&&btn('复制内容',()=>navigator.clipboard.writeText(m.text)),
     m.text&&btn('清除本轮草稿',()=>act('discard'),blocked)))
}
function Douyin(){
 const [data,set]=use(null),[models,list]=use([]),[input,type]=use(''),[query,search]=use('')
 const [title,name]=use(''),[image,preview]=use(''),[text,edit]=use(''),[file,choose]=use(null)
 const [busy,lock]=use(false),[status,note]=use(''),[filter,pick]=use('全部'),[count,more]=use(10)
 const [reply,answer]=use(''),alive=React.useRef(false),running=React.useRef(false),revision=React.useRef(0)
 async function load(){
   const n=++revision.current,r=await api('douyin')
   if(!alive.current||n!==revision.current)return
   if(r.ok)set(r);else note('抖音模块未就绪，请检查插件版本并重启 DSH')
 }
 React.useEffect(()=>{
   alive.current=true
   let timer
   async function tick(){await load();if(alive.current)timer=setTimeout(tick,5000)}
   void tick()
   api('life/media').then(r=>{if(alive.current&&r.ok)list(r.models||[])})
   return()=>{alive.current=false;clearTimeout(timer)}
 },[])
 const o=data?.options||{},w=data?.window||{}
 function reset(url='',label=''){
   type(url);name(label);preview('');choose(null);edit('');answer('')
 }
 async function work(fn){
   if(running.current)return
   running.current=true;lock(true);note('处理中…')
   try{const msg=await fn();if(alive.current){note(msg||'已完成');await load();return true}}
   catch(e){if(alive.current)note(e.message||'操作失败')}
   finally{running.current=false;if(alive.current)lock(false)}
 }
 function act(action,params={}){
   return work(async()=>{
     const r=await api('douyin',{...params,action,confirm:true})
     if(!r.ok)throw Error(r.error||'抖音操作失败')
     if(r.hint)return r.hint
     if(action==='interact')return '请在抖音作品页手动点赞、收藏或评论'
     if(action==='analyze'){answer(r.item.summary);return '已更新抖音记录'}
     if(action==='add'){type(r.item.url);return '已加入抖音记录，相同链接自动合并'}
     if(action==='current'){reset(r.item.url,r.item.title);return '已记录当前作品'}
     if(action==='capture'||action==='audio'){
       const s=r.sample
       if(s.url!==input||file)reset(s.url,s.title)
       if(s.image)preview(s.image)
       if(r.text)edit(r.text)
       return '请检查素材后再分析'
     }
     if(['search','feed','open'].includes(action))return '请在抖音窗口内操作'
     if(action==='remember')return '已保存为私密记忆'
     if(action==='clear')reset()
   })
 }
 const btn=(label,run,off=false,active=false)=>h('button',{type:'button',key:label,disabled:busy||off,onClick:run,'aria-pressed':active},label)
 const row=(...kids)=>h('footer',null,...kids)
 if(!data)return h('div',{className:'sm-life'},status||'正在打开抖音…',btn('刷新',load))
 const option=(label,k)=>h('label',null,label,h('input',{type:'checkbox',checked:o[k],disabled:busy,onChange:e=>act('options',{...o,[k]:e.target.checked})}))
 const go=url=>act('open',{text:url})
 const find=q=>act('search',{text:q})
 const share=data.items.find(x=>x.id===data.share)
 const items=data.items.filter(x=>filter==='全部'||(filter==='收藏'?x.favorite:x.summary))
 const ready=!!input.trim(),valid=!o.model||models.some(m=>key(m)===key(o))
 function analyze(){
   if(window.confirm('将当前标题、预览画面和文字发送到 '+(o.model?o.provider+' / '+o.model:'DSH 当前模型')+'。画面不自动脱敏，DSH 可能保留附件并产生费用。摘要和感受写入抖音记录，继续吗？'))
     act('analyze',{url:input,title,image,text,provider:o.provider,model:o.model})
 }
 function card(x){
   return h('article',{key:x.id},h('b',null,x.title),h('div',null,h('small',null,new Date(x.at).toLocaleString()+' · '+(x.tags.join(' / ')||'抖音'))),
     x.summary&&h('p',{style:{whiteSpace:'pre-wrap'}},x.summary),
     row(btn('去抖音互动',()=>act('interact',{text:x.url})),btn('选作陪看素材',()=>{reset(x.url,x.title);note('已选作品，请在上方添加画面或文字')}),btn(x.favorite?'取消本地收藏':'本地收藏',()=>act('favorite',{id:x.id})),
     btn(x.remembered?'已写入星海':'存入记忆星海',()=>{if(window.confirm('将标题和已有摘要作为私密事实写入共享记忆库？删除抖音记录不会删除该记忆。'))act('remember',{id:x.id})},x.remembered),
     btn('删除',()=>{if(window.confirm('删除这条抖音记录？'))act('delete',{id:x.id})})))
 }
 return h('div',{className:'sm-life'},
   h('header',{style:{background:'linear-gradient(118deg,#182445,#3453ae 65%,#5a72ed)'}},h('b',null,'抖音 · 一起看'),w.open?w.message||'窗口已连接':'独立登录 · 独立记录 · 不读取其他平台账号'),
   status&&h('article',{role:'status',style:{position:'sticky',top:0,zIndex:1,background:'Canvas',color:'CanvasText'}},status),
   h(Mail,{prefs:data.prefs,w,act,busy,active:data.chat?.active,auto:data.chat?.auto,trip:data.trip,surf:data.surf}),
   h(Chat,{key:data.chat?.peer?.url||'none',chat:data.chat,act,busy,open:w.open}),
   h('section',null,h('strong',null,'发现作品'),
     h('input',{value:query,maxLength:80,placeholder:'输入抖音关键词',disabled:busy,onChange:e=>search(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&query.trim())find(query)}}),
     row(btn('搜索视频',()=>find(query),!query.trim(),true),btn('推荐页',()=>act('feed')),btn('登录 / 私信',()=>act('messages')),w.open&&btn('关闭独立窗口',()=>act('close'))),
     h('small',null,'在独立窗口内使用抖音官方登录、私信、点赞、收藏和评论。只有单独开启陪聊自动发送后，私信才会自动提交。切换到新页面会离开当前作品。'),
     h('small',null,'定时浏览：打开正在播放的单条作品，在窗口顶部菜单选择 30、60 或 120 秒。仅在能识别作品时记标题和链接，不自动发图。按 Esc、切换窗口或满十分钟即停。'),
     w.until>Date.now()&&btn('停止定时浏览',()=>act('stop')),
     h('input',{disabled:busy,value:input,placeholder:'粘贴抖音分享文案、短链或作品链接',maxLength:2000,onChange:e=>reset(e.target.value)}),
     row(btn('打开作品',()=>go(input),!ready,true),btn('保存链接',()=>act('add',{text:input,title}),!ready),btn('记录窗口当前作品',()=>act('current'),!w.open)),
     h('input',{value:title,maxLength:120,disabled:busy,onChange:e=>name(e.target.value),placeholder:'作品标题或 #兴趣标签（可选）'})),
   h('section',null,h('strong',null,'陪看与感想'),
     h('label',null,'抖音专用模型',h('select',{value:key(o),disabled:busy,onChange:e=>{const [provider,model]=JSON.parse(e.target.value);act('options',{...o,provider,model})}},
       h('option',{value:key({})},'跟随 DSH 当前模型'),!valid&&h('option',{value:key(o)},'不可用 · '+o.model),
       ...models.map(m=>h('option',{key:key(m),value:key(m)},m.provider+' / '+m.model)))),
     h('small',null,'播放单条作品时，可读取视频画面或音轨。仅处理视频元素，不采集桌面、摄像头或麦克风。受限内容可改用有权使用的本地视频。'),
     row(btn('截取当前视频画面',()=>act('capture'),!w.open),btn('转写接下来 12 秒',()=>act('audio'),!w.open||!data.whisper)),
     h('label',null,'本地视频',h('input',{type:'file',accept:'video/*',disabled:busy,onChange:e=>{
       const f=e.target.files?.[0];e.target.value=''
       if(!f)return
       if(f.size>100*1024*1024)return note('请选择 100 MB 以内的视频')
       choose(f);preview('');edit('');answer('');note('已选本地视频，请核对对应的抖音链接')
     }})),
     file&&h('small',null,file.name),file&&row(btn('提取 6 帧',()=>work(async()=>{preview(await frames(file));return '画面已就绪'})),
       btn('本机转写（≤ 3 分钟）',()=>work(async()=>{edit(await transcript(file,()=>alive.current,note));return '请检查转写文字'}),!data.whisper)),
     !data.whisper&&h('small',null,'本地转写需要在「陪伴中心 → 语音与看图」下载含 Whisper 的轻量语音包。'),
     image&&h('img',{src:'data:image/jpeg;base64,'+image,alt:'待分析的抖音画面'}),image&&btn('移除画面',()=>preview('')),
     h('textarea',{rows:3,disabled:busy,placeholder:'核对转写文字，或粘贴作品字幕、简介',value:text,maxLength:3500,onChange:e=>edit(e.target.value)}),
     btn('确认素材，生成摘要与感想',analyze,!ready||!valid||!(image||text.trim()),true),
     !ready&&h('small',null,'请先填写对应的抖音链接，以便归档。'),
     reply&&h('article',{style:{whiteSpace:'pre-wrap'}},reply),reply&&btn('打开原作，手动互动',()=>act('interact',{text:input}))),
   h('section',null,h('strong',null,'专属兴趣'),
     option('根据抖音记录与本地收藏学习兴趣，关闭时清除标签','learn'),
     option('定时浏览时，向我推荐新作品（仅本机）','suggest'),
     option('根据感想联动桌宠动作','react'),
     row(...data.interests.map(([tag])=>btn('#'+tag,()=>{search(tag);find(tag)}))),
     share&&h('article',null,'想和你分享 · '+share.title,btn('一起看',()=>go(share.url)))),
   h('section',null,h('strong',null,'抖音记录 · '+data.items.length+' / 300'),
     h('small',null,'仅保存在本机。收藏、删除和清空都不会更改抖音账号或 B 站记录。'),
     row(...['全部','收藏','已分析'].map(f=>btn(f,()=>{pick(f);more(10)},false,f===filter)),
       btn('清空记录',()=>{if(window.confirm('清空抖音本地记录、兴趣和收藏？已写入星海的记忆仍会保留。'))act('clear')},!data.items.length)),
     ...items.slice(0,count).map(card),!items.length&&h('small',null,'这里暂时没有作品'),items.length>count&&btn('加载更多',()=>more(count+10))))
}
module.exports={Douyin}
