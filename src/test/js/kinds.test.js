// What a sentence says of its scene is true, and what a viewer asked for is not held up by what takes long to come.
import {studio,row,tick} from './stand-ins.js';
import {nowhere} from './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {studio as workshop} from '../../main/js/extensions/builders/drivers/mechanisms.js';
import {gallery} from './closing.js';
import {within} from './clock.js';
import {setTimeout as delay} from 'node:timers/promises';
import {configure} from '../../main/js/core/entrypoints.js';
import * as voices from '../../main/js/core/voices.js';

const said=c=>c.snapshot().steps.map(s=>s.say),turns='The model turns all the way around.',open=(acts,more={},pictures)=>{const s=studio({async mind(){},...acts},pictures),c=s.open(more);c.connect('en',{quiet:true});return {s,c}};
test('A sentence about a model in a scene without one is held back, its writer told once, and what it mends is shown',async()=>{
  const {s,c}=open({async hand(r,send){if(r.viewerSays){send(row({say:'A gear has teeth.'}));send(row({focus:'Gear',say:turns}))}else if(r.sentenceRefused)send(row({focus:'Gear',say:'Its teeth mesh with the next wheel.'}))}});
  await c.say('a gear');await tick(60);
  assert.equal(s.of('hand').filter(a=>a.said.sentenceRefused).length,1);assert.equal(s.of('hand').at(-1).said.sentenceRefused.say,turns);
  assert.ok(!said(c).includes(turns));assert.ok(said(c).includes('Its teeth mesh with the next wheel.'));c.close();
});
test('One that is not mended is left out; the first scene of an answer goes through, as silence is worse',async()=>{
  const later=open({async hand(r,send){if(r.viewerSays)send(row({say:'A gear has teeth.'}));if(r.viewerSays||r.sentenceRefused)send(row({say:turns}))}});
  await later.c.say('a gear');await tick(60);
  assert.equal(later.s.of('hand').filter(a=>a.said.sentenceRefused).length,1);assert.deepEqual(said(later.c),['A gear has teeth.']);later.c.close();
  const first=open({async hand(r,send){if(r.viewerSays)send(row({say:turns}))}});
  await first.c.say('a gear');await tick(60);assert.deepEqual(said(first.c),[turns]);first.c.close();
});
test('Such a sentence stands where the thing is asked for, and a model that is only spoken of is no claim',async()=>{
  const {s,c}=open({async hand(r,send){if(r.viewerSays){send(row({say:'The climate model shows two more degrees.'}));send(row({say:turns,model:'one water molecule'}))}},async build(){await new Promise(()=>{})}});
  await c.say('a gear');await tick(60);assert.equal(s.of('hand').filter(a=>a.said.sentenceRefused).length,0);assert.equal(said(c).length,2);c.close();
});
test('A scene whose sentence speaks of a model that could not be built goes before it is seen',async()=>{
  const {s,c}=open({async hand(r,send){if(r.viewerSays){send(row({say:'Water is bent.'}));send(row({focus:'Molecule',say:turns,model:'one water molecule'}))}},async build(q,send){send('{"bodies":[]}\n')}},{},{search:async()=>[{id:'p1',url:'https://x.example/p1.jpg',title:'Water',author:'A',license:'CC0'}],file:async()=>import.meta.filename});
  await c.say('water');await tick(120);
  assert.equal(s.of('build').length,2,'it was tried twice');assert.ok(!said(c).includes(turns));assert.ok(s.events.some(([e])=>e==='drop'));c.close();
});
test('Planets drawn on paths of their own stay planets and are not built as a machine',async()=>{
  const bodies=JSON.stringify({loop:10,bodies:[['sun','Sun',.4,'#ffcc33',[0,0,0]],['earth','Earth',.1,'#3366cc',[[0,1,0,0],[5,-1,0,0],[10,1,0,0]]]]})+'\n';
  const built=async model=>{const {c}=open({async hand(r,send){if(r.viewerSays)send(row({focus:'It',model}))},async build(q,send){send(bodies)}});await c.say('show it');await tick(60);const step=c.snapshot().steps.find(s=>s.focus==='It');c.close();return step};
  const sky=await built('The planets seen from above, then edge-on, to show their common plane');
  assert.equal(sky.model.bodies.length,2);assert.equal(sky.mech,undefined);
});
const spot={results:[{name:'Linetown',latitude:50,longitude:10,country:'Testland'}]},stations=[1,2,3].map(n=>({type:'node',id:n,lat:50+n*.01,lon:10,tags:{name:'Stop '+n}})),
  city={elements:[...stations,{type:'relation',id:9,tags:{type:'route',route:'subway',ref:'1',name:'One',colour:'#c04040'},members:[1,2,3].map(ref=>({type:'node',ref,role:'stop'}))}]};
