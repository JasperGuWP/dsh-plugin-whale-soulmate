const React=require('react')
const h=React.createElement
const { api }=require('./util.mjs')
const btn=(label,onClick,disabled=false)=>h('button',{type:'button',className:'sm-bill-pill',onClick,disabled},label)
const field=(value,set,placeholder,type='text')=>h('input',{className:'sm-bill-select',type,value,placeholder,'aria-label':placeholder,onChange:e=>set(e.target.value)})
function CompanionCenter(){
  const [data,set]=React.useState(null),[q,query]=React.useState(''),[date,setDate]=React.useState('')
  const [privateToo,toggle]=React.useState(false),[filter,select]=React.useState('全部')
  const [edit,change]=React.useState(null),[note,say]=React.useState(''),[busy,wait]=React.useState(false)
  const [password,secret]=React.useState(''),[name,pick]=React.useState(''),[confirm,ask]=React.useState('')
  const [revision,refresh]=React.useState(0)
  React.useEffect(()=>{
    let active=true
    api('companion?date='+encodeURIComponent(date)+'&private='+Number(privateToo)).then(v=>{
      if(active){if(v.ok)set(v);else say(v.error)}
    })
    return ()=>{active=false}
  },[date,privateToo,revision])
  async function run(path,body){
    if(busy)return
    wait(true)
    const v=await api(path,body)
    wait(false);ask('');secret('')
    if(!v.ok){say(v.error||'操作失败');return}
    say(body.action==='restore'?'已恢复，请重启 DSH 加载数据':v.saved?'已加密保存 '+v.saved:'已更新')
    if(body.action==='restore')window.dispatchEvent(new Event('soulmate:billing-saved'))
    change(null);refresh(x=>x+1)
  }
  if(!data)return h('p',null,note||'正在读取本地数据…')
  const {facts,report:r,backup}=data
  const visible=facts.filter(f=>(privateToo||!f.private)&&f.text.toLowerCase().includes(q.toLowerCase())&&
    (filter==='全部'||(filter==='置顶'&&f.pinned)||(filter==='待核对'&&(f.stale||f.conflict))))
  const vault=name.endsWith('.smvault')
  return h('div',{className:'sm-panel-card'},
    h('div',{className:'sm-price-actions'},h('b',null,'每日陪伴报告 · 北京时间'),field(date||r.date,setDate,'日期','date'),btn('刷新',()=>refresh(x=>x+1))),
    h('p',null,'互动 '+r.count+' 次 · 亲密度 '+(r.affinity??'无快照')+(r.delta==null?'':' · 记录期间变化 '+(r.delta>0?'+':'')+r.delta)),
    ...r.events.map((s,i)=>h('p',{key:i},s)),
    h('p',{role:'status'},note),
    h('details',{className:'sm-price-editor'},h('summary',null,'数据备份与恢复'),
      h('p',null,'加密备份人设、记忆（含私密）、关系、设置、头像和账本。登录凭据和可重新下载的皮肤包除外。迁移时把 .smvault 文件复制到新设备同一备份目录，刷新后恢复。'),
      h('code',{style:{overflowWrap:'anywhere'}},backup.dir),
      h('p',null,'自动账本备份保留最近 '+backup.keep+' 份。完整备份请自行妥善保管，口令无法找回。'),
      h('div',{className:'sm-price-actions'},field(password,secret,'至少 10 位口令','password'),
        btn('创建加密备份',()=>run('companion/backup',{action:'create',password}),busy||password.length<10)),
      h('select',{className:'sm-bill-select',value:name,onChange:e=>{pick(e.target.value);ask('')}},
        h('option',{value:''},'选择要恢复的备份'),...backup.names.map(n=>h('option',{key:n,value:n},(n.endsWith('jsonl')?'账本':'完整')+' · '+new Date(Number(n.match(/\d+/)[0])).toLocaleString()))),
      name&&(confirm===name?h('div',null,'将覆盖当前'+(vault?'人设、记忆、配置与账本':'账本')+'，已启用恢复前备份。请暂停对话后确认。',
        btn('确认覆盖',()=>run('companion/backup',{action:'restore',name,confirm,password}),busy),btn('取消',()=>ask(''))):btn('恢复',()=>ask(name),busy||(vault&&password.length<10)))),
    h('h3',null,'事实记忆 · '+visible.length),
    h('div',{className:'sm-price-actions'},field(q,query,'搜索记忆'),...['全部','置顶','待核对'].map(s=>btn((s===filter?'✓ ':'')+s,()=>select(s))),
      btn(privateToo?'隐藏私密':'显示私密',()=>{change(null);toggle(!privateToo)})),
    h('p',{className:'sm-panel-muted'},'超过记忆半衰期会提示复核。置顶优先展示和召回，编辑不会改变隐私范围。'),
    ...visible.map(f=>{
      const pair=visible.find(x=>x.id===f.conflict)
      const save=patch=>run('companion/fact',{id:f.id,updatedAt:f.updatedAt,...patch})
      return h('div',{key:f.id,className:'sm-price-editor'},
        h('select',{'aria-label':'记忆归属',disabled:busy,value:f.actor||'unknown',onChange:e=>save({actor:e.target.value})},...Object.entries({unknown:'待确认',user:'用户',companion:'伙伴',third:'第三方'}).map(([k,t])=>h('option',{key:k,value:k},t))),
        h('small',null,[f.private?'私密':'可同步',f.pinned?'置顶':'',f.stale?'建议复核':'',f.conflict?'可能冲突':''].filter(Boolean).join(' · ')),
        edit?.id===f.id?h('div',null,h('textarea',{style:{width:'100%'},value:edit.text,onChange:e=>change({...edit,text:e.target.value})}),
          btn('保存',()=>save({text:edit.text}),busy),btn('取消',()=>change(null))):h('p',null,f.text),
        pair&&h('p',null,'对照 · '+pair.text),
        h('div',{className:'sm-price-actions'},btn(f.pinned?'取消置顶':'置顶',()=>save({pinned:!f.pinned}),busy),btn('编辑',()=>change(f)),
          pair&&f.parked&&btn(confirm==='keep'+f.id?'确认舍弃对照':'保留此条',()=>confirm==='keep'+f.id?run('conflicts',{keepId:f.id,dropId:pair.id}):ask('keep'+f.id),busy),
          btn(confirm===f.id?'确认删除':'删除',()=>confirm===f.id?run('memory-node',{action:'forget',id:f.id}):ask(f.id),busy)))
    }))
}
module.exports={CompanionCenter}