// The factory. It keeps several finished steps ahead of the screen: Mind writes
// the thought, Eye finds and reads photographs, Hand answers first and sculpts.
// Everything about one step is made in parallel and sent as soon as it exists.
import fs from 'node:fs';
import {dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {rows} from './rows.js';
import {shape} from '../extensions/builders/drivers/shape.js';
import {model} from '../extensions/builders/drivers/bodies.js';
import {solidOf,refusal,builderPrompt as solidPrompt,mendPrompt} from '../extensions/builders/drivers/solids.js';
import {mapOf} from '../extensions/maps/index.js';
import * as voices from './voices.js';
import * as sources from '../extensions/live/index.js';
import {things,named} from '../extensions/live/index.js';
import {digest} from './digest.js';
import * as entrypoints from './entrypoints.js';
import {extensionsOf} from './extensions.js';
import * as looks from './look.js';
import * as study from '../extensions/builders/drivers/mechanisms.js';
import * as webTools from '../extensions/pages/index.js';
import * as languages from './languages.js';
import {home} from './home.js';
import kit from '../extensions/builders/drivers/mechanism.cjs';
import {questionOf} from './journey.js';
import {forecast} from '../extensions/weather/index.js';
import {locate} from '../extensions/places/index.js';
import {guard} from './net.js';
import * as transitData from '../extensions/transit/index.js';
import {screenOf,paceOf,expected} from './viewer.js';
const text=(v,max)=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):undefined;
const point=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=1000)?v.map(n=>n/1000):undefined;
function figure(raw){
  if(!raw||!['bars','line','share'].includes(raw.kind)||!Array.isArray(raw.items))return;
  const time=raw.kind==='line';
  const items=raw.items.filter(i=>Array.isArray(i)&&i.length===2&&Number.isFinite(i[1])&&(time?Number.isFinite(i[0]):text(i[0],28)))
    .slice(0,time?8:raw.kind==='share'?1:5).map(([k,v])=>[time?k:text(k,28),v]);
  if(items.length<(time?3:raw.kind==='share'?1:2))return;
  // Lengths start at zero, so a negative amount has no honest picture here.
  if(!time&&items.some(i=>i[1]<0)||raw.kind==='share'&&items[0][1]>100)return;
  if(time)items.sort((l,r)=>l[0]-r[0]);
  return {kind:raw.kind,unit:text(raw.unit,24)||'',items};
}
// The place a subject lives in: what fills it, where its light comes from, what drifts in it.
function worldOf(raw){
  if(!raw||typeof raw!=='object'||!/^#[0-9a-f]{6}$/i.test(raw.air||''))return;
  const sky=skyOf(raw.sky);
  return {air:raw.air.toLowerCase(),...(['above','below','around'].includes(raw.light)?{light:raw.light}:{}),...(['bubbles','snow','rain','embers','dust','pollen','mist','stars'].includes(raw.drift)?{drift:raw.drift}:{}),...(sky?{sky}:{})};
}
// The weather of a place, composed from numbers (the stage reads exactly these): each kept inside its range and
// rounded, anything else left out. What would show nothing (no amount, no strength) is no part of it.
const share=(v,a=0,b=1)=>typeof v==='number'&&Number.isFinite(v)?Math.round(Math.min(b,Math.max(a,v))*100)/100:undefined;
const partsOf=(o,ranges)=>Object.fromEntries(Object.entries(ranges).map(([k,[a,b]])=>[k,share(o[k],a,b)]).filter(([,v])=>v!==undefined));
function skyOf(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
  const sky={},whole=o=>o&&typeof o==='object'&&!Array.isArray(o);
  const fall=(Array.isArray(raw.fall)?raw.fall:[raw.fall]).filter(whole).map(f=>({...partsOf(f,{amount:[0,1],speed:[-1,1],size:[0,1],streak:[0,1],sway:[0,1],glow:[0,1]}),...(/^#[0-9a-f]{6}$/i.test(f.color||'')?{color:f.color.toLowerCase()}:{})})).filter(f=>f.amount>0).slice(0,2);
  if(fall.length)sky.fall=fall;
  const wind=whole(raw.wind)&&partsOf(raw.wind,{strength:[0,1],gusts:[0,1]});
  if(wind?.strength>0)sky.wind={...(['left','right'].includes(raw.wind.from)?{from:raw.wind.from}:{}),...wind};
  const sun=whole(raw.sun)&&partsOf(raw.sun,{side:[0,1],height:[0,1],strength:[0,1],warmth:[0,1]});
  if(sun?.strength>0)sky.sun=sun;
  for(const k of ['flashes','haze','dim']){const v=share(raw[k]);if(v>0)sky[k]=v}
  return Object.keys(sky).length?sky:undefined;
}
// Amounts with parts of parts. Beyond what can be seen, small ones are gathered.
function nodes(list,depth=0){
  let out=[];
  for(const i of Array.isArray(list)?list:[]){
    if(!Array.isArray(i))continue;let n=text(String(i[0]??''),48);if(!n)continue;
    if(Array.isArray(i[1])){
      let c=nodes(i[1],depth+1);const v=c.reduce((s,k)=>s+k.v,0);
      // A folder with only one folder in it is one way, not two.
      while(c.length===1&&c[0].c){n+='/'+c[0].n;c=c[0].c}
      if(v>0)out.push(depth<3&&c.length?{n,v,c}:{n,v});
    }else if(Number.isFinite(i[1])&&i[1]>=0)out.push({n,v:i[1]});
  }
  const most=[40,18,12,8][Math.min(3,depth)];
  if(out.length>most+1){out=out.sort((a,b)=>b.v-a.v);const rest=out.slice(most);out=[...out.slice(0,most),{n:'+ '+rest.length,v:rest.reduce((s,k)=>s+k.v,0)}]}
  return out;
}
// The moments of a figure that plays: 2-8, each named, with the same names in each (a name a moment lacks is 0 there).
// Amounts stay flat, as parts within parts cannot be followed from one moment to the next; points of a scatter are
// the ones every moment has. They keep one order throughout, the last moment's largest first: nothing swaps places.
function framesOf(raw){
  const list=Array.isArray(raw.frames)?raw.frames:[],at=list.map(f=>text(String(f?.at??''),24));
  if(list.length<2||list.length>8||!at.every(Boolean)||new Set(at).size<at.length)return;
  // Each moment may have the weather of its own: dragging through a day changes the sky around the viewer.
  const skies=list.map(f=>skyOf(f?.sky)),own=i=>skies[i]?{sky:skies[i]}:{};
  const rows=f=>(Array.isArray(f?.items)?f.items:[]).filter(Array.isArray);
  if(raw.kind==='scatter'){
    const sets=list.map(f=>new Map(rows(f).filter(p=>text(p[0],36)&&Number.isFinite(p[1])&&Number.isFinite(p[2])).map(p=>[text(p[0],36),{x:p[1],y:p[2],...(p[3]>0?{size:p[3]}:{})}])));
    const names=[...sets[0].keys()].filter(k=>sets.every(m=>m.has(k))).slice(0,60);
    return names.length>3?list.map((_,i)=>({at:at[i],points:names.map(n=>({n,...sets[i].get(n)})),...own(i)})):undefined;
  }
  if(list.some(f=>rows(f).some(i=>Array.isArray(i[1]))))return;
  const sets=list.map(f=>{const m=new Map();for(const [k,v] of rows(f)){const n=text(String(k??''),48);if(n&&Number.isFinite(v)&&v>=0)m.set(n,(m.get(n)||0)+v)}return m});
  let names=[...new Set(sets.flatMap(m=>[...m.keys()]))];
  if(names.length<2||names.length>12||sets.some(m=>[...m.values()].filter(v=>v>0).length<2))return;
  if(raw.ordered!==true)names=names.sort((a,b)=>(sets.at(-1).get(b)||0)-(sets.at(-1).get(a)||0));
  return list.map((_,i)=>({at:at[i],items:names.map(n=>({n,v:sets[i].get(n)||0})),...own(i)}));
}
// A second picture for the same frame, behind a curtain the viewer draws: then and now, before and after, this and that.
function pairOf(raw){
  if(!raw||typeof raw!=='object')return;
  const see=text(raw.see,80),labels=Array.isArray(raw.labels)&&raw.labels.length===2?raw.labels.map(l=>text(String(l??''),24)):[];
  if(!see||labels.length<2||!labels.every(Boolean)||labels[0]===labels[1])return;
  return {see,...(text(raw.wiki,110)?{wiki:text(raw.wiki,110)}:{}),...(text(raw.from,170)?{from:text(raw.from,170)}:{}),labels};
}
// A value the viewer sets on a thread instead of typing it: a number in a range, or one of a few named stops.
function dialOf(raw){
  if(!raw||typeof raw!=='object')return;
  const ask=text(raw.ask,60),name=text(raw.name,24);if(!ask||!name)return;
  if(raw.stops!==undefined){
    const stops=(Array.isArray(raw.stops)?raw.stops:[]).map(v=>text(String(v??''),24));
    if(stops.length<2||stops.length>7||!stops.every(Boolean)||new Set(stops).size<stops.length)return;
    return {ask,name,stops,at:Number.isInteger(raw.at)&&raw.at>=0&&raw.at<stops.length?raw.at:0};
  }
  const {min,max}=raw,step=raw.step??1;
  if(![min,max,step].every(Number.isFinite)||min>=max||step<=0||(max-min)/step>1000)return;
  const unit=text(raw.unit,12);
  return {ask,name,min,max,step,at:settle({min,max,step},Number.isFinite(raw.at)?raw.at:min),...(unit?{unit}:{})};
}
// A number on a dial: inside its range and on one of its steps, without the dust of binary fractions.
const settle=({min,max,step},v)=>Number(Math.min(max,min+Math.round((Math.min(max,Math.max(min,v))-min)/step)*step).toPrecision(12));
// A figure: what a model wrote, or numbers read from a page, named by their id.
function chart(raw,numbers){
  if(!raw||typeof raw!=='object')return;
  if(raw.kind==='share')return figure(raw);
  const from=numbers.get(raw.data),common={unit:from?from.unit:text(raw.unit,24)||'',title:text(raw.title,60)||from?.title};
  // A figure that plays: the same names at several moments. Refused whole if its moments cannot be followed.
  if(!from&&raw.frames!==undefined&&['bars','treemap','rings','bubbles','radial','scatter'].includes(raw.kind)){
    const frames=framesOf(raw);if(!frames)return;const last=frames.at(-1);
    return raw.kind==='scatter'?{kind:'scatter',...common,points:last.points,x:text(raw.x,40)||'x',y:text(raw.y,40)||'y',frames}
      :{kind:'amounts',form:raw.kind,...common,items:last.items,frames,...(raw.ordered===true?{ordered:true}:{})};
  }
  if(['bars','treemap','rings','bubbles','radial'].includes(raw.kind)){
    const items=from?from.items:nodes(raw.items);
    if(items.filter(i=>i.v>0).length<2)return;
    return {kind:'amounts',form:raw.kind,...common,items,...(raw.ordered===true?{ordered:true}:{}),...(from?.base?{base:from.base}:{})};
  }
  if(raw.kind==='line'||raw.kind==='lines'){
    const points=l=>(Array.isArray(l)?l:[]).filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])).map(p=>[p[0],p[1]]).sort((a,b)=>a[0]-b[0]).slice(0,80);
    const series=(Array.isArray(raw.series)?raw.series:[['',raw.items]]).slice(0,4).map(s=>({name:text(s?.[0],28)||'',points:points(s?.[1])})).filter(s=>s.points.length>2);
    if(!series.length)return;
    return {kind:'lines',...common,series,years:series.every(s=>s.points.every(p=>Number.isInteger(p[0])&&p[0]>999&&p[0]<2200))};
  }
  if(raw.kind==='scatter'){
    const points=(Array.isArray(raw.items)?raw.items:[]).filter(p=>Array.isArray(p)&&text(p[0],36)&&Number.isFinite(p[1])&&Number.isFinite(p[2])).slice(0,60).map(p=>({n:text(p[0],36),x:p[1],y:p[2],...(p[3]>0?{size:p[3]}:{})}));
    return points.length>3?{kind:'scatter',...common,points,x:text(raw.x,40)||'x',y:text(raw.y,40)||'y'}:undefined;
  }
  if(raw.kind==='flow'){
    const links=[],ahead=(a,b,seen=new Set())=>a===b||!seen.has(a)&&(seen.add(a),links.some(l=>l.from===a&&ahead(l.to,b,seen)));
    for(const l of (Array.isArray(raw.items)?raw.items:[]).slice(0,28)){const from=text(l?.[0],30),to=text(l?.[1],30),v=l?.[2];if(from&&to&&v>0&&Number.isFinite(v)&&!ahead(to,from))links.push({from,to,v})}
    return links.length>1?{kind:'flow',...common,links}:undefined;
  }
}
// How one scene is laid out, within what the page shows well.
function frameOf(raw){
  const f=raw.frame&&typeof raw.frame==='object'?raw.frame:{},frame={};
  if(['left','right','top','center'].includes(f.text))frame.text=f.text;
  if(Number.isFinite(f.size))frame.size=Math.round(Math.min(1.35,Math.max(.8,f.size))*100)/100;
  if(['small','near','wide'].includes(f.picture))frame.picture=f.picture;
  if(f.photo==='plate'||f.photo==='behind')frame.photo=f.photo;
  return Object.keys(frame).length?frame:undefined;
}
// A place is built only from operations the source really offers.
function placeOf(raw,info){
  const tool=info?.tools.find(t=>t.name===raw?.tool);
  if(!tool)return;
  const known=new Set(Object.keys(tool.input?.properties||{}));
  const args=v=>Object.fromEntries(Object.entries(v&&typeof v==='object'&&!Array.isArray(v)?v:{}).filter(([k,v])=>known.has(k)&&v!==''&&v!==null));
  const choices=(list,n)=>(Array.isArray(list)?list:[]).filter(c=>Array.isArray(c)&&text(c[0],26)).slice(0,n).map(([label,a])=>({label:text(label,26),args:args(a)}));
  const tabs=choices(raw.tabs,7);
  return {tool:tool.name,args:args(raw.args),tabs:tabs.length?tabs:[{label:'',args:{}}],sorts:choices(raw.sorts,4),basket:raw.basket===true,pages:known.has('page'),
    // What the records leave unsaid about their prices: the money they are in, and what one price is for.
    ...(/^[A-Z]{3}$/.test(raw.currency||'')?{currency:raw.currency}:{}),...(text(raw.per,12)?{per:text(raw.per,12)}:{})};
}
// A place made of pages: each tab is a page that lists goods for programs.
function pagePlace(raw,allowed){
  const tabs=(Array.isArray(raw?.pages)?raw.pages:[]).slice(0,7).map(p=>{const [label,url]=Array.isArray(p)?p:['',p];try{return {label:text(String(label||''),26)||'',args:{},page:allowed(String(url))}}catch{}}).filter(Boolean);
  if(tabs.length)return {web:true,tabs,sorts:[],basket:raw.basket===true,pages:false};
}
// What Hand adds to something the viewer has opened.
function cardOf(raw){
  const facts=(Array.isArray(raw?.facts)?raw.facts:[]).filter(f=>Array.isArray(f)&&text(f[0],30)&&text(String(f[1]??''),220)).slice(0,7).map(([k,v])=>[text(k,30),text(String(v),220)]);
  const actions=(Array.isArray(raw?.actions)?raw.actions:[]).filter(a=>Array.isArray(a)&&text(a[0],30)&&text(a[1],300)).slice(0,4).map(([label,means])=>({label:text(label,30),means:text(means,300)}));
  return {facts,actions};
}
// How parts hang together: named parts and what leads from one to another, set
// out in space by itself, in the order the links give. Light runs along it from
// where it begins to where it ends.
// A network of lines of a real city to draw: the place as the viewer named it, the kind of lines, up to three lines
// the sentence speaks about (by number or name) and up to twelve stations to name at once. Nothing else is taken.
function transitOf(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
  const place=text(raw.place,80);if(!place||place.length<2)return;
  const list=(v,most)=>(Array.isArray(v)?v:[]).map(x=>text(typeof x==='number'?String(x):x,40)).filter(Boolean).filter((x,i,all)=>all.indexOf(x)===i).slice(0,most);
  return {place,mode:transitData.modes.includes(raw.mode)?raw.mode:'subway',stress:list(raw.stress,3),names:list(raw.names,12)};
}
function graphOf(raw){
  const seen=new Set(),nodes=[];
  for(const n of (Array.isArray(raw?.nodes)?raw.nodes:[]).slice(0,9)){
    const id=text(String((Array.isArray(n)?n[0]:n)??''),12),label=text(String((Array.isArray(n)?n[1]??n[0]:n)??''),26);
    if(id&&label&&!seen.has(id)){seen.add(id);nodes.push({id,label})}
  }
  if(nodes.length<3)return;
  const links=[],had=new Set();
  for(const l of (Array.isArray(raw.links)?raw.links:[]).slice(0,24)){
    const a=text(String(l?.[0]??''),12),b=text(String(l?.[1]??''),12),key=[a,b].sort().join('>');
    if(seen.has(a)&&seen.has(b)&&a!==b&&!had.has(key)){had.add(key);links.push([a,b])}
  }
  // Each part stands one column after the last part that leads to it. A ring cannot push anything further than the last column.
  const level=new Map(nodes.map(n=>[n.id,0]));
  for(let pass=0;pass<nodes.length;pass++)for(const [a,b] of links)if(level.get(b)<level.get(a)+1&&level.get(a)+1<Math.min(nodes.length,6))level.set(b,level.get(a)+1);
  const used=[...new Set(level.values())].sort((a,b)=>a-b),columns=used.map(v=>nodes.filter(n=>level.get(n.id)===v));
  const colours=['#e9a23b','#4fa3e0','#5cc48a','#d9667b','#9a7bea','#3fc1c9'],degree=id=>links.filter(l=>l.includes(id)).length,at=new Map();
  if(columns.length<2)nodes.forEach((n,i)=>{const w=i/nodes.length*Math.PI*2;at.set(n.id,[Math.sin(w)*1.15,Math.cos(w)*.78,i%2?.16:-.16,i])});
  else{const dx=Math.min(1.15,3.1/(columns.length-1));columns.forEach((list,c)=>{const dy=Math.min(.78,1.7/Math.max(1,list.length-1));list.forEach((n,j)=>at.set(n.id,[(c-(columns.length-1)/2)*dx,((list.length-1)/2-j)*dy+(list.length===1?(c%2?-.24:.24):0),(c+j)%2?.2:-.2,c]))})}
  const loop=12,order=[...nodes].sort((a,b)=>at.get(a.id)[3]-at.get(b.id)[3]).slice(0,6);
  try{
    // `graph`: its names are words, not symbols; they stand under their parts.
    return {...model({loop,bodies:nodes.map(n=>{const [x,y,z,c]=at.get(n.id);return [n.id,n.label,Math.min(.24,.15+.025*degree(n.id)),colours[c%6],[x,y,z]]}),links:links.map(([a,b])=>[a,b,1]),
      flashes:order.map((n,i)=>[1.2+i*(loop-3)/Math.max(1,order.length-1),n.id])}),graph:true};
  }catch{}
}
// A few lines of code or of a command, as they are written: every space kept.
function codeOf(raw){
  const body=typeof raw==='string'?raw:typeof raw?.text==='string'?raw.text:'';
  const lines=body.replace(/\r/g,'').replace(/\t/g,'  ').replace(/^\s*```[\w-]*\n?|\n?```\s*$/g,'').split('\n').map(l=>l.replace(/\s+$/,'').replace(/[\u0000-\u0008\u000b-\u001f]/g,''));
  while(lines.length&&!lines[0].trim())lines.shift();while(lines.length&&!lines.at(-1).trim())lines.pop();
  if(!lines.length||lines.join('').trim().length<3)return;
  // The common indent goes; what is too long or too wide for a screen is cut, visibly.
  const indent=Math.min(...lines.filter(l=>l.trim()).map(l=>l.match(/^ */)[0].length));
  const kept=lines.slice(0,14).map(l=>l.slice(indent)).map(l=>l.length>76?l.slice(0,75)+'…':l);
  if(lines.length>14)kept.push('…');
  const lang=typeof raw?.lang==='string'&&/^[\w+#.-]{1,16}$/.test(raw.lang)?raw.lang.toLowerCase():undefined;
  return {...(lang?{lang}:{}),text:kept.join('\n')};
}
// Names with a word about each: the plain answer to "which", "what is needed" and "in what order".
function listOf(raw){
  if(!raw||!Array.isArray(raw.rows))return;
  const rows=raw.rows.map(r=>Array.isArray(r)?[text(String(r[0]??''),56),text(String(r[1]??''),72)]:typeof r==='string'?[text(r,90)]:[]).filter(r=>r[0]).slice(0,8);
  if(rows.length>1)return {...(text(raw.title,60)?{title:text(raw.title,60)}:{}),ordered:raw.ordered===true,rows};
}
function channel({models,pictures,publish,source,info,debug=false,reserve=5,batch=5,patience=6000,names={},look:saved,references,brands=looks.brandOf,openSource=sources.source,register=(words,signal,reach)=>sources.register(words,signal,reach,{get:webTools.get,address:webTools.address}),fetcher=fetch,transit:networks,reach=entrypoints.defaults(),extensions=extensionsOf(reach)}){
  const openIt='Open this source for them. If it lists things to look through, choose among or gather (goods, rooms, options, services, with or without pictures), build a place from it first. If it holds documents, knowledge or numbers, ask it now for what they want with a need line and answer from what it says.';
  // Everyone who works here, so that all can be given another model at once.
  const seen=[],heardIn=new Map();let showing=null;
  // What the viewer typed, by the era it began: a saved journey shows each question with its first answer.
  const questions=new Map(),question=(at,text)=>{questions.set(at,questionOf(text));if(questions.size>40)questions.delete(questions.keys().next().value)};
  const hired=new Set(),hire=spec=>{const r=models.role(spec);hired.add(r);return r};
  let mind,hand;
  // Sources stay joined once they are opened. The one named last stands in front;
  // an operation is carried out by whichever of them offers it.
  const joined=new Map(),keyOf=s=>s?.url||'the owner\'s';
  if(source&&info)joined.set(keyOf(source),{source,info});
  const offering=tool=>info?.tools.some(t=>t.name===tool)?{source,info}:[...joined.values()].reverse().find(j=>j.info.tools.some(t=>t.name===tool));
  const hostOf=i=>i.host.replace(/^(www|mcp)\./,'');
  let speaking=null; // the source whose answer the steps being written rest on
  // What the writer may do with the outside services for this session, within the owner's table (entrypoints.js).
  const steer=entrypoints.steering(reach);
  function cast(){
    const more=(info?voices.live(info,[...joined.values()].map(j=>j.info).filter(i=>i!==info)):'')+steer.told();
    mind=hire({name:'mind',model:()=>names.mind||'gpt-6.2-sol',system:voices.mind+more,effort:'medium',lasting:true,prime:true});
    hand=hire({name:'hand',model:()=>names.hand||'gpt-6.2-sol',system:voices.hand+more,lasting:true,prime:true,limit:8});
  }
  cast();
  const sculptor=hire({name:'shape',model:()=>names.hand||'gpt-6.2-sol',system:voices.sculptor,spare:2});
  const builder=hire({name:'build',model:()=>names.hand||'gpt-6.2-sol',system:voices.builder});
  // Free solid things are written as programs, and mended once when they fail.
  const maker=hire({name:'solid',model:()=>names.hand||'gpt-6.2-sol',system:solidPrompt});
  // Devices and machines are built from real parts after a look at references;
  // approved ones are kept and come back at once.
  const workshop=study.studio({models,pictures,names,debug,reach});
  const eye=hire({name:'eye',model:()=>names.eye||'gpt-6.1-terra',system:voices.eye,spare:3});
  // The open web: what was read is kept here, and models name it by short ids.
  const scout=hire({name:'scout',model:()=>names.eye||'gpt-6.1-terra',system:voices.scout,web:true,spare:1});
  const net=webTools.web({reach,extensions}),numbers=new Map(),media=new Map(),links=new Set(),offered=new WeakMap();let ids=0;
  // Sources the public register has named in this run. Only these may be joined on a writer's word, and only when the viewer asked or pressed.
  const findable=new Set();let wanted=null;
  const keepId=(map,letter,value)=>{const id=letter+(++ids);map.set(id,value);if(map.size>160)map.delete(map.keys().next().value);return id};
  function offer(p){
    if(offered.has(p))return offered.get(p);
    for(const [,u] of p.links||[])links.add(u);while(links.size>900)links.delete(links.values().next().value);
    const host=new URL(p.url).hostname.replace(/^www\./,''),source={title:host==='github.com'?p.title:host,href:p.url,live:true};
    const sets=(p.numbers||[]).map(n=>{const items=nodes(n.items);if(items.length<2)return;const all=items.reduce((s,i)=>s+i.v,0);
      return {data:keepId(numbers,'d',{...n,items,source,base:/^files/.test(n.title)?p.base:undefined}),what:n.title,unit:n.unit,total:Math.round(all*100)/100,...(n.files?{files:n.files}:{}),largest:[...items].sort((a,b)=>b.v-a.v).slice(0,9).map(i=>i.n+(i.c?'/':'')+' '+Math.round(i.v*100)/100)}}).filter(Boolean);
    const pics=(p.pictures||[]).map(([alt,url,opens,own])=>{if(opens)links.add(opens);return {picture:keepId(media,'m',{id:pictures.name(url),url,title:alt||p.title,author:host,license:'',href:p.url,guest:true,...(own?{own:true}:{}),opens:opens!==p.url?opens:undefined}),shows:alt||'(no description)',...(opens&&opens!==p.url?{itsPage:opens}:{})}});
    // Goods a page lists for programs are real things here: they can be shown, opened and gathered.
    for(const t of p.things||[])shelf.set(t.id,{...t,from:'web'});
    const out={page:p.url,title:p.title,...(p.about?{about:p.about}:{}),...(p.things?.length?{goods:{count:p.things.length,first:p.things.slice(0,8).map(t=>t.name+(t.price!==undefined?' '+t.price+' '+t.currency:'')+' (id '+t.id+')'),note:'This page lists real goods with pictures. Show them as a place the viewer can look through: {"place":{"pages":[["label","'+p.url+'"]],"basket":true}}; further pages of the same shop that this page links to may be further tabs. Single ones go into a step as "items":["id"].'}}:{}),text:p.text,...(sets.length?{numbers:sets}:{}),...(pics.length?{pictures:pics}:{}),...(p.links?.length?{links:p.links.slice(0,24).map(([n,u])=>n+' '+u)}:{})};
    offered.set(p,out);out.source=undefined;Object.defineProperty(out,'ground',{value:source,enumerable:false});
    return out;
  }
  // Where a model may go: where the viewer or a page has pointed, or the front
  // of any public address. Nothing long or with a query can carry words outside.
  function allowed(raw){
    const u=webTools.address(raw);
    // An address made from a page of the open web the owner added (entrypoints) counts as given by the owner.
    if(links.has(u.href)||links.has(raw)||steer.fits(u.href))return u.href;
    if(u.search||u.href.length>180)throw Error('An address with a query is only followed if a page or the viewer gave it');
    return u.href;
  }
  // Pages that were found for an answer show what it is about. Their pictures are
  // kept at hand for its steps: nobody has to be asked for them again.
  let nearby=[];
  function keepNear(p){for(const x of (offer(p).pictures||[]).slice(0,4)){const m=media.get(x.picture);if(m&&!nearby.some(o=>o.id===m.id))nearby.push({...m,opens:undefined})}nearby=nearby.slice(-12)}
  // The weather of a place, kept ten minutes by its name: a second question about it answers at once and asks nobody.
  // Its credit is live data, not an encyclopedia ("live" keeps the page from calling it Wikipedia).
  // Open-Meteo is asked only through a fetch that knows no other host.
  const meteo=guard(reach,['open-meteo'],fetcher);
  const skies=new Map(),openMeteo={...reach.creditOf('open-meteo'),live:true};
  async function weatherAt(place,signal){
    const key=place.toLowerCase(),had=skies.get(key);
    if(had&&Date.now()-had.at<extensions.value('weather','keep')*60000)return had.facts;
    const facts=await forecast(place,{fetcher:meteo,signal,language,reach,locate:(q,o)=>locate(q,{...o,fetcher:meteo,reach})});
    skies.delete(key);skies.set(key,{at:Date.now(),facts});if(skies.size>40)skies.delete(skies.keys().next().value);
    return facts;
  }
  // Lines of a real city come from the open map, kept a month on disk (transit.js); a busy map is not asked again at once.
  // Whatever shows them carries the map's credit, put on by code.
  networks??={network:(place,o)=>transitData.network(place,{...o,fetcher:guard(reach,['overpass'],fetcher),reach,radius:extensions.value('transit','radius'),locate:(q,x)=>locate(q,{...x,fetcher:meteo,reach})}),known:(place,o)=>transitData.known(place,{...o,radius:extensions.value('transit','radius')})};
  const osm={...reach.creditOf('overpass'),live:true};
  async function look4(need,signal){
    status('web')('asked',0);
    try{
      if(typeof need.transit==='string'){
        const place=text(need.transit,80);if(!place)throw Error('No place named');
        const mode=transitData.modes.includes(need.mode)?need.mode:extensions.value('transit','mode');
        let net;try{net=await networks.network(place,{mode,signal,language})}catch(error){return {transitFor:place,mode,found:false,note:'The open map could not answer now ('+error.message+'). Do not draw this network or say its numbers; show the city another way and offer to try later.'}}
        if(!net)return {transitFor:place,mode,found:false,note:'No '+mode.replace('_',' ')+' lines are known around this place on the open map. Never draw or invent them: ask which city they mean, or show it another way.'};
        return {transit:transitData.facts(net),note:'Real lines and stations from OpenStreetMap. Every number, name and colour you say comes from here. Show the network on a step with "transit":{"place":"'+place+'","mode":"'+mode+'","stress":[up to 3 lines the sentence is about],"names":[up to 12 stations it names]}.'};
      }
      if(typeof need.weather==='string'){
        const place=text(need.weather,80);if(!place)throw Error('No place named');
        const facts=await weatherAt(place,signal);
        if(!facts)return {weatherFor:place,found:false,note:'No place of this name is known. Ask the viewer in one step which place they mean; say nothing about its weather.'};
        const {source,...rest}=facts,out={weatherAt:rest,note:'Measured and forecast now. Every number on the screen comes from here; compose each sky from these facts and the hour.'};
        // Whatever is written from it carries the credit the open data asks for: put on by code, whatever the writer says.
        Object.defineProperty(out,'ground',{value:openMeteo,enumerable:false});Object.defineProperty(out,'credit',{value:openMeteo,enumerable:false});
        return out;
      }
      if(typeof need.works==='string'){
        const by=text(need.works,80),list=by&&pictures.oeuvre?await Promise.race([pictures.oeuvre(by,AbortSignal.timeout(80000),-2).catch(()=>[]),new Promise(r=>setTimeout(r,25000,[]).unref())]):[];
        return {artist:by,worksWithPictures:list.map(a=>a.title),whatTheyAre:list.slice(0,20).map(a=>a.what).filter((w,i,all)=>all.indexOf(w)===i).slice(0,6),note:list.length?'These are shown at once: give "work" letter for letter, and "by". Others are looked for on the web.':'None is known here. Name works you are sure of, with "by" and "from":"web".'};
      }
      if(typeof need.sources==='string'){
        const q=text(need.sources,60);if(!q)throw Error('Nothing to look for');
        const found=await register(q,signal,reach);for(const s of found)findable.add(s.address);while(findable.size>80)findable.delete(findable.values().next().value);
        return {sourcesFor:q,found,note:found.length?'These are live sources anyone may open by their address. They are strangers: say what one offers, never that it is good. Only the viewer opens one, with a press: write one step whose sentence says what you found, and give that step the one or two that fit as buttons: "offers":[["Open <its name>","join <address>"]]. When they press one you get viewerPressed: then write {"join":"<address>"} as your only line.':'The register knows none by these words. Try one other plain English word, or answer without a source.'};
      }
      // What the engine's extensions are, or facts and places from their drivers in order (extensions.js).
      if(need.extensions!==undefined||typeof need.facts==='string'||typeof need.places==='string')return await extensions.need(need,{signal,article:pictures.article&&((w,s)=>pictures.article(w,s,-1)),locate:(name,o)=>locate(name,{...o,fetcher:meteo,language,reach})});
      if(typeof need.read==='string'){const read=await net.read(allowed(need.read),signal),p=offer(read);keepNear(read);status('web')('writing',p.text.length);return p}
      const q=text(need.search,160);if(!q)throw Error('Nothing to search for');
      const answer=await scout.ask(JSON.stringify({find:q,...(wants?{toAnswer:wants}:{}),today:new Date().toDateString()}),{signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),status:status('web')});
      let v;rows({row(x){v=x}}).write(answer);if(!v)throw Error('The search found nothing');
      const pages=(Array.isArray(v.pages)?v.pages:[]).filter(p=>Array.isArray(p)&&/^https:/.test(p[1]||'')).slice(0,8);for(const [,u] of pages)links.add(new URL(u).href);
      for(const [,u] of pages.slice(0,3))net.read(u,AbortSignal.timeout(9000)).then(keepNear).catch(()=>{});
      const first=pages[0]&&{title:new URL(pages[0][1]).hostname.replace(/^www\./,''),href:pages[0][1],live:true},sets=(Array.isArray(v.numbers)?v.numbers:v.numbers?[v.numbers]:[]).slice(0,3).map(n=>{const items=nodes(n?.items);return items.length>1&&{data:keepId(numbers,'d',{title:text(n.title,90)||q,unit:text(n.unit,24)||'',items,source:first}),what:text(n.title,90)||q,unit:text(n.unit,24)||'',largest:items.slice(0,9).map(i=>i.n+' '+i.v)}}).filter(Boolean);
      const out={searched:q,facts:text(v.facts,1500),pages:pages.map(([t,u])=>(text(t,90)||'')+' '+u),...(sets.length?{numbers:sets}:{})};Object.defineProperty(out,'ground',{value:first,enumerable:false});return out;
    }finally{status('web')('idle',0)}
  }
  const translate=hire({name:'words',model:()=>names.eye||'gpt-6.1-terra',system:voices.translate});
  const glance=hire({name:'look',model:()=>names.eye||'gpt-6.1-terra',system:voices.glance});
  const closer=hire({name:'closer',model:()=>names.eye||'gpt-6.1-terra',system:voices.closer});
  // answering: Hand at work on the viewer's words. waited: the viewer has just spoken or come, and Mind has written
  // nothing since; its first batch is asked for with low effort, as they wait for it, and every later one with its usual care.
  let waited=true,opening=-1;
  let answering=null;
  // earlier: what was told at the end of the last run, in words, for the writers only. hourly: scenes written for the hour of an opening.
  let earlier=[],last=[];const hourly=new Set();
  let steps=[],serial=0,air=-1,era=0,writing=null,online=false,language='en',untold=[],misses=0,retry;
  const shelf=new Map(); // real things the source has shown, by id
  let did=[],basket=[],rethink; // what the viewer does is part of every thought
  // How the screen looks. The viewer's wish stays until they change it.
  let look=looks.start(saved),aside=[],looked=-1;
  const screen=()=>{const {mine,...rest}=look;return rest};
  // A source's own colours, found once in the background. Its places wear them.
  let brand;
  function dress(){
    if(!source)return;
    const of=source;brand=undefined;
    const title=hostOf(info);
    brands(source.url,{references,reach}).then(found=>{
      if(!found||source!==of)return;
      brand=found;if(debug)console.log('brand:',found.accent,'from',found.from);
      // Only what came from this source wears its colours.
      for(const s of steps)if((s.place||s.card||s.brief)&&(!s.source?.title||s.source.title===title))change(s,{brand});
    }).catch(error=>{if(debug)console.log('brand:',error.message)});
  }
  dress();
  const branded=()=>brand?{brand:{accent:brand.accent,...(brand.ground?{ground:brand.ground}:{}),from:brand.from}}:{};
  function relook(patch,who){
    if(who==='mind'&&patch!=='default')patch=Object.fromEntries(Object.entries(patch).filter(([k])=>!look.mine.includes(k)));
    if(who==='mind'&&(patch==='default'||!Object.keys(patch).length))return;
    // Dark or light, asked for by the viewer, is a plain screen: a ground they asked for before gives way to it.
    if(who!=='mind'&&patch!=='default'&&patch.theme&&!('ground' in patch)&&look.mine.includes('ground'))look={...look,ground:null,mine:look.mine.filter(k=>k!=='ground')};
    const mine=look.mine;look=looks.merge(look,patch);if(who==='mind')look.mine=mine;
    if(who!=='mind')note(patch==='default'?'asked for the screen as it was at first':'changed how the screen looks: '+JSON.stringify(patch));
    publish('look',look);
  }
  const lives=new Map(); // step id -> AbortController for its unfinished work
  const status=role=>(phase,bytes)=>publish('pulse',{role,phase,bytes});
  const ahead=()=>steps.length?steps.filter(s=>s.id>air).length:0;
  const brief=s=>({focus:s.focus,say:s.say,...(s.code?{code:s.code.text.slice(0,240)}:{}),...(s.list?{list:s.list.rows.map(r=>r.filter(Boolean).join(': ')).join('; ').slice(0,240)}:{}),...(s.photo?.tour?{also:s.photo.tour.map(t=>t.say).join(' ')}:{}),...(s.dial?{dial:s.dial.name+': '+valueOf(s.dial)}:{}),...(s.versus?{curtain:s.versus.labels.join(' / ')}:{})});
  const valueOf=d=>d.stops?d.stops[d.at]:d.at+(d.unit?' '+d.unit:'');
  // ---- What this is all about. Models forget: a conversation is cut when the
  // viewer speaks, and after a number of turns. The understanding lives here
  // instead, one for all roles, and goes along with every question.
  const asked=[],unseen=[],walked=new Set();let wants,closed=false;
  const heardFrom=words=>{if(!words)return;asked.push(words.slice(0,240));if(asked.length>5)asked.shift()};
  const context=role=>({
    now:new Date().toLocaleString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+', '+Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...(asked.length?{conversation:{viewerSaid:asked,...(wants?{wants}:{})}}:{}),
    ...(role.fresh!==false&&(steps.length||earlier.length)?{toldSoFar:[...earlier,...steps.filter(s=>!s.card&&!s.brief).map(brief)].slice(-14)}:{}),
    ...(unseen.length?{noPictureFoundFor:unseen.slice(-6)}:{}),
    // A picture whose parts are already being walked needs no more steps about it.
    ...(walked.size?{pictureAlreadyWalked:[...walked].slice(-3).map(w=>w+': its parts are on the screen one after another now. Your next step moves on to another picture: another work, the person, the place, the time, a cause or a consequence.')}:{})});
  const plainFocus=f=>String(f||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').replace(/^(the|an?) /,'').trim(),sameFocus=(a,b)=>!!plainFocus(a)&&plainFocus(a)===plainFocus(b);
  // The same thing said again in other words, with nothing new to count.
  const gist=t=>new Set((String(t).toLowerCase().match(/[\p{L}]{4,}|\d+(?:[.,]\d+)?/gu)||[]).map(w=>/\d/.test(w)?w:w.slice(0,5)));
  function saidAlready(say,among=[...earlier,...steps].slice(-16)){
    const a=gist(say);if(a.size<4)return;
    return among.find(s=>{const b=gist(s.say),both=[...a].filter(w=>b.has(w));return both.length>=4&&both.length/Math.min(a.size,b.size)>=.7&&[...a].every(w=>!/\d/.test(w)||b.has(w))});
  }

  // Several shots of one thing by one author count once, as long as others exist.
  // Of such shots, the one its source says is larger stands first.
  const kin=p=>(p.author+'|'+p.title).toLowerCase().replace(/[\d#()-]+/g,'').trim().slice(0,34),pixels=p=>p?.px?p.px.w*p.px.h:0;
  function differing(list,most){
    const seen=new Map(),first=[],rest=[];
    for(const p of list){if([...first,...rest].some(q=>q.id===p.id))continue;const k=kin(p),had=seen.get(k);
      if(!had){first.push(p);seen.set(k,p)}else if(pixels(p)>pixels(had)){first[first.indexOf(had)]=p;rest.push(had);seen.set(k,p)}else rest.push(p)}
    return [...first,...rest].slice(0,most);
  }
  // Among pictures that name the subject equally well, those whose own words touch what the sentence says of it come first:
  // the curled-up pangolin for a pangolin that curls up. Everything else keeps its place, photographs before sheets.
  function telling(list,step){
    const plain=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase(),stems=t=>new Set((plain(t).match(/[\p{L}]{4,}/gu)||[]).map(w=>w.slice(0,5).replace(/s$/,'').slice(0,4))),own=stems(step.see),said=[...stems(step.say)].filter(w=>!own.has(w));
    if(!said.length||list.length<2)return list;
    const touch=p=>{const has=stems(p.title);return said.filter(w=>has.has(w)).length};
    return list.map((p,i)=>({p,i,at:(p.sure?0:200)+(p.flat?100:0)-Math.min(9,touch(p))})).sort((a,b)=>a.at-b.at||a.i-b.i).map(x=>x.p);
  }
  // Copies of one picture, or of one work of art, are compared by their real size: the largest takes the place of
  // the first of them, so it is looked at first. A different picture never moves, however large it is.
  // first: copies from a driver the writer or the owner put first come before larger ones.
  function largest(usable,same,first=()=>false){
    const out=[...usable],groups=new Map(),area=x=>x.size?x.size.w*x.size.h:0;
    usable.forEach((x,i)=>{const k=same(x);if(k!=null)(groups.get(k)||groups.set(k,[]).get(k)).push(i)});
    for(const at of groups.values()){const by=at.map(i=>usable[i]).sort((a,b)=>first(b)-first(a)||area(b)-area(a));at.forEach((i,n)=>out[i]=by[n])}
    return out;
  }
  // Other copies of a work by its title and maker: the open museums' (only those that name it) and the open archive's (Eye judges those).
  async function copies(step,signal){
    const who=step.artist?step.artist.split(' ').at(-1)+' ':'';
    const [held,hung]=await Promise.all([pictures.house?pictures.house('museum',who+step.work,signal,step.id).then(l=>l.filter(p=>pictures.names?.(p,step.work,step.artist)),()=>[]):[],pictures.archive?pictures.archive(who+step.work,signal,step.id).catch(()=>[]):[]]);
    return [...held,...hung];
  }
  // A copy from another edition of the encyclopedia is credited to that edition's article.
  const workOf=(a,by)=>({id:pictures.name(a.image.url),url:a.image.url,ratio:a.image.ratio,title:a.title,author:by||/\bby ([^,;()]+)$/i.exec(a.what||'')?.[1]?.trim()||'',license:'',href:a.image.href||a.href,work:true});
  const boxed=b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1000)&&b[2]>15&&b[3]>15?b.map(v=>v/1000):undefined;
  // The open web, as a model finds it: pages about exactly this subject, and the pictures they bring.
  // Code only reads them, credits the page and lets Eye judge; which pages, the model decides.
  async function fromWeb(step,signal){
    step.webbed=true;
    const subject=step.work?step.work+(step.artist?' by '+step.artist:''):step.see||step.focus;
    let pages=[];
    if(/^https:/.test(step.web||''))pages=[step.web];
    else{
      const answer=await scout.ask(JSON.stringify({find:subject+(step.web&&step.web!=='web'?' site:'+step.web:''),want:'2-4 pages that show a large photograph or image of exactly this, its own page first (the museum, the maker, the observatory, the project)'}),{signal:AbortSignal.any([signal,AbortSignal.timeout(40000)]),status:status('web')});
      let v;rows({row(x){v=x}}).write(answer);
      pages=(Array.isArray(v?.pages)?v.pages:[]).filter(p=>Array.isArray(p)&&/^https:/.test(p[1]||'')).map(p=>p[1]).slice(0,3);
    }
    for(const u of pages)try{links.add(new URL(u).href)}catch{}
    const read=await Promise.all(pages.map(u=>net.read(allowed(u),AbortSignal.any([signal,AbortSignal.timeout(12000)])).then(offer).catch(()=>null)));
    const out=[];
    for(const p of read)for(const x of (p?.pictures||[]).slice(0,4)){const m=media.get(x.picture);if(m&&!out.some(o=>o.id===m.id))out.push({...m,opens:undefined})}
    if(debug)console.log('web pictures for',subject+':',out.length,'from',pages.join(' '));
    // A page of the open archive is no author: the archive says whose the file is, and under what licence.
    return pictures.credited&&out.some(p=>/^https:\/\/commons\.wikimedia\.org\/wiki\/File/.test(p.href||''))?pictures.credited(out.slice(0,6),signal,step.id):out.slice(0,6);
  }
  // Where the best pictures are is the model's call: a quick open collection, the open web, a site it knows, or a page.
  function whence(step,from){
    const where=typeof from==='string'?from.trim():'';
    if(['nasa','nature','museum','art','design','science'].includes(where))step.house=where;
    else if(where==='web')step.web='web';
    else if(/^https:\/\/[^\s?#]{8,170}$/.test(where))try{step.web=webTools.address(where).href;links.add(step.web)}catch{}
    else if(/^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)\/?$/i.test(where))step.web=/^(?:https?:\/\/)?(?:www\.)?([^/]+)/i.exec(where)[1].toLowerCase();
  }
  // The same subject is looked for once; two steps about one painting share what was found.
  const searched=new Map();
  function web(step,signal){
    const key=[step.work||step.see||step.focus,step.artist,/^https:/.test(step.web||'')?step.web:step.web==='web'?'':step.web].join('|').toLowerCase();
    if(!searched.has(key)){searched.set(key,fromWeb(step,signal).then(list=>{if(!list.length)searched.delete(key);return list},error=>{searched.delete(key);throw error}));if(searched.size>60)searched.delete(searched.keys().next().value)}
    else step.webbed=true;
    return searched.get(key).catch(error=>{if(debug&&!signal.aborted)console.log('web:',step.see||step.work,error.message);return []});
  }
  // Two scenes in a row never show the same picture: drawn again, it looks like a stall.
  // One about the same work that is still being looked at will be a close view of it, or nothing: the one beyond it counts.
  const unsure=(step,s)=>step.work&&s.photo===undefined&&sameFocus(s.work,step.work);
  const taken=(step,id)=>!!id&&[steps.findLast(s=>s.id<step.id&&!unsure(step,s)),steps.find(s=>s.id>step.id&&!unsure(step,s))].some(s=>s?.photo?.id===id||s?.versus?.photo.id===id);
  // The same picture whole among the five scenes before this one, or after it: how many scenes of something else stand
  // between, or null. A work still being looked for may yet be left out, so it does not count as one.
  function wholeNear(step,id){
    const sure=steps.filter(s=>s!==step&&!unsure(step,s)),others=list=>{const n=list.findIndex(s=>s.photo?.id===id&&!s.photo.crop);return n<0?Infinity:list.slice(0,n).filter(s=>s.photo?.id!==id&&!(s.work&&!s.photo)).length};
    const n=Math.min(others(sure.filter(s=>s.id<step.id).slice(-5).reverse()),others(sure.filter(s=>s.id>step.id).slice(0,5)));
    return n===Infinity?null:n;
  }
  // Only the first step of a reply is what the viewer sits waiting for; the rest have time to look further.
  const awaited=step=>step.from==='hand'&&!steps.some(s=>s!==step&&s.era===step.era&&s.from==='hand'&&s.id<step.id);
  const refused=new Map(); // subject -> pictures that did not serve it
  // No good picture of the thing itself: then of what it belongs to, which the writer has named.
  async function broader(step,signal){
    if(!step.near&&nearby.length){
      step.near=true;const lately=new Set(steps.filter(s=>s!==step&&s.id>step.id-9).map(s=>s.photo?.id)),no=refused.get(step.see?.toLowerCase()),list=nearby.filter(p=>!lately.has(p.id)&&!no?.has(p.id)).reverse().slice(0,4);
      if(list.length){step.offered=list;return true}
    }
    if(!step.or||step.broad)return false;
    step.broad=true;const list=await pictures.search(step.or,signal,step.id).catch(()=>[]);
    if(!list.length)return false;
    step.offered=list;return true;
  }
  async function illustrate(step,search,signal){
    // The article's text and the names of its pictures come in one answer, so the check of the sentence costs no question of its own.
    const proof=step.wiki?!step.work&&pictures.intro?.(step.wiki)||pictures.article(step.wiki,signal,step.id).catch(()=>null):null;
    // A work of art stands whole on the page; library.js marks the other sheets (prints, drawings, maps) and the museums' pictures.
    const given=p=>pictures.share(step.work&&!p.own?{...p,flat:true}:p);
    const art=step.work&&!step.denied?await pictures.work(step.work+(step.artist?'\t'+step.artist:''),signal,step.id,language).catch(error=>{if(debug)console.log('work:',step.work,error.message);return null}):null;
    // Its own picture has been asked for; now the artist's other works, for the thoughts that come next.
    if(step.artist)oeuvreOf(step.artist,step.id+.5);
    let invited=step.guest&&media.get(step.guest);
    // A thumbnail stands for a page of its own, where the picture is in full.
    if(invited?.opens){const p=await net.read(invited.opens,AbortSignal.any([signal,AbortSignal.timeout(7000)])).catch(()=>null),full=p?.pictures?.[0];if(full)invited={...invited,opens:undefined,id:pictures.name(full[1]),url:full[1],title:p.title||invited.title,href:p.url}}
    const lately=new Set(steps.filter(s=>s!==step&&s.id>step.id-9).map(s=>s.photo?.id).filter(Boolean)),fresh=l=>{const f=l.filter(p=>!lately.has(p.id));return f.length?f:l};
    // First whoever knows the subject best, then the encyclopedia's own pictures
    // of it, and only then the general library, which answers a limited number a day.
    let list=[];
    // A picture of a curtain is never taken loosely, as one of the same kind.
    const curtain=step.pair?step.pair.labels[0]:step.host?step.host.pair.labels[1]:null,loose=!!step.offered&&!curtain&&!step.usual;delete step.usual;if(step.offered){list=step.offered;delete step.offered}
    else if(!art?.image&&!invited){
      // The model named a place on the web: it is asked first.
      if(step.web&&!step.webbed)list=await web(step,signal);
      // A work without an article of its own may still hang in the open archive. Eye knows whether it is the one.
      if(step.work&&!list.length)list=await copies(step,signal);
      const enough=()=>step.work&&list.length||fresh(list).filter(p=>!lately.has(p.id)).length>=2;
      if(step.close&&pictures.closeup)list=await pictures.closeup(step.see,signal,step.id).catch(()=>[]);
      if(step.house&&pictures.house&&!step.work){
        const at=q=>pictures.house(step.house,q,signal,step.id).catch(error=>{if(debug)console.log(step.house,error.message);return []});
        list=[...list,...await at(step.see)];
        // A naturalist knows a creature by one name only: the article's, if not the writer's.
        if(step.house==='nature'&&list.length<2&&step.wiki&&step.wiki.toLowerCase()!==step.see.toLowerCase())list=[...list,...await at(step.wiki)];
      }
      const general=async()=>{step.general=true;return await (typeof search==='function'?search(signal,step.id):search)||[]};
      if(!enough())list=[...list,...await general()];
      if(!enough()&&pictures.shelf)list=[...list,...pictures.shelf(step.see)];
      if(!list.length&&!step.work&&!step.near&&nearby.length&&await broader(step,signal))return illustrate(step,search,signal);
      if(!list.length&&pictures.nearest&&!step.work)list=await pictures.nearest(step.see,signal,step.id).catch(()=>[]);
      // What no collection has, a model looks for on the open web, if there is time to wait for it.
      if(!list.length&&!step.webbed&&!step.or&&(!awaited(step)||step.work))list=await web(step,signal);
      // Sources rest and recover. What is written ahead has the time to ask once more.
      if(!list.length&&!step.asked&&!awaited(step)){
        step.asked=true;await new Promise(r=>{const t=setTimeout(r,14000);signal.addEventListener('abort',()=>{clearTimeout(t);r()},{once:true})});signal.throwIfAborted();
        return illustrate(step,()=>pictures.search(step.see,signal,step.id,step.wiki).catch(()=>[]),signal);
      }
    }
    // What Eye has refused for this subject is not brought to it again.
    const no=refused.get(step.see?.toLowerCase());if(no&&!step.work)list=list.filter(p=>!no.has(p.id));
    if(!list.length&&!art?.image&&!invited&&!step.work&&await broader(step,signal))return illustrate(step,search,signal);
    const found=art?.image?[workOf(art,step.artist)]:invited?[invited]:differing(telling(fresh(list),step),step.from==='hand'?Math.min(3,extensions.value('pictures','seen')):extensions.value('pictures','seen'));
    signal.throwIfAborted();
    // Nothing from a public library is shown before Eye has looked at it. While
    // the viewer waits for an answer, the fact check does not hold the picture.
    const article=art||step.work&&await proof||await Promise.race([proof,new Promise(r=>setTimeout(r,step.from==='hand'?250:5000,null).unref())]);
    if(step.work&&!found.length)return without(step);
    if(!found.length&&!article)return bare(step);
    // None of these serves. The same words again first, in what has not been asked yet and among those not looked at; only
    // then something wider that the writer named, and at last the open web. A form is sculpted when all that is used up.
    async function another(){
      if(curtain)return false;
      const tried=new Set(found.map(p=>p.id)),no=refused.get(step.see?.toLowerCase()),untried=l=>l.filter((p,i)=>!tried.has(p.id)&&!no?.has(p.id)&&l.findIndex(q=>q.id===p.id)===i);
      if(!step.second&&pictures.nearest){
        step.second=true;
        // A collection named by the writer had enough to look at, and the usual sources were not asked at all, or an article
        // had only its own picture ready: now they are asked.
        if(!step.general||found.some(p=>p.later)){step.general=true;const usual=untried(await pictures.search(step.see,signal,step.id,step.wiki).catch(()=>[]));signal.throwIfAborted();if(usual.length){step.second=false;step.offered=usual;step.usual=true;return true}}
        const left=untried(differing(telling(fresh(list),step),12)),sure=left.filter(p=>p.sure),more=sure.length>1?[]:untried(await pictures.nearest(step.see,signal,step.id).catch(()=>[]));
        signal.throwIfAborted();const other=untried([...sure,...more.filter(p=>p.sure),...more,...left]);
        if(other.length){step.offered=other;return true}
      }
      if(await broader(step,signal))return true;
      if(step.webbed||awaited(step))return false;
      const other=untried(await web(step,signal));if(!other.length)return false;
      step.offered=other;return true;
    }
    const files=await Promise.all(found.map(p=>pictures.file(p).catch(()=>null)));
    signal.throwIfAborted();
    // Garbage in, garbage out: a picture the screen would have to blow up is left out.
    // A work of art, or the very picture a page was opened for, may be a little smaller.
    let usable=found.map((p,i)=>({p,file:files[i]})).filter(x=>{
      if(!x.file)return false;if(x.p.logo)return true;const d=pictures.size?.(x.file);if(!d)return !x.p.guest;
      x.size=d;const long=Math.max(d.w,d.h),short=Math.min(d.w,d.h);
      // Works still under copyright exist in the encyclopedia only as small copies: better small than unseen.
      if(step.work)return long>=240&&short>=160;
      // The very picture the viewer gave the address of is shown whatever its size.
      if(x.p===invited)return invited.own?long>=160&&short>=120:long>=800&&short>=500;
      // Each picture of a curtain fills only half the frame, and old photographs are small: 640 px is enough there.
      return (step.pair||step.host)?long>=640&&short>=360:long>=extensions.value('pictures','minLong')&&short>=extensions.value('pictures','minShort');
    });
    // A work named with its maker, whose own article was found, is that work: its picture is shown now, whole. Eye looks
    // at it all the same, and then adds what it saw, brings a better copy, or takes it back. Only the first scene about
    // it: a second one near it would show the same picture again, or become a stop in it, and that waits for Eye.
    const again=()=>steps.some(s=>s!==step&&s.id>=air&&(s.photo?.id===found[0].id||s.id<step.id&&s.work&&sameFocus(s.work,step.work)));
    if(step.artist&&art?.image&&usable[0]?.p===found[0]&&!step.photo&&!again()&&wholeNear(step,found[0].id)===null&&pictures.own?.(art,step.work,step.artist)){
      step.early=true;if(debug)console.log('#'+step.id,step.work,'| shown from its own article');
      change(step,{photo:{...given(found[0]),marks:[],part:false},source:{title:art.title,href:art.href}});
    }
    // The encyclopedia's copy of a work is often small (a work under copyright, an old upload). Before it is settled for,
    // the same work is looked for larger in the open collections and the archive; the viewer who waits, waits briefly.
    // A driver brought for pictures and put first is asked for the work even when the encyclopedia's copy is large enough.
    const chosen=new Set(extensions.preferred('pictures').filter(id=>extensions.brought.some(d=>d.id===id)));
    if(step.work&&art?.image&&usable.length===1&&usable[0].size&&(Math.max(usable[0].size.w,usable[0].size.h)<extensions.value('pictures','larger')||chosen.size)){
      const was=usable[0].size,long=Math.max(was.w,was.h),wait=new Promise(r=>setTimeout(r,awaited(step)?8000:40000,[]).unref());
      const more=(await Promise.race([copies(step,signal),wait])).filter(p=>p.id!==usable[0].p.id).slice(0,3),got=await Promise.all(more.map(p=>pictures.file(p).catch(()=>null)));signal.throwIfAborted();
      more.forEach((p,i)=>{const d=got[i]&&pictures.size?.(got[i]);if(d&&(chosen.has(p.from)?Math.max(d.w,d.h)>=240&&Math.min(d.w,d.h)>=160:Math.max(d.w,d.h)>=Math.max(extensions.value('pictures','larger'),long*1.25)&&Math.min(d.w,d.h)>=Math.min(was.w,was.h))&&usable.length<4)usable.push({p,file:got[i],size:d})});
      if(debug)console.log('#'+step.id,step.work,'| small copy',was.w+'x'+was.h,'| larger copies:',usable.length-1);
    }
    if(debug&&usable.length<found.length)console.log('#'+step.id,step.see,'| too small or missing:',found.filter(p=>!usable.some(x=>x.p===p)).map(p=>{const f=files[found.indexOf(p)],d=f&&pictures.size?.(f);return (p.title||'').slice(0,30)+' '+(d?d.w+'x'+d.h:f?'?':'no file')}).join(' / '));
    // Whoever is not waited for has the time to look for a larger copy; Eye compares them.
    if(step.work&&usable.length&&!step.webbed&&!awaited(step)&&usable.every(x=>x.size&&Math.max(x.size.w,x.size.h)<800)){
      const more=(await web(step,signal)).slice(0,3),got=await Promise.all(more.map(p=>pictures.file(p).catch(()=>null)));signal.throwIfAborted();
      more.forEach((p,i)=>{const d=got[i]&&pictures.size?.(got[i]);if(d&&Math.max(d.w,d.h)>=800&&usable.length<4)usable.push({p,file:got[i],size:d})});
    }
    // Of copies of the same picture or work, the largest is looked at first. For a work, its own article's copy and
    // the collections' copies that name it are one work; the archive's are not known to be it, and keep their places.
    const ours=art?.image&&found[0];
    usable=largest(usable,x=>step.work&&(x.p===ours||pictures.names?.(x.p,step.work,step.artist))?'the work':kin(x.p),x=>chosen.has(x.p.from));
    // Pictures were found and not one could be fetched: whoever delivers them is down. The next source is asked before a form is made.
    if(!usable.length&&found.length&&!files.some(Boolean)&&!step.work&&!invited&&step.see&&pictures.next&&(step.unfetched||0)<2){
      step.unfetched=(step.unfetched||0)+1;
      const other=await pictures.next(step.see,found,signal,step.id).catch(()=>[]);signal.throwIfAborted();
      if(debug)console.log('#'+step.id,step.see,'| no file came, the next source has',other.length);
      if(other.length){step.offered=other;step.usual=true;return illustrate(step,()=>other,signal)}
    }
    if(step.work&&!usable.length){if(!step.webbed){const other=await web(step,signal);if(other.length){step.offered=other;return illustrate(step,()=>other,signal)}}return without(step)}
    // What was found is too small for the screen: that is no answer either. Eye is not asked about nothing.
    if(!usable.length&&found.length&&!step.work&&!invited&&await another())return illustrate(step,search,signal);
    if(debug&&!usable.length)console.log('no picture for',step.see);
    const shaping=usable.length?null:bare(step);
    const answer=await eye.ask([{type:'text',text:JSON.stringify({subject:step.see,...(step.broad?{orAtLeast:step.or}:{}),sentence:step.say,door:step.door,titles:usable.map((x,i)=>(i+1)+': '+x.p.title+(x.p.author?' - '+x.p.author:'')+(x.size?' ('+x.size.w+'x'+x.size.h+' px)':'')),...(step.work?{artwork:step.work+(step.artist?' by '+step.artist:''),pictureFrom:art?art.title+', '+art.what:found[0]?.guest?'pages on the web':'a photo library'}:{}),...(step.close?{close:true}:{}),...(loose?{loose:true}:{}),...(curtain?{state:curtain}:{}),...(invited?{fromPage:invited.title+' - '+invited.author}:{}),
      article:article?.text||'(no article)'})},...usable.map(x=>({type:'localImage',path:x.file}))],{signal,status:status('eye')});
    let seen;rows({row(v){seen=v}}).write(answer);
    if(!seen)return;
    // Half of a curtain is taken only when Eye says plainly that it shows the thing as it was or is at that moment.
    const pick=curtain&&seen.shows!=='yes'?undefined:usable[seen.pick-1];
    if(!pick&&!step.work&&step.see){const k=step.see.toLowerCase(),no=refused.get(k)||new Set();usable.forEach(x=>no.add(x.p.id));refused.delete(k);refused.set(k,no);if(refused.size>80)refused.delete(refused.keys().next().value)}
    if(debug)console.log('#'+step.id,step.see,'| Eye picked',seen.pick,'of',usable.length,usable.map(u=>u.p.title.slice(0,30)).join(' / '),'| true:',seen.true);
    if(pick&&taken(step,pick.p.id)){
      const other=usable.map(x=>x.p).filter(p=>!taken(step,p.id)&&p.id!==pick.p.id);
      if(debug)console.log('#'+step.id,'the step next to it shows the same picture:',pick.p.title.slice(0,40));
      if(!step.work&&!step.dodged&&other.length){step.dodged=true;step.offered=other;return illustrate(step,()=>other,signal)}
      if(!curtain&&!invited&&await gather(step,pick.p,seen,signal,article))return;
      if(step.work)return without(step);
      change(step,{photo:null});return bare(step);
    }
    // Refused by Eye: it leaves a scene nobody has seen yet, and the article's picture is not brought again.
    if(step.work&&!pick&&art?.image){step.denied=true;if(step.early&&step.id>air)change(step,{photo:null,source:null});step.early=false}
    if(step.work&&!pick){if(!step.webbed){const other=await web(step,signal);if(other.length){step.offered=other;return illustrate(step,()=>other,signal)}}return without(step)}
    // Two steps prepared at the same moment may choose the same photograph.
    if(pick&&!step.work&&!invited&&!step.retried&&steps.some(s=>s!==step&&s.id<step.id&&s.id>step.id-9&&s.photo?.id===pick.p.id)){step.retried=true;return illustrate(step,search,signal)}
    // Seen whole a few scenes ago: now a part of it, closely. Without one it comes whole again only after two other scenes.
    if(pick&&!step.early&&!curtain&&!invited&&!pick.p.logo&&wholeNear(step,pick.p.id)!==null&&!await gather(step,pick.p,seen,signal,article)){
      const between=taken(step,pick.p.id)?0:wholeNear(step,pick.p.id)??2;
      if(debug)console.log('#'+step.id,between>=2?'the picture is shown whole again':'the same picture stood here just before',between,'scenes between');
      if(between<2){if(step.work)return without(step);change(step,{photo:null});return bare(step)}
    }else if(step.photo?.crop)return;
    // The page's own picture did not serve: look for another in the usual way.
    if(invited&&!pick){delete step.guest;return illustrate(step,()=>pictures.search(step.see||step.focus,signal,step.id,step.wiki).catch(()=>[]),signal)}
    if(!pick&&usable.length&&!step.work&&await another())return illustrate(step,search,signal);
    const marks=(Array.isArray(seen.marks)?seen.marks:[]).slice(0,step.close?3:2).map(m=>({at:point(m?.at),text:text(m?.text,32)})).filter((m,i,all)=>m.at&&m.text&&all.findIndex(o=>o.text===m.text)===i);
    // One picture may hold several things worth a look: each steps forward in its turn.
    const tour=pick&&!pick.p.logo&&!step.fig&&!step.list&&!step.code&&!step.form&&Array.isArray(seen.tour)?seen.tour.slice(0,3).map(t=>({part:boxed(t?.part),say:text(t?.say,130)})).filter(t=>t.part&&t.say&&!saidAlready(t.say)):[];
    // A picture the viewer gave the address of is a thing to look at whole, like a work on a wall.
    const patch=pick?{photo:{...given(pick.p),...(pick.p.own?{work:true}:{}),core:point(seen.core),door:point(seen.door),marks,part:pick.p.logo?false:boxed(seen.part)||(seen.part===null?false:undefined),...(seen.ground==='plain'?{plain:true}:{}),...(tour.length?{tour}:{})}}:usable.length?{photo:null}:{};
    // What was measured (a forecast) outranks what an encyclopedia says in general: its credit and its sentence stay.
    const measured=step.source===openMeteo;
    if(article&&!measured&&(seen.true==='yes'||art?.image&&pick))patch.source={title:article.title,href:article.href};
    if(seen.true==='no'&&!measured){
      const fixed=text(seen.fix,140);
      if(debug)console.log('corrected:',step.say,'->',fixed);
      if(fixed){patch.say=fixed;patch.source=article&&{title:article.title,href:article.href};patch.fig=null}
    }
    // The second picture of a curtain is only kept: its scene takes it when the first is there too.
    if(step.host){if(patch.photo)step.found=Object.fromEntries(Object.entries(patch.photo).filter(([k,v])=>v!==undefined&&!['marks','tour','part','door','plain'].includes(k)));return}
    // A good photograph takes the place of a form that nobody has seen yet.
    if(patch.photo&&step.insured&&step.id>air){patch.form=null;patch.shape=null}
    change(step,patch);
    // Shown before its author was known: the name follows as soon as the source tells it.
    if(pick?.p.later&&step.photo?.id===pick.p.id)pictures.credit?.(pick.p,lives.get(step.id)?.signal,step.id).then(p=>{
      if(p&&step.photo?.id===pick.p.id)change(step,{photo:{...step.photo,author:p.author,license:p.license,...(p.flat?{flat:true}:{})}});
    }).catch(()=>{});
    if(tour.length){const k=step.work||step.see;walked.delete(k);walked.add(k);if(walked.size>6)walked.delete(walked.values().next().value)}
    await (patch.photo===null?bare(step):shaping);
  }
  // What is built stands before a real picture. If none is found for it, the
  // picture that led here stays behind it.
  const alike=(a,b)=>{const {unhex,oklab}=looks.colours,[,p,q]=oklab(unhex(a)),[,r,t]=oklab(unhex(b));return Math.hypot(p-r,q-t)<.10};
  function lend(step){
    if(step.photo||!(step.fig||step.list||step.code||step.mech||step.form||step.build||step.solid||step.mechanism||step.shape))return;
    // Only a step's own picture is lent, and to two steps at most: the same photograph
    // behind a whole row of sentences is a stopped screen, not a flow.
    const from=steps.findLast(s=>s.id<step.id&&s.id>step.id-4&&s.era===step.era&&s.photo&&!s.photo.lent);
    if(!from||taken(step,from.photo.id)||steps.filter(s=>s!==step&&s.photo?.lent&&s.photo.id===from.photo.id).length>=2)return;
    // Another place is another picture: ash does not hang behind a hare.
    if(from.world&&step.world&&from.world.air!==step.world.air&&!alike(from.world.air,step.world.air))return;
    change(step,{photo:{...from.photo,marks:[],door:undefined,lent:true}});
  }
  // A thought about a part of a picture that stands next to it, or stood there a few scenes ago, is no repeat: it is a close view of that part, in the
  // same picture. Eye has pointed at what the sentence speaks of; whoever finds what to show when the viewer zooms in
  // gives the region around it. Code keeps it sharp, and away from what has been looked at closely already.
  // A region much smaller than the stop that holds it (under a third of its area) is no repeat of it but a closer look into it.
  const SHARP=900,SEEN=.5,CLOSER=1/3;
  async function gather(step,p,seen,signal,article){
    const say=text=>{if(debug)console.log('#'+step.id,text)},no=why=>{say('no close view: '+why);return false};
    const part=boxed(seen.part),mark=(Array.isArray(seen.marks)?seen.marks:[]).map(m=>point(m?.at)).find(Boolean),at=part?[part[0]+part[2]/2,part[1]+part[3]/2]:mark;
    if(!at)return no('no part named by Eye');
    const address=pictures.address?.(p.id)||p,file=await Promise.resolve(pictures.file(address)).catch(()=>null);
    if(!file)return no('the finder was not asked: no file of the picture');
    let failed;const out=await closer.ask([{type:'text',text:JSON.stringify({point:at.map(n=>Math.round(n*1000)),showing:step.work?step.work+(step.artist?' by '+step.artist:''):step.see,sentenceOnScreen:step.say,language})},{type:'localImage',path:file}],
      {signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),status:status('eye')}).catch(error=>{failed=error.message;return ''});
    signal.throwIfAborted();
    let got;rows({row(v){got=v}}).write(out);const box=boxed(got?.box);
    if(!box)return no(failed?'the finder failed: '+failed:'the finder answered nothing'+(got?' worth a closer look':''));
    // The size of the copy a close view is cut from. A small region gets more room around it, as long as it stays a part.
    const size=await Promise.resolve(pictures.sharp?.(p.id)).catch(()=>null)||pictures.size?.(file);signal.throwIfAborted();
    if(!size)return no('picture too small: its size is not known');
    const most=.66,long=(w,h)=>Math.max(w*size.w,h*size.h);let w=Math.min(Math.max(box[2],.09),most),h=Math.min(Math.max(box[3],.09),most);
    if(long(w,h)<SHARP){const k=SHARP/long(w,h);w=Math.min(w*k,most);h=Math.min(h*k,most)}
    if(long(w,h)<SHARP-1)return no('picture too small: '+size.w+'x'+size.h+' gives '+Math.round(long(w,h))+' px');
    const place=(c,n)=>Math.min(Math.max(c-n/2,0),1-n),crop=[place(box[0]+box[2]/2,w),place(box[1]+box[3]/2,h),w,h];
    const stops=steps.filter(s=>s!==step&&s.photo?.id===p.id).flatMap(s=>[...(s.photo.crop?[s.photo.crop]:[]),...(s.photo.tour||[]).map(t=>t.part)]),shared=Math.max(0,...stops.filter(b=>w*h>=b[2]*b[3]*CLOSER).map(b=>overlap(b,crop)/(w*h)));
    if(shared>SEEN)return no('part already a stop: '+Math.round(shared*100)+'% of it');
    say('becomes a close view, '+Math.round(w*size.w)+'x'+Math.round(h*size.h)+' px, '+Math.round(shared*100)+'% of it seen before as closely');
    const fix=seen.true==='no'&&text(seen.fix,140);
    change(step,{photo:{...pictures.share(step.work&&!p.own?{...p,flat:true}:p),crop},...(step.insured&&step.id>air?{form:null,shape:null}:{}),close:true,detail:true,...(fix?{say:fix}:{}),...(article?{source:{title:article.title,href:article.href}}:{})});
    return true;
  }
  // What a writer says about the viewer's own picture lands on the scene that shows it: the words, the colours, and
  // the way through the picture, part by part. The picture itself is already there, as they gave it.
  function pour(step,raw){
    const focus=text(raw.focus,48),say=text(raw.say,180);
    if(!focus||!say||!lives.has(step.id)||!step.photo)return false;
    const marks=(Array.isArray(raw.marks)?raw.marks:[]).slice(0,3).map(m=>({at:point(m?.at),text:text(m?.text,32)})).filter((m,i,all)=>m.at&&m.text&&all.findIndex(o=>o.text===m.text)===i);
    const tour=(Array.isArray(raw.tour)?raw.tour:[]).slice(0,3).map(t=>({part:boxed(t?.part),say:text(t?.say,130)})).filter(t=>t.part&&t.say&&t.say!==say);
    const key=text(raw.key,36),frame=frameOf(raw),world=worldOf(raw.world);
    change(step,{focus,say,...(/^#[0-9a-f]{6}$/i.test(raw.color||'')?{color:raw.color}:{}),...(world?{world}:{}),...(['silk','vortex','waves','lattice','rings','storm'].includes(raw.river)?{river:raw.river}:{}),
      ...(key&&say.includes(key)&&key.length<=say.length*.5?{key}:{}),...(frame?{frame}:{}),...(raw.look?{look:looks.forStep(raw.look,look)}:{}),
      // A brought picture on a plain backdrop (a studio, a sheet, a table top) lets its subject step out into its own world.
      photo:{...step.photo,marks,...(tour.length?{tour}:{}),...(raw.ground==='plain'?{plain:true}:{})}});
    if(tour.length){walked.delete(focus);walked.add(focus);if(walked.size>6)walked.delete(walked.values().next().value)}
    // The viewer asked for their picture in 3D: it stays on the screen while its volume is built from it.
    const wish=wishOf(raw.solid);
    if(wish&&lives.has(step.id)){change(step,{solid:wish.build,solidOf:'picture'});const life=lives.get(step.id);solidify(step,life.signal).catch(error=>{if(!life.signal.aborted)unsolid(step,error.message)})}
    return true;
  }
  // A dial was set and the answer is the same scene with new contents: it takes them in its own place, as pour() does
  // for a brought picture. Only contents of the kind the scene already holds, or any one of them if it holds none.
  function recast(step,raw){
    const say=text(raw.say,180);if(!say||!lives.has(step.id))return false;
    const key=text(raw.key,36),focus=text(raw.focus,48),dial=dialOf(raw.dial),none=!['fig','list','code','map','mechanism','model'].some(k=>step[k]);
    const fig=raw.fig&&(step.fig||none)&&chart(raw.fig,numbers),list=(step.list||none)&&listOf(raw.list),code=(step.code||none)&&codeOf(raw.code);
    change(step,{say,key:key&&say.includes(key)&&key.length<=say.length*.5?key:null,...(focus?{focus}:{}),...(fig?{fig}:list?{list}:code?{code}:{}),...(dial?{dial}:{}),recast:(step.recast||0)+1});
    return true;
  }
  // A work of art is shown or not mentioned. Nothing is invented in its place.
  function without(step){
    if(debug)console.log('no picture of',step.work);
    if(!lives.has(step.id))return;
    lives.get(step.id).abort();lives.delete(step.id);
    steps=steps.filter(s=>s!==step);publish('drop',{id:step.id});placed();
  }
  // Which scene is on the screen and which two come next: their pictures are asked for first (library.js).
  function placed(){pictures.passed?.(air,steps.filter(s=>s.id>air).slice(0,2).map(s=>s.id))}
  // No photograph shows it: Hand sculpts the subject itself.
  function bare(step){
    if(step.host)return Promise.resolve();
    change(step,{photo:null});
    if(step.see&&!step.abstract&&!unseen.includes(step.see)){unseen.push(step.see);if(unseen.length>12)unseen.shift()}
    if(step.form||step.build||step.mech||step.solid||step.fig||!lives.has(step.id)){lend(step);return Promise.resolve()}
    step.form=step.abstract?step.focus+'. It illustrates: '+step.say:step.see+(step.door?', with '+step.door:'');
    publish('patch',{id:step.id,patch:{form:step.form}});lend(step);
    return sculpt(step,AbortSignal.any([lives.get(step.id).signal,AbortSignal.timeout(60000)])).catch(()=>change(step,{form:null}));
  }
  async function sculpt(step,signal){
    let complaint='';const talk={};
    for(let attempt=0;attempt<2;attempt++){
      const quick=step.from==='hand'?' The viewer is waiting: keep every expression under 170 characters.':'';
      // An answer that fails is mended once, in the conversation it was written in; a writer that keeps none is told all again.
      const answer=await sculptor.ask(talk.kept&&complaint?complaint.trim():'Subject: '+step.focus+' ('+step.see+'). Sculpt: '+step.form+quick+complaint,{signal,status:status('shape'),effort:'low',talk});
      let raw,broken;rows({row(v){raw=v},bad(error){broken=error}}).write(answer);
      if(!step.form)return; // a photograph came first
      try{if(!raw&&broken)throw Error('it is not valid JSON ('+broken.message+')');change(step,{shape:shape(raw)});return}
      catch(error){complaint='\nYour previous answer failed: '+error.message+'. Correct it and reply again with the whole JSON object on one line.';if(debug)console.log('shape rejected:',step.focus,error.message)}
    }
    change(step,{form:null});
  }
  // A stored mechanism speaks the language it was built in. Its names and
  // captions are put into the viewer's language once and remembered.
  const shelfOfWords=home('words.json'),disk=fs;
  let spoken;try{spoken=new Map(JSON.parse(disk.readFileSync(shelfOfWords,'utf8')))}catch{spoken=new Map()}
  async function localised(text,signal){
    const lines=text.split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(Boolean),words=new Set();
    const walk=(v,f)=>{if(Array.isArray(v)){if(v.length>=2&&Number.isFinite(v[0])&&typeof v[1]==='string')v[1]=f(v[1]);v.forEach(x=>walk(x,f))}else if(v&&typeof v==='object')for(const k of Object.keys(v))if(k==='label'&&typeof v[k]==='string')v[k]=f(v[k]);else walk(v[k],f)};
    walk(lines,w=>{if(w.trim())words.add(w);return w});
    // The language is "ru", "en" or described by what the viewer wrote.
    const cyrillic=/\p{Script=Cyrillic}/u,russian=language==='ru'||cyrillic.test(language),list=[...words].slice(0,40),foreign=list.some(w=>cyrillic.test(w))!==russian;
    if(!foreign||!list.length)return text;
    const key=(russian?'ru:':'en:')+createHash('sha1').update(text).digest('hex');
    if(!spoken.has(key)){
      const answer=await translate.ask(JSON.stringify({into:russian?'Russian':'English',texts:list}),{signal,status:status('shape')});
      let v;rows({row(x){v=x}}).write(answer);
      if(Array.isArray(v?.texts)&&v.texts.length===list.length&&v.texts.every(t=>typeof t==='string'&&t.trim())){spoken.set(key,list.map((w,i)=>[w,v.texts[i].slice(0,110)]));if(spoken.size>200)spoken.delete(spoken.keys().next().value);try{disk.mkdirSync(dirname(shelfOfWords),{recursive:true});disk.writeFileSync(shelfOfWords,JSON.stringify([...spoken]))}catch{}}
    }
    const book=spoken.has(key)&&new Map(spoken.get(key));if(!book)return text;
    walk(lines,w=>book.get(w)||w);
    return lines.map(l=>JSON.stringify(l)).join('\n');
  }
  const drawn=new Map(); // step id -> the search for its picture
  // Which stored part a writer means by its English name.
  function partOf(source,name){
    const words=t=>String(t||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(' ').filter(w=>w.length>2).map(w=>w.replace(/s$/,'')),want=words(name);if(!want.length)return;
    let best,score=0;
    for(const l of source.split('\n')){let p;try{p=JSON.parse(l)}catch{continue}if(!p.id)continue;const have=words(p.label+' '+p.id),v=want.filter(w=>have.includes(w)).length+(have.includes(want.at(-1))?.5:0)+(p.label?.1:0);if(v>=1&&v>score){score=v;best=p.id}}
    return best;
  }
  async function machine(step){
    const life=lives.get(step.id);if(!life)return;
    const r=await workshop.make(step.mech,{language,signal:AbortSignal.any([life.signal,AbortSignal.timeout(420000)]),onStage:()=>status('shape')('writing',1)});
    if(!r.approved)return change(step,{mech:null});
    // The same machine is not shown again a moment later; the photograph leads then.
    if(steps.some(s=>s!==step&&s.machine===r.subject&&Math.abs(s.id-step.id)<(s.lead!==partOf(r.text,step.part)?2:6)))return change(step,{mech:null});
    step.lead=partOf(r.text,step.part);
    step.machine=r.subject;
    const own=await localised(r.text,AbortSignal.any([life.signal,AbortSignal.timeout(12000)])).catch(()=>r.text);
    let spec;try{spec=kit.read(own);r.text=own}catch{spec=kit.read(r.text)}
    const mechanism={text:r.text,beats:spec.beats,loop:spec.loop,credit:r.credit,status:r.status,lead:step.lead};
    // A machine that took longer than its turn comes back as a step of its own.
    if(step.id<air&&step.era===era){
      const say=spec.beats.find(b=>b[2]===step.lead)?.[1]||spec.beats[0]?.[1];
      if(say&&!steps.some(s=>s.say===say))insert({from:'mind',focus:step.focus,say,color:step.color,river:step.river,photo:step.photo||null,mechanism,source:step.source||{title:r.credit,live:true}});
      return;
    }
    change(step,{mechanism});
    if(!step.source)change(step,{source:{title:r.credit,live:true}});
  }
  async function construct(step,signal){
    let complaint='';
    for(let attempt=0;attempt<2;attempt++){
      const answer=await builder.ask('Build: '+step.build+'\nIt illustrates: '+step.say+'\nLanguage of labels and beats: '+language+complaint,{signal,status:status('shape')});
      let raw;rows({row(v){raw=v}}).write(answer);
      try{
        const m=model(raw);
        // Balls on sticks are for atoms and planets only; a machine is built from parts.
        if(!m.bodies.some(b=>b.orbit)&&!m.bodies.every(b=>/^[A-Z][a-z]?\d*[+-]?$/.test(b.label||''))){change(step,{build:null,mech:step.build});return machine(step)}
        change(step,{model:m});return}
      catch(error){complaint='\nYour previous answer failed: '+error.message+'. Correct it and reply again.';if(debug)console.log('model rejected:',step.focus,'|',error.message)}
    }
    change(step,{build:null});
  }
  // A free solid thing. The builder writes it as a program; one that is refused here, or that the page's graphics
  // card cannot compile (unbuilt), goes back to it once with the reason. After that the step keeps its picture and
  // loses the solid, and the writers hear why. The page gets the scene without its source text: it needs only code.
  const solidsOf=new Map(),mends=new Map(),pictured=new Map();
  const toPage=({map,...scene})=>scene;
  // What a writer asked to be built: words alone (a string), or words and the picture to rebuild ({build, of}).
  const wishOf=v=>typeof v==='string'?(text(v,600)?{build:text(v,600)}:undefined):v&&typeof v==='object'&&text(v.build,600)?{build:text(v.build,600),...(v.of==='picture'?{of:'picture'}:{})}:undefined;
  // The picture a solid is to rebuild, as a file the builder can see: the step's own photograph once it has one. A
  // step that is still looking for its picture is waited for; one that found none is built from its words alone.
  async function pictureOf(step,signal){
    for(let t=0;t<200&&step.photo===undefined&&!signal.aborted;t++)await new Promise(r=>setTimeout(r,300));
    const id=step.photo&&!step.photo.lent&&step.photo.id,address=id&&pictures.address?.(id);
    return address?await Promise.resolve(pictures.file(address)).catch(()=>null):null;
  }
  const withPicture=(words,file)=>file?[{type:'text',text:words},{type:'localImage',path:file}]:words;
  async function solidify(step,signal){
    const file=step.solidOf==='picture'?await pictureOf(step,signal):null;
    if(step.solidOf==='picture'&&!file&&lives.has(step.id))change(step,{solidOf:null});
    const ask=words=>maker.ask(withPicture(words,file),{signal,status:status('shape')});
    let answer=await ask('Build: '+step.solid+'\nIt illustrates: '+step.say+'\nLanguage of part labels: '+language+(file?'\nRebuild the attached picture: its subject, given volume, with the picture painted on its front (see "Rebuilding a picture").':'')),raw;
    rows({row(v){raw??=v}}).write(answer);
    let scene=solidOf(raw);
    if(!scene){
      const why=refusal(raw??answer)||'the reply could not be read';if(debug)console.log('solid refused:',step.focus,'|',why);
      mends.set(step.id,1);answer=await ask(mendPrompt(raw??answer,why));raw=undefined;rows({row(v){raw??=v}}).write(answer);scene=solidOf(raw);
      if(!scene)return unsolid(step,refusal(raw??answer)||'the reply could not be read');
    }
    if(!step.solid||!lives.has(step.id))return;
    // A scene that is not rebuilding a picture paints nothing from one.
    if(!file&&scene.picture){const {picture,...plain}=scene;scene=plain}
    if(file)pictured.set(step.id,file);
    solidsOf.set(step.id,scene);if(solidsOf.size>40)solidsOf.delete(solidsOf.keys().next().value);
    change(step,{solidScene:toPage(scene)});
  }
  function unsolid(step,why){
    if(debug)console.log('solid lost:',step.focus,'|',why);
    change(step,{solid:null,solidScene:null});solidsOf.delete(step.id);
    troubles.push({kind:'a solid could not be built',what:step.focus,detail:'"'+String(step.solid||'').slice(0,60)+'" failed twice ('+String(why).replace(/\s+/g,' ').slice(0,90)+'); the step kept its picture. Build it again with fewer, simpler shapes, or show it another way.'});
    if(troubles.length>5)troubles.shift();
  }
  // The page could not compile a scene: it is mended once, then dropped.
  async function unbuilt(id,error){
    const step=steps.find(s=>s.id===id),scene=solidsOf.get(id);
    if(!step||!scene||!step.solidScene||!step.solid)return;
    if(mends.get(id)){unsolid(step,'the graphics card: '+error);return}
    mends.set(id,1);if(mends.size>80)mends.delete(mends.keys().next().value);
    try{
      const answer=await maker.ask(withPicture(mendPrompt(scene,'the graphics card could not compile it: '+error),pictured.get(id)),{signal:AbortSignal.timeout(90000),status:status('shape')});
      let raw;rows({row(v){raw??=v}}).write(answer);const mended=solidOf(raw);
      if(!mended)return unsolid(step,refusal(raw??answer)||'the reply could not be read');
      solidsOf.set(id,mended);change(step,{solidScene:toPage(mended)});
    }catch(error){unsolid(step,error.message)}
  }
  function change(step,patch){
    if(step.host||!lives.has(step.id))return;
    Object.assign(step,patch);
    publish('patch',{id:step.id,patch});
  }
  function add(raw,search,own,from){
    const step={id:++serial,era:own,from,see:text(raw.see,80),focus:text(raw.focus,48),say:text(raw.say,180),door:text(raw.door,80),
      // A title only: what it is and whose comes separately.
      work:text(String(raw.work||'').replace(/\s+[-–—]\s+(?=.*\b(\d{4}|painting|print|drawing|sculpture|by)\b).*$/i,''),110),artist:raw.work?text(raw.by,80):undefined,wiki:text(raw.wiki,110),color:/^#[0-9a-f]{6}$/i.test(raw.color||'')?raw.color:undefined,river:['silk','vortex','waves','lattice','rings','storm'].includes(raw.river)?raw.river:undefined,build:text(raw.model,600),map:mapOf(raw.map),form:text(raw.form,400),fig:chart(raw.fig,numbers),list:listOf(raw.list),code:codeOf(raw.code),or:text(raw.or,60),made:Date.now()};
    step.wiki||=step.work;
    whence(step,raw.from);
    // A network of lines is drawn from the open map: at once when it is known here, after a look-up when not.
    const lined=!raw.place&&!raw.items&&transitOf(raw.transit);
    if(lined){const net=networks.known(lined.place,{mode:lined.mode,language});if(net){step.map=transitData.scheme(net,lined);step.source=osm}else if(net===undefined)step.lining=lined;else{missed(lined);step.see||=step.focus}}
    // A world stays until a step names another.
    step.world=worldOf(raw.world)||(raw.place||raw.items?undefined:steps.findLast(s=>s.era===own&&!s.place&&!s.card)?.world);
    if(numbers.get(raw.fig?.data)?.source)step.source=numbers.get(raw.fig.data).source;
    if(media.has(raw.picture)){step.guest=raw.picture;step.see||=media.get(raw.picture).title}
    const shop=raw.place&&offering(raw.place.tool),place=shop?placeOf(raw.place,shop.info):raw.place?.pages?pagePlace(raw.place,allowed):undefined;
    if(place){place.from=shop?keyOf(shop.source):'web';step.place=place;step.things=[];delete step.form;delete step.fig;step.source=shop?{title:hostOf(shop.info),live:true}:{title:new URL(place.tabs[0].page).hostname.replace(/^www\./,''),href:place.tabs[0].page,live:true}}
    const items=place?[]:(Array.isArray(raw.items)?raw.items:[]).map(id=>shelf.get(String(id))).filter(Boolean).slice(0,5);
    if(items.length)step.things=shown(items);
    // The same request may rightly bring the same place again. A thought may not repeat.
    if(!step.focus||!step.say||!place&&steps.some(s=>s.say===step.say)){if(debug)console.log(from,'step left out:',!step.focus||!step.say?'no focus or sentence':'said before','|',JSON.stringify(raw).slice(0,200));return}
    // A sentence that names nothing to show is never thrown away: the points sculpt what it is about.
    if(!step.see&&!step.work&&!step.things&&!step.fig&&!step.map&&!step.lining&&!step.list&&!step.code&&!graphOf(raw.graph)){step.see=step.focus;step.abstract=true;if(debug)console.log(from,'names nothing to show, it will be sculpted:',step.focus)}
    const twin=!place&&!step.things&&saidAlready(step.say);
    if(twin){if(debug)console.log(from,'says it again, left out:',step.say,'=',twin.say);return}
    if(raw.fromSource===true&&info&&!raw.fromWeb)step.source={title:hostOf(speaking||info),href:items.length===1?items[0].href:undefined,live:true};
    // A machine asked for as "model" is a mechanism: only atoms, molecules, crystals and planets are bodies.
    // How this one scene is laid out and how the way leads into it: chosen per
    // step, never inherited, kept within what the page shows well.
    const frame=frameOf(raw);if(frame)step.frame=frame;
    if(['travel','dive','pull','turn','dissolve'].includes(raw.move))step.move=raw.move;
    if(['rise','fall','sweep','bloom'].includes(raw.arrive))step.arrive=raw.arrive;
    // The words of the sentence that carry it: a number, a name, the point. Its own words only.
    const key=text(raw.key,36);if(key&&step.say.includes(key)&&key.length<=step.say.length*.5&&key.split(/\s+/).length<=4)step.key=key;
    // Ways on that belong to this very step: it carries their buttons from the start.
    {const own=(Array.isArray(raw.offers)?raw.offers:[]).filter(o=>Array.isArray(o)&&text(o[0],32)&&text(o[1],240)).slice(0,2).map(o=>({label:text(o[0],32),means:text(o[1],240)}));if(own.length)step.offers=own}
    step.mech=text(raw.mechanism,600);if(raw.close===true)step.close=true;if(step.mech)step.part=text(raw.part,60);
    const science=/\b(atoms?|molecules?|molecular|reactions?|bonds?|crystals?|ions?|electrons?|protons?|neutrons?|nucle\w*|orbits?|planets?|moons?|stars?|galax\w*|solar system|comets?|asteroids?|chemical|isotopes?)\b/i,device=/\b(gears?|grinders?|burrs?|engines?|pistons?|locks?|keys?|bearings?|escapement|cranks?|shafts?|valves?|pumps?|motors?|machines?|clocks?|watch|levers?|springs?|turbines?|mechanism|tools?|bicycles?|cams?)\b/i;
    if(step.build&&!step.mech&&(device.test(step.build)||!science.test(step.build))){step.mech=step.build;delete step.build}
    if(step.mech){delete step.form;delete step.fig;delete step.build;delete step.close}
    if(step.map||step.lining){delete step.form;delete step.fig;delete step.build;delete step.mech}
    if(step.build){delete step.form;delete step.fig}
    if(step.fig)delete step.form;
    if(step.map||step.lining||step.fig||step.mech)delete step.list;if(step.list){delete step.form;delete step.build}
    if(step.map||step.lining||step.fig||step.mech||step.list)delete step.code;if(step.code){delete step.form;delete step.build}
    // A free solid thing stands alone in its step, after a map, a machine, a model of bodies or a work of art.
    // A solid may rebuild the step's own picture: only a step that will have one (see or work) may ask for that.
    {const wish=wishOf(raw.solid);step.solid=wish?.build;if(wish?.of==='picture'&&(step.see&&!step.abstract||step.work))step.solidOf='picture'}
    if(step.solid&&(step.map||step.lining||step.mech||step.build||step.work&&!step.solidOf))delete step.solid;
    if(!step.solid)delete step.solidOf;
    if(step.solid){delete step.form;delete step.fig;delete step.list;delete step.code}
    // A drawing of how parts hang together is built here, at once: nobody is asked for it.
    if(!step.map&&!step.lining&&!step.fig&&!step.mech&&!step.list&&!step.code&&!step.build&&!step.solid&&!step.work){const drawn=graphOf(raw.graph);if(drawn){step.model=drawn;delete step.form}}
    // A work of art is its own model: it is shown, and its layers are opened.
    if(step.work){delete step.form;delete step.build;delete step.fig;step.see||=step.work}
    // A curtain stands between two photographs only, never over something built or a work of art.
    const pair=pairOf(raw.versus),dial=dialOf(raw.dial);
    // Both its pictures must show exactly what was asked, at the moment named: nothing near it, nothing broader, no fallback.
    if(pair&&step.see&&!step.abstract&&!['work','map','fig','list','code','mech','build','solid','model','form','things'].some(k=>step[k])&&!place){step.pair=pair;step.near=step.broad=true;delete step.or}
    if(dial&&!place)step.dial=dial;
    // A step may wear a look of its own; it ends with the step unless repeated.
    if(raw.look)step.look=looks.forStep(raw.look,look);
    // Inside a place, Hand's colours also adjust the brand, for this source only.
    if(place){const own=step.look&&Object.fromEntries(Object.entries(step.look).filter(([k])=>looks.branding.includes(k)));if(own&&Object.keys(own).length)brand={...brand,...own,from:brand?.from||'the model'};if(brand)step.brand=brand}
    const life=new AbortController();
    lives.set(step.id,life);steps.push(step);placed();if(own===opening&&from==='hand')hourly.add(step.id);
    publish('step',step);
    if(step.place){
      // Open at the first direction that works, and forget those that do not.
      (async()=>{
        let why='';
        while(step.place.tabs.length){
          try{const found=await browse(step.id,{});return change(step,{photo:null,place:step.place,things:found,done:true})}
          catch(error){why=error.message;if(debug)console.log('place:',step.place.tabs[0].label,error.message);if(life.signal.aborted)return;step.place.tabs.shift()}
        }
        steps=steps.filter(s=>s!==step);publish('drop',{id:step.id});
        // The writers hear why, and answer another way: nobody is left before an empty screen.
        troubles.push({kind:'a place did not open',what:step.focus,detail:'"'+step.place.tool+'" gave nothing to put on a shelf ('+why.slice(0,80)+'). A place needs a list of records that each have a name and a price, a picture or a line about themselves. Ask this source with a need line and answer in ordinary steps instead.'});
        if(troubles.length>5)troubles.shift();feed({viewer:'asked for something that a place could not show'});
      })();
      return step;
    }
    if(step.lining){
      // The network is looked up now; until it is here the step waits off air. Without one the step goes on as any other.
      const want=step.lining;delete step.lining;
      networks.network(want.place,{mode:want.mode,signal:life.signal,language}).catch(()=>null).then(net=>{
        if(!lives.has(step.id))return;
        if(net){change(step,{map:transitData.scheme(net,want),source:osm,photo:null,done:true});return}
        missed(want);step.see||=step.focus;
        illustrate(step,search,AbortSignal.any([life.signal,AbortSignal.timeout(60000)])).catch(()=>{if(!step.photo)return bare(step)});
      });
      return step;
    }
    if(step.map){
      // The page draws the Earth itself. Only the sentence is checked here.
      const proof=step.wiki&&step.from!=='hand'?pictures.article(step.wiki,life.signal,step.id).catch(()=>null):null;
      change(step,{photo:null,done:true});
      proof?.then(article=>article&&eye.ask(JSON.stringify({sentence:step.say,article:article.text,note:'There is no photograph. Reply with pick 0 and judge only the sentence.'}),{signal:life.signal,status:status('eye')}).then(a=>{
        let v;rows({row(x){v=x}}).write(a);
        if(step.source===openMeteo)return;
        if(v?.true==='yes')change(step,{source:{title:article.title,href:article.href}});
        if(v?.true==='no'&&text(v.fix,140))change(step,{say:text(v.fix,140),source:{title:article.title,href:article.href}});
      })).catch(()=>{});
      return step;
    }
    // A solid thing without a picture is still built: it is the scene by itself.
    if(step.solid&&!step.see&&!step.things){delete step.form;change(step,{photo:null});lend(step);solidify(step,life.signal).catch(error=>{if(!life.signal.aborted)unsolid(step,error.message)}).finally(()=>change(step,{done:true}));return step}
    if(step.things||!step.see){delete step.form;change(step,{photo:null,done:true});return step}
    // A work of art may wait its turn for the encyclopedia: shown late is better than not at all.
    const signal=AbortSignal.any([life.signal,AbortSignal.timeout(step.work?100000:60000)]);
    // The viewer may want fewer photographs: then the subject is sculpted instead.
    const sculpted=!!step.abstract||!step.work&&look.photos==='never'||!step.work&&look.photos==='rarely'&&step.id%3;
    const seek=()=>illustrate(step,search,signal).catch(error=>{
      if(debug&&!signal.aborted)console.log('picture:',step.see,error.message);
      // One that is shown already stays when Eye could not be asked.
      if(step.work)return step.early&&step.photo?undefined:without(step);
      if(!step.photo)return bare(step);
    });
    // bare() gives a step a form of its own and has it sculpted: only one the writer gave is asked for below.
    const given=!!step.form,picture=sculpted?bare(step):seek(),work=[picture];
    // The second picture of a curtain is found and looked at exactly as the first; nobody waits for it. It joins the
    // scene only if both are there, checked, and not the same; otherwise the scene stays one picture.
    if(step.pair&&!sculpted){
      const twin={id:step.id,era:own,from,see:step.pair.see,wiki:step.pair.wiki,focus:step.focus,say:step.say,made:step.made,host:step,near:true,broad:true};whence(twin,step.pair.from);
      const second=illustrate(twin,()=>pictures.search(twin.see,signal,step.id,twin.wiki).catch(()=>[]),signal).catch(error=>{if(debug&&!signal.aborted)console.log('second picture:',twin.see,error.message)});
      Promise.all([picture,second]).then(()=>{
        const p=twin.found,first=step.photo;
        const stands=!!(p&&first&&!first.lent&&!first.logo&&!first.own&&p.id!==first.id);
        if(debug)console.log('#'+step.id,'curtain',stands?'stands':'is left out ('+(!first?'no first picture':!p?'no second picture':first.lent?'the first is lent':'the same picture')+')',step.pair.see);
        // Then and now was what the viewer asked for: a form sculpted only so that the scene was not empty gives way to it, on air too.
        if(stands)change(step,{versus:{photo:p,labels:step.pair.labels},photo:{...first,tour:undefined},...(step.insured?{form:null,shape:null}:{})});
      });
    }
    // No scene goes on air empty. A photograph depends on others; a form does not.
    // If none has come in a few seconds, one is sculpted meanwhile, and what is ready is shown.
    const empty=()=>lives.has(step.id)&&!['photo','form','shape','work','fig','map','mech','build','solid','things'].some(k=>step[k]);
    if(!sculpted)setTimeout(()=>{if(!empty())return;
      step.insured=true;step.form=(step.see||step.focus)+(step.door?', with '+step.door:'')+'. It illustrates: '+step.say;publish('patch',{id:step.id,patch:{form:step.form}});
      if(debug)console.log('#'+step.id,'no photograph yet, sculpting',step.see);
      sculpt(step,AbortSignal.any([life.signal,AbortSignal.timeout(60000)])).catch(()=>change(step,{form:null}));
    },awaited(step)?2500:6000).unref?.();
    drawn.set(step.id,picture);if(drawn.size>40)drawn.delete(drawn.keys().next().value);
    if(given)work.push(sculpt(step,signal).catch(error=>{
      if(debug&&!signal.aborted)console.log('shape:',step.focus,error.message);
      change(step,{form:null});
    }));
    if(step.mech)work.push(machine(step).catch(error=>{
      if(debug)console.log('mechanism:',step.focus,error.message);
      change(step,{mech:null});
    }));
    if(step.solid)work.push(solidify(step,signal).catch(error=>{
      if(!signal.aborted)unsolid(step,error.message);
    }));
    if(step.build)work.push(construct(step,signal).catch(error=>{
      if(debug&&!signal.aborted)console.log('model:',step.focus,error.message);
      change(step,{build:null});
    }));
    Promise.all(work).then(()=>{change(step,{done:true})});
    return step;
  }
  // What goes to the page: a thing with its picture, or without one as it is; never the whole record.
  const shown=list=>list.map(({image,record,guest,...rest})=>image?{...rest,picture:pictures.adopt({id:pictures.name(image),url:image,...(guest?{guest:true,title:rest.name,author:'',license:'',href:rest.href}:{})})}:rest);
  // Real things in an answer: those with pictures of their own, or else the named records it lists.
  const thingsOf=(result,of,place)=>{let found=[...things(result,of.source.pictured).values()];if(!found.length)found=[...named(result).values()].map(t=>t.price!==undefined?{...t,currency:t.currency||place?.currency,unit:t.unit||place?.per}:t).map(t=>t.price!==undefined&&!t.currency?(({price,unit,...rest})=>rest)(t):t);return found.map(t=>({...t,from:keyOf(of.source)}))};
  // The viewer works in a place. No model takes part, so it answers at once.
  async function browse(id,{tab=0,sort=0,page=1}){
    const step=steps.find(s=>s.id===id),place=step?.place;
    const of=place&&(place.web?{web:true}:joined.get(place.from)||(source&&{source,info}));
    if(!of)throw Error('No such place');
    if(page>1)note('asked for more of "'+(place.tabs[tab]?.label||step.focus)+'"');
    else if(step.done&&(step.seenTab??0)!==tab)note('went to "'+place.tabs[tab]?.label+'" in '+step.focus);
    else if(step.done&&sort)note('sorted by "'+place.sorts[sort]?.label+'"');
    step.seenTab=tab;
    status('source')('asked',0);
    try{
      const args={...place.args,...place.tabs[tab]?.args,...place.sorts[sort]?.args,...(place.pages&&page>1?{page}:{})};
      // A place of pages reads the page of the tab; a place of a source asks the source.
      const found=of.web?((await net.read(place.tabs[tab].page,AbortSignal.timeout(14000))).things||[]).map(t=>({...t,from:'web'})):thingsOf(await of.source.call(place.tool,args,AbortSignal.timeout(12000)),of,place);
      for(const t of found)shelf.set(t.id,t);
      if(debug)console.log('place',place.tool,JSON.stringify(args).slice(0,180),'->',found.length,'things');
      if(!found.length)throw Error('Nothing to show');
      const list=shown(found.slice(0,12));
      if(step.done)step.things=list;
      return list;
    }finally{status('source')('idle',0)}
  }
  // What has just been found, before any model has thought about it: the source
  // in the middle, and around it everything it lets us read.
  function reveal(russian){
    const tools=info.tools.slice(0,14),common=tools.map(t=>t.name.split(/[_.-]/)[0]),shared=common.length>1&&common.every(w=>w===common[0])?common[0].length+1:0;
    const colours=['#e9a23b','#4fa3e0','#5cc48a','#d9667b','#9a7bea','#3fc1c9'],host=info.host.replace(/^(www|mcp)\./,'');
    const bodies=[['source',host,.34,'#f1ede2',[0,0,0]],...tools.map((t,i)=>['t'+i,t.name.slice(shared).replace(/[_.-]+/g,' '),.15,colours[i%6],{around:'source',r:.95+.42*(i%3),period:9+3*(i%3),tilt:.25+.35*(i%3),phase:i/tools.length*6.28}])];
    const count=info.tools.length;
    insert({focus:host,say:languages.say(russian?'ru':'en','connected',{host,count}),color:'#4fa3e0',river:'rings',brief:true,
      model:{...model({loop:16,bodies,links:tools.map((t,i)=>['source','t'+i,1])}),graph:true},source:{title:host,live:true}});
  }
  // A source named by the viewer joins the channel, and both writers learn it.
  async function connect(url){
    // The address as it was written comes first. A bare host may be only the door:
    // if nothing answers there, MCP servers usually do at /mcp.
    const at=new URL(url),tries=at.pathname==='/'?[at.href,new URL('/mcp',at).href]:[at.href];
    // One that is joined already only steps forward again.
    const back=tries.map(a=>joined.get(a)).find(Boolean);
    if(back){if(back.source!==source){source=back.source;info=back.info;cast();dress()}return info.host}
    status('source')('asked',0);
    try{
      let failed;
      for(const address of tries)try{
        const next=openSource({url:address}),about=await next.open();
        if(!about.tools.length)throw Error('It offers nothing to read');
        source=next;info=about;joined.set(keyOf(next),{source:next,info:about});
        // A handful at most: the one opened longest ago leaves.
        while(joined.size>4)joined.delete(joined.keys().next().value);
        pictures.trust(h=>[...joined.values()].some(j=>j.source.pictured(h)));cast();dress();
        if(debug)console.log('connected',info.host,info.tools.map(t=>t.name).join(', '));
        return info.host;
      }catch(error){failed??=error}
      throw failed;
    }finally{status('source')('idle',0)}
  }
  // What the viewer does, in words that a model can read.
  function note(what,engaged=true){if(engaged&&watching)watching.acts++;did.push(what);if(did.length>14)did.shift();if(debug)console.log('viewer:',what)}
  // What is at a point of a step's photograph, in a few words.
  // A point on a detail is a point on the whole picture it was cut from.
  const whole=(step,at)=>{const c=step?.photo?.crop;return c&&at?[c[0]+at[0]*c[2],c[1]+at[1]*c[3]]:at};
  // Zooming in is looking closely at what is there: the same picture, nearer,
  // with a sentence about exactly that. Code keeps it sharp and inside the picture.
  async function detailAt(step,at){
    const p=whole(step,at),c=step.photo.crop||[0,0,1,1];
    if(!p||c[2]<.13||c[3]<.13)return;
    const address=pictures.address(step.photo.id),file=address&&await pictures.file(address).catch(()=>null);
    if(!file)return;
    const out=await closer.ask([{type:'text',text:JSON.stringify({point:p.map(n=>Math.round(n*1000)),showing:step.work?step.work+(step.artist?' by '+step.artist:''):step.see,sentenceOnScreen:step.say,language})},{type:'localImage',path:file}],
      {signal:AbortSignal.timeout(20000),status:status('eye')}).catch(()=>'');
    let got;rows({row(v){got=v}}).write(out);
    const box=Array.isArray(got?.box)&&got.box.length===4&&got.box.every(Number.isFinite)?got.box.map(n=>n/1000):null,say=text(got?.say,160),name=text(got?.name,40);
    if(!box||!say||!name)return;
    // Always closer than before, never smaller than the picture can show sharply.
    let w=Math.min(Math.max(box[2],.09),c[2]*.66),h=Math.min(Math.max(box[3],.09),c[3]*.66);
    const fit=(v,size,lo,span)=>Math.min(Math.max(v,lo),lo+span-size);
    const cx=Math.min(Math.max(box[0]+box[2]/2,p[0]-w*.4),p[0]+w*.4),cy=Math.min(Math.max(box[1]+box[3]/2,p[1]-h*.4),p[1]+h*.4);
    return {name,say,crop:[fit(cx-w/2,w,c[0],c[2]),fit(cy-h/2,h,c[1],c[3]),w,h]};
  }
  const details=new Map();
  // The region of the whole picture that a region of the shown one is; never
  // smaller than the picture can show sharply.
  function regionOf(step,crop){
    const c=step.photo.crop||[0,0,1,1];if(c[2]<.11||c[3]<.11)return;
    let w=Math.max(crop[2]*c[2],.08),h=Math.max(crop[3]*c[3],.08);w=Math.min(w,c[2]*.5);h=Math.min(h,c[3]*.5);
    const cx=c[0]+(crop[0]+crop[2]/2)*c[2],cy=c[1]+(crop[1]+crop[3]/2)*c[3];
    return [Math.min(Math.max(cx-w/2,c[0]),c[0]+c[2]-w),Math.min(Math.max(cy-h/2,c[1]),c[1]+c[3]-h),w,h];
  }
  // What is already known about a region: a part that Eye named for the walk, or
  // a mark in it. Said at once, without asking anybody.
  const overlap=(a,b)=>{const w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]),h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);return w>0&&h>0?w*h:0};
  function known(step,c){
    const inside=p=>p&&p[0]>=c[0]&&p[0]<=c[0]+c[2]&&p[1]>=c[1]&&p[1]<=c[1]+c[3];
    // A stop's sentence fits only a region of about its own extent: a small
    // detail inside a large part is not what that sentence was about.
    const mark=(step.photo.marks||[]).find(m=>inside(m.at)),stop=(step.photo.tour||[]).map(t=>[t,overlap(t.part,c)/Math.max(t.part[2]*t.part[3],c[2]*c[3])]).filter(([,v])=>v>.45).sort((a,b)=>b[1]-a[1])[0]?.[0];
    return stop?{name:mark?.text||step.focus,say:stop.say}:undefined;
  }
  // The viewer is zooming in: what they will see is described before they get there.
  const foreseen=new Map();
  function foresee(step,at,crop){
    const region=step?.photo&&!step.photo.logo&&regionOf(step,crop);if(!region)return;
    const early=foreseen.get(step.id);if(early&&overlap(early.crop,region)>.5*region[2]*region[3])return;
    foreseen.set(step.id,{crop:region,said:known(step,region)||describe(step,{photo:{crop:region}},whole(step,at)).catch(()=>undefined)});
    if(foreseen.size>20)foreseen.delete(foreseen.keys().next().value);
  }
  // A few words about what is in a region of a picture, from the cheap eye.
  async function describe(step,detail,p){
    const address=pictures.address(step.photo.id),file=address&&await pictures.file(address).catch(()=>null);
    if(!file)return;
    const box=detail.photo.crop.map(n=>Math.round(n*1000));
    const out=await closer.ask([{type:'text',text:JSON.stringify({point:p?.map(n=>Math.round(n*1000)),box,showing:step.work?step.work+(step.artist?' by '+step.artist:''):step.see,sentenceOnScreen:step.say,language})},{type:'localImage',path:file}],
      {signal:AbortSignal.timeout(20000),status:status('eye')}).catch(()=>'');
    let got;rows({row(v){got=v}}).write(out);
    const say=text(got?.say,160),name=text(got?.name,40);
    return say&&name?{name,say}:undefined;
  }
  async function nameAt(step,at){
    at=whole(step,at);
    const spot=point(at.map(n=>n*1000));
    if(!step?.photo||!spot)return;
    const address=pictures.address(step.photo.id),file=address&&await pictures.file(address).catch(()=>null);
    if(!file)return;
    const out=await glance.ask([{type:'text',text:'Point: '+spot.map(n=>Math.round(n*1000)).join(', ')+'. The photograph is said to show: '+step.see},{type:'localImage',path:file}],
      {signal:AbortSignal.timeout(15000),status:status('eye')}).catch(()=>'');
    let name;rows({row(v){name=text(v.name,60)}}).write(out);
    return name;
  }
  // What the viewer double-clicked as interesting, waiting for the writer.
  const pointed=[];
  // Trouble on the viewer's side, kept short: the same thing is told once a
  // minute at most, five lines wait at most, and the reply writer is woken for a
  // broken control no more often than every twenty seconds.
  const troubles=[],heard=new Map();let mended=0;
  // A network the writer wanted drawn that the open map does not have: the step goes on without it, and the writers hear why.
  function missed(want){
    troubles.push({kind:'no transit lines',what:want.place,detail:'the open map has no '+want.mode.replace('_',' ')+' lines for "'+want.place+'": the step was shown without them. Say plainly that the lines could not be loaded, and show the city itself with "map" or a real photograph of its metro. Never stand in for the scheme with a form, a graph, routes or any drawn lines: an invented scheme is a false one.'});
    if(troubles.length>5)troubles.shift();feed({viewer:'asked for a network of lines that could not be drawn'});
  }
  // No picture source can be reached (library.js tells it once, and once more when one answers again): said once in the
  // terminal, on the status line and to the writers, who then choose what stands without a photograph.
  pictures.outage?.(out=>{
    if(closed)return;
    publish('pulse',{role:'pictures',phase:out?'retry':'idle',bytes:0});
    if(!out){for(let i=troubles.length-1;i>=0;i--)if(troubles[i].kind==='no pictures')troubles.splice(i,1);return}
    console.warn('Pictures cannot be reached; scenes are drawn as forms until they can.');
    troubles.push({kind:'no pictures',what:'photographs',detail:'No picture source can be reached now: until one answers, photographs do not come and scenes are drawn as forms. Prefer steps that stand without one.'});
    if(troubles.length>5)troubles.shift();
  });
  const broken=kind=>/^(dead press|repeated presses)$/.test(kind);
  // The viewer's screen as the page last measured it, and their pace over the last scenes: facts for the writers to
  // fit the stream to, never kept with what was seen.
  let viewerScreen=null,watching=null;const watched=[];
  const viewing=()=>{const pace=paceOf(watched);return {...(viewerScreen?{viewerScreen}:{}),...(pace?{viewerPace:pace}:{})}};
  // A scene comes on air: the one before it is measured. A scene left because the viewer spoke, or one that stood only
  // because the next was not written yet, or while nobody watched, says nothing about their pace.
  function watch(step){
    const t=Date.now(),was=watching?.step;
    if(was&&step){
      const seconds=(t-watching.at)/1000,need=expected(was)/(Number(look.pace)>0?Number(look.pace):1);
      if(step.era===was.era&&!(step.made>watching.at+need*1000)&&seconds>=1&&seconds<=300){watched.push({seconds,expected:need,acts:watching.acts});if(watched.length>12)watched.shift()}
    }
    watching=step?{step,at:t,acts:0}:null;
  }
  const doings=()=>({...(did.length?{viewerDidLately:did.slice(-8)}:{}),...(basket.length?{viewerHasGathered:basket.map(i=>i.name+' (id '+i.id+')'+(i.count>1?' x '+i.count:''))}:{})});
  // A step that comes from the viewer's own hand needs no model to appear.
  function insert(base){
    const step={id:++serial,era,from:'viewer',made:Date.now(),photo:null,done:true,...base};
    lives.set(step.id,new AbortController());steps.push(step);publish('step',step);
    return step;
  }
  // Hand fills in what has been opened, then thinks on from it.
  async function enrich(step,own,request){
    const life=writing=new AbortController();
    try{await write(hand,'hand',{...request,...doings(),...viewing(),language,fillCardFirst:true,writeNext:2},own,AbortSignal.any([life.signal,AbortSignal.timeout(30000)]),step)}
    catch(error){if(debug&&own===era)console.log('card:',error.message)}
    if(own!==era)return;
    change(step,{card:{...step.card,ready:true}});
    writing=null;await feed({viewer:'is looking at '+step.focus});
  }
  // The full record, if the source has an operation that reads one by its id.
  async function recordOf(id){
    // The source the thing came from knows it; otherwise the one in front is asked.
    if(shelf.get(String(id))?.from==='web')return;
    const of=joined.get(shelf.get(String(id))?.from)||(source&&{source,info});
    const tool=of?.info.tools.find(t=>/(detail|info|item|product|get)/i.test(t.name)&&!/(analog|similar|search|list|discount)/i.test(t.name)&&t.input?.properties?.id&&(t.input.required||['id']).join()==='id');
    if(!tool)return;
    status('source')('asked',0);
    try{return await of.source.call(tool.name,{id:/int|num/.test(String(tool.input.properties.id.type))?Number(id):id},AbortSignal.timeout(9000))}
    catch(error){if(debug)console.log('record:',error.message)}finally{status('source')('idle',0)}
  }
  async function open(id,thing){
    const step=steps.find(s=>s.id===id),item=step?.things?.find(t=>t.id===thing)||basket.find(t=>t.id===thing);
    if(!item)return false;
    const own=turn(),card=insert({focus:item.name,say:item.name,things:[item],card:{of:item.id,item,facts:[],actions:[]},...(brand&&{brand}),source:info&&{title:info.host.replace(/^(www|mcp)\./,''),href:item.href,live:true}});
    note('opened "'+item.name+'"');
    const record=await recordOf(item.id)||shelf.get(String(item.id))?.record;
    if(own===era)enrich(card,own,{viewerOpened:{id:item.id,name:item.name},fullRecord:record?digest(record,7000):'not available'});
    return true;
  }
  function openBasket(){
    if(!basket.length)return false;
    const own=turn(),step=insert({focus:'basket',say:'',things:basket.slice(0,9),card:{basket:true,orders:[...joined.values()].some(j=>j.info.orders)||!!info?.orders,facts:[],actions:[]},...(brand&&{brand})});
    note('opened the basket');
    // Things gathered in an earlier run have lost their pictures. Find them again.
    const lost=step.things.filter(t=>!t.plain&&(!t.picture||!pictures.address(t.picture)));
    if(lost.length)Promise.all(lost.map(async t=>{
      const found=shelf.get(t.id)||things(await recordOf(t.id),source?.pictured||(()=>false)).get(t.id);
      if(found)t.picture=shown([found])[0].picture;
    })).then(()=>change(step,{things:step.things.filter(t=>t.plain||t.picture&&pictures.address(t.picture))}),()=>{});
    enrich(step,own,{viewerOpenedBasket:basket.map(i=>({id:i.id,name:i.name,price:i.price,count:i.count}))});
    return true;
  }
  // Gathering changes what is worth showing next. Let Mind think again, once
  // the viewer has paused.
  function gathered(viewer='keeps gathering things; let the next thoughts grow out of what they have gathered together'){
    clearTimeout(rethink);
    rethink=setTimeout(()=>{
      if(!online||writing)return;
      for(const s of steps)if(s.id>air&&s.from==='mind'){lives.get(s.id)?.abort();lives.delete(s.id);publish('drop',{id:s.id})}
      steps=steps.filter(s=>s.id<=air||s.from!=='mind');
      feed({viewer});
    },5000);
    rethink.unref?.();
  }
  // brought: the viewer's own picture, already on air (into), and its file for the writer to see (image).
  // dialled: the scene whose dial the viewer has just set; the answer may land on it in place.
  async function write(role,who,request,own,signal,target,brought,dialled,began){
    let from,search,count=0,need,ground=request.pageRead?.ground,credit,opening=false,mustSpeak=false,put=null;if(who==='hand')wanted=null;
    const care=who==='mind'&&waited?{effort:'low'}:{};
    const reader=rows({
      row(raw){
        if(own!==era)return;
        speaking=from;
        if(raw.card){
          // A card with nothing opened to hold it: the writer means what the viewer has gathered.
          if(!target){if(who==='hand'&&basket.length&&request.viewerSays)opening=true;return}
          const {facts,actions}=cardOf(raw.card),fig=figure(raw.card.fig);
          const worn=raw.card.look&&looks.forStep(raw.card.look,look);
          change(target,{...(text(raw.card.say,180)?{say:text(raw.card.say,180)}:{}),card:{...target.card,facts,actions,ready:true},...(fig?{chart:fig}:{}),...(worn?{look:worn}:{})});
          return;
        }
        // A way offered on the screen now: the viewer may take it with a press.
        if(raw.offer){
          const label=text(raw.offer.label,32),means=text(raw.offer.means,240),at=steps.find(s=>s.id===air);
          if(label&&means&&at&&!at.place)change(at,{offers:[...(at.offers||[]).filter(o=>o.label!==label),{label,means}].slice(-2)});
          return;
        }
        // The viewer asked for what they have gathered: the basket itself opens.
        if(raw.open==='basket'&&!raw.focus){if(who==='hand'&&basket.length)opening=true;return}
        // A source from the register joins only at the viewer's own press on the offer that named it.
        if(typeof raw.join==='string'&&!raw.focus){if(who==='hand'&&findable.has(raw.join)&&request.viewerPressed&&String(request.youMeantByIt||'').includes(raw.join))wanted=raw.join;else if(debug)console.log('join refused:',String(raw.join).slice(0,90));return}
        // Which picture sources are asked first, or a page of the open web added for this session: only within the owner's table.
        // A tweak of the engine's extensions, or a driver brought for this session: only within what the owner allows.
        if(raw.extension!==undefined&&!raw.focus&&!raw.say){try{const did=extensions.line(raw.extension,'writer');if(debug)console.log('extension:',did)}catch(error){if(debug)console.log('extension refused:',error.message)}return}
        if((raw.sources!==undefined||raw.source!==undefined)&&!raw.focus&&!raw.say){try{const did=steer.steer(raw);pictures.steer?.(steer.ranked());if(debug)console.log('sources:',did)}catch(error){if(debug)console.log('sources refused:',error.message)}return}
        if(raw.need){if(source&&typeof raw.need.tool==='string'||['read','search','works','sources','weather','transit','facts','places'].some(k=>typeof raw.need[k]==='string')||raw.need.extensions!==undefined){if(mustSpeak&&!count)put=raw.need;else need=raw.need}return}
        // What the viewer wants, put into words once and kept for everybody.
        if(typeof raw.wants==='string'&&!raw.focus){if(who==='hand'){wants=text(raw.wants,320);if(debug)console.log('understood:',wants);
          // The answer takes a while; its picture need not wait for it.
          const see=text(raw.see,80);
          if(see&&pictures.file)pictures.search(see,AbortSignal.any([signal,AbortSignal.timeout(30000)]),-1).then(l=>Promise.all(l.slice(0,3).map(p=>pictures.file(p).then(()=>{if(own===era&&!nearby.some(o=>o.id===p.id))nearby.push(p)})))).catch(()=>{})}return}
        // A wish about the screen is carried out, not talked about.
        if(raw.look!==undefined&&!raw.focus&&!raw.say){const patch=looks.lookOf(raw.look);if(patch){relook(patch,who);looked=own}return}
        // The first step about the viewer's own picture is said on the scene that already shows it, never as a second one.
        if(brought?.into&&!brought.said&&raw.focus&&raw.say&&!raw.place&&!raw.items){brought.said=true;if(pour(brought.into,raw)){count++;untold.push({by:who,...brief(brought.into)})}return}
        if(dialled&&!dialled.said&&raw.inPlace===true&&raw.say){dialled.said=true;if(recast(dialled.step,raw)){count++;untold.push({by:who,...brief(dialled.step)})}return}
        if(ground&&raw.fromSource===true)raw.fromWeb=true;
        // Mind may have started while Hand was still at work, and could not know this scene: one of its own that waits, on
        // the same subject and saying the same, gives way. The other way round add() leaves the repeat out, as always.
        if(who==='hand'&&raw.focus&&raw.say){
          const twin=saidAlready(raw.say,steps.filter(s=>s.id>air&&s.era===own&&s.from==='mind'&&sameFocus(s.focus,raw.focus)));
          if(twin)withdraw(twin,'Hand says it');
        }
        // The search lives as long as its scene does: one for a scene that was let go must not stand in the line before the new ones.
        const step=add(raw,search||((signal,order)=>pictures.search(text(raw.see,80)||'',signal,order,text(raw.wiki,110)).catch(()=>[])),own,who);
        search=undefined;
        if(step&&ground&&raw.fromSource===true&&!step.source)change(step,{source:ground});
        // After a forecast every step of this answer rests on it, said or not.
        else if(step&&credit&&!step.source)change(step,{source:credit});
        // An answer with a scene in it was no mere wish about the screen: what waited aside is let go now, not when the
        // whole answer is written, so that it asks no more searches and looks for nobody.
        if(step){if(who==='hand'&&!count){release();began?.()}count++;untold.push({by:who,...brief(step)})}
      },
      bad(error){if(debug)console.log(who,'unreadable row:',error.message)}
    });
    await role.ask(brought?.image?[{type:'text',text:JSON.stringify(request)},{type:'localImage',path:brought.image}]:JSON.stringify(request),{signal,text:reader.write,status:status(who),...care});
    if(opening&&own===era){openBasket();return 1}
    // What a model asks for is fetched, and it goes on with the answer; from a
    // page it may follow a link, but not for ever.
    for(let hop=0;need&&own===era&&hop<3;hop++){
      const asked=need;need=undefined;let answer;
      try{
        if(asked.tool){
          status('source')('asked',0);
          const of=offering(asked.tool);if(!of)throw Error('No joined source offers "'+String(asked.tool).slice(0,60)+'"');
          const result=await of.source.call(asked.tool,asked.args,signal);from=of.info;
          for(const thing of thingsOf(result,of))shelf.set(thing.id,thing);
          while(shelf.size>200)shelf.delete(shelf.keys().next().value);
          answer=digest(result);ground=undefined;
          status('source')('writing',answer.length);
        }else{answer=await look4(asked,signal);ground=answer.ground||ground;credit=answer.credit||credit}
        if(debug)console.log('need',JSON.stringify(asked).slice(0,170),'->',JSON.stringify(answer).length,'characters');
      }catch(error){answer='This did not work: '+error.message+'. Try another way or continue without it.';if(debug)console.log('need',JSON.stringify(asked).slice(0,170),'|',error.message)}
      finally{if(asked.tool)status('source')('idle',0)}
      // Whoever asked is looking at a screen that says nothing yet. Once something
      // has come back, it is spoken before anything more is looked up: a further
      // need is taken only after a step.
      mustSpeak=!count&&who==='hand'&&!!request.viewerSays&&!asked.sources&&typeof answer!=='string';put=null;
      if(own===era)await role.ask(JSON.stringify({[asked.tool?'sourceAnswered':'webAnswered']:answer,language,writeNext:who==='hand'?3:4,
        ...(hop===2?{note:'No further needs now.'}:mustSpeak?{note:'Nothing has been said to the viewer yet. Write the first step now from this answer, as far as it goes; a need line is taken only after a step.'}:{})}),{signal,text:reader.write,status:status(who),...care});
      if(own===era&&mustSpeak&&!count&&put){
        if(debug)console.log(who,'looked further without a word: asked to speak first');
        put=null;await role.ask(JSON.stringify({note:'You wrote no step. Write one step now from what you have already read, then put your need line again.',language,writeNext:2}),{signal,text:reader.write,status:status(who),...care});
        // Whoever still will not speak is not kept from looking: silence must not last for ever either.
        if(!count&&put)need=put;
      }
      mustSpeak=false;
    }
    return count;
  }
  // The works of an artist that can be shown are looked up right behind the picture of the scene that names the artist,
  // not when the next thoughts are about to be asked for: those wait four seconds at most, counted from the look-up.
  const oeuvres=new Map();
  function oeuvreOf(artist,order=-1){
    if(!pictures.oeuvre)return;
    const key=artist.toLowerCase(),had=oeuvres.get(key);if(had)return had;
    const one={at:Date.now(),list:pictures.oeuvre(artist,AbortSignal.timeout(80000),order).catch(()=>[]).then(list=>{if(!list.length&&oeuvres.get(key)===one)oeuvres.delete(key);return list})};
    oeuvres.set(key,one);if(oeuvres.size>20)oeuvres.delete(oeuvres.keys().next().value);
    return one;
  }
  // Keep writing until the reserve is full. A failure waits and tries again;
  // what is already on screen goes on living in the meantime.
  async function feed(extra){
    if(!online||writing||ahead()>=reserve&&!extra)return;
    clearTimeout(retry);
    const own=era,turn=writing=new AbortController();
    try{
      const known=untold;untold=[];
      const now=steps.find(s=>s.id===air);
      // While an artist is the subject, the writer knows which works can be shown.
      const artist=steps.slice(-5).findLast(s=>s.artist)?.artist,asked=artist&&oeuvreOf(artist),works=asked?await Promise.race([asked.list,new Promise(r=>setTimeout(r,Math.max(0,asked.at+4000-Date.now()),[]).unref())]):[],had=new Set(steps.map(s=>s.work).filter(Boolean));
      turn.signal.throwIfAborted();
      const made=await write(mind,'mind',{...(extra||{viewer:'silent, keeps watching'}),...context(mind),
        language,alreadyWritten:known.filter(k=>k.by!=='mind').map(({focus,say})=>({focus,say})),
        onScreenNow:now&&brief(now),...(pointed.length?{viewerMarked:pointed.splice(0)}:{}),...(troubles.length?{viewerTrouble:troubles.splice(0)}:{}),machinesReady:workshop.ready(),...(works.length?{artist,worksWithPictures:works.map(a=>a.title).filter(t=>!had.has(t))}:{}),...doings(),...viewing(),...branded(),writeNext:batch},own,AbortSignal.any([turn.signal,AbortSignal.timeout(90000)]));
      untold=untold.filter(k=>k.by!=='mind');
      misses=made?0:misses+1;if(made)waited=false;
    }catch(error){
      if(own===era&&!turn.signal.aborted||error.name==='TimeoutError'){misses++;if(debug)console.log('mind:',error.message)}
    }finally{
      if(writing===turn){
        writing=null;
        if(misses){publish('pulse',{role:'mind',phase:'retry',bytes:0});retry=setTimeout(feed,Math.min(20000,1500*2**misses))}
        else feed(pointed.length?{viewer:'double-clicked something to mark it as interesting'}:troubles.length?{viewer:'something did not work for them'}:undefined);
      }
    }
  }
  // A new line outranks everything prepared. The step on screen stays where it
  // is and becomes the place the answer starts from.
  // A line may turn out to be only a wish about the screen. Then what was
  // prepared is still good, so it waits aside until the answer shows its kind.
  function turn(hold){
    nearby=nearby.slice(-4);
    era++;for(const w of [writing,answering])w?.abort(Error('The viewer spoke'));writing=answering=null;clearTimeout(retry);misses=0;waited=true;
    const later=steps.filter(s=>s.id>air);
    if(hold)aside.push(...later);else{release();for(const s of later){lives.get(s.id)?.abort();lives.delete(s.id)}}
    steps=steps.filter(s=>s.id<=air);untold=[];placed();
    publish('turn',{era,after:air});
    return era;
  }
  function withdraw(s,why){
    if(debug)console.log('#'+s.id,s.focus,'| taken back:',why);
    lives.get(s.id)?.abort();lives.delete(s.id);steps=steps.filter(x=>x!==s);untold=untold.filter(k=>k.say!==s.say);publish('drop',{id:s.id});placed();
  }
  function release(){for(const s of aside){lives.get(s.id)?.abort();lives.delete(s.id)}aside=[]}
  async function answer(request,fresh=true){
    if(closed)return;
    const own=fresh?turn(true):era,life=writing=answering=new AbortController();
    if(request.typed)question(own,request.typed);if(request.opens)opening=own;
    const at=steps.find(s=>s.id===(request.at??air));
    const words=request.said.viewerSays||request.said.viewerPressed&&'(pressed "'+request.said.viewerPressed+'")'||request.said.viewerPointsAt&&'(pointed at '+request.said.viewerPointsAt+')'||request.said.viewerShows&&'(showed a picture of their own)'||request.said.viewerSet&&'(set '+request.said.viewerSet.name+' to '+request.said.viewerSet.value+')';
    const before=context(hand);heardFrom(words);
    const ask={...request.said,onScreenWhenTheySpoke:at&&brief(at),...doings(),...viewing()};
    let made=0,going=false,soon;
    // Hand has already done what was asked. Mind only thinks on from there.
    const goOn=()=>{
      const {ask:done,...rest}=ask;
      // Mind never sees what was attached for Hand: it is told what is on the screen instead.
      if(rest.viewerShows)rest.viewerShows='a picture of their own. It is on the screen now, and what it shows has been said (see toldSoFar). Go on from it to related scenes; do not describe it again.';
      return feed(done?{...rest,alreadyDone:done+' Do not build it again.'}:rest);
    };
    // Hand may go on looking things up after its first scene. Mind waits for its end, or six seconds, whichever is sooner.
    const began=()=>{soon=setTimeout(()=>{
      if(own!==era||writing!==life||!online)return;
      if(debug)console.log('mind starts while hand is at work');
      going=true;writing=null;goOn();
    },patience);soon.unref?.()};
    try{made=await write(hand,'hand',{...before,...ask,screenNow:screen(),machinesReady:workshop.ready(),...branded(),writeNext:2},own,AbortSignal.any([life.signal,AbortSignal.timeout(75000)]),undefined,request.brought,request.dialled,began)}
    catch(error){if(debug&&own===era)console.log('hand:',error.message)}
    finally{clearTimeout(soon);if(answering===life)answering=null}
    if(own!==era)return;
    // Hand wants a source from the register opened: it joins, shows itself, and Hand goes on with it.
    if(wanted){
      const url=wanted,again={viewerPressed:request.said.viewerPressed,theyAskedBefore:wants||undefined,language};wanted=null;
      turn();questions.delete(own);
      try{again.liveSourceConnected=await connect(url);again.ask=openIt;try{reveal(/\p{Script=Cyrillic}/u.test(language))}catch(error){if(debug)console.log('reveal:',error.message)}}
      catch(error){if(debug)console.log('join:',error.message);again.note='The source at '+url.slice(0,90)+' did not open: '+error.message+'. Say so in a few words, then help in another way.'}
      return answer({said:again,at:air,typed:request.typed},!again.liveSourceConnected);
    }
    // Mind is at work already.
    if(going)return;
    writing=null;
    // Only the screen changed: the step that was showing comes back, and with
    // it everything prepared after it. Mind is not given the line as a subject.
    if(looked===own&&!made){
      for(const s of aside){steps.push(s);publish('step',s)}
      aside=[];waited=false;publish('again',{id:air});
      return feed();
    }
    release();
    await goOn();
  }
  return {
    async say(input,at){
      if(debug)console.log('viewer says:',input.slice(0,160));
      let revealed=false;
      const said={viewerSays:input,language:'the language of viewerSays'},found=/(?:https?:\/\/)?(?:[\p{L}\d-]+\.)+\p{L}{2,}(?:\/[^\s"'<>]*)?/u.exec(input)?.[0],address=found&&(/^https?:/.test(found)?found.replace(/^http:/,'https:'):/\/|\.(com|org|net|io|dev|ru|app|ai)$/.test(found)?'https://'+found:undefined)?.replace(/[.,;:!?)]+$/,'');
      try{
        if(address&&/mcp|\bsse\b/i.test(address)){
          turn();
          said.viewerSays=input.replace(address,'').trim()||'Show me what is there.';
          try{
            const known=joined.has(new URL(address).href)||joined.has(new URL('/mcp',address).href);
            said.liveSourceConnected=await connect(address);said.ask=openIt;
            if(!known)try{reveal(/\p{Script=Cyrillic}/u.test(input)||/^ru/.test(language));revealed=true}catch(error){if(debug)console.log('reveal:',error.message)}
          }
          catch(error){
            if(debug)console.log('connect:',error.message);
            said.note='The viewer gave a source address, but it did not connect: '+error.message+'. Say so plainly in the first step.';
          }
        }
        // Any other address is a page: it is read before anyone speaks about it.
        else if(address){
          try{links.add(new URL(address).href);said.pageRead=await look4({read:address},AbortSignal.timeout(9000));said.hint='They mean this page. Explain it from what it says; show its numbers and pictures.'}
          catch(error){if(debug)console.log('page:',error.message);said.note='The address '+address.slice(0,120)+' could not be read: '+error.message+'. Say so in a few words, then help in another way, for example with a search.'}
        }
        language='the one the viewer wrote in: "'+said.viewerSays.slice(0,60)+'"';
        await answer({said,at,typed:input},!revealed);
      }catch{}
    },
    // The viewer brings a picture of their own, with the words in their line, if any. It is the viewer speaking: what
    // was prepared gives way. Their picture is on the screen at once, as it is, before anybody is asked; then the
    // writer who answers them looks at it with them, and says what it shows on that very scene.
    async show({picture,words='',at}){
      if(closed||typeof picture!=='string'||!/^[\w-]{6,60}$/.test(picture))return;
      words=text(words,2000)||'';
      if(debug)console.log('viewer shows a picture of their own'+(words?': '+words.slice(0,160):''));
      try{
        const own=turn();
        const step=insert({focus:'',say:words,photo:{id:picture,own:true}});
        const p=pictures.address?.(picture),file=p&&await Promise.resolve(pictures.file(p)).catch(()=>null);
        if(own!==era)return;
        if(words)language='the one the viewer wrote in: "'+words.slice(0,60)+'"';
        const said={viewerShows:file?'a picture of their own (attached)':'a picture of their own, which could not be read',...(words?{viewerSays:words}:{}),language:words?'the language of viewerSays':language};
        await answer({said,at:Number.isSafeInteger(at)?at:undefined,typed:words||undefined,brought:{into:step,image:file||undefined}},false);
      }catch(error){if(debug)console.log('show:',error.message)}
    },
    browse,
    // Everything the viewer does comes through here. What is immediate happens
    // at once; what it means is left to the models.
    // What did not work for the viewer. A broken control goes to Hand at once,
    // who may do what was meant another way; the rest waits for Mind's next turn.
    // The page's graphics card could not compile a solid thing's program.
    unbuilt(id,error){if(Number.isSafeInteger(id)&&typeof error==='string')unbuilt(id,error.slice(0,400)).catch(()=>{})},
    trouble({kind,what,where,detail,id}){
      kind=text(kind,30);if(!kind)return;
      const line={kind,...(text(what,120)?{what:text(what,120)}:{}),...(text(where,90)?{where:text(where,90)}:{}),...(text(detail,160)?{detail:text(detail,160)}:{})};
      const sign=kind+'|'+(line.what||'')+'|'+(line.where||''),now=Date.now();
      if(now-(heard.get(sign)??0)<60000)return;heard.set(sign,now);if(heard.size>200)heard.delete(heard.keys().next().value);
      if(debug)console.log('trouble:',kind,line.what?'"'+line.what+'"':'',line.where||'',line.detail||'');
      note(kind+(line.what?' on "'+line.what+'"':'')+(line.where?' in '+line.where:''),false);
      const step=steps.find(s=>s.id===id);
      if(broken(kind)&&step&&now-mended>20000){
        mended=now;
        answer({said:{viewerTrouble:line,onScreen:brief(step),language},at:id}).catch(()=>{});
        return;
      }
      troubles.push(line);if(troubles.length>5)troubles.shift();
      feed({viewer:'something did not work for them'});
    },
    async act({kind,id,thing,index,basket:held,what,around,where,point:at}){
      if(Array.isArray(held))basket=held.slice(0,40).filter(i=>i&&text(String(i.id??''),40)&&text(i.name,90)).map(i=>({id:String(i.id),name:text(i.name,90),
        count:Math.min(99,Math.max(1,Math.round(Number(i.count))||1)),...(Number.isFinite(i.price)&&/^[A-Z]{3}$/.test(i.currency||'')?{price:i.price,currency:i.currency}:{}),
        ...(typeof i.picture==='string'&&/^[\w-]{6,60}$/.test(i.picture)?{picture:i.picture}:{}),...(/^https:\/\//.test(i.href||'')?{href:i.href}:{}),...(i.plain===true?{plain:true}:{}),...(text(i.unit,12)&&Number.isFinite(i.price)?{unit:text(i.unit,12)}:{})}));
      const step=steps.find(s=>s.id===id),name=basket.find(i=>i.id===thing)?.name||step?.things?.find(t=>t.id===thing)?.name||shelf.get(String(thing))?.name;
      if(kind==='hello')return {};
      if(kind==='took'||kind==='removed'){note(kind+' "'+(name||thing)+'"');gathered();return {}}
      if(kind==='map'){
        const at=Array.isArray(index)&&index.length===3&&index.every(Number.isFinite)?index:null;
        if(at){const near=text(thing,40);note('moved the map to '+at[0].toFixed(2)+', '+at[1].toFixed(2)+(near?' near '+near:'')+', about '+Math.round(at[2])+' km across');gathered('is exploring the map by hand; let the next thoughts be about the place they are looking at now')}
        return {};
      }
      // A part of a figure: opened for a closer look, or pointed at as a question.
      if(kind==='part'){
        const name=text(String(thing||''),200);if(!name){note('went back to the whole in "'+(step?.focus||'the figure')+'"');return {}}
        note((index===1?'pointed at "':'opened "')+name+'" in the figure "'+(step?.fig?.title||step?.focus||'')+'"');
        if(index===1&&step)(async()=>{
          const said={viewerPointsAt:name.split('/').at(-1),partOf:name,inFigure:step.fig?.title||step.say,language};
          if(step.fig?.base)try{const u=step.fig.base+name.split('/').map(encodeURIComponent).join('/');links.add(u);said.pageRead=await look4({read:u},AbortSignal.timeout(8000))}catch{}
          await answer({said,at:id});
        })().catch(()=>{});
        return {};
      }
      // A station pressed on the lines of a city: the writer hears which, on which lines, and answers about it.
      if(kind==='station'){
        const name=text(String(thing||''),80),place=step?.map?.transit?.place||text(where,80);if(!name||!step)return {};
        note('pressed the station "'+name+'" on the map of '+(place||'the lines'));
        answer({said:{viewerPointsAt:name,stationOn:text(around,300),onTheLinesOf:place,language},at:id}).catch(()=>{});
        return {};
      }
      // A place named on a map, pressed: the writer hears which, and answers about it.
      if(kind==='place'){
        const name=text(String(thing||''),80);if(!name||!step)return {};
        note('pressed "'+name+'" on the map of "'+(step.focus||'')+'"');
        answer({said:{viewerPointsAt:name,onTheMapOf:step.focus||step.say,language},at:id}).catch(()=>{});
        return {};
      }
      if(kind==='turned'){note('turned "'+(step?.focus||'it')+'" to see it from another side');return {}}
      // A double-click: "this interests me". A pointer for the writer, not an order;
      // whether to dive in, to offer it or to go on is the model's call.
      if(kind==='marked'){
        let name=text(what,80);const context=text(around,400);
        if(!name&&step?.photo&&at)name=await nameAt(step,at);
        if(!name)return {};
        note('double-clicked "'+name+'" as interesting'+(step?' in "'+(step.focus||'')+'"':''));
        pointed.push({what:name,...(context&&context!==name?{around:context}:{}),...(text(where,30)?{where:text(where,30)}:{}),...(step?{onStep:brief(step)}:{})});
        if(pointed.length>4)pointed.shift();
        feed({viewer:'double-clicked something to mark it as interesting'});
        return {ok:true,name};
      }
      // A value set on a dial: it stays on the scene as set, and the writer answers it, in place or with new steps.
      if(kind==='set'){
        const d=step?.dial;if(!d||!lives.has(step.id))return {};
        const v=d.stops?Number.isInteger(index)&&index>=0&&index<d.stops.length?index:undefined:Number.isFinite(index)?settle(d,index):undefined;
        if(v===undefined)return {};
        change(step,{dial:{...d,at:v}});
        const value=d.stops?d.stops[v]:v;note('set "'+d.name+'" to '+valueOf(step.dial)+' on '+(step.focus||''));
        answer({said:{viewerSet:{name:d.name,value,...(d.unit?{unit:d.unit}:{})},question:d.ask,on:brief(step),language},at:id,dialled:{step}}).catch(()=>{});
        return {ok:true};
      }
      // A way the model offered on screen, taken by the viewer.
      if(kind==='offer'){
        const o=step?.offers?.[index];if(!o)return {};
        note('took the offer "'+o.label+'" on '+(step.focus||''));
        answer({said:{viewerPressed:o.label,youMeantByIt:o.means,on:brief(step),language},at:id}).catch(()=>{});
        return {ok:true};
      }
      if(kind==='into'){
        note('zoomed right into "'+(step?.focus||'it')+'"');
        if(step?.card?.of)answer({said:{viewerZoomsInto:name||step.focus,recordInTheLiveSource:step.card.of,meaning:'They want to be inside it: what it is made of, how it is built, at a smaller scale.',language},at:id}).catch(()=>{});
        // Zooming into a machine, a model or a sculpted form is looking closely at
        // what is under the fingers: that part, nearer, and how it works.
        else if(step&&(step.mechanism||step.mech||step.model||step.build||step.solid||step.form||step.shape)){
          const where=at?(at[1]<.38?'upper ':at[1]>.62?'lower ':'')+(at[0]<.38?'left':at[0]>.62?'right':'middle')+' of the screen':undefined;
          answer({said:{viewerZoomsInto:what||step.focus,...(what?{partOf:step.focus}:{where}),language,meaning:'They look closely at '+(what?'this part':'this place')+' of what is on the screen. Show it nearer and larger, as itself: its detail, its material, how it moves or works. Do not go to another subject.'},at:id}).catch(()=>{});
          return {ok:true,asked:true};
        }
        return {ok:true};
      }
      if(kind==='back'){note('went back to '+(step?.focus||'an earlier place'));return {}}
      if(kind==='open')return {ok:await open(id,String(thing))};
      if(kind==='basket')return {ok:openBasket()};
      if(kind==='press'){
        const action=step?.card?.actions[index];
        if(!action)return {};
        note('pressed "'+action.label+'" on '+step.focus);
        answer({said:{viewerPressed:action.label,youMeantByIt:action.means,about:{name:step.focus,id:step.card.of},language},at:id}).catch(()=>{});
        return {ok:true};
      }
      // Only here, and only by the viewer's own press, is an order prepared.
      if(kind==='order'){
        // The source in front prepares the order if it can; otherwise one that can.
        const shop=info?.orders?{source,info}:[...joined.values()].reverse().find(j=>j.info.orders);
        if(!basket.length||!shop)return {};
        note('asked for an order link');
        return {link:await shop.source.order(basket,AbortSignal.timeout(12000))};
      }
      return {};
    },
    async look(id,at,thing,into,crop){
      const step=steps.find(s=>s.id===id),item=step?.things?.find(t=>t.id===thing);
      if(item){await answer({said:{viewerPointsAt:item.name,recordInTheLiveSource:item.id,language},at:id});return item.name}
      // The region the viewer zoomed to is shown at once; its sentence follows.
      const seen=into&&crop&&step?.photo&&!step.photo.logo&&!step.card&&!step.place&&regionOf(step,crop);
      if(seen&&lives.has(step.id)){
        const own=turn();if(own!==era)return;
        const {marks,tour,part,core,door,...photo}=step.photo;
        const detail=insert({focus:'',say:'',see:step.see,work:step.work,artist:step.artist,world:step.world,river:step.river,look:step.look,close:true,detail:true,source:step.source,photo:{...photo,crop:seen}});
        details.set(step.id,detail.id);if(details.size>40)details.delete(details.keys().next().value);
        const early=foreseen.get(step.id),ready=early&&overlap(early.crop,seen)>.35*Math.min(seen[2]*seen[3],early.crop[2]*early.crop[3])?early.said:known(step,seen);
        foreseen.delete(step.id);
        Promise.resolve(ready||describe(step,detail,whole(step,at))).then(near=>near||(ready?describe(step,detail,whole(step,at)):undefined)).then(near=>{
          if(closed||own!==era)return;
          if(near)change(detail,{focus:near.name,say:near.say});
          note('zoomed into '+(near?.name||'a detail')+' in '+step.focus);
          answer({said:{viewerZoomsInto:near?.name||'a detail of '+step.focus,language,meaning:'They look closely at this detail of the same picture. It is on the screen now'+(near?' with the sentence "'+near.say+'"':'')+'. Go on from what is seen there; do not say it again.'},at:detail.id},false).catch(()=>{});
        });
        return 'detail';
      }
      const near=into&&step?.photo&&!step.photo.logo&&!step.card&&!step.place&&await detailAt(step,at).catch(()=>null);
      if(near&&lives.has(step.id)){
        const own=turn();if(own!==era)return;
        const {marks,tour,part,core,door,...photo}=step.photo;
        const detail=insert({focus:near.name,say:near.say,see:step.see,work:step.work,artist:step.artist,world:step.world,river:step.river,look:step.look,close:true,detail:true,source:step.source,photo:{...photo,crop:near.crop}});
        details.set(step.id,detail.id);if(details.size>40)details.delete(details.keys().next().value);
        note('zoomed into '+near.name+' in '+step.focus);
        answer({said:{viewerZoomsInto:near.name,language,meaning:'They look closely at this detail of the same picture. It is on the screen now with the sentence "'+near.say+'". Go on from what is seen there; do not say it again.'},at:detail.id},false).catch(()=>{});
        return near.name;
      }
      const name=step?.photo&&await nameAt(step,at);
      if(name){
        note((into?'zoomed into ':'pointed at ')+name+' in '+step.focus);
        answer({said:into?{viewerZoomsInto:name,meaning:'Go inside it, at a smaller scale.',language}:{viewerPointsAt:name,language},at:id}).catch(()=>{});
      }
      return name;
    },
    detailed:id=>details.has(id),
    foresee(id,at,crop){foresee(steps.find(s=>s.id===id),at,crop)},
    air(id,language){
      if(!Number.isSafeInteger(id)||!steps.some(s=>s.id===id))return;
      // A scene is remembered in the language it was seen in.
      if(languages.known(language)){heardIn.set(id,language);if(heardIn.size>100)heardIn.delete(heardIn.keys().next().value)}
      // What has been on the screen is remembered as it stood when it left, in order: a journey can be saved from it.
      if(id!==showing)watch(steps.find(s=>s.id===id));
      if(id!==showing){const was=steps.find(s=>s.id===showing);if(was&&!was.card)seen.push({...JSON.parse(JSON.stringify(was)),...(heardIn.has(was.id)?{language:heardIn.get(was.id)}:{})});while(seen.length>60)seen.shift();showing=id}
      air=Math.max(air,id);placed();
      // Keep a short past for the way back; release the rest. Whoever walks in
      // and out of a place must find it alive, however much was opened there.
      const behind=steps.filter(s=>s.id<=air),places=behind.filter(s=>s.place).slice(-4),gone=new Set(behind.slice(0,-14).filter(s=>!places.includes(s)));
      if(gone.size){for(const s of gone)lives.delete(s.id);steps=steps.filter(s=>!gone.has(s))}
      feed();
    },
    // quiet: a line is about to be said for the viewer, so nothing is written to open with.
    connect(lang,{quiet=false}={}){
      if(lang&&!language.startsWith('the one'))language=lang;
      online=true;
      mind.warm();hand.warm();eye.warm();scout.warm();sculptor.warm();glance.warm();
      if(quiet)return;
      if(!steps.length)answer({said:{viewer:'has just opened the channel and has said nothing yet',language,
        localTime:new Date().toLocaleString('en-GB',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}),
        ask:'Open with one concrete, sensuous thing that fits this hour and season, and let the thought grow from there.'},opens:true}).catch(()=>{});
      else feed();
    },
    // Nobody is watching: nothing is written and nothing is spent.
    // The page has measured the viewer's screen again: the writers hear it at their next ask.
    viewer(raw){viewerScreen=screenOf(raw)??viewerScreen},
    disconnect(){watching=null;online=false;clearTimeout(retry);clearTimeout(rethink);era++;release();for(const w of [writing,answering])w?.abort(Error('Nobody is watching'));writing=answering=null},
    // What the last run left (reserve.js): scenes nobody has seen, shown first, and the last ones seen, as words only.
    restore({ahead:kept=[],seen:told=[]}){
      const words=({made,...s})=>s;last=told;earlier=told.map(words);
      // They are scenes of this run now: numbered from here, and no answer to a question of the last one.
      for(const s of kept){const step={...s,id:++serial,era};steps.push(step);lives.set(step.id,new AbortController())}
      // Enough to watch while Mind takes its usual care.
      if(steps.length>=3)waited=false;
      untold=steps.map(s=>({by:'earlier',...brief(s)}));
    },
    // The same for the next run: what waits now, and what was on the screen last.
    reserve(){
      const now=steps.find(s=>s.id===showing),fine=s=>!hourly.has(s.id);
      return {ahead:steps.filter(s=>s.id>air&&fine(s)),seen:[...seen,...(now?[now]:[])].filter(fine),last,brief};
    },
    snapshot:()=>({steps,air,era,look}),
    // Everything seen so far in this run, oldest first, the scene on the screen included.
    journey(){
      const now=steps.find(s=>s.id===showing),told=new Set();
      return [...seen,...(now&&!now.card?[{...JSON.parse(JSON.stringify(now)),...(heardIn.has(now.id)?{language:heardIn.get(now.id)}:{})}]:[])].map(s=>{if(told.has(s.era)||!questions.get(s.era))return s;told.add(s.era);return {...s,question:questions.get(s.era)}});
    },
    // The owner's own settings: how the screen looks, and who writes.
    relook(raw){const patch=looks.lookOf(raw);if(patch)relook(patch,'viewer');return look},
    retune(){for(const r of hired)r.retune?.();hired.delete(mind);hired.delete(hand);cast();mind.warm?.();hand.warm?.();if(debug)console.log('models:',names.mind||names.hand||'default','/',names.eye||'default')},
    close(){online=false;closed=true;clearTimeout(retry);clearTimeout(rethink);for(const w of [writing,answering])w?.abort(Error('Closed'));for(const l of lives.values())l.abort();models.close()}
  };
}
export {channel,figure,chart,framesOf,worldOf,skyOf,pairOf,dialOf,placeOf,pagePlace,codeOf,graphOf,cardOf,listOf,transitOf};
