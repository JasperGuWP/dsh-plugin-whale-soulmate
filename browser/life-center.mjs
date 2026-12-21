const React=require('react')
const {api}=require('./util.mjs')
const {Voice}=require('./life-voice.mjs')
const h=React.createElement,use=React.useState
const btn=(label,fn,on=false)=>h('button',{key:label,type:'button',onClick:fn,'aria-pressed':on},label)
const grid=(...items)=>h('div',{className:'lc-grid'},...items)
const card=(title,...items)=>h('section',null,h('strong',null,title),...items)

const flags={tasks:'任务提醒与动作',smartQuiet:'输入时自动安静',quiet:'会议 / 专注模式',follow:'跟随鼠标视线',stickers:'心情与贴纸',roam:'散步与靠边休息',external:'接收外部工具状态'}
const names={idle:'待机',walk:'散步',sit:'坐下',sleep:'睡觉',think:'思考',eureka:'灵感',wave:'挥手',drag:'提起',happy:'开心',heart:'比心',pout:'嘟嘴',eat:'吃饭',game:'游戏',ski:'滑雪',run:'奔跑'}
function Actions({skin,data,save}){
 const [m,set]=use(null),[action,choose]=use('idle'),[broken,fail]=use(false)
 React.useEffect(()=>{let live=true;api('pet/manifest?skin='+encodeURIComponent(skin)).then(r=>{if(live)set(r)});return()=>{live=false}},[skin])
 if(!m?.states)return h('small',null,m?'未找到皮肤资源':'正在加载动作…')
 const keys=Object.keys(m.states),v=m.videoUrls?.[action],f=m.states[action]?.frames?.[0]
 const map={...data.jobs,head:['头顶','heart'],face:['脸颊','happy'],hand:['手部','wave'],body:['衣角','pout'],combo:['三连击','game']}
 return h(React.Fragment,null,card((m.name||skin)+' · '+keys.length+' 个动作',
   v&&!broken?h('video',{key:v,src:v,muted:true,autoPlay:true,loop:true,playsInline:true,onError:()=>fail(true)}):h('img',{src:m.frameUrls?.[f?.id||f],alt:names[action]||action}),
   h('footer',null,...keys.map(k=>btn(names[k]||k,()=>{choose(k);fail(false)},action===k)))),
   card('动作映射',grid(...Object.entries(map).map(([key,[title,def]])=>h('label',{key},title,h('select',{value:data.options.actions[key]||'',onChange:e=>save({actions:{[key]:e.target.value}})},
     h('option',{value:''},'默认 · '+(names[def]||def)),...keys.map(k=>h('option',{key:k,value:k},names[k]||k))))))))
}
function Album({data,save}){
 const [items,set]=use(null),[title,name]=use('生日'),[date,change]=use(''),[filter,select]=use('全部'),[limit,more]=use(12)
 const kinds={milestone_spark:'里程碑',memento_relic:'纪念品',fact_neuron:'重要记忆',session_star:'对话',transcript_star:'对话'}
 React.useEffect(()=>{let live=true;api('neural-graph').then(g=>{if(live)set((g.nodes||[]).filter(n=>kinds[n.kind]&&!n.shielded&&!n.locked&&n.zone!=='private_vault'&&(n.kind!=='fact_neuron'||n.importance>=4)).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)))});return()=>{live=false}},[])
 const dates=data.options.dates
 const rows=items?.filter(n=>filter==='全部'||filter===kinds[n.kind])||[]
 return h(React.Fragment,null,card('我们的纪念日',
   grid(h('article',null,'初遇 · '+data.met),h('article',null,'第 100 天 · '+data.hundred),h('article',null,'每年 '+data.met.slice(5)+' 周年纪念')),
   h('small',null,'初遇默认取本机数据目录创建日。添加同名「初遇」可校正。生日和纪念日每年提醒。'),
   ...dates.map((d,i)=>h('label',{key:i},d.title+' · '+d.date,btn('移除',()=>save({dates:dates.filter(x=>x!==d)})))),
   grid(h('input',{value:title,maxLength:32,placeholder:'名称',onChange:e=>name(e.target.value)}),h('input',{type:'date',value:date,onChange:e=>change(e.target.value)}),btn('添加纪念日',()=>{if(date&&title.trim())save({dates:[...dates.filter(d=>d.title!==title.trim()),{title:title.trim(),date}]})}))),
   card('时光相册',h('footer',null,...['全部',...new Set(Object.values(kinds))].map(k=>btn(k,()=>{select(k);more(12)},filter===k))),
   !items?'正在整理…':!rows.length?'还没有这类回忆':grid(...rows.slice(0,limit).map(n=>h('article',{key:n.id},h('small',null,(n.dateEstimated?'约 ':'')+(n.createdAt||'').slice(0,10)+' · '+kinds[n.kind]),h('div',null,n.label),h('small',null,n.summary)))),
   rows.length>limit&&btn('更多回忆',()=>more(limit+12))))
}
const {Games}=require('./arcade.mjs')
function LifeCenter({skin}){
 const [data,set]=use(null),[tab,pick]=use('概览'),[error,report]=use('')
 async function reload(){const r=await api('life');if(r.ok)set(r);else report(r.error||'加载失败')}
 React.useEffect(()=>{reload();const id=setInterval(reload,5000);return()=>clearInterval(id)},[])
 async function save(patch){const r=await api('life',{action:'save',patch});report(r.ok?'':r.error);await reload()}
 if(!data)return h('div',null,error||'正在打开陪伴中心…')
 const d=data,o=d.options
 const overview=()=>h(React.Fragment,null,
 card('任务动态 · '+d.tasks.length+' 项进行中',...d.tasks.concat(d.recent.slice(0,5)).map(r=>h('button',{type:'button',key:r.seq,onClick:()=>{if(r.source==='DSH')require('./notify.mjs').openToastTarget({sessionId:r.id})}},r.source+' · '+r.id.slice(-6)+' · '+r.label+' · '+new Date(r.at).toLocaleTimeString())),!d.tasks.length&&!d.recent.length&&h('small',null,'暂无任务。审批和后台完成提醒可直接回到对应会话。')),
 card('每日任务 · 首次完成各得 10 星光',grid(...d.daily.map(t=>h('article',{key:t.key},(t.done?'✓ ':'○ ')+t.title)))),
 card('桌宠偏好',grid(...Object.entries(flags).map(([k,label])=>h('label',{key:k},label,h('input',{type:'checkbox',checked:o[k],onChange:e=>save({[k]:e.target.checked})})))),
 h('small',null,'专注时暂停主动问候，保留审批提醒。输入检测只发送活动时间。'),
 o.external&&h('details',null,h('summary',null,'外部工具接入说明'),h('p',null,'在工具的任务开始、审批或结束钩子中调用以下命令。来源可换为 Claude 或 Cursor，状态可换为 '+Object.keys(d.jobs).filter(k=>k!=='other').join(' / ')+'。每个来源保留最后一个状态。'),h('code',null,'node "$HOME/.dsh/profiles/desktop/node_modules/dsh-plugin-whale-soulmate/runtime/companion-hook.mjs" Codex done'))),
 card('成就 · '+d.badges.filter(b=>b.count>=b.goal).length+' / '+d.badges.length,grid(...d.badges.map(b=>h('article',{key:b.title},(b.count>=b.goal?'🏅 ':'✧ ')+b.title,h('div',null,h('small',null,b.count+' / '+b.goal)),h('progress',{value:Math.min(b.goal,b.count),max:b.goal}))))))
 return h('div',{className:'sm-life'},
 h('header',null,h('b',null,'✦  '+d.xp+' 星光  ·  '+(d.quiet?'安静陪伴':d.mood||'陪你工作')),d.anniversaries.map(a=>a.title).join(' · ')||'今天已完成 '+d.daily.filter(t=>t.done).length+' / 3 项日常'),
 h('nav',null,...['概览','动作','小游戏','相册','语音与看图'].map(k=>btn(k,()=>pick(k),tab===k))),error&&h('small',{role:'alert'},error),
 tab==='概览'?overview():tab==='动作'?h(Actions,{skin,data,save}):tab==='小游戏'?h(Games,{reload,skin,records:d.records}):tab==='相册'?h(Album,{data,save}):h(Voice,{media:o.media,reload,skin}))
}
module.exports={LifeCenter}