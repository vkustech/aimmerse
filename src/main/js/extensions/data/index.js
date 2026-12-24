// Data: real numbers for figures, with where they are from. A figure's numbers come from here, never from a model's
// memory: its drivers bring rows from open statistics, and figure.js holds a figure to exactly those rows.
import * as worldBank from './drivers/world-bank.js';
import * as wikidata from './drivers/wikidata.js';
import {guard} from '../../core/net.js';
import {words as wordsOf,number,object,list,link,maybe,none,registryOf} from '../../core/contract.js';
export {held,known} from './figure.js';
const drivers=[{id:'world-bank',kind:'api',declares:worldBank.declares,calls:{find:worldBank.find}},{id:'wikidata',kind:'api',declares:wikidata.declares,calls:{find:wikidata.find}}];
const MOST=12,clean=v=>String(v??'').replace(/[^\p{L}\p{M}\p{N}\s.,:!?&+/()'’"–—%-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);
const listOf=v=>[...new Set((Array.isArray(v)?v:v?[v]:[]).map(clean).filter(Boolean))].slice(0,MOST);
// Years as a writer gives them: 1990, [1960,2024] from the first to the last, "since 1960", or three and more single ones.
function yearsOf(v,words=''){
  const now=new Date().getFullYear(),ok=y=>Number.isInteger(y)&&y>=1500&&y<=now+1,open=/\b(since|from|after)\b/i;
  const read=t=>{const l=(String(t).match(/\b(1[5-9]|20)\d\d\b/g)||[]).map(Number);return l.length===1&&open.test(t)&&!/\b(to|until)\b/i.test(t)?[l[0],now]:l};
  const all=(Array.isArray(v)?v.flatMap(x=>typeof x==='number'?[x]:read(x)):typeof v==='number'?[v]:typeof v==='string'?read(v):read(words)).filter(ok);
  if(!all.length)return undefined;
  if(all.length>2)return {list:[...new Set(all)]};
  return {from:Math.min(...all),to:Math.max(...all)};
}
// words: a measure in plain English ("life expectancy", "height"). places: countries and world regions; things: anything
// else with a name; years: see above. Answers {title,unit,rows:[[label,value,year?]],names,source:{name,url,licence,code},
// note?}, the numbers exactly as fetched and each label with its other names, or null when nobody knows; throws only
// when nobody could answer. The drivers are asked in the registry's order (order: ids), each with a fetch of its own hosts;
// where the owner has drivers of their own code, the registry asks them among these.
async function find(words,{places,things,years,order=drivers.map(d=>d.id),fetcher=fetch,reach,signal,...o}={}){
  const given=yearsOf(years,words),said=clean(String(words??'').replace(/\b(since|from|between|in|to|until|and)?\s*\b(1[5-9]|20)\d\d\b/gi,' ')),q={places:listOf(places),things:listOf(things)};
  if(!said)return null;
  const ask=async id=>{
    const d=drivers.find(d=>d.id===id);if(!d||!reach.on(id))return null;
    // Countries belong to the statistics, everything else to the encyclopedia: neither is asked about what it cannot know.
    if(id==='world-bank'&&q.things.length&&!q.places.length||id==='wikidata'&&!q.things.length&&!q.places.length)return null;
    return d.calls.find(said,{...q,years:given,reach,signal,...o,fetcher:guard(reach,[id],fetcher)});
  };
  const own=registryOf(reach);
  if(own?.guests('data').length)return (await own.serve('data',{words:said,...q,years:given??null},{signal,language:o.language||'en'},Object.fromEntries(drivers.map(d=>[d.id,()=>ask(d.id)]))))?.value??null;
  let failed;
  for(const id of order)try{const found=await ask(id);if(found)return found}catch(error){signal?.throwIfAborted();failed??=error}
  if(failed)throw failed;
  return null;
}
export {find,yearsOf};
// Rows as a figure is held to them, from what a driver of code gives. A figure can show no number that is not here, so
// nothing is guessed: every row is a name and a number, once, and the unit and the source are told.
function check(answer){
  if(none(answer))return null;
  const t=object(answer,'the answer'),seen=new Set(),rows=list(t.rows,'rows',2000).map((r,i)=>{const at='rows['+i+']';list(r,at,3,2);
    const row=[wordsOf(r[0],at+'[0]',48),number(r[1],at+'[1]'),...(none(r[2])?[]:[number(r[2],at+'[2]',-9999,9999,{whole:true})])],key=JSON.stringify([row[0].toLowerCase(),row[2]]);
    if(seen.has(key))throw Error(at+' tells of '+row[0]+(row[2]===undefined?'':' in '+row[2])+' a second time');seen.add(key);return row});
  if(!rows.length)return null;
  const s=object(t.source,'source');
  return {title:wordsOf(t.title,'title',90),unit:wordsOf(t.unit,'unit',24),rows,names:{},source:{name:wordsOf(s.name,'source.name',60),url:link(s.url,'source.url'),licence:wordsOf(s.licence,'source.licence',40),...maybe('code',s.code,v=>wordsOf(v,'source.code',40))},...maybe('note',t.note,v=>wordsOf(v,'note',400))};
}
export default {id:'data',purpose:'Real numbers: countries by year, sizes of things.',interface:{find:'words,{places,things,years} -> {title,unit,rows,source}'},
  settings:{keep:{type:'int',min:1,max:90,default:30,does:'days numbers are kept before the same are asked for again'}},
  usage:{needs:{data:'a measure in words, with "places" or "things" (12 at most) and maybe "years"'},steps:{fig:'a figure after it is held to the rows (figure.js), and carries their credit'},text:['voices.hand: the {"need":{"data":...}} paragraph']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{order:true,api:['world-bank','wikidata']},
  // What an owner's driver of code answers (core/contract.js).
  code:{call:'find',takes:'`{words,places,things,years}`: the measure in words, two lists of names (either may be empty), and `{from,to}`, `{list}` or null',
    gives:'`{title,unit,rows:[[name,number,year]],source:{name,url,licence}}` and maybe `note`: the year may be left out, each name stands once for a year, at most 2000 rows',check,most:100}};
