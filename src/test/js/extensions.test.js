import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {extensionsOf,pathOf,walk,publicAddress} from '../../main/js/core/extensions.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {gallery} from '../../main/js/extensions/pictures/index.js';
import {network as asked} from '../../main/js/extensions/transit/index.js';
import {locate} from '../../main/js/extensions/places/index.js';
// The core gives transit its places: so does this test.
const network=(place,o={})=>asked(place,{...o,locate:(q,x)=>locate(q,{...x,fetcher:o.fetcher,...(o.reach?{reach:o.reach}:{})})});
import {channel} from '../../main/js/core/channel.js';

const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
const met={for:'pictures',id:'met',name:'The Met',purpose:'Works of art of every age, with large public-domain photographs.',
  entry:{search:'https://collectionapi.metmuseum.org/public/collection/v1/search?q={words}&hasImages=true',item:'https://collectionapi.metmuseum.org/public/collection/v1/objects/{id}'},
  read:{search:{ids:'objectIDs[0:6]'},item:{title:'title',image:'primaryImage',by:'artistDisplayName',page:'objectURL',licence:'isPublicDomain'}},credit:{title:'The Metropolitan Museum of Art',href:'https://www.metmuseum.org/'}};
// A stand-in for the open web's reader: it records what was asked and how, and answers like the museum.
function standIn(){
  const asked=[];
  const get=async(url,options)=>{asked.push({url,options});const u=new URL(url);
    if(/\/search$/.test(u.pathname))return {status:200,text:JSON.stringify({total:3,objectIDs:[11,'12',{evil:1},13]})};
    const id=u.pathname.split('/').pop();
    return {status:200,text:JSON.stringify({title:'Work '+id,primaryImage:'https://images.metmuseum.org/CRDImages/'+id+'.jpg',artistDisplayName:'A Painter',objectURL:'https://www.metmuseum.org/art/collection/search/'+id,isPublicDomain:true})};
  };
  return {asked,get};
}
test('a declared driver asks only its own hosts, by GET, with no key, header or cookie',async()=>{
  const {asked,get}=standIn(),x=extensionsOf(configure(),{},{get});
  x.line(met);
  const found=await x.pictures('met','sunflowers & co');
  assert.deepEqual(found.map(p=>p.title),['Work 11','Work 12','Work 13'],'the ids that are not plain values are left out');
  for(const {url,options} of asked){
    assert.equal(new URL(url).hostname,'collectionapi.metmuseum.org');
    assert.deepEqual(Object.keys(options).sort(),['accept','max','signal'],'nothing but the address goes: no headers, no method, no body');
  }
  assert.match(asked[0].url,/search\?q=sunflowers%20%26%20co&hasImages=true$/,'the words fill their place and nothing else');
  assert.equal(found[0].guest,true,'its pictures are fetched by the open web\'s rules');assert.equal(found[0].author,'A Painter');assert.equal(found[0].from,'met');
});
test('private, local, numeric, credentialed, plain-http, other-port and keyed addresses are refused',()=>{
  for(const bad of ['http://a.org/{words}','https://a.org:8443/{words}','https://localhost/{words}','https://127.0.0.1/{words}','https://[::1]/{words}','https://10.0.0.2/{words}',
    'https://printer.local/{words}','https://wiki.internal/{words}','https://u:p@a.org/{words}','https://a.org/?api_key=1&q={words}','https://a.org/#{words}','https://{words}.a.org/','https://a.org/{secret}','https://intranet/{words}']){
    const x=extensionsOf(configure());
    assert.throws(()=>x.line({...met,entry:{search:bad}}),undefined,bad);
  }
  assert.throws(()=>extensionsOf(configure()).line({...met,headers:{Authorization:'x'}}),/no key, header or cookie/);
  assert.throws(()=>extensionsOf(configure()).line({...met,id:'pexels'}),/taken/,'a built-in driver cannot be overwritten');
  assert.ok(publicAddress('https://collectionapi.metmuseum.org/x','t'));
});
test('the path language reads plain data and nothing else',()=>{
  const data={a:{b:[{c:1},{c:2},{c:3}]},list:[1,2,3,4,5]};
  assert.equal(walk(data,pathOf('a.b[1].c','t')),2);assert.deepEqual(walk(data,pathOf('list[1:3]','t')),[2,3]);assert.deepEqual(walk(data,pathOf('list[:2]','t')),[1,2]);
  assert.equal(walk(Object.create({inherited:'secret'}),pathOf('inherited','t')),undefined,'only its own properties');
  assert.equal(walk(data,pathOf('list.length','t')),undefined,'not even the length of a list');
  for(const bad of ['a.__proto__','constructor.constructor','a.prototype','a()','a[b]','a..b','process.env','a[-1]','a b','',"a['x']",'a[0:2:1]'])
    assert.throws(()=>{const p=pathOf(bad,'t');if(bad==='process.env'&&walk({},p)===undefined)throw Error('reads nothing outside the answer')},undefined,bad);
});
test('at most six drivers brought, thirty questions each; "bring":"off" refuses all',async()=>{
  const x=extensionsOf(configure(),{},{get:standIn().get});
  for(let i=0;i<6;i++)x.line({...met,id:'met'+i});
  assert.throws(()=>x.line({...met,id:'met6'}),/At most 6/);
  for(let i=0;i<7;i++)assert.equal((await x.call('met0','search',{words:'w'+i})).length,3);
  assert.equal((await x.call('met0','search',{words:'w7'})).length,1,'the 30th question is the last that goes');
  await assert.rejects(x.call('met0','search',{words:'more'}),/30 times/);
  const off=extensionsOf(configure(),{bring:'off'});
  assert.throws(()=>off.line(met),/does not let drivers be brought/);
  assert.match(JSON.stringify(off.answer()),/refused by the owner/);
});
test('the owner wins: locked extensions, switched-off drivers and built-in addresses stay as the owner made them; "default" restores the owner\'s state',()=>{
  const reach=configure({pexels:false}),x=extensionsOf(reach,{pictures:{set:{minLong:1300},prefer:['commons']},transit:{lock:true},owned:{...met,id:'owned'}});
  assert.equal(x.value('pictures','minLong'),1300);assert.equal(x.order('pictures')[0],'commons');
  assert.throws(()=>x.line({id:'transit',set:{radius:20}}),/locked/);
  assert.throws(()=>x.line({id:'pictures',prefer:['pexels']}),/no driver of pictures that is on/,'switched off stays off');
  assert.throws(()=>x.line({id:'pictures',entry:{search:'https://x.org/'}}),/cannot be changed/);
  assert.throws(()=>x.line({id:'pexels',drop:true}),/not brought/);
  assert.throws(()=>x.line({id:'owned',drop:true}),/owner's/);
  assert.throws(()=>x.line({id:'pictures',set:{minLong:5000}}),/800 to 2400/);
  x.line({id:'pictures',set:{minLong:1500},prefer:['openverse'],avoid:['commons']});x.line(met);x.line({id:'pictures',prefer:['met']});
  assert.equal(x.value('pictures','minLong'),1500);assert.equal(x.order('pictures')[0],'met');assert.ok(x.order('pictures').includes('commons'),'the owner\'s preference outranks the writer\'s avoidance');
  x.line('default');
  assert.equal(x.value('pictures','minLong'),1300);assert.equal(x.order('pictures')[0],'commons');assert.ok(!x.brought.some(d=>d.id==='met'));assert.ok(x.brought.some(d=>d.id==='owned'));
  for(const bad of [{bring:'always'},{pictures:{set:{minLong:'big'}}},{pictures:{lock:'yes'}},{nothing:{a:1}},{owned:{...met,entry:{search:'https://localhost/{words}'}}},[]])
    assert.throws(()=>extensionsOf(configure(),bad),/extensions/,JSON.stringify(bad));
  assert.ok(extensionsOf(configure(),{code:{for:'pictures',kind:'code',name:'Mine'}}).brought[0].off,'a driver of code is declared and not loaded');
  assert.throws(()=>extensionsOf(configure()).line({for:'pictures',kind:'code',id:'mine'}),/only from the owner/);
});
const fetching=async(reply,run)=>{const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(String(u));return new Response(JSON.stringify(reply(String(u))),{status:200,headers:{'content-type':'application/json'}})};try{return await run(seen)}finally{globalThis.fetch=real}};
test('a declared pictures driver brings its candidates into the picture search, credited to it',()=>fetching(()=>({}),async()=>{
  const x=extensionsOf(configure(),{},{get:standIn().get}),g=gallery({book:'/nonexistent/never.json',count:false,keys:{contact:'tests@example.org'},extensions:x});
  try{
    x.line(met);x.line({id:'pictures',prefer:['met']});
    const list=await g.search('sunflowers',AbortSignal.timeout(9000),1);
    assert.deepEqual(list.slice(0,3).map(p=>[p.title,p.author,p.from,p.guest]),[['Work 11','A Painter','met',true],['Work 12','A Painter','met',true],['Work 13','A Painter','met',true]]);
    assert.match(list[0].href,/^https:\/\/www\.metmuseum\.org\//);assert.equal(list[0].license,'public domain');
  }finally{g.close()}
}));
test('a declared facts driver answers the writer\'s need, with its credit',async()=>{
  const get=async url=>({status:200,text:JSON.stringify({records:[{name:'Tram 28',summary:'A tram line of Lisbon, opened in 1914.',link:'https://archive.example.org/28'}]})});
  const x=extensionsOf(configure(),{},{get});
  x.line({for:'facts',id:'trams',name:'Tram archive',purpose:'Histories of tram lines.',entry:{search:'https://trams.archive-data.org/api?q={words}'},read:{search:{items:'records[0:6]',title:'name',text:'summary',page:'link'}},credit:{title:'Tram archive',href:'https://trams.archive-data.org/'}});
  const out=await x.need({facts:'tram 28',from:'trams'});
  assert.deepEqual(out.found,[{title:'Tram 28',text:'A tram line of Lisbon, opened in 1914.',page:'https://archive.example.org/28'}]);assert.equal(out.ground.title,'Tram archive');
  const built=await extensionsOf(configure()).need({places:'Lisbon'},{locate:async()=>({name:'Lisbon',latitude:38.7,longitude:-9.1,country:'Portugal',admin1:'Lisbon'})});
  assert.equal(built.found[0].lat,38.7,'the built-in driver answers places');
});
test('the registry the writer reads is compact, complete and holds no key',()=>{
  const x=extensionsOf(configure({github:{key:'MY_TOKEN'}}),{pictures:{lock:true}}),all=JSON.stringify(x.answer()),one=JSON.stringify(x.answer('transit'));
  assert.ok(all.length<2600,'the whole is '+all.length+' characters');assert.ok(one.length<1500);
  for(const id of x.list())assert.ok(all.includes('"id":"'+id+'"'),id);
  for(const w of ['minLong','radius','keep','most','"locked":true','"extension":"default"','{"need":{"facts"'])assert.ok(all.replace(/\\"/g,'"').includes(w),w);
  assert.ok(!/MY_TOKEN|ghp_|Bearer|api_key/.test(all+x.describe()));
});
// A channel with stand-in writers, judge and pictures, as in flow.test.js.
function studio({hand,eye=()=>1,pictures={},extra={}}){
  const log={eye:[],hand:[]};
  const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
    const act={hand,eye:async r=>{const asked=JSON.parse(r[0].text);log.eye.push(asked);return JSON.stringify({pick:eye(asked)})}}[name];
    if(!act)return '{}';const said=typeof input==='string'?JSON.parse(input):input;if(name==='hand')log.hand.push(said);const out=await act(said);text(out);return out}})};
  const own={search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,share:({url,...rest})=>rest,...pictures};
  return {log,c:channel({models,pictures:own,publish(){},brands:async()=>null,...extra})};
}
const shot=(id,w,h)=>({id,url:'https://x.example/'+id+'.jpg',title:'Rye '+id,author:'A',license:'CC0'});
test('each picture setting changes what the judge is shown',async()=>{
  const sizes={a:{w:2000,h:1500},b:{w:1900,h:1400},c:{w:1800,h:1300},d:{w:1200,h:800}};
  const run=async(lines,sees)=>{
    const s=studio({hand:async r=>r.viewerSays?lines+JSON.stringify({see:'rye',focus:'Rye',say:'Rye grows tall.'})+'\n':'',pictures:{search:async()=>['a','b','c','d'].map(id=>shot(id)),file:async p=>p.id,size:f=>sizes[f]}});
    s.c.connect('en');await s.c.say('rye');await tick(60);s.c.close();
    return s.log.eye.map(e=>e.titles.length);
  };
  assert.deepEqual(await run(''),[3],'the usual: three candidates for a step of Hand');
  assert.deepEqual(await run(JSON.stringify({extension:{id:'pictures',set:{seen:2}}})+'\n'),[2],'"seen" is how many the judge looks at');
  const sizesOf=async line=>{const s=studio({hand:async r=>r.viewerSays?line+JSON.stringify({see:'rye',focus:'Rye',say:'Rye grows tall.'})+'\n':'',pictures:{search:async()=>[shot('d')],file:async p=>p.id,size:f=>sizes[f]}});
    s.c.connect('en');await s.c.say('rye');await tick(60);s.c.close();return s.log.eye.reduce((n,e)=>n+e.titles.length,0)};
  assert.equal(await sizesOf(''),1,'1200 px is long enough as usual');
  assert.equal(await sizesOf(JSON.stringify({extension:{id:'pictures',set:{minLong:1400}}})+'\n'),0,'"minLong" leaves it out');
  assert.equal(await sizesOf(JSON.stringify({extension:{id:'pictures',set:{minShort:900}}})+'\n'),0,'"minShort" leaves it out');
});
test('"larger" decides when a small copy of a work is looked for in other editions',()=>fetching(u=>/prop=langlinks/.test(u)?{}:{query:{pages:{1:{pageid:1,title:'Mona',extract:'Mona is a painting by Leonardo.',description:'painting by Leonardo',
  original:{source:'https://upload.wikimedia.org/wikipedia/commons/a/ab/M.jpg',width:800,height:600}}}}},async seen=>{
  const look=async larger=>{const x=extensionsOf(configure(),{pictures:{set:{larger}}}),g=gallery({book:path.join(fs.mkdtempSync(path.join(os.tmpdir(),'flow-ext-')),'b.json'),count:false,keys:{contact:'tests@example.org'},extensions:x});
    try{seen.length=0;await g.work('Mona\tLeonardo',AbortSignal.timeout(9000),0,'en');return seen.filter(u=>/prop=langlinks/.test(u)).length}finally{g.close()}};
  assert.equal(await look(900),1,'800 px is below 900: other editions are asked');
  assert.equal(await look(700),0,'800 px is enough when "larger" is 700');
}));
test('transit settings: the radius widens the question and the mode is the default one asked',async()=>{
  const box=async radius=>{let body;await network('Vienna',{radius,folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-tr-')),memory:new Map(),reach:configure(),patience:0,
    fetcher:async(u,o)=>{if(/geocoding/.test(u))return new Response(JSON.stringify({results:[{name:'Vienna',latitude:48.2,longitude:16.37,country:'Austria'}]}));body=decodeURIComponent(String(o.body));return new Response(JSON.stringify({elements:[]}))}}).catch(()=>null);
    const [a,,c]=/\(([\d.,-]+)\)/.exec(body)[1].split(',').map(Number);return c-a};
  const narrow=await box(20),wide=await box(45);assert.ok(Math.abs(narrow/wide-20/45)<.01,'the box grows with the radius');
  const modes=[],s=studio({hand:async r=>r.viewerSays?JSON.stringify({extension:{id:'transit',set:{mode:'tram'}}})+'\n'+JSON.stringify({need:{transit:'Vienna'}})+'\n':'',extra:{transit:{network:async(place,o)=>{modes.push(o.mode);return null},known:()=>undefined}}});
  s.c.connect('en');await s.c.say('trams');await tick(60);s.c.close();assert.deepEqual(modes,['tram']);
});
test('weather setting: a forecast is kept as long as "keep" says',async()=>{
  const run=async keep=>{
    let asked=0,now=Date.now();const real=Date.now;
    const fetcher=async u=>{asked++;return new Response(JSON.stringify(/geocoding/.test(u)?{results:[{name:'Lisbon',latitude:38.7,longitude:-9.1,country:'Portugal'}]}:{}))};
    const s=studio({hand:async r=>r.viewerSays?JSON.stringify({need:{weather:'Lisbon'}})+'\n':'',extra:{fetcher,extensions:extensionsOf(configure(),{weather:{set:{keep}}})}});
    try{s.c.connect('en');await s.c.say('weather');await tick(60);Date.now=()=>now+5*60000;await s.c.say('again');await tick(60)}finally{Date.now=real;s.c.close()}
    return asked;
  };
  assert.equal(await run(10),2,'kept ten minutes: five minutes later nobody is asked');
  assert.equal(await run(1),4,'kept one minute: five minutes later it is asked again');
});
test('pages setting: "most" is the largest answer a read may bring',async()=>{
  const {asked,get}=standIn(),x=extensionsOf(configure(),{pages:{set:{most:1}}},{get});x.line(met);await x.call('met','search',{words:'w'});
  assert.ok(asked.every(a=>a.options.max===1e6));
  const y=extensionsOf(configure(),{},{get});y.line(met);await y.call('met','search',{words:'w'});assert.equal(asked.at(-1).options.max,2.5e6);
});
test('a brought pictures driver is asked for copies of a named work, and a preferred one\'s matching copy comes first',()=>fetching(()=>({}),async()=>{
  const {asked,get}=standIn(),x=extensionsOf(configure(),{},{get}),g=gallery({book:'/nonexistent/never.json',count:false,keys:{contact:'tests@example.org'},extensions:x});
  try{
    assert.deepEqual(await g.house('museum','Painter Work 11'),[],'not brought: only the museums are asked');
    x.line(met);x.line({id:'pictures',prefer:['met']});
    const held=await g.house('museum','Painter Work 11');
    assert.equal(held[0].from,'met','the preferred driver answers first');assert.match(asked[0].url,/q=Painter%20Work%2011/,'asked with the maker and the title as its words');
    assert.ok(g.names(held[0],'Work 11','A Painter')&&!g.names(held[1],'Work 11','A Painter'),'only the copy whose title and maker match counts as the work');
  }finally{g.close()}
  // In the channel: the encyclopedia's copy is large enough, yet the preferred driver's copy is the one Eye sees first.
  const y=extensionsOf(configure(),{},{get});y.line(met);y.line({id:'pictures',prefer:['met']});
  const sizes={wiki:{w:2400,h:1800},m11:{w:1600,h:1200}},art={title:'Work 11',what:'painting by A Painter',text:'Work 11 is a painting by A Painter.',href:'https://en.wikipedia.org/?curid=1',image:{url:'https://upload.wikimedia.org/w.jpg',ratio:1.33}};
  const s=studio({hand:async r=>r.viewerSays?JSON.stringify({see:'Work 11',focus:'Work 11',say:'A Painter painted it.',work:'Work 11',by:'A Painter'})+'\n':'',
    pictures:{work:async()=>art,name:()=>'wiki',house:async()=>[{id:'m11',url:'https://images.metmuseum.org/m11.jpg',title:'Work 11',author:'A Painter',from:'met',guest:true}],archive:async()=>[],
      names:(p,t,b)=>p.title===t&&p.author===b,file:async p=>p.id,size:f=>sizes[f]},extra:{extensions:y}});
  s.c.connect('en');await s.c.say('work 11');await tick(80);s.c.close();
  assert.match(s.log.eye[0]?.titles?.[0]||'',/^1: Work 11 - A Painter/);assert.equal(s.log.eye[0].titles.length,2,'both copies are looked at');
  assert.ok(!/Wikipedia|painting by/.test(s.log.eye[0].titles[0]),'the museum\'s copy, not the encyclopedia\'s, comes first');
}));
