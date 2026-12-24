import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {network as asked,known,build,facts,scheme,trim} from '../../main/js/extensions/transit/index.js';
import {locate} from '../../main/js/extensions/places/index.js';
// The core gives transit its places: so does this test.
const network=(place,o={})=>asked(place,{...o,locate:(q,x)=>locate(q,{...x,fetcher:o.fetcher,...(o.reach?{reach:o.reach}:{})})});
import {transitOf} from '../../main/js/core/channel.js';
import {still,sealed} from '../../main/js/core/journey.js';
import {channel} from './closing.js';
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
// A made-up city in the shape the open map answers. Line 1 runs both ways (two routes under one master, which says
// "red" where its routes say an exact colour); line 2 has no colour; line 3 stops near line 2's Delta under another name.
// Gamma is on lines 1 and 2 under one name; a tram route is not a subway.
const node=(id,name,lat,lon,more={})=>({type:'node',id,lat,lon,tags:{name,public_transport:'stop_position',...more}});
const route=(id,ref,stops,tags={})=>({type:'relation',id,members:[...stops.map(s=>({type:'node',ref:s,role:'stop'})),{type:'way',ref:900,role:''}],tags:{type:'route',route:'subway',ref,name:'Line '+ref+': A => B',...tags}});
const city={elements:[
  node(1,'Alpha',55.700,37.600,{'name:ru':'Альфа'}),node(2,'Beta',55.710,37.610),node(3,'Gamma',55.720,37.620),
  node(4,'Gamma',55.7205,37.6206),node(5,'Delta',55.730,37.630),node(6,'Epsilon',55.740,37.640),
  node(7,'Zeta',55.7302,37.6304),node(8,'Eta',55.750,37.650),node(9,'Theta',55.760,37.600),
  route(11,'1',[1,2,3],{colour:'#E42313'}),route(12,'1',[3,2,1],{colour:'#E42313'}),
  route(21,'2',[4,5,6]),route(31,'3',[7,8],{colour:'#00f'}),
  {type:'relation',id:41,members:[{type:'node',ref:9,role:'stop'},{type:'node',ref:1,role:'stop'}],tags:{type:'route',route:'tram',ref:'T'}},
  {type:'relation',id:51,members:[{type:'relation',ref:11,role:''},{type:'relation',ref:12,role:''}],tags:{type:'route_master',route_master:'subway',ref:'1',name:'Red line',colour:'red'}},
  {type:'way',id:900,nodes:[1,2],geometry:[{lat:55.7,lon:37.6},{lat:55.71,lon:37.61}]}]};
