const React=require('react'),h=React.createElement,use=React.useState
const {api}=require('./util.mjs')
const {Chat}=require('./douyin-chat.mjs')
const {frames,transcript}=require('./douyin-media.mjs')
const key=m=>JSON.stringify([m.provider||'',m.model||''])
const {History}=require('./douyin-history.mjs')
const {Centers,Summary,icon}=require('./douyin-controls.mjs')
function Mail({identity,companion,prefs={},w,act,busy,active,auto,trip,surf,chat,watchLimit,visionAssist,hasModel,modelField,page,show,share,count}){
 const [value,set]=use(null),[seconds,setSeconds]=use(null)
 const validSeconds=Number.isInteger(Number(seconds))&&Number(seconds)>=10&&Number(seconds)<=1800
 const selected=value||prefs,m=w.mail||{}
 const dirty=!!value,blocked=busy||trip||['browsing','resolving','sending'].includes(m.phase)
 const btn=(label,fn,off=false,primary=false)=>h('button',{type:'button',className:primary?'dy-primary':undefined,onClick:fn,disabled:busy||off},label)
 const option=(label,k)=>h('label',null,label,h('input',{type:'checkbox',disabled:blocked,checked:selected[k]!==false,onChange:e=>set({...selected,[k]:e.target.checked})}))
 const send=()=>{if(window.confirm('确认发给 '+m.target.name+'？\\n'+m.target.url+'\\n\\n'+m.text))act('submit',{nonce:m.nonce,url:m.target.url,text:m.text})}
 const sharing=active&&auto&&prefs.results&&prefs.chat
 const running=trip||w.until>Date.now()||m.phase==='browsing'
 const canStart=prefs.to&&prefs.autoDM&&prefs.results&&prefs.chat&&(!active||auto)
 const autoSurf=chat?.options?.surf===true
 const toggleSurf=h('label',{title:'连接主私信人后按设置的间隔冲浪。取消后不再启动下一轮。'},'自动冲浪',
   h('input',{type:'checkbox',disabled:busy||!chat||chat.busy,checked:autoSurf,onChange:e=>act('chatSurf',{enabled:e.target.checked})}))
 const [minutes,interval]=use(null)
 const frequency=chat?.options?.surfMinutes??chat?.options?.minutes
 const validInterval=Number.isInteger(Number(minutes))&&Number(minutes)>=1&&Number(minutes)<=1440
 const saveTime=async()=>{if(validInterval&&await act('chatInterval',{minutes:Number(minutes)}))interval(null)}
 const [changing,change]=use(false)
 const bound=prefs.identity
 const describe=p=>p.number?'抖音号 '+(p.number.length>4?p.number.slice(0,2)+'***'+p.number.slice(-2):'****'):'ID …'+p.url.slice(-7)
 const avatar=p=>p.photo?.startsWith('data:image/jpeg;base64,')?h('img',{className:'dy-avatar',alt:'',src:p.photo}):h('span',{className:'dy-avatar'},Array.from(p.name)[0])
 const save=async()=>{
   if(await act('prefs',{to:selected.to,autoDM:selected.autoDM,results:selected.results,chat:selected.chat})){set(null);change(false)}
 }
 const reset=()=>{change(false);set(null)}
 const unbind=async()=>{if(window.confirm('解除主私信人绑定并关闭自动私信？历史记录将保留。')&&await act('unbindPrimary'))reset()}
 const choose=p=>{if(window.confirm('绑定为主人？\n'+p.name+'\n'+p.url+(prefs.autoDM?'\n核验后将开启自动私信。':'')))act('choosePrimary',{url:p.url})}
 const unavailable=blocked||running||m.phase==='ready'
 const card=(p,...buttons)=>h('div',{className:'dy-person',key:p.url},
   avatar(p),h('div',null,h('b',null,p.name),h('small',null,describe(p))),
   h('footer',null,...buttons))
 const [tab,select]=use('联系人')
 const settings=page==='settings'
 const next=chat?.surf
 const gear=h('button',{type:'button',className:'dy-gear','aria-label':'抖音设置','aria-expanded':settings,onClick:()=>show(settings?'':'settings')},icon(settings?'close':'settings',17),settings?'收起':'设置')
 const schedule=!running&&next?.enabled&&!chat.hold&&h('small',{className:'dy-next',title:'北京时间'},next.surfHold||(next.nextSurf?'下轮 '+new Date(next.nextSurf).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false}):''))
 return h(React.Fragment,null,
 h('section',{className:'dy-mail'},
   h('div',{className:'dy-line'},h('strong',null,'自主冲浪与私信'),h('div',{className:'dy-line'},toggleSurf,option('自动私信','autoDM'))),
   bound&&!changing?h('div',{className:'dy-person dy-profile'},
     avatar(bound),h('div',null,h('div',{className:'dy-name'},h('b',null,bound.name),h('span',null,'主人')),h(Summary,{chat})),gear):
   h(React.Fragment,null,
   h('div',{className:'dy-contact'},
     h('label',null,'主私信人',h('input',{placeholder:'昵称、抖音号、sec_uid 或主页链接',value:selected.to||'',disabled:unavailable,maxLength:512,onChange:e=>set({...selected,to:e.target.value})})),
     btn('识别',dirty?save:()=>act('primary'),unavailable||!!(changing&&!selected.to?.trim()),true),
     changing&&btn('取消',reset,blocked)),
   h('div',{className:'dy-line'},h(Summary,{chat}),gear)),
   dirty&&!changing&&(!selected.to||bound)&&btn('保存私信设置',save,unavailable,true),
   !bound&&!dirty&&m.identify&&m.phase==='unresolved'&&m.candidates?.length>0&&h('details',{open:true},
     h('summary',null,'选择联系人 · '+m.candidates.length),
     ...m.candidates.map(p=>card(p,h('a',{href:p.url,rel:'noreferrer',target:'_blank'},'查看主页'),btn('选择',()=>choose(p),unavailable)))),
   (!active||dirty)&&selected.autoDM!==false&&h('small',null,!selected.to?.trim()?'留空不自动发送，手动识别取首位关注。':dirty?'保存后自动发送，无需逐条确认，重启后恢复。近期对话等会交给模型，可能产生费用。':bound&&!active?'已绑定。点「开始冲浪」会连接私信并按设置自动发送。':'自动发送无需逐条确认，重启后恢复。'),
   h('div',{className:'dy-line dy-run'},
     running?btn('停止冲浪',()=>act('stop'),false,true):btn('开始冲浪',()=>act('surfShare'),blocked||dirty||!canStart||m.phase==='ready',true),
     chat&&h('div',{className:'dy-line'},
       h('label',null,companion.adaptive?'基准':'每',h('input',{type:'number','aria-label':'冲浪间隔（分钟）',min:1,max:1440,step:1,style:{width:78,padding:'4px 8px'},
         value:minutes??frequency,disabled:busy||chat.busy,onChange:e=>interval(e.target.value),
         onKeyDown:e=>{if(e.key==='Enter'&&minutes!==null)saveTime();if(e.key==='Escape')interval(null)}}),'分钟一轮'),
       minutes!==null&&btn('保存间隔',saveTime,!validInterval||chat.busy,true),
       minutes!==null&&!validInterval&&h('small',{role:'alert'},'请输入 1–1440 的整数')),schedule),
   !running&&!dirty&&!canStart&&h('small',null,'请指定主私信人并开启自动私信、分享和主动聊天'),
   autoSurf&&chat&&!chat.options.share&&h('small',null,'请在设置的「私信」中开启作品分享'+'。'),
   surf&&(trip||!/本轮已完成|本轮已停止/.test(surf.message))&&h('small',{role:'status'},surf.message,trip&&(' · 已看 '+(surf.count||0)+'/6 · 已分享 '+(surf.shared||0)+' 次')),
   m.phase==='browsing'&&h('article',null,'冲浪中 · 已识别 '+m.count+' 条'),
   m.phase==='resolving'&&h('article',null,'正在核对联系人和主页…'),
   m.target&&(!bound||m.phase!=='identified')&&h('article',null,'收件人 · '+m.target.name+(m.target.number?' · '+m.target.number:''),h('br'),m.target.url),
   m.text&&m.count===0&&h('small',null,'本轮未识别到作品，仅生成问候。'),
   m.text&&h('article',{style:{whiteSpace:'pre-wrap'}},m.text),
   m.hint&&m.phase!=='idle'&&!(m.phase==='identified'&&bound)&&h('small',null,m.hint),
   (m.text||m.phase==='ready'||(m.phase==='unresolved'&&!m.identify))&&h('footer',null,m.phase==='unresolved'&&!m.identify&&btn('重新识别关注列表',()=>act('resolve'),dirty),
     m.phase==='ready'&&btn('核对并发送',send,dirty),
     m.text&&btn('复制内容',()=>navigator.clipboard.writeText(m.text)),
     m.text&&btn('清除本轮草稿',()=>act('discard'),blocked)),
   chat?.peer&&chat.peer.url!==bound?.url&&h('small',null,'当前陪聊 · '+chat.peer.name)),
 h(Centers,{page,show,share,count}),
 settings&&h('nav',{className:'dy-tabs','aria-label':'抖音设置分类'},
   ...['联系人','冲浪','私信','模型与视觉','历史管理'].map(x=>h('button',{key:x,type:'button','aria-pressed':tab===x,onClick:()=>select(x)},x))),
 settings&&tab==='联系人'&&bound&&!changing&&h('section',null,card(bound,
     btn('更换',()=>{change(true);set({...selected,to:''})},unavailable),
     btn('解除绑定',unbind,unavailable))),
 settings&&tab==='联系人'&&h('footer',null,
       !active&&prefs.to&&prefs.autoDM&&btn('重新连接自动私信',()=>act('autoConnect'),blocked||dirty||m.phase==='ready'||running),
       !active&&bound&&btn('重新核验',()=>act('primary'),blocked||dirty||m.phase==='ready'||running)),
 page==='inbox'&&h('footer',null,
       btn('只生成草稿',()=>act('round'),blocked||dirty||running||m.phase==='ready'),
       sharing&&btn('发送最近作品链接',()=>act('shareRecent'),blocked||dirty||running)),
 h('section',{hidden:!settings||tab!=='冲浪'},
     identity&&h('small',null,'跟随主会话 · '+identity.name+' · '+identity.mood+' · 精力 '+identity.energy),
     h('div',{className:'dy-options'},option('允许分享冲浪作品','results'),option('主动发起聊天','chat')),
     h('small',null,'已核验的主私信人使用主人称呼。留空时仅手动匹配首位关注。自动私信会将人格、兴趣、近期对话和关系备注交给模型，可能产生费用。'),
     h('div',{className:'dy-options'},...[['adaptive','按精力、心情和好奇心调整下轮间隔（−25% 至 +50%）'],['reserve','自动额度剩余 10% 时暂停片段分析、续看判断和后台梦境整理，优先陪聊']].map(([key,label])=>h('label',{key},label,h('input',{type:'checkbox',checked:!!companion[key],disabled:blocked,onChange:e=>act('companionOptions',{key,value:e.target.checked})})))),
     h('label',null,'单条观看上限（秒）',h('input',{type:'number',min:10,max:1800,step:1,value:seconds??watchLimit,disabled:blocked,onChange:e=>setSeconds(e.target.value)})),
     seconds!==null&&btn('保存观看上限',async()=>{if(await act('watchLimit',{seconds:Number(seconds)}))setSeconds(null)},blocked||!validSeconds),
     seconds!==null&&!validSeconds&&h('small',{role:'alert'},'请输入 10–1800 之间的整数'),
     h('small',null,'每轮 6 条。按兴趣划走、看完或重播一次，重播计入上限。长视频结合可用素材判断是否续看，可能产生费用。每轮最多分享一张卡片并留言。')),
 h('section',{hidden:!settings||tab!=='模型与视觉'},modelField,
     h('label',null,'推荐视频理解',h('select',{value:companion.videoMode||'',disabled:blocked,onChange:e=>{
       const value=e.target.value
       if(!value||window.confirm((value==='full'?'将推荐视频每段三帧画面、字幕和本地语音转写（每条最多三段）':'将推荐视频字幕')+'交给当前模型，可能产生费用。仅取推荐视频，无法获取时按现有素材判断。'))act('companionOptions',{key:'videoMode',value,provider:companion.provider,model:companion.model})
     }},h('option',{value:''},'仅标题'),h('option',{value:'subtitle'},'标题与字幕'),h('option',{value:'full',disabled:!hasModel},'画面、字幕与本地转写'))),
     h('small',null,'只采集推荐页播放器，不截取私信窗口。更换模型需重新授权。'),
     h('div',{className:'dy-line'},
       btn('识别当前页面',()=>act('inspectPage'),!w.open),
       h('label',null,'图标视觉辅助',h('input',{type:'checkbox',disabled:blocked||(!hasModel&&!visionAssist),checked:!!visionAssist,onChange:e=>{
         const enabled=e.target.checked
         if(!enabled||window.confirm('找不到消息或分享入口时，允许将候选图标局部截图交给抖音专用模型？裁剪区域可能包含背景，模型可能留存图片并产生费用。'))act('visionAssist',{enabled})
       }}))),
     h('small',null,hasModel?'页面结构识别默认开启。视觉辅助仅用于定位消息和分享入口，更换模型后需重新授权。':'选择支持图片的抖音专用模型后，可开启图标视觉辅助。')),
   h(Chat,{key:chat?.peer?.url||'none',chat,act,busy,open:w.open,page,tab}),
 page==='inbox'&&h(History,{act,key:'history'}),
 settings&&tab==='历史管理'&&h(History,{act,policyOnly:true,key:'policy'}))
}
const beijingDay=at=>new Date(at+28800000).toISOString().slice(0,10)
function Douyin(){
 const [page,show]=use(''),[keyword,filterText]=use(''),[period,setPeriod]=use('')
 const expand=()=>show('video')
 const [data,set]=use(null),[models,list]=use([]),[input,type]=use(''),[query,search]=use('')
 const [title,name]=use(''),[image,preview]=use(''),[text,edit]=use(''),[file,choose]=use(null)
 const [busy,lock]=use(false),[status,note]=use(''),[filter,pick]=use('全部'),[count,more]=use(10)
 const [reply,answer]=use(''),alive=React.useRef(false),running=React.useRef(false),revision=React.useRef(0)
 React.useEffect(()=>{
   if(!status||busy||/失败|无法|未能|错误|不可用|不足|请检查|暂停/.test(status))return
   const timer=setTimeout(()=>note(''),4500)
   return ()=>clearTimeout(timer)
 },[busy,status])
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
 const dates=data.items.map(x=>beijingDay(x.at))
 const dateSelect=(label,start,end)=>{
   const prefix=period.slice(0,start?start-1:0)
   const values=[...new Set(dates.filter(d=>d.startsWith(prefix)).map(d=>d.slice(0,end)))].sort().reverse()
   const value=period.length>=end?period.slice(0,end):''
   if(value&&!values.includes(value))values.unshift(value)
   return h('select',{'aria-label':'浏览'+label,value,disabled:start>0&&prefix.length<start-1,onChange:e=>{setPeriod(e.target.value||prefix);more(10)}},
     h('option',{value:''},'全部'+label),...values.map(v=>h('option',{key:v,value:v},v.slice(start)+label)))
 }
 const items=data.items.filter((x,i)=>dates[i].startsWith(period)&&(filter==='全部'||(filter==='收藏'?x.favorite:x.summary))&&[x.title,x.summary,...x.tags].join(' ').toLowerCase().includes(keyword.trim().toLowerCase()))
 const ready=!!input.trim(),valid=!o.model||models.some(m=>key(m)===key(o))
 function analyze(){
   if(window.confirm('将当前标题、预览画面和文字发送到 '+(o.model?o.provider+' / '+o.model:'DSH 当前模型')+'。画面不自动脱敏，DSH 可能保留附件并产生费用。摘要和感受写入抖音记录，继续吗？'))
     act('analyze',{url:input,title,image,text,provider:o.provider,model:o.model})
 }
 function card(x){
   return h('article',{key:x.id},h('b',null,x.title),h('div',null,h('small',null,new Date(x.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' · '+(x.tags.join(' / ')||'抖音'))),
     x.summary&&h('p',{style:{whiteSpace:'pre-wrap'}},x.summary),
     row(btn('去抖音互动',()=>act('interact',{text:x.url})),btn('选作陪看素材',()=>{reset(x.url,x.title);expand();note('已选作品，请在上方添加画面或文字')}),btn(x.favorite?'取消本地收藏':'本地收藏',()=>act('favorite',{id:x.id})),
     btn(x.remembered?'已写入星海':'存入记忆星海',()=>{if(window.confirm('将标题和已有摘要作为私密事实写入共享记忆库？删除抖音记录不会删除该记忆。'))act('remember',{id:x.id})},x.remembered),
     btn('删除',()=>{if(window.confirm('删除这条抖音记录？'))act('delete',{id:x.id})})))
 }
 const modelField=h('label',null,'抖音专用模型',h('select',{value:key(o),disabled:busy,onChange:e=>{const [provider,model]=JSON.parse(e.target.value);act('options',{...o,provider,model})}},
       h('option',{value:key({})},'跟随 DSH 当前模型'),!valid&&h('option',{value:key(o)},'不可用 · '+o.model),
       ...models.map(m=>h('option',{key:key(m),value:key(m)},m.provider+' / '+m.model))))
 return h('div',{className:'sm-life sm-dy'},
   h('header',{className:'dy-line'},h('span',null,h('b',null,'抖音 · 一起看'),h('small',null,w.open?(w.message==='私信'?'私信窗口已打开':w.message||'窗口已连接'):'窗口未打开')),
     row(btn('推荐页',()=>act('feed')),btn('登录 / 私信',()=>act('messages')),w.open&&btn('关闭窗口',()=>act('close')))),
   status&&h('article',{role:'status',style:{position:'sticky',top:0,zIndex:1,background:'Canvas',color:'CanvasText'}},status),
   h(Mail,{identity:data.companion,companion:o,page,show,modelField,share:share?.id,count:data.items.length,prefs:data.prefs,w,act,busy,chat:data.chat,watchLimit:o.watchLimit,visionAssist:o.visionAssist,hasModel:!!o.model,active:data.chat?.active,auto:data.chat?.auto,trip:data.trip,surf:data.surf}),
 h('section',{hidden:page!=='video'},h('strong',null,'发现作品'),
     h('input',{value:query,maxLength:80,placeholder:'输入抖音关键词',disabled:busy,onChange:e=>search(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&query.trim())find(query)}}),
     row(btn('搜索视频',()=>find(query),!query.trim(),true)),
     h('small',null,'定时浏览：打开正在播放的单条作品，在窗口顶部菜单选择 30、60 或 120 秒。仅在能识别作品时记标题和链接，不自动发图。按 Esc、切换窗口或满十分钟即停。'),
     w.until>Date.now()&&btn('停止定时浏览',()=>act('stop')),
     h('input',{disabled:busy,value:input,placeholder:'粘贴抖音分享文案、短链或作品链接',maxLength:2000,onChange:e=>reset(e.target.value)}),
     row(btn('打开作品',()=>go(input),!ready,true),btn('保存链接',()=>act('add',{text:input,title}),!ready),btn('记录窗口当前作品',()=>act('current'),!w.open)),
     h('input',{value:title,maxLength:120,disabled:busy,onChange:e=>name(e.target.value),placeholder:'作品标题或 #兴趣标签（可选）'}),
     h('strong',null,'陪看与感想'),h('small',null,'当前模型 · '+(o.model||'跟随 DSH')+'，可在设置中更换'),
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
 page==='interest'&&h('section',null,h('strong',null,'兴趣中心'),
     option('根据抖音记录与本地收藏学习兴趣，关闭时清除标签','learn'),
     option('定时浏览时，向我推荐新作品（仅本机）','suggest'),
     option('根据感想联动桌宠动作','react'),
     h('small',null,'标签来自标题、摘要和话题。每条作品计 1 分，收藏计 4 分，显示前 10 个。'),
     row(...data.interests.map(([tag])=>btn('#'+tag,()=>{search(tag);expand();find(tag)}))),
     share&&h('article',null,'想和你分享 · '+share.title,btn('一起看',()=>go(share.url)))),
 page==='records'&&h('section',null,h('strong',null,'浏览记录'),h('input',{type:'search',placeholder:'搜索标题、标签或摘要',value:keyword,onChange:e=>{filterText(e.target.value);more(10)}}),
     row(dateSelect('年',0,4),dateSelect('月',5,7),dateSelect('日',8,10),h('small',null,items.length+' 条 · 北京时间'),
       period&&btn('重置日期',()=>{setPeriod('');more(10)})),
     h('small',null,'本机保留最近 300 条不同作品，按最近记录时间筛选。删除和清空不影响抖音或 B 站。'),
     row(...['全部','收藏','已分析'].map(f=>btn(f,()=>{pick(f);more(10)},false,f===filter)),
       btn('清空记录',()=>{if(window.confirm('清空所有日期的抖音本地记录、兴趣和收藏？已写入星海的记忆仍会保留。'))act('clear')},!data.items.length)),
     ...items.slice(0,count).map(card),!items.length&&h('small',null,'这里暂时没有作品'),items.length>count&&btn('加载更多',()=>more(count+10))))
}
module.exports={Douyin}
