const React=require('react'),h=React.createElement
function Chat({chat:c,act,busy,open}){
 const [draft,edit]=React.useState(null),[note,change]=React.useState(null)
 if(!c)return null
 const p=c.peer,o=draft||c.options,locked=busy||c.busy
 const btn=(label,click,off=false,primary=false)=>h('button',{type:'button',disabled:off,'aria-pressed':primary,onClick:click},label)
 const clock=ms=>new Date(ms).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
 const set=(k,v)=>edit({...o,[k]:v})
 const flag=(label,k)=>h('label',null,label,h('input',{type:'checkbox',checked:o[k],disabled:locked,onChange:e=>set(k,e.target.checked)}))
 const field=(label,k,type)=>h('label',null,label,h('input',{type,disabled:locked,value:o[k],min:type==='number'?1:undefined,max:type==='number'?50:undefined,onChange:e=>set(k,type==='number'?Number(e.target.value):e.target.value)}))
 const send=(action,args={})=>act(action,{url:p?.url,...args})
 function start(auto){
   const mode=auto?'自动发送，不再逐条确认':'逐条确认，点发送才会提交'
   if(window.confirm([mode,'收件人：'+p.name,p.url,'每日最多 '+o.limit+' 条，免打扰 '+o.start+'–'+o.end+'（北京）','新消息和该联系人的最近对话、关系备注会发给所选 DSH 模型，可能产生费用。请确认对方愿意接收 AI 消息。'].join('\n')))send('chatStart',{auto})
 }
 return h('section',null,h('strong',null,'私信陪聊'),
   h('small',null,'自动私信从顶部「消息」列表进入指定聊天，核对昵称和头像后开启。手动模式可自行打开单人私信并识别。只回复开启后收到的新文字。人格、心情与兴趣会影响选片和措辞，记忆星海仅提供伙伴兴趣标签。'),
   h('footer',null,btn('打开消息列表',()=>act('messages'),locked||c.active),btn('打开主私信人主页',()=>act('chatOpen'),locked||c.active),btn('识别当前聊天',async()=>{if(await act('chatBind'))change(null)},locked||c.active||!open)),
   p&&h('article',null,h('b',null,p.name+' · '+(c.turns>=30?'常聊':c.turns>=5?'熟悉':'初识')+' · '+c.turns+' 次回复'),h('br'),p.url,
     h('div',null,'关系备注 · '+(c.relation||'未设置'))),
   p&&h('label',null,'联系人身份',h('select',{disabled:c.primary||locked||!!c.pending,value:c.role||'contact',onChange:e=>send('chatRole',{role:e.target.value})},
     h('option',{value:'contact'},'普通联系人'),h('option',{value:'friend'},'朋友'),h('option',{value:'owner'},'主人'))),
   p&&h('small',null,c.primary?'主私信人自动使用主人身份和专属称呼。更换主私信人后，身份随绑定更新。':'身份只影响语气与称呼，按个人主页单独保存。'),
   p&&!c.active&&h('footer',null,h('input',{placeholder:'例如：喜欢旅行的老朋友',maxLength:80,disabled:locked,value:note??c.relation,onChange:e=>change(e.target.value)}),
     btn('保存关系',async()=>{if(await send('chatRelation',{relation:note}))change(null)},locked||note===null)),
   h('article',{role:'status',style:{display:'grid',gap:6,padding:12,borderRadius:12,background:'rgba(81,114,255,.07)'}},
     h('div',{style:{display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:6}},
       h('strong',null,c.hold||(c.active?(c.auto?'自动发送中':'逐条确认中'):'陪聊未开启')),
       h('span',null,'今日已用 '+c.used+' / '+c.options.limit+' 次')),
     h('progress',{max:c.options.limit,value:c.used,'aria-label':'今日发送额度',style:{width:'100%',height:6,accentColor:'#5172ff'}}),
     c.active&&h('small',null,[c.hold?'暂停回复':!c.options.reply?'自动回复关闭':c.listening?'实时监听':'定时核对',c.checkedAt&&'最近核对 '+clock(c.checkedAt),
       c.surf?.enabled?(c.surf.surfHold||'下轮冲浪 '+clock(c.surf.nextSurf)):!c.hold&&c.next>0&&(c.options.proactive||c.options.share)&&'下次主动检查 '+clock(c.next),
       c.options.start!==c.options.end&&'免打扰 '+c.options.start+'–'+c.options.end].filter(Boolean).join(' · ')+'（北京）'),
     c.notice&&c.notice!==c.hold&&h('div',null,c.notice)),
   c.active?btn('停止陪聊',()=>send('chatStop'),false,true):p&&h('footer',null,
     btn('开启逐条确认',()=>start(false),locked||!!draft||!open,true),
     btn('开启自动发送',()=>start(true),locked||!!draft||!open)),
   c.active&&!c.hold&&h('footer',null,btn('现在打招呼',()=>send('chatHello'),locked||!!c.pending),btn('分享一条作品',()=>send('chatShare'),locked||!!c.pending)),
   c.pending&&h('article',null,h('b',null,c.pending.kind+' → '+p.name),h('p',{style:{whiteSpace:'pre-wrap'}},c.pending.text),
     h('footer',null,btn('确认发送',()=>send('chatApprove',{id:c.pending.id}),locked||!!c.hold,true),btn('跳过',()=>send('chatSkip'),locked))),
   h('details',null,h('summary',null,'频率、免打扰与上限'),
     flag('定时循环冲浪 · 向主私信人分享视频卡片并留言','surf'),
     h('small',null,'需开启自动发送和作品分享。每轮最多分享一张卡片和一句留言，占两次额度。聊天回复不会推迟下轮冲浪。'),
     flag('定时主动聊天','proactive'),flag('优先分享近 24 小时新看的抖音作品','share'),flag('收到新文字后生成回复','reply'),
     h('label',null,'主动间隔',h('select',{value:o.minutes,disabled:locked,onChange:e=>set('minutes',Number(e.target.value))},
       ...[15,30,60,120,240,480].map(n=>h('option',{value:n,key:n},n+' 分钟')))),
     field('免打扰开始','start','time'),field('免打扰结束','end','time'),field('每天最多 1–50 条','limit','number'),
     h('small',null,'按北京时间统计。起止相同关闭免打扰。发送尝试也占用额度，避免网络异常重复发送。保存后立即生效，无需停止陪聊。'),
     btn('保存陪聊设置',async()=>{if(await act('chatSettings',{options:o}))edit(null)},locked||!draft)),
   p&&open&&btn('核对最近一次发送',()=>send('chatReceipt'),locked),
   p&&h('details',null,h('summary',null,'独立记忆 · 最近 10 条'),
     h('small',null,'每位联系人本机保留最近 40 条，最近 10 条用于生成回复。不写入共享记忆星海。'),
     ...c.history.map((x,i)=>h('article',{key:i},x.role+' · '+new Date(x.at).toLocaleString(),h('div',null,x.text))),
     btn('清除该联系人记忆',()=>{if(window.confirm('清除 '+p.name+' 的本机对话和关系备注？不删除抖音原消息。'))send('chatForget')},locked||c.active)),
   h('small',null,'请保持同一私信会话打开。切换页面或关窗会暂停。停止陪聊会同时关闭自动私信。发送状态以抖音为准。'))
}
module.exports={Chat}
