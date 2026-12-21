import {weatherTools} from '../tools/weather-tools.mjs';
import {access} from 'node:fs/promises';
import {join} from 'node:path';
export function outfit(date,weather,holidays){
  const key=Number(new Date(date+28800000).toISOString().slice(0,10).replaceAll('-',''));
  const month=Math.floor(key/100)%100;
  if(holidays?.[Math.floor(key/10000)]?.some(([a,b])=>a<=key && key<=b)||[101,214,520,1001,1225].includes(key%10000))return 'hanfu';
  if(weather?.temp<=8 || /雪/.test(weather?.text))return 'blue-winter';
  if(/雨|雷/.test(weather?.text))return 'maid-deepsea';
  if(weather?.temp>=29)return 'maid-soda';
  return month===12||month<=2?'blue-winter':month<=5?'hanfu':month<=8?'maid-soda':'maid-starnight';
}
export function petContext(home,cfg,usage){
  let city='',until=0,weather;
  return async conf=>{
    if(!conf?.pet?.seasonal)return null;
    const now=Date.now(),place=conf.extensions?.weatherEnabled===false?'':conf.persona?.city||'';
    if(city!==place||now>=until){
      city=place;until=now+3600000;weather=null;
      if(place)weatherTools({home,cfg,makeTool:t=>t})[0].run({city:place}).then(res=>{
        if(city===place)weather=res.now;
      }).catch(()=>{});
    }
    const id=outfit(now,weather,usage?.holidays?.());
    if(id==='hanfu')return id;
    try{await access(join(home.rootDir,'cache','pet-skins','pet-'+id,'pet.json'));return id;}
    catch{return id==='blue-winter'?'winterboy-chibi':'hanfu';}
  };
}