const React=require('react'),h=React.createElement
const styles=[
 ['k13','清冷御姐'],['k7','温柔姐姐'],['k36','元气少女'],['k54','软萌萝莉'],['k3','甜美女友'],['k25','知性秘书'],
 ['k60','磁性男主'],['k63','成熟型男'],['k98','阳光少年'],['k82','温柔学长'],['k102','高冷帅哥'],['k71','沉稳大叔']
]
const names=new Map(styles)
const label=k=>names.get(k)||((Number(k.slice(1))<58?'女声 ':'男声 ')+k.slice(1))
function choices(o){
 const list=new Set([...(o.favorites||[]),...names.keys(),...Array.from({length:100},(_,i)=>'k'+(i+3))])
 return [...list].map(k=>[k,((o.favorites||[]).includes(k)?'★ ':'')+'Kokoro · '+label(k)])
}
function effective(options,skin){
 const binding=options?.bindings?.[skin]
 return binding&&options.tier!=='studio'?{...options,...binding}:options
}
function Kokoro({o,skin,save,disabled,play,select}){
 const fav=o.favorites||[],bindings={...o.bindings},bound=!!bindings[skin]
 const current=o.voice==='auto'?'k7':o.voice
 const button=(t,fn,on=false)=>h('button',{type:'button',disabled,onClick:fn,'aria-pressed':on},t)
 const favorite=k=>save({favorites:fav.includes(k)?fav.filter(v=>v!==k):[k,...fav]})
 function bind(){
   if(bound)delete bindings[skin]
   else bindings[skin]={voice:current,mix:o.mix,second:o.second,pitch:o.pitch}
   save({bindings})
 }
 return h('div',{style:{display:'grid',gap:10}},
   h('small',null,'Kokoro · 24 kHz　风格名称供试听参考，点击名称选用。'),
   h('div',{className:'lc-grid'},...styles.map(([k,name])=>h('article',{key:k,style:{padding:6,border:current===k?'1px solid #668bff':'1px solid transparent'}},
    h('footer',null,button(name,()=>save({voice:k,mix:0,pitch:0}),current===k),
      button('试听',()=>play({...o,voice:k,mix:0,pitch:0})),
      button(fav.includes(k)?'★':'☆',()=>favorite(k),fav.includes(k)))))),
   select('混合音色',o.second,choices(o),second=>save({second})),
   select('第二音色占比',o.mix,Array.from({length:10},(_,i)=>[i*10,i?i*10+'%':'不混合']),v=>save({mix:Number(v)})),
   select('音调',o.pitch,Array.from({length:9},(_,i)=>[i-4,i===4?'原调':(i>4?'+':'')+(i-4)+' 半音']),v=>save({pitch:Number(v)})),
   h('footer',null,button(fav.includes(current)?'取消收藏':'收藏当前音色',()=>favorite(current)),skin&&button(bound?'解除皮肤绑定':'绑定当前皮肤',bind,bound)),
   bound&&h('small',null,'当前皮肤 '+skin+' 已绑定。更换 Kokoro 音色或调整混合参数会同步更新绑定。'))
}
module.exports={choices,effective,Kokoro}