test('While a network is looked up its scene is an ordinary one with a photograph, and the lines take its place',async()=>{
  let answer;const waiting=new Promise(r=>{answer=r}),fetcher=async url=>{if(String(url).includes('geocoding'))return {ok:true,status:200,json:async()=>spot};await waiting;return {ok:true,status:200,json:async()=>city}};
  const {s,c}=open({async hand(r,send){if(r.viewerSays){send(row({focus:'Lines',see:'Linetown metro',say:'The metro crosses the river.',transit:{place:'Linetown'}}));send(row({focus:'Other',see:'Linetown station',transit:{place:'Linetown'}}))}},async eye(q,send){send('{"pick":1,"core":[500,500],"true":"unclear"}')}},{fetcher},
    {search:async()=>[{id:'p1',url:'https://x.example/p1.jpg',title:'Linetown metro',author:'A',license:'CC0'}],file:async()=>import.meta.filename,share:({url,...rest})=>rest});
  await c.say('the metro of Linetown');await tick(60);
  const step=()=>c.snapshot().steps.find(x=>x.focus==='Lines');
  assert.equal(step().photo?.id,'p1','the photograph does not wait for the lines');assert.equal(step().map,undefined);assert.ok(!s.of('shape').some(a=>String(a.said).includes('Subject: Lines')),'no form stands in for a scheme');
  c.air(step().id);answer();await tick(60);
  assert.equal(step().map?.transit?.lines.length,1);assert.equal(step().photo,null);assert.equal(step().done,true);assert.equal(c.snapshot().steps.find(x=>x.focus==='Other').map,undefined,'one scene waits for the lines, not every one that names them');assert.match(step().source.title,/OpenStreetMap/);c.close();
});
const shop=(more={})=>workshop({folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-shop-')),pictures:{search:async()=>[]},ask:async()=>null,...more});
test('A machine asked for by several scenes at once is built once, and stops when the last of them has gone',async()=>{
  let asks=0,cut=false;const models={role:({name})=>({warm(){},ask:async(q,{signal})=>{if(name!=='build')return '{}';asks++;return new Promise((_,no)=>signal.addEventListener('abort',()=>{cut=true;no(signal.reason)},{once:true}))}})};
  const s=shop({models}),one=new AbortController(),two=new AbortController(),a=s.make('hand press: the screw turning',{signal:one.signal}),b=s.make('hand press: cut open',{signal:two.signal});a.catch(()=>{});b.catch(()=>{});
  await tick(30);assert.equal(asks,1);
  one.abort(Error('gone'));await assert.rejects(a,/gone/);await tick(5);assert.equal(cut,false,'the other scene still waits for it');
  two.abort(Error('gone too'));await assert.rejects(b,/gone too/);await tick(5);assert.equal(cut,true);
});
test('A study waits for pictures only so long, then the machine is built from what has come',async()=>{
  // A slow request keeps the loop alive until gather cancels it, as a real socket would.
  const orders=[],s=shop({models:{role:()=>({warm(){},ask:async()=>'{}'})},patience:40,pictures:{search:(_,signal)=>delay(1500,[],{signal})},ask:async(params,signal,order)=>{orders.push(order);return params.list?{query:{search:[{title:'Press'}]}}:{query:{pages:[{pageid:1,title:'Press',extract:'A press presses.'}]}}}});
  const t=Date.now(),found=await s.gather('press',undefined,undefined,'press',7);
  assert.ok(Date.now()-t<1000);assert.equal(found.article.title,'Press');assert.deepEqual(found.pictures,[]);assert.ok(orders.length&&orders.every(o=>o===7),'the article stands in the line with its scene');
});
test('The writers know when a second photograph is the answer, and that a sentence speaks of the thing',()=>{
  for(const v of [voices.hand,voices.mind]){assert.match(v,/versus whenever two are held against each other/);assert.match(v,/never of what the screen does/)}
  assert.match(voices.hand,/Use "versus" in the first step when they ask to compare/);
});
test('A pair stands side by side once: a second scene of the same two goes on with one photograph',async()=>{
  const {c}=open({async hand(r,send){if(r.viewerSays){send(row({focus:'Pair',see:'Leopard',versus:{see:'Jaguar',labels:['leopard','jaguar']}}));send(row({focus:'Again',see:'jaguar',versus:{see:'leopard',labels:['jaguar','leopard']}}))}}});
  await c.say('leopard or jaguar');await tick(40);const at=f=>c.snapshot().steps.find(s=>s.focus===f);
  assert.ok(at('Pair').pair);assert.equal(at('Again').pair,undefined);c.close();
});
test('Whoever asks for the lines of a city goes on without them when they are slow, and hears when they are here',async()=>{
  let answer;const waiting=new Promise(r=>{answer=r}),fetcher=async url=>{if(String(url).includes('geocoding'))return {ok:true,status:200,json:async()=>({results:[{...spot.results[0],name:'Slowtown',latitude:50.1}]})};await waiting;return {ok:true,status:200,json:async()=>city}};let trouble;
  const {s,c}=open({async hand(r,send){if(r.viewerSays)send(JSON.stringify({need:{transit:'Slowtown'}})+'\n');else if(r.webAnswered)send(row({say:'The river divides the city.'}))},async mind(r,send){trouble??=r.viewerTrouble;if(r.viewerTrouble)return;send(row({}))}},{fetcher,lineWait:20});
  const limit=setTimeout(answer,1500);
  try{await c.say('the metro of Slowtown')}finally{clearTimeout(limit)}
  await tick(80);
  assert.equal(s.of('hand').at(-1).said.webAnswered.loading,true);assert.ok(said(c).includes('The river divides the city.'));
  answer();await tick(40);c.air(c.snapshot().steps.at(-1).id);await tick(60);
  assert.match(trouble?.find(t=>t.kind==='a network came late')?.detail||'',/are here now/);c.close();
});
test('A machine that several passed scenes had asked for comes back as one scene, not as one for each',async()=>{
  let give;const built=new Promise(r=>{give=r}),spec='{"mechanism":"Quern","loop":8}\n{"id":"disc","make":"lathe","profile":[[0,0],[10,0],[10,4],[0,4]],"spin":0.2,"label":"Disc"}\n{"id":"base","make":"lathe","profile":[[0,-9],[10,-9],[10,-5],[0,-5]],"label":"Base"}\n{"beat":[0,"The disc turns.","disc"]}\n{"beat":[4,"The base stands still.","base"]}\n';
  const {c}=open({async hand(r,send){if(r.viewerSays)for(const n of [1,2,3,4,5])send(row({focus:'Quern '+n,...(n%2&&n<5?{mechanism:'quern: the disc turning',part:n<3?'disc':'base'}:{})}))},async build(q,send){await built;send(spec)}},{reach:configure({wikipedia:false})},{search:async()=>[]}); // nobody is asked outside
  c.say('a quern');await tick(60);const at=n=>c.snapshot().steps.find(s=>s.focus==='Quern '+n);
  c.air(at(5).id);give();const shown=()=>c.snapshot().steps.filter(s=>s.mechanism).length;
  for(let i=0;i<60&&!shown();i++)await tick(50);await tick(80);assert.equal(shown(),1);c.close();
});
test('Three lists in a row are told to the writers once; with something shown between them they are not',async()=>{
  const heard=async kinds=>{const told=[],list={title:'Kit',rows:[['Rope','30 m'],['Lamp','one each']]};
    const {c}=open({async hand(r,send){if(r.viewerSays)for(const k of kinds)send(row(k?{list}:{}))},async mind(r){told.push(...r.viewerTrouble||[])}});
    await c.say('what to pack');await tick(40);c.close();return told.filter(t=>t.kind==='lists only').length};
  assert.equal(await heard([1,1,1,1]),1);assert.equal(await heard([1,1,0,1]),0);
});
test('A busy archive is asked once more for the films of a scene after its rest, and is not hurried',async()=>{
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(String(u));return new Response(/categoryinfo/.test(u)?'{"query":{"pages":{"1":{"title":"Category:Videos of herons","missing":""}}}}':'{"error":{"code":"cirrussearch-too-busy-error"}}',{headers:{'content-type':'application/json'}})};
  const g=gallery({book:nowhere,count:false});
  try{
    // The rest is twelve seconds: whoever cannot wait so long leaves, and until then nothing more is asked.
    await assert.rejects(g.films('heron flying',within(900)));assert.equal(seen.length,2);assert.match(seen[1],/generator=search/);
  }finally{g.close();globalThis.fetch=real}
});
