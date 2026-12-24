// Transit: the real lines of a city (metro, light rail, tram, monorail) with their stations in order and their own
// colours. Its driver asks the places extension (through the core) where the city is, then the open map only about
// lines in a box around it; it never makes up a line or a colour.
import * as overpass from './drivers/overpass.js';
import {wrong,words,number,object,list,maybe,none,placeOf,registryOf,latestRegistry} from '../../core/contract.js';
export {build,facts,scheme,trim,colourOf,modes,NEUTRAL,RADIUS,declares,id,kind,calls} from './drivers/overpass.js';
const {modes,colourOf,NEUTRAL,RADIUS}=overpass;
const drivers=[{id:'overpass',kind:'api',declares:overpass.declares||[],calls:{network:overpass.network,known:overpass.known}}];
// What was asked while the owner has a driver of their own code, per registry: a step that shows a network asks again
// each time. A network is kept for the run, "none known" for ten minutes, as it may be a slip of the tongue.
const kept=new WeakMap(),BRIEFLY=6e5;
const askedOf=(place,o)=>({place:String(place||'').replace(/\s+/g,' ').trim().slice(0,80),mode:modes.includes(o.mode)?o.mode:'subway',radius:Number.isFinite(o.radius)?Math.min(80,Math.max(10,o.radius)):RADIUS});
const keyOf=(asked,o)=>[asked.place.toLowerCase(),asked.mode,asked.radius,o.language||'en'].join('|');
function recall(own,key){const had=kept.get(own)?.get(key);return had&&(had.net||Date.now()<had.until)?had:undefined}
export async function network(place,o={}){
  const own=registryOf(o.reach);if(!own?.guests('transit').length)return overpass.network(place,o);
  const asked=askedOf(place,o),key=keyOf(asked,o);if(asked.place.length<2)return null;
  const had=recall(own,key);if(had)return had.net;
  const found=await own.serve('transit',asked,{signal:o.signal,language:o.language||'en',locate:async name=>o.locate?placeOf(await o.locate(name,{signal:o.signal,language:o.language})):null},{overpass:()=>overpass.network(place,o)});
  const net=found?found.by?{...found.value,source:found.by.credit?.title||found.by.name}:found.value:null;
  if(!kept.has(own))kept.set(own,new Map());const memo=kept.get(own);
  memo.delete(key);memo.set(key,{net,until:Date.now()+BRIEFLY});if(memo.size>40)memo.delete(memo.keys().next().value);
  return net;
}
// Without asking anybody. The channel hands over no table here, so the registry made last tells whose drivers count.
export function known(place,o={}){
  const {reach,...rest}=o,own=reach?registryOf(reach):latestRegistry(),mine=own?.guests('transit')||[];
  if(!mine.length)return overpass.known(place,rest);
  const had=recall(own,keyOf(askedOf(place,o),o));if(had)return had.net;
  // What the open map told earlier counts only where it is asked before the owner's driver.
  return own.order('transit')[0]==='overpass'&&overpass.known(place,rest)||undefined;
}
// A network as the page and the writers take it, from the plain one a driver gives: which lines a station is on, and
// where they meet, follow from the lines themselves. A line without a colour is drawn grey; none is made up for it.
function check(answer,asked){
  if(none(answer))return null;
  const n=object(answer,'the network'),stations=list(n.stations,'stations',800,2).map((s,i)=>{const at='stations['+i+']';object(s,at);
    return {name:words(s.name,at+'.name',32),lat:number(s.lat,at+'.lat',-84,84),lon:number(s.lon,at+'.lon',-180,180),lines:[],interchange:false}});
  const lines=list(n.lines,'lines',40,1).map((l,i)=>{
    const at='lines['+i+']';object(l,at);
    const runs=list(l.runs,at+'.runs',40,1).map((r,j)=>list(r,at+'.runs['+j+']',800,2).map((s,k)=>number(s,at+'.runs['+j+']['+k+']',0,stations.length-1,{whole:true})));
    const color=none(l.color)?NEUTRAL:colourOf(l.color);if(!color)wrong(at+'.color','a colour such as "#0072ba"',l.color);
    const ref=maybe('ref',l.ref,v=>words(v,at+'.ref',32)),own=[...new Set(runs.flat())];for(const s of own)stations[s].lines.push(i);
    return {...ref,name:none(l.name)&&ref.ref||words(l.name,at+'.name',32),color,stations:own,runs};
  });
  const idle=stations.findIndex(s=>!s.lines.length);if(idle>=0)throw Error('stations['+idle+'] is on no line');
  let hubs=0;for(const s of stations)if(s.lines.length>1){s.interchange=true;s.hub=++hubs}
  const lat=stations.map(s=>s.lat),lon=stations.map(s=>s.lon);
  return {place:none(n.place)?asked.place:words(n.place,'place',80),mode:asked.mode,lines,stations,bounds:[[Math.min(...lat),Math.min(...lon)],[Math.max(...lat),Math.max(...lon)]]};
}
export default {id:'transit',purpose:'The metro, light rail, tram and monorail lines of a city, with stations and colours.',interface:{network:'place,mode -> {lines,stations}'},
  settings:{radius:{type:'int',min:10,max:80,default:45,does:'how far around the place lines are looked for, in km'},
    mode:{type:'enum',of:['subway','light_rail','tram','monorail'],default:'subway',does:'the kind of line asked for when none is named'}},
  usage:{needs:{transit:'a city name, with "mode" one of '+overpass.modes.join(', ')},steps:{transit:'transitOf in channel.js: place, mode, stress (3), names (12)'},text:['voices.hand: the transit paragraph']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['overpass']},
  // What an owner's driver of code answers (core/contract.js).
  code:{call:'network',takes:'`{place,mode,radius}`: mode is `"subway"`, `"light_rail"`, `"tram"` or `"monorail"`, radius is in km',
    gives:'`{stations:[{name,lat,lon}],lines:[{ref,name,color,runs:[[0,1,2]]}]}` and maybe `place`: a run lists stations by their index in the order the line stops, one run per branch; 2-800 stations, 1-40 lines, every station on a line',check,most:100,seconds:60}};
