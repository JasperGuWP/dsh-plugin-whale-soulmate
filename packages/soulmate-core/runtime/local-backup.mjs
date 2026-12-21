import {join} from 'node:path';
import {mkdir,readdir,readFile,writeFile,rename,rm,copyFile,lstat} from 'node:fs/promises';
import {randomBytes,createCipheriv,createDecipheriv,scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import {gzip,gunzip} from 'node:zlib';
import {withLedgerLock} from '../usage.mjs';

const ledger=/^usage-\d+\.jsonl$/;
const vault=/^soulmate-\d+\.smvault$/;
const folders=['memory','persona','persona-snapshots'];
const single=['life.json','state.json','config.json','relationship.json','mementos.json','logs/usage.jsonl','logs/interactions.jsonl','cache/official-billing.json','小鲸.png','小鲸-male.jpg'];
const directory=home=>join(home.rootDir,'backups');
const stamp=()=>Date.now()+'';
async function list(dir){
  await mkdir(dir,{recursive:true});
  if((await lstat(dir)).isSymbolicLink()) throw Error('备份目录必须是本地目录');
  return (await readdir(dir,{withFileTypes:true})).filter(f=>f.isFile()).map(f=>f.name).sort().reverse();
}
export async function trimLedger(dir,keep){
  for(const name of (await list(dir)).filter(n=>ledger.test(n)).slice(keep)) await rm(join(dir,name));
}
async function snapshot(home){
  const files=[];
  for(const key of [...single,...folders]){
    const path=join(home.rootDir,key);
    const stat=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
    if(!stat)continue;
    if(stat.isSymbolicLink()) throw Error('备份不支持链接');
    if(stat.isFile()) files.push([key,(await readFile(path)).toString('base64')]);
    else if(folders.includes(key))await walk(path,key);
  }
  async function walk(path,key){
    for(const f of await readdir(path,{withFileTypes:true})){
      const k=key+'/'+f.name,p=join(path,f.name);
      if(f.isDirectory())await walk(p,k);
      if(f.isFile())files.push([k,(await readFile(p)).toString('base64')]);
    }
  }
  return files;
}
async function seal(files,password){
  const salt=randomBytes(16),iv=randomBytes(12);
  const key=await promisify(scrypt)(password,salt,32);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  const data=cipher.update(await promisify(gzip)(JSON.stringify(files)));
  return Buffer.concat([salt,iv,data,cipher.final(),cipher.getAuthTag()]);
}
async function open(data,password){
  const key=await promisify(scrypt)(password,data.subarray(0,16),32);
  const dec=createDecipheriv('aes-256-gcm',key,data.subarray(16,28));
  dec.setAuthTag(data.subarray(-16));
  const buf=Buffer.concat([dec.update(data.subarray(28,-16)),dec.final()]);
  return JSON.parse(await promisify(gunzip)(buf,{maxOutputLength:256*1024*1024}));
}
async function target(home,key){
  const parts=key.split('/');
  if(!single.includes(key)&&!(parts.length>1&&folders.includes(parts[0])))throw Error('非法恢复目标');
  let path=home.rootDir;
  for(const part of parts){
    if(!part||/[\\:\0]|[. ]$/.test(part))throw Error('无效路径');
    path=join(path,part);
    const stat=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
    if(stat?.isSymbolicLink())throw Error('不允许通过链接恢复');
  }
  return path;
}
async function put(home,key,data){
  const path=await target(home,key);
  await mkdir(join(path,'..'),{recursive:true});
  const tmp=path+'.'+randomBytes(8).toString('hex')+'.tmp';
  try{await writeFile(tmp,data,{flag:'wx',mode:0o600});await rename(tmp,path);}
  finally{await rm(tmp,{force:true});}
}
export async function backups(home,{action='list',name,password,confirm}={},keep=10){
  const dir=directory(home);
  const names=(await list(dir)).filter(n=>ledger.test(n)||vault.test(n));
  if(action==='list')return {ok:true,names,dir,keep};
  if(action!=='create'&&!(action==='restore'&&names.includes(name)&&confirm===name))throw Error('请确认所选备份');
  return withLedgerLock(home.usagePath,async()=>{
    if(action==='restore'&&ledger.test(name)){
      const raw=await readFile(join(dir,name),'utf8');
      if(!raw.trim())throw Error('账本文件为空');
      for(const line of raw.split('\n')){
        if(!line.trim())continue;
        const row=JSON.parse(line);
        if(!row?.at&&!(row?.type==='usage-attribution'&&row.messageId))throw Error('账本文件损坏');
      }
      await copyFile(home.usagePath,join(dir,'usage-'+stamp()+'.jsonl')).catch(e=>{if(e.code!=='ENOENT')throw e;});
      await put(home,'logs/usage.jsonl',raw);
      await trimLedger(dir,keep);
      return {ok:true};
    }
    if(typeof password!=='string'||password.length<10)throw Error('备份口令至少 10 位');
    const files=action==='restore'?await open(await readFile(join(dir,name)),password):null;
    const current=await snapshot(home);
    const saved='soulmate-'+stamp()+'.smvault';
    await writeFile(join(dir,saved),await seal(current,password),{flag:'wx',mode:0o600});
    if(!files)return {ok:true,saved};
    if(!Array.isArray(files)||!files.some(([k])=>k==='config.json'))throw Error('无效备份');
    const previous=new Map(current);
    const incoming=new Map(files);
    for(const key of incoming.keys())await target(home,key);
    async function apply(map,old){
      for(const [key,value] of map)await put(home,key,Buffer.from(value,'base64'));
      for(const key of old.keys())if(!map.has(key))await rm(await target(home,key),{force:true});
    }
    try{await apply(incoming,previous);}
    catch(e){await apply(previous,incoming);throw e;}
    return {ok:true,saved};
  });
}