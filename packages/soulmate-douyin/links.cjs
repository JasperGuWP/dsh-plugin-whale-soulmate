const site='https://www.douyin.com/'
function allowed(value){
 try{
  const u=new URL(value)
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&['www.douyin.com','douyin.com','v.douyin.com','m.douyin.com','www.iesdouyin.com'].includes(u.hostname)
 }catch{return false}
}
function link(text){
 const raw=String(text||'').match(/https:\/\/[a-z0-9.-]+\/[a-z0-9_?=&%./~-]+/ig)?.find(allowed)
 if(!raw)return null
 const u=new URL(raw)
 if(u.hostname==='v.douyin.com'){
   const token=u.pathname.match(/^\/([\w-]{3,80})\/?$/)?.[1]
   return token?{id:'short:'+token,url:u.origin+'/'+token+'/'}:null
 }
 const id=u.pathname.match(/^\/(?:share\/)?(?:video|note)\/(\d{5,24})(?:\/|$)/)?.[1]||u.searchParams.get('modal_id')
 if(!/^\d{5,24}$/.test(id||''))return null
 return {id,url:site+(u.pathname.startsWith('/note/')?'note/':'video/')+id}
}
function target(action,text){
 if(action==='feed')return site
 if(action==='search'&&String(text||'').trim())return site+'search/'+encodeURIComponent(String(text).trim().slice(0,80))+'?type=video'
 if(action==='open')return link(text)?.url
}
module.exports={allowed,link,site,target}
