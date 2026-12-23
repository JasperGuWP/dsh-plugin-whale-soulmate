const React=require('react'),h=React.createElement
const paths={
 inbox:'M8 19l-4 3v-5a8.4 8.4 0 0 1-2-5.5C2 6.8 6.4 3 12 3s10 3.8 10 8.5S17.6 20 12 20a12 12 0 0 1-4-1ZM8 10h8m-8 4h5',
 video:'M6 4h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V7q0-3 3-3ZM10 9l5 3-5 3Z',
 interest:'M20 5.5a5.5 5.5 0 0 0-8 1 5.5 5.5 0 0 0-8-1C-1 10 6 16 12 21c6-5 13-11 8-15.5Z',
 records:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
 settings:'M10 2h4l.6 2.5 2 .9 2.3-1.2 2.8 3-1.3 2.2.8 2 1.3.4v3l-2.3.7-.9 1.8.8 2-3 2.1-2-1.2-2.1.6-.6 1.2H9l-.6-2.1-2-.9-2 1-2.3-3 1-2-.6-2L1 12V9l2.6-.5 1-2-.6-2 3-1.8 1.6 1.5 1-.3ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 close:'M6 6l12 12M6 18 18 6'
}
function icon(id,size=20){
 return h('svg',{'aria-hidden':true,width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinecap:'round',strokeLinejoin:'round'},h('path',{d:paths[id]}))
}
const centers=[['inbox','私信中心'],['video','作品中心'],['interest','兴趣中心'],['records','浏览记录']]
function Centers({page,show,share,count}){
 const storage='soulmate.douyin.seenRecommendation'
 const [seen,mark]=React.useState(()=>{try{return localStorage.getItem(storage)}catch{return null}})
 React.useEffect(()=>{
   if(page==='interest'&&share){mark(share);try{localStorage.setItem(storage,share)}catch{}}
 },[page,share])
 return h('nav',{className:'dy-centers','aria-label':'抖音功能'},...centers.map(([id,title])=>
   h('button',{key:id,type:'button','aria-label':title,'aria-expanded':page===id,onClick:()=>show(page===id?'':id)},
     h('span',{className:'dy-symbol'},icon(id)),title,
     id==='records'&&h('small',null,count),
     id==='interest'&&share&&share!==seen&&h('i',{className:'dy-unread','aria-label':'有新推荐'}))))
}
function Summary({chat:c}){
 return c&&h('div',{className:'dy-meter'},
   h('i',{className:'dy-dot'+(c.hold?' hold':c.active?' on':'')}),
   c.hold?'已暂停':c.active?(c.auto?'陪聊中':'逐条确认'):'未连接',
   h('span',null,'今日 '+c.used+'/'+c.options.limit+' 次'),
   c.workspace&&h('span',{title:'抖音工作区'},c.workspace))
}
module.exports={Centers,Summary,icon}
