// Weather: the weather of a named place now and for a week, as plain facts in physical measures. Its driver asks
// the places extension (through the core) where the place is, and sends the forecast service only coordinates.
import * as openMeteo from './drivers/open-meteo.js';
import {wrong,words,number,object,list,maybe,none,placeOf,registryOf} from '../../core/contract.js';
const drivers=[{id:'open-meteo',kind:'api',declares:openMeteo.declares||[],calls:{forecast:openMeteo.forecast}}];
export const {sunAt}=openMeteo;
// The forecast from the drivers in the owner's order where the owner has one of their own code, else the built-in one.
export async function forecast(place,o={}){
  const own=registryOf(o.reach),name=String(place||'').replace(/\s+/g,' ').trim().slice(0,80);
  if(!own?.guests('weather').length||name.length<2)return openMeteo.forecast(place,o);
  const found=await own.serve('weather',name,{signal:o.signal,language:o.language||'en',locate:async q=>o.locate?placeOf(await o.locate(q,{signal:o.signal,language:o.language})):null},{'open-meteo':()=>openMeteo.forecast(place,o)});
  if(!found?.by)return found?found.value:null;
  return {...found.value,from:found.by.name,source:found.by.credit||{title:found.by.name}};
}
const timeOf=(v,where)=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:wrong(where,'a time such as "07:45"',v);
const dayOf=(v,where)=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))?v:wrong(where,'a day such as "2026-03-01"',v);
const winds=['N','NE','E','SE','S','SW','W','NW'];
// The facts of a forecast as the built-in driver words them, from what a driver of code gives: the measures are read
// within what the Earth's air can do, and the weekday, the wind's name and the sun's place are worked out here.
function check(answer){
  if(none(answer))return null;
  const w=object(answer,'the forecast'),at=none(w.at)?undefined:list(w.at,'at',2,2).map((v,i)=>number(v,'at['+i+']',i?-180:-90,i?180:90));
  const temp=(v,where)=>number(v,where,-100,70),share=(v,where)=>number(v,where,0,100);
  const air=(x,where)=>({sky:openMeteo.skies.includes(x.sky)?x.sky:wrong(where+'.sky','one of '+openMeteo.skies.join(', '),x.sky),
    ...maybe('cloud',x.cloud,v=>share(v,where+'.cloud')),rainMm:none(x.rainMm)?0:number(x.rainMm,where+'.rainMm',0,2000),snowCm:none(x.snowCm)?0:number(x.snowCm,where+'.snowCm',0,1000),
    ...maybe('wind',x.wind,v=>number(v,where+'.wind',0,120)),...maybe('gusts',x.gusts,v=>number(v,where+'.gusts',0,150)),
    ...(none(x.windFromDeg)?{}:{windFrom:winds[Math.round(number(x.windFromDeg,where+'.windFromDeg',0,360)/45)%8],windFromDeg:x.windFromDeg})});
  const days=list(w.days,'days',7).map((d,i)=>{const where='days['+i+']';object(d,where);const day=dayOf(d.day,where+'.day');
    return {day,weekday:new Date(day+'T12:00:00Z').toLocaleDateString('en',{weekday:'long',timeZone:'UTC'}),max:temp(d.max,where+'.max'),min:temp(d.min,where+'.min'),...maybe('chance',d.chance,v=>share(v,where+'.chance')),...air(d,where),
      ...maybe('sunrise',d.sunrise,v=>timeOf(v,where+'.sunrise')),...maybe('sunset',d.sunset,v=>timeOf(v,where+'.sunset')),...maybe('daylightHours',d.daylightHours,v=>number(v,where+'.daylightHours',0,24))}});
  const sun=(day,time)=>{const d=days.find(x=>x.day===day);return d?.sunrise&&d.sunset?openMeteo.sunAt('T'+time,'T'+d.sunrise,'T'+d.sunset,at?.[0]):undefined};
  const local=/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)$/.exec(w.localTime||'');if(!local)wrong('localTime','the time at the place, such as "2026-03-01 14:00"',w.localTime);
  const today=dayOf(local[1],'localTime'),clock=timeOf(local[2],'localTime'),now=object(w.now,'now'),here=sun(today,clock);
  const hours=list(w.hours,'hours',8).map((h,i)=>{const where='hours['+i+']';object(h,where);const time=timeOf(h.at,where+'.at'),day=dayOf(h.day,where+'.day'),up=sun(day,time);
    return {at:time,day,temp:temp(h.temp,where+'.temp'),...maybe('chance',h.chance,v=>share(v,where+'.chance')),...air(h,where),...maybe('seeKm',h.seeKm,v=>number(v,where+'.seeKm',0,400)),...(up?{sun:up}:{})}});
  return {place:words(w.place,'place',80),...(at?{at}:{}),localTime:today+' '+clock,...maybe('zone',w.zone,v=>words(v,'zone',60)),
    units:'temperature °C, rain mm, snow cm, wind m/s, cloud % of the sky, sun height 0-1 (1 its noon) and side 0-1 (0 where it rises, 1 where it sets)',
    now:{temp:temp(now.temp,'now.temp'),...maybe('feels',now.feels,v=>temp(v,'now.feels')),...maybe('humidity',now.humidity,v=>share(v,'now.humidity')),...(typeof now.daylight==='boolean'?{daylight:now.daylight}:here?{daylight:here.up}:{}),...air(now,'now'),...(here?{sun:here}:{})},hours,days};
}
export default {id:'weather',purpose:'The weather of a named place now and for a week.',interface:{forecast:'place -> {now,hours,days}'},
  settings:{keep:{type:'int',min:1,max:60,default:10,does:'minutes a forecast is kept before the same place is asked again'}},
  usage:{needs:{weather:'a place name, at most 80 characters (channel.js look4)'},steps:['sky of a step, composed from the facts'],text:['voices.hand: the weather paragraph ("The weather is the other way round")']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['open-meteo']},
  // What an owner's driver of code answers (core/contract.js).
  code:{call:'forecast',takes:'the name of the place, at most 80 characters',
    gives:'`{place,localTime,now:{temp,sky},hours:[{day,at,temp,sky}],days:[{day,min,max,sky}]}`: at most 8 hours and 7 days, either list may be empty',check,most:200}};
