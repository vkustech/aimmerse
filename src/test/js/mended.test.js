// Faults of the channel and what stands behind it that a review reproduced, and guards that no other test held: each test
// here failed before its fault was mended, or fails when its guard is taken out.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {studio,row,tick} from './stand-ins.js';
import {quick} from './clock.js';
import {nobody,unanswered} from './shut.js';
import {page} from './conductor.js';
import {start} from './closing.js';
import {kept} from '../../main/js/extensions/data/store.js';
import {closer} from '../../main/js/extensions/pictures/closer.js';
import {find} from '../../main/js/extensions/data/index.js';
import {network} from '../../main/js/extensions/transit/index.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {studio as workshop} from '../../main/js/extensions/builders/drivers/mechanisms.js';
const wait=async(f,ms=3000)=>{const t=Date.now();while(!f()&&Date.now()-t<ms)await tick(10);return f()};
const folder=t=>{const d=fs.mkdtempSync(join(os.tmpdir(),'flow-mended-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
const steps=s=>s.events.filter(e=>e[0]==='step').map(e=>e[1]);
const now=(s,id)=>{const o={};for(const [k,d] of s.events)if(d?.id===id){if(k==='step')Object.assign(o,d);if(k==='patch')Object.assign(o,d.patch);if(k==='drop')o.dropped=true}return o};
const need=o=>JSON.stringify({need:o})+'\n',silent=async()=>{};
const table={title:'Height',unit:'m',rows:[['Eiffel Tower',330],['Big Ben',96],['Tower Bridge',65]],names:{},source:{name:'Wikidata',licence:'CC0',url:'https://www.wikidata.org/wiki/Q1',code:'P2048'}},towers={find:async()=>structuredClone(table)};
const wrong={kind:'bars',title:'Height',data:'t1',items:[['Eiffel Tower',330],['Burj Khalifa',828]]};

test('a scene held back for its figure is mended and shown also when it came after "write one step now"',async()=>{
  let n=0;const say='The Eiffel Tower stands three times as high as Big Ben.';
  const s=studio({mind:silent,hand:async(q,send)=>{
    if(q.viewer)return;n++;if(n===1)return send(need({data:'height',things:['Eiffel Tower','Big Ben']}));if(n===2)return send(need({search:'how high is the Eiffel Tower'}));
    if(q.note?.startsWith('You wrote no step'))return send(row({say,focus:'Towers',fig:wrong}));if(q.figureRefused)return send(row({say,focus:'Towers'}));
  }}),c=s.open({data:towers});
  c.connect('en');await tick(30);await c.say('how high is the Eiffel Tower?');assert.ok(await wait(()=>steps(s).some(x=>x.say===say),800),'nobody saw the answer');
});
test('a held line gives way to the one that mends it: the two are never both shown',async()=>{
  const s=studio({mind:silent,hand:async(q,send)=>{
    if(q.viewerSays)send(need({data:'height',things:['Eiffel Tower']}));else if(q.webAnswered)send(row({focus:'Towers',say:'Burj Khalifa towers above everything in Europe.',fig:wrong}));else if(q.figureRefused)send(row({focus:'Towers',say:'Paris built the taller one of these two.'}));
  }}),c=s.open({data:towers});
  c.connect('en');await tick(20);await c.say('towers');await tick(80);assert.deepEqual(steps(s).filter(x=>x.focus==='Towers').map(x=>x.say),['Paris built the taller one of these two.']);
});
// One scene is on the screen and every other one comes to nothing, so Mind is asked ever more slowly.
const resting=leave=>quick(async()=>{
  const s=studio({shape:silent,hand:async(q,send)=>{if(q.viewer)send(row({see:undefined,fig:{kind:'bars',items:[['a',1],['b',2]]}}))},mind:async(q,send)=>{for(let i=0;i<5;i++)send(row({see:undefined}))}});
  const c=s.open();c.connect('en');await tick(100);c.air(1,'en');await tick(1500);const n=s.of('mind').length;
  if(leave){c.disconnect();await tick(100);c.connect('en')}
  await tick(4000);const during=s.of('mind').length-n;await tick(70000);const after=s.of('mind').length-n;c.close();return {n,during,after};
});
test('when scene after scene comes to nothing the writer has a rest, and it goes on after it, also for a viewer who left meanwhile',async()=>{
  for(const leave of [false,true]){const r=await resting(leave);assert.ok(r.n<12,'asked '+r.n+' times in the first second');assert.equal(r.during,0,'nobody is asked during the rest');assert.ok(r.after>0,leave?'the viewer came back and nothing more was written':'the rest never ended')}
});
const lyon={place:'Lyon',mode:'subway',lines:[{ref:'A',name:'A',color:'#ff0000',stations:[0,1],runs:[[0,1]]}],stations:[{name:'Perrache',lat:45.74,lon:4.82,lines:[0]},{name:'Bellecour',lat:45.75,lon:4.83,lines:[0]}],bounds:[[45.7,4.8],[45.8,4.9]]};
test('nothing is sculpted for a scene that waits for the lines of a city; if none come it gets its form after all',async()=>{
  for(const net of [lyon,null]){
    let give;const s=studio({mind:silent,hand:async(q,send)=>{if(q.viewerSays)send(row({focus:'Lyon metro',see:'Lyon metro',transit:{place:'Lyon'}}))}}),c=s.open({transit:{known:()=>undefined,network:()=>new Promise(r=>give=r)}});
    c.connect('en');await tick(20);await c.say('the metro of Lyon');assert.ok(await wait(()=>give));await tick(60);
    const {id}=steps(s).at(-1);assert.ok(!now(s,id).form&&!now(s,id).shape,'a form would be taken for the scheme');give(net);await tick(80);
    const o=now(s,id);if(net)assert.ok(o.map&&!o.form&&!o.shape);else assert.ok(o.shape&&!o.map);
  }
});
test('the search for a photograph ends when the lines of a city come',async()=>{
  let give,cut=false;const s=studio({mind:silent,hand:async(q,send)=>{if(q.viewerSays)send(row({focus:'Lyon metro',see:'Lyon metro',transit:{place:'Lyon'}}))}},{search:(q,signal)=>/Lyon/.test(q)?new Promise((_,no)=>signal.addEventListener('abort',()=>{cut=true;no(signal.reason)},{once:true})):Promise.resolve([])});
  const c=s.open({transit:{known:()=>undefined,network:()=>new Promise(r=>give=r)}});c.connect('en');await tick(20);await c.say('the metro of Lyon');assert.ok(await wait(()=>give));await tick(30);assert.equal(cut,false);give(lyon);await tick(30);assert.equal(cut,true);
});
test('whoever was told to wait for the lines of a city hears of them, or that none came, after their own time is over',async()=>{
  for(const [how,kind] of [['come','a network came late'],['fail','a network did not come']]){
    let end;const seen=[],s=studio({mind:async q=>{if(q.viewerTrouble)seen.push(...q.viewerTrouble)},hand:async(q,send)=>{if(q.viewerSays)send(need({transit:'Lyon'}))}});
    const c=s.open({lineWait:10,transit:{known:()=>undefined,network:(place,o)=>{assert.equal(o.signal,undefined,'the question is not broken off with the asker');return new Promise((ok,no)=>end=how==='come'?()=>ok(lyon):()=>no(Error('busy')))}}});
    c.connect('en');await tick(20);await c.say('the metro of Lyon');await tick(40);assert.equal(s.of('hand').find(a=>a.said.webAnswered).said.webAnswered.loading,true);end();await tick(20);
    c.trouble({kind:'x',what:'y'});await c.say('go on');await tick(60);assert.ok(seen.some(t=>t.kind===kind),how+': '+JSON.stringify(seen.map(t=>t.kind)));
  }
});
test('the lines of a city asked for by two do not fail for the second when the first leaves',async t=>{
  const first=new AbortController(),answer={elements:[{type:'node',id:1,lat:45.74,lon:4.82,tags:{name:'Perrache',railway:'station'}},{type:'node',id:2,lat:45.76,lon:4.83,tags:{name:'Bellecour',railway:'station'}},{type:'relation',id:9,tags:{type:'route',route:'subway',ref:'A',name:'A',colour:'#ff0000'},members:[{type:'node',ref:1,role:'stop'},{type:'node',ref:2,role:'stop'}]}]};
  let asked=0;const fetcher=(u,o)=>new Promise((ok,no)=>{asked++;o.signal?.addEventListener('abort',()=>no(o.signal.reason));setTimeout(()=>ok(new Response(JSON.stringify(answer),{headers:{'content-type':'application/json'}})),60)});
  const o={mode:'subway',fetcher,folder:folder(t),memory:new Map(),reach:configure(),locate:async()=>({latitude:45.75,longitude:4.83,name:'Lyon'})};
  const a=network('Lyon',{...o,signal:first.signal}).catch(e=>e.message),b=network('Lyon',o);setTimeout(()=>first.abort(Error('the first one left')),20);
  assert.equal(await a,'the first one left','who leaves is let go at once');assert.equal((await b).lines.length,1);assert.equal(asked,1);
});
test('what is given beside a machine and taken out for it excuses no missing subject: the machine is built',async t=>{
  // The workshop looks the lock up before it builds it.
  t.after(nobody());
  const s=studio({mind:silent,shape:()=>new Promise(()=>{}),hand:async(q,send)=>{if(q.viewerSays){send(row({}));send(row({see:undefined,focus:'Lock',mechanism:'pin tumbler lock: the key lifts the pins',fig:{kind:'bars',items:[['a',1],['b',2]]}}));send(row({see:undefined,focus:'Cube',solid:'a cube of glass',list:{rows:[['a','b'],['c','d']]}}))}},solid:()=>new Promise(()=>{})},{search:()=>new Promise(()=>{})});
  const c=s.open();c.connect('en');await tick(20);await c.say('how does a lock work');await tick(60);
  for(const f of ['Lock','Cube']){const id=steps(s).find(x=>x.focus===f)?.id,o=now(s,id);assert.ok(!o.dropped&&!o.done,f+' was withdrawn before it was built');assert.equal(o.see,f)}
});
test('an English line on a German page: names of figures, the scenes and a saved journey are English',async()=>{
  const heard=[],s=studio({mind:silent,hand:async(q,send)=>{if(q.viewerSays)send(need({data:'life expectancy',places:['Germany','Japan']})+row({say:'People in Japan live the longest of all.'}))}});
  const c=s.open({data:{find:async(w,o)=>{heard.push(o.language);return null}}});c.connect('de');await tick(20);await c.say('How long do people live in Germany and Japan?');await tick(50);
  assert.deepEqual([...new Set(heard)],['en']);const one=c.snapshot().steps.find(x=>/Japan/.test(x.say));assert.equal(one.language,'en');c.air(one.id,'de');assert.equal(c.journey().at(-1).language,'en');
  heard.length=0;await c.say('Fuji');await tick(50);assert.deepEqual([...new Set(heard)],['en'],'a name tells no language: it is that of the line before');
});
test('an address that ends in a bracket of its own is read whole; one in brackets, or before a full stop, is not lengthened by them',async()=>{
  const s=studio({mind:silent,hand:silent}),c=s.open();c.connect('en');await tick(10);
  for(const [line,want] of [['explain https://en.wikipedia.invalid/wiki/Mercury_(planet)','/wiki/Mercury_(planet) '],['this (https://en.wikipedia.invalid/wiki/Mercury_(planet)).','/wiki/Mercury_(planet) '],['this (https://a.invalid/rye).','a.invalid/rye ']]){await c.say(line);await tick(20);assert.ok(s.of('hand').findLast(a=>a.said.viewerSays).said.note.includes(want),line)}
});
test('an address in the answer of a source keeps its own bracket, and may be read whole',async t=>{
  t.after(unanswered());const at='https://en.wikipedia.org/wiki/Mercury_(planet)',info={host:'mcp.a.example',name:'A',tools:[{name:'search',input:{properties:{q:{type:'string'}}}}]},source={url:'https://mcp.a.example/mcp',pictured:()=>false,open:async()=>info,call:async()=>[{text:'See [Mercury]('+at+').'},{text:'['+at+']'}]};let first=true;
  const s=studio({mind:silent,hand:async(q,send)=>{if(q.viewerSays)send(need({tool:'search',args:{q:'metal'}}));else if(q.sourceAnswered&&first){first=false;send(need({read:at}))}}}),c=s.open({source,info});c.connect('en');await tick(20);await c.say('the planets');await tick(60);
  const told=JSON.stringify(s.of('hand').map(a=>a.said));assert.match(told,/This did not work: no answer/,'the page was asked for');assert.ok(!told.includes('Only an address the viewer typed'),'refused as if nobody had linked to it');
});
test('a card that is broken off by a hidden tab does not stay "thinking"',async()=>{
  const s=studio({mind:silent,hand:async(q,send,signal)=>{if(q.viewerOpenedBasket)await new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason),{once:true}))}}),c=s.open();c.connect('en');await tick(20);
  await c.act({kind:'basket',basket:[{id:'1',name:'Kettle',count:1,plain:true}]});await tick(20);const {id}=steps(s).find(x=>x.card);assert.ok(!now(s,id).card.ready);
  c.disconnect();await tick(20);c.connect('en');await tick(30);assert.equal(now(s,id).card.ready,true);assert.equal(c.snapshot().steps.find(x=>x.id===id).card.ready,true);
});
test('a thing opened just before the tab was hidden does not stay "thinking" either',async()=>{
  let give;const info={host:'mcp.a.example',name:'A',tools:[{name:'item_details',input:{properties:{id:{type:'string'}},required:['id']}}]},source={url:'https://mcp.a.example/mcp',pictured:()=>false,open:async()=>info,call:()=>new Promise(r=>give=r)};
  const s=studio({mind:silent,hand:silent}),c=s.open({source,info});c.connect('en');await tick(20);await c.act({kind:'took',basket:[{id:'7',name:'Kettle',count:1,plain:true}]});await c.act({kind:'basket'});await tick(20);const {id:from}=steps(s).findLast(x=>x.card?.basket);
  const opening=c.act({kind:'open',id:from,thing:'7'});assert.ok(await wait(()=>give,500));c.disconnect();give({});await opening;await tick(20);assert.equal(now(s,steps(s).at(-1).id).card.ready,true);
});
test('a language chosen in the settings is that of the very next ask, and every start of the server has a mark of its own',async()=>{
  const asked=[],marks=[];let n=0;const models={close(){},usage:()=>null,role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){if(name!=='hand'&&name!=='mind')return '';asked.push([name,JSON.parse(input).language]);if(name==='hand')text(JSON.stringify({focus:'f'+ ++n,say:'Rye number '+n+'.',offers:[['More','more of it']],fig:{kind:'bars',items:[['a',1],['b',2]]}})+'\n');return ''}})};
  for(let i=0;i<2;i++){
    const app=await start({memory:null,models,pictures:{search:async()=>[],get:()=>null,article:async()=>null,close(){},trust(){},name:u=>u},atlas:{valid:()=>false},config:{}}),stop=new AbortController(),live=async()=>JSON.parse(/event: hello\ndata: (.*)\n/.exec(new TextDecoder().decode((await (await fetch(app.url+'live?lang=en',{signal:stop.signal})).body.getReader().read()).value))[1]);
    try{
      const one=await live(),two=await live();assert.match(one.run,/^[\w-]{12}$/);assert.equal(two.run,one.run,'the same for every page of a run');marks.push(one.run);await tick(80);asked.length=0;
      await fetch(app.url+'setup',{method:'POST',headers:{'content-type':'application/json',origin:new URL(app.url).origin},body:JSON.stringify({language:'ja'})});await app.flow.act({kind:'offer',id:app.flow.snapshot().steps[0].id,index:0});await tick(80);
      assert.ok(asked.length&&asked.every(([,l])=>l==='ja'),JSON.stringify(asked));
    }finally{stop.abort();app.close()}
  }
  assert.notEqual(marks[0],marks[1]);
});
test('a sentence about some other model is no claim that one stands here; one about the model is',async()=>{
  const refused=async say=>{const s=studio({mind:silent,hand:async(q,send)=>{if(q.viewerSays){send(row({}));send(row({say}))}}}),c=s.open();c.connect('en',{quiet:true});await c.say('x');await tick(30);c.close();return s.of('hand').some(a=>a.said.sentenceRefused)};
  for(const say of ['The business model turns waste into profit.','A fashion model turns at the end of the runway.','The model turns sunlight into sugar.','Бизнес модель вращается вокруг рекламы.'])assert.equal(await refused(say),false,say);
  for(const say of ['The model turns all the way around.','Look closely: this model slowly rotates.','Das Modell dreht sich langsam.','Модель вращается медленно.','The 3D model spins.','The cutaway shows the pins.'])assert.equal(await refused(say),true,say);
});
test('a failure is remembered for the minute the writer is told, and the lists behind every measure for less',async t=>{
  const o={folder:folder(t),memory:new Map()},real=Date.now;let asked=0,ahead=0;const ask=()=>kept('k',async()=>{asked++;throw Error('busy')},o).catch(e=>e.message);
  Date.now=()=>real()+ahead;try{
    assert.equal(await ask(),'busy');assert.equal(await ask(),'busy');assert.equal(asked,1,'nobody is asked again at once');ahead=61000;await ask();assert.equal(asked,2,'a minute later it is');
    const said=[],bank=words=>find(words,{places:['Japan'],order:['world-bank'],reach:configure(),folder:o.folder,memory:o.memory,fetcher:async u=>{said.push(String(u));throw Error('down')}}).catch(e=>e.message);
    await bank('population');await bank('life expectancy');assert.equal(said.length,1);ahead+=11000;await bank('life expectancy');assert.equal(said.length,2,'one failure of the list does not silence every measure');
  }finally{Date.now=real}
});
test('machines whose names have no Latin letters are told apart, one name stays one machine',()=>{
  const {same}=workshop({models:{role:()=>({ask:async()=>'{}',warm(){}})},pictures:{search:async()=>[]},folder:'/nonexistent'});
  assert.ok(!same('часовой механизм','навесной замок'));assert.ok(!same('замок 2','часы 2'));assert.ok(same('Навесной  замок','навесной замок'));assert.ok(same('Pin-tumbler lock','pin tumbler lock'));
});
test('the weather of a place is told in the language of the stream, also just after that has changed',async()=>{
  const asked=[],fetcher=async u=>{asked.push(new URL(u));return new Response(JSON.stringify(/geocoding/.test(u)?{results:[{name:'Wien',latitude:48.2,longitude:16.4,country:'Austria'}]}:{}))};
  const s=studio({mind:silent,hand:async(q,send)=>{if(q.viewerPressed)send(need({weather:'Vienna'}));else if(q.viewer)send(row({offers:[['Weather','the weather of Vienna']]}))}}),c=s.open({fetcher});
  c.connect('de');await tick(20);const {id}=c.snapshot().steps[0];c.air(id,'de');const press=async()=>{await c.act({kind:'offer',id,index:0});await tick(60)};
  await press();c.air(id,'en');await press();assert.deepEqual(asked.filter(u=>/geocoding/.test(u.hostname)).map(u=>u.searchParams.get('language')),['de','en']);
});
test('a film whose host asked for a pause comes back to a scene nobody has seen yet; the still stands meanwhile',async()=>{
  const film={seconds:8,width:1920,height:1080,bytes:2e6,kind:'webm'};let tries=0;
  await quick(async()=>{
    const s=studio({mind:silent,hand:async(q,send)=>{if(q.viewer){send(row({see:undefined,fig:{kind:'bars',items:[['a',1],['b',2]]}}));send(row({focus:'Wave',see:'wave',moving:true}))}},eye:async(q,send)=>send('{"pick":1,"true":"unclear"}\n')},
      {films:async()=>[1,2].map(i=>({id:'f'+i,url:'https://a.example/f'+i,title:'wave '+i,author:'A',license:'CC0',flat:true,sure:true,px:{w:1920,h:1080},film})),film:async()=>{if(!tries++)throw Object.assign(Error('asked for a pause'),{status:503,seconds:45});return {bytes:5}},file:async p=>'/tmp/'+p.id,size:()=>({w:1920,h:1080}),share:({url,...p})=>p});
    const c=s.open();c.connect('en');await tick(1000);c.air(1,'en');const step=()=>c.snapshot().steps.find(x=>x.focus==='Wave');
    assert.ok(step().photo&&!step().photo.film,'its still');await tick(46000);assert.equal(tries,2);assert.deepEqual(step().photo.film,film);c.close();
  });
});
test('a scene that went on air before its picture and was withdrawn while the tab was hidden makes room at once',async()=>{
  const hello=(steps=[],air=-1,era=0)=>({steps,air,era,build:'b',cut:'none',depth:'none'}),bare=(id,o)=>({id,era:1,from:'hand',focus:'f'+id,say:'A sentence number '+id+'.',...o}),ready=(id,o)=>bare(id,{photo:{id:'photo-'+id,title:'t'},done:true,...o});
  const p=await page(),first=ready(1,{era:0,from:'mind'}),third=ready(3),hide=on=>{p.doc.hidden=on;for(const f of p.heard['doc:visibilitychange'])f()};p.emit('hello',hello());p.emit('step',first);await p.run(3000);
  p.emit('turn',{era:1,after:1});p.emit('step',bare(2,{work:'The Great Wave',see:'The Great Wave'}));p.emit('step',third);await p.run(4000);assert.deepEqual(p.onAir(),[1,2],'on air with its frame open');
  hide(true);await p.run(20000,500);hide(false);p.emit('hello',hello([first,third],2,1));await p.run(6000);assert.deepEqual(p.onAir(),[1,2,3]);
});
test('a heavy original has the cache looked through at once, an ordinary copy does not',async()=>{
  let trimmed=0;const see=async size=>{const v=closer({files:{get:async()=>({type:'image/jpeg',data:Buffer.alloc(size)}),trim(){trimmed++}},fetcher:null,download:null,measure:()=>({w:4000,h:3000})});return v.view({list:[{url:'https://a.example/o.jpg',w:4000,h:3000}]},[0,0,1,1],1600)};
  assert.equal((await see(1000)).long,4000);assert.equal(trimmed,0);await see(9e6);assert.equal(trimmed,1);
});
