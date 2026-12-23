const React=require('react'),h=React.createElement,use=React.useState
const {api}=require('./util.mjs')
function dateLabel(d,data){
 const tag=d===data.today?'今天':d===data.yesterday?'昨天':''
 return [tag,d,'星期'+'日一二三四五六'[new Date(d+'T00:00:00Z').getUTCDay()]].filter(Boolean).join(' · ')
}
function format(rows,kind){
 if(kind==='json')return JSON.stringify({timezone:'Asia/Shanghai',messages:rows},null,2)
 let text='# 抖音私信（北京时间）\n',prior
 for(const r of rows){
   const d=r.time.slice(0,10)
   if(d!==prior)text+='\n## '+d+'\n'
   prior=d
   text+='\n    '+r.time.slice(11)+'  '+r.name.replace(/[\r\n]/g,' ')+' · '+r.role+'\n    '+r.text.replace(/\r?\n/g,'\n    ')+'\n'
 }
 return text
}
function History({act,policyOnly=false}){
 const [filter,set]=use({peer:'',keyword:'',from:'',to:''}),[result,show]=use(null)
 const [pending,lock]=use(false),[error,note]=use(''),[draft,change]=use(null)
 async function query(page=0,params=filter){
   lock(true);note('')
   try{
     const r=await api('douyin/history',{...params,page})
     if(r.ok)show({...r,page,params})
     else note(r.error)
   }finally{lock(false)}
 }
 React.useEffect(()=>{void query()},[])
 async function download(kind){
   note('');lock(true)
   try{
     const rows=[]
     for(let page=0;rows.length<result.total;page++){
       const r=await api('douyin/history',{...result.params,exportAll:true,page})
       if(!r.ok||r.total!==result.total||!r.rows.length)throw Error('记录已变化，请重新查询后导出')
       rows.push(...r.rows)
     }
     const a=document.createElement('a')
     a.href=URL.createObjectURL(new Blob([format(rows,kind)],{type:kind==='json'?'application/json':'text/markdown;charset=utf-8'}))
     a.download='抖音私信-'+result.today+'.'+kind
     a.click()
     setTimeout(()=>URL.revokeObjectURL(a.href),3000)
   }catch(e){note(e.message)}finally{lock(false)}
 }
 const field=(k,props)=>h('input',{...props,value:filter[k],disabled:pending,onChange:e=>set({...filter,[k]:e.target.value})})
 const button=(label,fn,off=false)=>h('button',{type:'button',disabled:pending||off,onClick:fn},label)
 const o=draft||result?.policy
 async function save(){
   if(o.days&&o.days!==result.policy.days&&!window.confirm('只保留最近 '+o.days+' 天？更早的插件私信记录和近期对话缓存会被永久清理。DSH 会话和抖音原消息不受影响。'))return
   lock(true)
   try{
     if(await act('historyPolicy',{...o,purgeConfirmed:true})){change(null);await query()}
     else note('设置未保存，请稍后重试')
   }finally{lock(false)}
 }
 if(policyOnly)return h('section',{className:'dy-history'},error&&h('small',{role:'alert'},error),o&&h(React.Fragment,null,
       h('div',{className:'dy-line'},
         h('label',null,'每卷上限',h('input',{type:'number',min:1,max:5000,step:1,value:o.cap||'',style:{width:86},onChange:e=>change({...o,cap:Number(e.target.value)})})),
         h('label',null,'本地保留',h('select',{value:o.days,onChange:e=>change({...o,days:Number(e.target.value)})},
           ...[0,30,90,180,365].map(n=>h('option',{key:n,value:n},n===0?'永久':n===365?'一年（365 天）':n+' 天')))),
         button('保存设置',save,!draft||!Number.isInteger(o.cap)||o.cap<1||o.cap>5000)),
       h('small',null,'每月自动分卷，满卷后下一条另开一卷。调整上限不拆旧卷。保留期限只清理插件历史和对话缓存，DSH 副本单独归档，抖音原消息不变。')))
 return h('section',{className:'dy-history'},
   h('div',{className:'dy-line'},
     h('select',{'aria-label':'筛选联系人',value:filter.peer,disabled:pending,onChange:e=>set({...filter,peer:e.target.value})},
       h('option',{value:''},'全部联系人'),...(result?.people||[]).map(p=>h('option',{key:p.peer,value:p.peer},p.name))),
     field('keyword',{placeholder:'搜索私信或视频标题',maxLength:200,onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)query()}}),
     field('from',{type:'date','aria-label':'开始日期'}),'至',field('to',{type:'date','aria-label':'结束日期'}),
     button('查询',()=>query())),
   error&&h('small',{role:'alert'},error),
   result&&h(React.Fragment,null,
     h('div',{className:'dy-line'},h('small',null,'共 '+result.total+' 条 · 北京时间'),
       h('div',{className:'dy-line'},button('导出 Markdown',()=>download('md'),!result.total),button('导出 JSON',()=>download('json'),!result.total))),
     h('div',{className:'dy-log'},...result.rows.map((r,i)=>{
       const date=r.time.slice(0,10)
       return h(React.Fragment,{key:i},(!i||date!==result.rows[i-1].time.slice(0,10))&&h('div',{className:'dy-day'},dateLabel(date,result)),
         h('article',null,h('small',null,r.time.slice(11)+' · '+r.name+' · '+r.role+' · 第 '+r.part+' 卷'),h('div',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},r.text)))
     })),
     result.total>30&&h('div',{className:'dy-line'},button('上一页',()=>query(result.page-1,result.params),!result.page),1+result.page+' / '+Math.ceil(result.total/30),button('下一页',()=>query(result.page+1,result.params),(result.page+1)*30>=result.total))))
}
module.exports={History,format,dateLabel}
