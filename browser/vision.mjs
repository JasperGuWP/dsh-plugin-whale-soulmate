const React=require('react'),h=React.createElement,use=React.useState
const {api}=require('./util.mjs')
const modes={manual:'手动看图',auto:'自动看屏',test:'模型测试'}
const results={failed:'调用失败',blocked:'额度拦截',verified:'测试通过',mismatch:'识别不符',success:'已分析'}
const key=m=>JSON.stringify([m.provider||'',m.model||''])
function challenge(){
 const canvas=document.createElement('canvas')
 canvas.width=400;canvas.height=144
 const ctx=canvas.getContext('2d')
 const expected=String(10000+crypto.getRandomValues(new Uint32Array(1))[0]%90000)
 ctx.fillStyle='#fff';ctx.fillRect(0,0,400,144)
 ctx.fillStyle='#101828';ctx.font='bold 96px Arial';ctx.textAlign='center'
 ctx.fillText(expected,200,106)
 return {expected,image:canvas.toDataURL('image/jpeg',.93).split(',')[1]}
}
function Vision({o,info,load,save,disabled,btn,select,testing,setTesting}){
 const [choice,pick]=use(''),[message,note]=use(''),[data,update]=use(null)
 const all=[...info?.models||[],...info?.candidates||[]]
 const target=all.find(m=>key(m)===(choice||key(o)))
 const list=(info?.models||[]).map(m=>[key(m),(m.status==='verified'?'已实测 · ':'支持图片 · ')+m.provider+' / '+m.model])
 if(o.model&&!list.some(([id])=>id===key(o)))list.push([key(o),'需重新测试 · '+o.model])
 React.useEffect(()=>{
   let gone=false,timer
   async function refresh(){
     const r=await api('life/vision')
     if(!gone){update(r);timer=setTimeout(refresh,2500)}
   }
   void refresh()
   return ()=>{gone=true;clearTimeout(timer)}
 },[])
 async function test(){
   if(!target||testing||!window.confirm('将向 '+target.provider+' / '+target.model+' 发送一张随机数字图，可能产生费用。不会发送桌面或已选图片。继续吗？'))return
   setTesting(true);note('正在验证图片识别能力…')
   try{
     const r=await api('life/vision/test',{...challenge(),confirm:true,provider:target.provider,model:target.model})
     note(target.model+' · '+(r.message||r.error||'测试失败'))
     await load()
     update(await api('life/vision'))
   }catch{note('测试图生成失败，请重试')}finally{setTesting(false)}
 }
 const w=data?.watch
 const state=!data?'正在读取状态':!data.ok?'状态暂不可用':data.busy?modes[data.busy]+'中…':w?'看屏中 · 已分析 '+w.count+' 次'+(w.next?' · 下次检查 '+new Date(w.next).toLocaleTimeString():''):'未共享屏幕'
 return h(React.Fragment,null,
   select('视觉模型',key(o),[[key({}),'跟随 DSH · 仅手动'],...list],v=>{const [provider,model]=JSON.parse(v);pick('');note('');save({provider,model})}),
   h('small',null,'DSH 可能在本机保留图片附件。未标明图片能力的模型需先测试。通过后可在上方选择，测试不会切换当前模型。'),
   select('测试对象',target?key(target):'',[['','选择要测试的模型'],...all.map(m=>[key(m),({unknown:'待测试',declared:'支持图片',verified:'已实测',mismatch:'需复测'})[m.status]+' · '+m.provider+' / '+m.model])],v=>{pick(v);note('')}),
   h('footer',null,btn(testing?'正在测试…':'测试视觉模型',test,disabled||!target||!!data?.busy,true),btn('刷新模型',load,disabled)),
   message&&h('article',{role:'status'},message),
   h('strong',{style:{fontSize:13,color:'var(--lc)'}},state),
   data?.storageError&&h('small',null,'历史保存失败，请检查磁盘权限。'),
   h('div',{className:'lc-grid'},...Object.entries(modes).map(([k,title])=>{
     const x=data?.totals?.[k]||{}
     return h('article',{key:k},title+' · '+(x.calls||0)+' 次',h('div',null,x.amount==null?'—':'≈ ¥'+Number(x.amount.toFixed(8))),h('small',null,(x.tokens||0).toLocaleString()+' tokens'+(x.unknown?' · '+x.unknown+' 次未计价':'')))
   })),
   h('details',null,h('summary',{style:{cursor:'pointer'}},'看屏历史 · '+(data?.history?.length||0)+' / 30'),
     h('small',null,'仅保存调用信息和动作。清空历史不影响累计参考费用与验证结果。'),
     ...(data?.history||[]).map(x=>h('article',{key:x.at,style:{margin:'6px 0'}},modes[x.mode]+' · '+results[x.status]+(x.label?' · '+x.label:''),h('br'),h('small',null,new Date(x.at).toLocaleString()+' · '+(x.provider||'DSH')+' / '+(x.model||'当前模型')+' · '+(x.ms/1000).toFixed(1)+' 秒'))),
     !!data?.history?.length&&btn('清空历史',async()=>{if(window.confirm('清空本机看屏历史？')){const r=await api('life/vision/clear',{confirm:true});if(!r.ok)note('清空失败');update(await api('life/vision'))}},disabled)))
}
module.exports={Vision}