function service({answer=city,status=200,places=true}={}){
  const asked=[];
  const fetcher=async(url,options={})=>{const u=new URL(url);asked.push({url:u,options});
    if(u.hostname.startsWith('geocoding'))return {ok:true,status:200,json:async()=>places?{results:[{name:u.searchParams.get('name'),latitude:55.72,longitude:37.62,country:'Testland'}]}:{}};
    return {ok:status===200,status,body:{cancel:async()=>{}},json:async()=>answer}};
  return {asked,fetcher};
}
const fresh=()=>({folder:fs.mkdtempSync(path.join(os.tmpdir(),'transit-')),memory:new Map()});
test('A network is asked for once by the place name only, its two directions become one line, and it is kept on disk',async()=>{
  const s=service(),where=fresh(),net=await network('Testville',{fetcher:s.fetcher,...where});
  assert.equal(s.asked.length,2);
  const [geo,map]=s.asked;assert.equal(geo.url.searchParams.get('name'),'Testville');
  assert.equal(map.url.href,'https://overpass-api.de/api/interpreter');assert.equal(map.options.method,'POST');
  const query=new URLSearchParams(map.options.body).get('data');assert.match(query,/^\[out:json\]\[timeout:40\];rel\[type=route\]\[route=subway\]\(55\.3\d+,36\.9\d+,56\.1\d+,38\.3\d+\)/);
  assert.doesNotMatch(JSON.stringify(map.options.headers),/@|mailto|http/,'no contact details are sent');
  assert.deepEqual(net.lines.map(l=>[l.ref,l.name,l.color]),[['1','Red line','#e42313'],['2','Line 2','#9a9a9a'],['3','Line 3','#0000ff']],'an exact colour before a plain name; none is made up');
  assert.deepEqual(net.lines[0].runs.length,1,'the way back is the same way');
  const names=l=>l.stations.map(i=>net.stations[i].name);
  assert.deepEqual(names(net.lines[0]),['Alpha','Beta','Gamma']);assert.deepEqual(names(net.lines[1]),['Gamma','Delta','Epsilon']);
  for(const l of net.lines)assert.equal(new Set(l.stations).size,l.stations.length,'a station appears once on its line');
  assert.ok(!net.stations.some(s=>s.name==='Theta'),'a tram is not a subway');
  const at=n=>net.stations.find(s=>s.name===n);
  assert.deepEqual(at('Gamma').lines,[0,1],'one name close by is one station of two lines');
  assert.ok(at('Gamma').interchange&&at('Delta').interchange&&at('Zeta').interchange&&at('Delta').hub===at('Zeta').hub,'within 300 m another name is the same interchange');
  assert.ok(!at('Alpha').interchange&&!at('Eta').interchange);
  assert.equal(net.lines[0].paths?.length,1,'tracks the answer brings are used');
  assert.equal(net.source,'OpenStreetMap');
  // Asked again: nobody is asked; in Russian, the names the map has in Russian.
  assert.equal((await network('testville',{fetcher:s.fetcher,...where})).lines.length,3);assert.equal(s.asked.length,2);
  assert.equal((await network('Testville',{fetcher:s.fetcher,folder:where.folder,memory:new Map(),language:'ru'})).stations[0].name,'Альфа','the disk answers after a restart');
  assert.equal(s.asked.length,2);
  assert.equal(known('Testville',{...where}).lines.length,3);assert.equal(known('Elsewhere',{...where}),undefined,'never asked: not known');
});
test('The facts for the writer are short and true',async()=>{
  const net=build({...trim(city.elements).reduce((o,e)=>(o.elements.push(e),o),{elements:[]}),mode:'subway',place:'Testville, Testland',at:[55.72,37.62]});
  const f=facts(net);
  assert.equal(f.lines,3);assert.equal(f.stations,net.stations.length);assert.equal(f.interchanges,2);
  assert.equal(f.each[0],'1 · Red line · #e42313 · 3 stations · Alpha – Gamma');
  assert.ok(f.busiest.some(b=>/^Gamma: 2 lines \(1, 2\)$/.test(b)));
  assert.ok(JSON.stringify(f).length<=2000);
  // Forty lines and more are cut to forty, and the facts stay within their size.
  const many={elements:[],mode:'subway',at:[55,37]};
  for(let l=0;l<50;l++){const ids=[];for(let s=0;s<20;s++){const id=l*100+s+1;ids.push(id);many.elements.push(node(id,'Stop '+l+'-'+s,55+l*.01,37+s*.01))}many.elements.push(route(10000+l,'L'+l,ids,{colour:'#123456'}))}
  const big=build(many);assert.equal(big.lines.length,40);assert.ok(big.stations.length<=800);
  assert.ok(JSON.stringify(facts(big)).length<=2000);
});
test('No place, no lines, or a busy map: null or an error, remembered so that nobody is asked again at once',async()=>{
  const none=service({places:false}),w1=fresh();assert.equal(await network('Atlantis',{fetcher:none.fetcher,...w1}),null);assert.equal(await network('Atlantis',{fetcher:none.fetcher,...w1}),null);assert.equal(none.asked.length,1);
  const empty=service({answer:{elements:[]}}),w2=fresh();assert.equal(await network('Emptyville',{fetcher:empty.fetcher,...w2}),null);assert.equal(empty.asked.length,2);
  assert.equal(await network('Emptyville',{fetcher:empty.fetcher,...w2}),null);assert.equal(empty.asked.length,2);assert.deepEqual(fs.readdirSync(w2.folder),[],'nothing empty is kept on disk');
  const busy=service({status:429}),w3=fresh();await assert.rejects(network('Busytown',{fetcher:busy.fetcher,patience:0,...w3}),/busy/);await assert.rejects(network('Busytown',{fetcher:busy.fetcher,patience:0,...w3}),/busy/);
  // The place once, each of the map's three servers once, the first once more after a pause: and the second call asks nobody.
  assert.equal(busy.asked.length,5,'a busy map is asked once at each of its servers and not again in a loop');
});
test('A transit field is taken strictly and resolved to what the page draws',()=>{
  assert.equal(transitOf(null),undefined);assert.equal(transitOf({mode:'subway'}),undefined);assert.equal(transitOf(['Moscow']),undefined);
  assert.deepEqual(transitOf({place:' Moscow ',mode:'bus',stress:['1',2,'1','3','4'],names:Array.from({length:20},(_,i)=>'S'+i),extra:1}),{place:'Moscow',mode:'subway',stress:['1','2','3'],names:Array.from({length:12},(_,i)=>'S'+i)});
  const net=build({...{elements:trim(city.elements)},mode:'subway',place:'Testville, Testland',at:[55.72,37.62]}),m=scheme(net,{stress:['red',' 3 '],names:['gamma','Nowhere']});
  assert.deepEqual(m.transit.lines.map(l=>!!l.stress),[true,false,true]);
  assert.deepEqual(m.transit.names,[net.stations.findIndex(s=>s.name==='Gamma')]);
  assert.equal(m.transit.stations.length,net.stations.length);assert.deepEqual(m.places,[]);assert.ok(m.span>=3&&m.span<=120);
  assert.ok(m.transit.stations.every(s=>s.length===4&&typeof s[0]==='string'&&Number.isFinite(s[1])&&Number.isFinite(s[2])));
});
function studio(hand){
  const log=[];
  const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
    const said=typeof input==='string'&&input[0]==='{'?JSON.parse(input):{};log.push([name,said]);
    const out=name==='hand'||name==='mind'?await hand(said,name):'';text(out);return out;
  }})};
  const pictures={search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id};
  return {log,open:extra=>channel({models,pictures,publish:()=>{},brands:async()=>null,...extra})};
}
test('need.transit gives the writer the facts, a transit step is drawn from the real network with its credit, and a saved journey carries it',{timeout:8000},async()=>{
  const m=service(),row=o=>JSON.stringify({focus:'Lines',say:'Three lines meet at Gamma.',color:'#c04040',...o})+'\n';
  const s=studio(async(r,who)=>who!=='hand'?'':r.viewerSays?JSON.stringify({need:{transit:'Linetown'}})+'\n':r.webAnswered?.transit?row({transit:{place:'Linetown',stress:['1'],names:['Gamma']}}):'');
  const c=s.open({fetcher:m.fetcher});c.connect('en');await c.say('the metro of Linetown');await tick(80);
  const facts=s.log.find(([w,r])=>w==='hand'&&r.webAnswered?.transit)?.[1].webAnswered;
  assert.ok(facts,'the writer never got the facts');assert.equal(facts.transit.lines,3);assert.equal(facts.transit.source,'OpenStreetMap');assert.match(facts.note,/"transit"/);
  const step=c.snapshot().steps.find(x=>x.focus==='Lines');
  assert.ok(step?.map?.transit,'the step does not carry the network');
  assert.deepEqual(step.source,{title:'OpenStreetMap',href:'https://www.openstreetmap.org/copyright',live:true});
  assert.equal(step.map.transit.lines.filter(l=>l.stress).length,1);assert.equal(step.map.transit.names.length,1);
  assert.equal(m.asked.length,2,'the step used what the need had fetched');
  const kept=sealed(still({...step,made:Date.now(),era:3}));
  assert.deepEqual(kept.map.transit,step.map.transit,'a saved journey carries the scheme whole');assert.equal(kept.made,undefined);assert.equal(kept.era,undefined);
  c.close();
});
test('A network that is not there: the step goes on without it and the writers hear why',{timeout:8000},async()=>{
  const m=service({places:false});let told=null;
  const s=studio(async(r,who)=>{if(r.viewerTrouble&&!told)told=r.viewerTrouble;return who==='hand'&&r.viewerSays?JSON.stringify({focus:'Lines of Atlantis',say:'The lines of Atlantis.',color:'#4060a0',transit:{place:'Atlantis'}})+'\n':''});
  const c=s.open({fetcher:m.fetcher});c.connect('en');await c.say('metro of atlantis');await tick(150);
  const step=c.snapshot().steps.find(x=>x.focus==='Lines of Atlantis');
  assert.ok(step,'the step was dropped');assert.equal(step.map,undefined);assert.equal(step.source,undefined);
  assert.ok(told?.some(t=>t.kind==='no transit lines'&&t.what==='Atlantis'),'the writers did not hear of it: '+JSON.stringify(told));
  c.close();
});
