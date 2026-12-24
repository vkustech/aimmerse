import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {channel,start,codex,gallery} from './closing.js';
import {service} from '../../main/js/extensions/pictures/index.js';
import {studio as workshop} from '../../main/js/extensions/builders/drivers/mechanisms.js';

// What a viewer waits for: work that does not depend on other work starts with it, and nothing is asked for in vain.
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
let n=0;const row=o=>JSON.stringify({see:'rye',focus:'w'+ ++n,say:'A sentence of its own number '+n+'.',...o})+'\n';
// Stand-in writers. Each act gets the question and a way to send its rows one by one.
function studio(acts,pictures={}){
  const log=[],t0=Date.now(),models={close(){},role:({name})=>({warm(){},async ask(input,{signal,effort,text=()=>{}}={}){
    const said=typeof input==='string'&&input[0]==='{'?JSON.parse(input):input,one={role:name,said,effort,from:Date.now()-t0};log.push(one);
    signal?.addEventListener('abort',()=>one.cut??=Date.now()-t0,{once:true});
    try{let out='';const send=t=>{out+=t;text(t)};if(acts[name])await acts[name](said,send,signal);return out||'{}'}finally{one.to=Date.now()-t0}
  }})};
  return {log,of:role=>log.filter(a=>a.role===role),open:extra=>channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,...pictures},publish(){},brands:async()=>null,...extra})};
}
test('The works of an artist are looked up as soon as a scene names the artist, once, while the answer is still being written',async()=>{
  const asked=[],t0=Date.now();
  const s=studio({async hand(r,send){if(!r.viewerSays)return;send(row({work:'The Great Wave',by:'Hokusai'}));await tick(150);send(row())},
    async mind(r,send){for(let i=0;i<r.writeNext;i++)send(row())}},
    {async work(){await tick(20);return {title:'The Great Wave',what:'a print by Hokusai',href:'https://a.example/',image:{url:'https://a.example/w.jpg',ratio:1.4}}},file:()=>new Promise(()=>{}),async oeuvre(by,signal,order){asked.push([by,Date.now()-t0,order]);await tick(120);return [{title:'Red Fuji'}]}});
  const c=s.open({});c.connect('en');await tick(20);const from=Date.now()-t0;c.say('The Great Wave');await tick(260);
  const mind=s.of('mind').find(a=>a.said.artist);c.close();
  assert.equal(asked.length,1,'one look-up serves every later thought');assert.equal(asked[0][0],'Hokusai');
  assert.ok(asked[0][1]-from<110,'it starts with the scene, right behind its picture, not after the answer');assert.ok(asked[0][2]>0,'and behind the picture of that scene');
  assert.deepEqual(mind.said.worksWithPictures,['Red Fuji'],'the next thoughts have it');
  const hand=s.of('hand').at(-1);assert.ok(mind.from-hand.to<60,'and do not wait for it: '+(mind.from-hand.to)+' ms');
});
test('What was prepared before a line lets go of its searches at the first scene of the answer, not at its end',async()=>{
  let cut=0;const t0=Date.now();
  const s=studio({async hand(r,send){send(row());if(r.viewerSays){await tick(150);send(row())}},async mind(){}},
    {search:async(q,signal)=>new Promise((done,no)=>signal?.addEventListener('abort',()=>{cut||=Date.now()-t0;no(Error('left'))},{once:true}))});
  const c=s.open({});c.connect('en');await tick(20);assert.ok(c.snapshot().steps.length);
  const said=Date.now()-t0;c.say('something else');await tick(80);c.close();
  assert.ok(cut&&cut-said<70,'left after '+(cut-said)+' ms');
});
test('A wish about the screen alone still gives back what was prepared',async()=>{
  const s=studio({async hand(r,send){send(r.viewerSays?JSON.stringify({look:{theme:'light'}})+'\n':row()+row())},async mind(){}});
  const c=s.open({});c.connect('en');await tick(20);const had=c.snapshot().steps.map(x=>x.id);c.say('light, please');await tick(30);
  assert.deepEqual(c.snapshot().steps.map(x=>x.id),had);c.close();
});
test('With a prompt from the command line nothing is written to open with: the prompt is the first question',async()=>{
  const s=studio({async hand(r,send){send(row())},async mind(){}}),heard=[];
  const models={close(){},role:({name})=>({warm(){},async ask(input){if(name==='hand')heard.push(JSON.parse(input));return ''}})};
  const app=await start({memory:null,models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)},say:'what is a sextant'});
  const stop=new AbortController();
  try{fetch(app.url+'live?lang=en',{signal:stop.signal}).then(r=>r.body.getReader().read()).catch(()=>{});await tick(120);
    assert.equal(heard.length,1);assert.equal(heard[0].viewerSays,'what is a sextant')}finally{stop.abort();app.close()}
  const c=s.open({});c.connect('en');await tick(10);assert.equal(s.of('hand').length,1,'without one the channel opens by itself');c.close();
});
test('A mechanism is studied behind the pictures of the scenes, and a scene that has left the screen asks behind those to come',async()=>{
  const orders=[],shop=workshop({models:{role:()=>({ask:async()=>'{}',warm(){}})},pictures:{search:async(q,s,order)=>{orders.push(order);return []}},ask:async()=>null,folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-shop-'))});
  await shop.gather('sextant',AbortSignal.timeout(2000));assert.ok(orders.length&&orders.every(o=>o>=1e6),orders.join());
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(String(u).at(-1));await tick(15);return new Response('{}',{headers:{'content-type':'application/json'}})};
  const g=gallery({book:'/dev/null/never.json',count:false});
  try{
    g.passed(5);const ask=service('Passed',0),of=k=>'https://a.example/'+k;
    await Promise.all([ask(of(0),undefined,9),ask(of(3),undefined,3),ask(of(6),undefined,6),ask(of(5),undefined,5),ask(of(8),undefined,-1)]);
    assert.equal(seen.join(''),'08563');
  }finally{g.close();globalThis.fetch=real}
});
const great={title:'The Great Wave off Kanagawa',what:'a print by Hokusai',art:true,href:'https://a.example/wave',text:'A print by Hokusai.',image:{url:'https://a.example/w.jpg',ratio:1.4}};
const hang=(eye,more={})=>{const events=[],t0=Date.now(),s=studio({async hand(r,send){if(r.viewerSays)send(row({work:'The Great Wave off Kanagawa',by:'Hokusai',say:'A wave rears over three boats.'}))},async mind(){},eye},
  {work:async()=>great,own:(a,title,by)=>a===great&&title===great.title&&by==='Hokusai',file:async p=>'/tmp/'+p.id,size:()=>({w:1600,h:1100}),share:p=>({...p}),...more});
  return {s,events,c:s.open({publish:(e,d)=>events.push([Date.now()-t0,e,structuredClone(d)])}),photos:()=>events.filter(([,e,d])=>e==='patch'&&'photo' in d.patch).map(([t,,d])=>[t,d.patch.photo])}};
test('A named work of art is shown from its own article before Eye has looked; what Eye saw is added after',async()=>{
  const {s,c,photos}=hang(async(r,send)=>{await tick(120);send(JSON.stringify({pick:1,true:'yes',marks:[{at:[500,500],text:'Fuji'}]})+'\n')});
  c.connect('en');await tick(10);c.say('the wave');await tick(60);
  assert.equal(photos().length,1,'it is there while Eye looks');assert.equal(photos()[0][1].id,great.image.url);assert.ok(!s.of('eye')[0].to);
  await tick(140);assert.deepEqual(photos().at(-1)[1].marks.map(m=>m.text),['Fuji']);assert.equal(photos().at(-1)[1].id,great.image.url);c.close();
});
test('Only the first scene about a work is shown before Eye has looked: the ones after it never repeat its picture',async()=>{
  const work={work:'The Great Wave off Kanagawa',by:'Hokusai'},events=[],looks=async(r,send)=>{await tick(60);send(JSON.stringify({pick:1,true:'yes'})+'\n')};
  const s=studio({async hand(r,send){if(!r.viewerSays)return;send(row({...work,say:'A wave rears over three boats.'}));send(row({...work,say:'Snow lies on the far cone of Fuji.'}));send(row({...work,say:'Rowers crouch along narrow hulls.'}))},async mind(){},eye:looks},
    {work:async()=>great,own:()=>true,file:async p=>'/tmp/'+p.id,size:()=>({w:1600,h:1100}),share:p=>({...p})});
  const c=s.open({publish:(e,d)=>events.push([e,structuredClone(d)])});c.connect('en');await tick(10);c.say('the wave');await tick(35);
  assert.equal(events.filter(([e,d])=>e==='patch'&&d.patch.photo).length,1);
  await tick(120);const left=c.snapshot().steps.filter(x=>x.photo);c.close();assert.equal(left.length,1,'the first stays');assert.match(left[0].say,/rears/);
});
test('Scenes that stay on one work become close views of what their sentences speak of, sharp and each of another part; the rest is dropped with its reason',async()=>{
  const work={work:'The Great Wave off Kanagawa',by:'Hokusai'},look={boats:{part:[400,600,200,200]},fuji:{part:null,marks:[{at:[850,300],text:'Fuji'}]},sky:{part:null,marks:[]},'same boats':{part:[410,610,200,200]},foam:{part:[100,100,200,200]}},said=[],printed=[],real=console.log;
  const run=async(sharp,answer,more={})=>{
    said.length=printed.length=0;console.log=(...a)=>printed.push(a.join(' '));
    const s=studio({async hand(r,send){if(!r.viewerSays)return;send(row({...work,focus:'The wave',say:'A wave rears over three boats.'}))},
      async mind(r,send){if(r.viewerSays)for(const [i,k] of Object.keys(look).entries()){send(row({...work,focus:k,say:'Look number '+i+' at '+k+'.'}));await tick(25)}},
      async eye(r,send){const k=Object.keys(look).findLast(k=>JSON.parse(r[0].text).sentence.endsWith(' '+k+'.'));send(JSON.stringify({pick:1,true:'yes',...look[k]})+'\n')},
      async closer(r,send){const q=JSON.parse(r[0].text);said.push(q);send(JSON.stringify(answer||{name:'x',say:'y',box:[q.point[0]-125,q.point[1]-125,250,250]})+'\n')}},
      {work:async()=>great,own:()=>true,address:id=>({id,url:id}),file:async()=>'/tmp/wave',size:()=>({w:1920,h:1300}),sharp:async()=>sharp,share:p=>({...p}),...more});
    const c=s.open({debug:true,batch:5});try{c.connect('en');await tick(10);await c.say('the wave');await tick(260);return c.snapshot().steps.filter(x=>x.work)}finally{c.close();console.log=real}
  };
  let left=await run({w:3840,h:2600});
  assert.deepEqual(left.map(x=>x.focus),['The wave','boats','fuji','foam']);assert.equal(left[0].photo.crop,undefined);
  for(const x of left.slice(1)){assert.ok(x.detail&&x.close&&x.photo.id===left[0].photo.id);const [a,b,w,h]=x.photo.crop;assert.ok(a>=0&&b>=0&&a+w<=1&&b+h<=1&&Math.max(w*3840,h*2600)>=899,'sharp: '+x.photo.crop)}
  assert.deepEqual(said[0].point,[500,700],'the finder is asked about what Eye pointed at');assert.match(said[0].sentenceOnScreen,/boats/);
  assert.ok(left.every(x=>/^(A wave|Look number)/.test(x.say)),'each keeps its own sentence');
  const why=()=>printed.filter(l=>/no close view/.test(l)).join('\n');assert.match(why(),/no part named/);assert.match(why(),/already a stop: \d+%/);
  left=await run({w:1100,h:800});assert.deepEqual(left.map(x=>x.focus),['The wave']);assert.match(why(),/too small: 1100x800/);
  left=await run({w:3840,h:2600},{name:'x',box:null});assert.deepEqual(left.map(x=>x.focus),['The wave']);assert.match(why(),/finder answered nothing/);
  // The source gives less for the very region than its size promised: that is no close view either.
  const views=[];left=await run({w:3840,h:2600},undefined,{view:async(id,part)=>{views.push(part);return {long:views.length===1?1200:700}}});
  assert.deepEqual(left.map(x=>x.focus),['The wave','boats']);assert.deepEqual(views[0],left[1].photo.crop);assert.match(why(),/too small: the source gave 700 px/);
  left=await run({w:3840,h:2600},undefined,{view:async()=>{throw Error('down')}});assert.equal(left.length,4,'a source that cannot tell does not cost the view');
});
test('A picture seen whole a few scenes ago comes back as a close view; whole again only after two other scenes',async()=>{
  const work={work:'The Great Wave off Kanagawa',by:'Hokusai'},wave=say=>({...work,focus:say.split(' ')[0],say}),other=n=>({see:'thing '+n,focus:'Thing '+n,say:'Something else entirely, number '+n+'.'});
  const run=async(rows,box,size={w:3840,h:2600})=>{
    const s=studio({async hand(r,send){if(r.viewerSays)send(row(rows[0]))},async mind(r,send){if(r.viewerSays)for(const x of rows.slice(1)){send(row(x));await tick(25)}},
      async eye(r,send){send(JSON.stringify({pick:1,true:'yes',part:[400,600,200,200]})+'\n')},async closer(r,send){send(JSON.stringify({name:'x',say:'y',box:typeof box==='function'?box():box})+'\n')}},
      {work:async()=>great,own:()=>true,search:async q=>[{id:q.replace(/\W/g,'')+'pic',url:'https://a.example/'+q,title:q,author:q}],address:id=>({id,url:id}),file:async()=>'/tmp/wave',size:()=>size,share:p=>({...p})});
    const c=s.open({});try{c.connect('en');await tick(10);await c.say('the wave');await tick(300);return c.snapshot().steps.filter(x=>x.era===2).map(x=>x.focus+(x.photo?.crop?' close':' whole'))}finally{c.close()}
  };
  assert.deepEqual(await run([wave('Whole print first.'),other(1),wave('Boats under it.')],[300,500,300,300]),['Whole whole','Thing 1 whole','Boats close'],'one scene between: closely');
  assert.deepEqual(await run([wave('Whole print first.'),other(1),wave('Sky above it.')],null),['Whole whole','Thing 1 whole'],'no region, one scene between: left out');
  assert.deepEqual(await run([wave('Whole print first.'),other(1),other(2),wave('Sky above it.')],null),['Whole whole','Thing 1 whole','Thing 2 whole','Sky whole'],'two between: whole again');
  assert.deepEqual(await run([wave('Whole print first.'),other(1),other(2),wave('Boats under it.')],[300,500,300,300]),['Whole whole','Thing 1 whole','Thing 2 whole','Boats close'],'and still closely where it can be');
  // Two regions of 0.3 side by side: moved by 100 of 300 they share 67%, by 140 53%, by 180 40%.
  const steps=by=>{let n=0;return ()=>[300+by*n++,500,300,300]};
  assert.deepEqual(await run([wave('Whole print first.'),wave('Boats under it.'),wave('Oars in rows.')],steps(100)),['Whole whole','Boats close']);
  assert.deepEqual(await run([wave('Whole print first.'),wave('Boats under it.'),wave('Oars in rows.')],steps(140)),['Whole whole','Boats close'],'more than half is no new stop');
  assert.deepEqual(await run([wave('Whole print first.'),wave('Boats under it.'),wave('Oars in rows.')],steps(180)),['Whole whole','Boats close','Oars close']);
  // Inside a stop of 0.6 by 0.6, one much smaller is a closer look, once; one of half its area is not; and it stays sharp.
  const inside=(...boxes)=>{let n=0;return ()=>boxes[Math.min(n++,boxes.length-1)]},wide=[200,200,600,600],three=[wave('Whole print first.'),wave('Boats under it.'),wave('Oars in rows.')];
  assert.deepEqual(await run(three,inside(wide,[400,400,300,300])),['Whole whole','Boats close','Oars close'],'a quarter of the area');
  assert.deepEqual(await run(three,inside(wide,[300,300,430,430])),['Whole whole','Boats close'],'half of the area');
  assert.deepEqual(await run([...three,wave('Hands on oars.')],inside(wide,[400,400,300,300],[410,410,300,300])),['Whole whole','Boats close','Oars close'],'the same closer look is not taken twice');
  assert.deepEqual(await run(three,inside(wide,[400,400,300,300]),{w:1500,h:1000}),['Whole whole','Boats close'],'widened until it is sharp, it is no longer much smaller');
});
test('A looser match waits for Eye as before; a picture Eye refuses is taken back before anyone has seen the scene',async()=>{
  const slow=async(r,send)=>{await tick(80);send(JSON.stringify({pick:0,true:'unclear'})+'\n')};
  const loose=hang(slow,{own:()=>false});loose.c.connect('en');await tick(10);loose.c.say('the wave');await tick(50);assert.equal(loose.photos().length,0);loose.c.close();
  const own=hang(slow);own.c.connect('en');await tick(10);own.c.say('the wave');await tick(50);assert.ok(own.photos()[0][1]);
  await tick(100);assert.equal(own.photos()[1][1],null);assert.ok(own.events.some(([,e])=>e==='drop'),'a work is shown or not mentioned');
  assert.equal(own.s.of('eye').length,1,'and the refused picture is not looked at again');own.c.close();
});
test('For a scene near the screen whose motion is the point the question about films goes first, and may take the last of a minute',async()=>{
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(new URL(u).searchParams.get('k'));return new Response('{}',{headers:{'content-type':'application/json'}})};
  const g=gallery({book:'/dev/null/never.json',count:false}),stop=new AbortController();
  try{
    const ask=service('Films',0,undefined,()=>6,{shared:true}),of=(k,order,more='')=>ask('https://a.example/?generator=search&k='+k+more,stop.signal,order).catch(()=>{}),film='&prop=videoinfo';
    g.passed(4,[5,7],[7]);for(let i=0;i<4;i++)of('now'+i,4);await tick(60);assert.equal(seen.length,4);
    of('photograph',5);of('film far',9,film);of('film',7,film);await tick(60);
    assert.deepEqual(seen.slice(4),['film'],'searches leave the last two to questions that serve many scenes, and a film takes one');
  }finally{stop.abort();g.close();globalThis.fetch=real}
});
test('While the question about films waits out the rest of the archive\'s search, the last question of the minute is left for it',async()=>{
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{const k=new URL(u).searchParams.get('k');seen.push(k);return new Response(k==='busy'?'{"error":{"code":"cirrussearch-too-busy-error"}}':'{}',{headers:{'content-type':'application/json'}})};
  const g=gallery({book:'/dev/null/never.json',count:false}),stop=new AbortController();
  try{
    const ask=service('Left',0,undefined,()=>4,{shared:true}),of=(k,order,more='')=>ask('https://a.example/?k='+k+more,stop.signal,order).catch(()=>{});
    g.passed(4,[5,7],[7]);of('busy',4,'&generator=search');await tick(20);of('film',7,'&generator=search&prop=videoinfo');for(let i=0;i<4;i++)of('now'+i,4);await tick(80);
    assert.deepEqual(seen,['busy','now0','now1'],'three of four, and the fourth waits for the film');
  }finally{stop.abort();g.close();globalThis.fetch=real}
});
test('Of a minute\'s questions the last three are kept for the scenes on and next to the screen',async()=>{
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(new URL(u).pathname.slice(1));return new Response('{}',{headers:{'content-type':'application/json'}})};
  const g=gallery({book:'/dev/null/never.json',count:false}),stop=new AbortController();
  try{
    g.passed(4,[5,7]);const ask=service('Kept',0,undefined,()=>6,{shared:true}),of=(k,order)=>ask('https://a.example/'+k,stop.signal,order).catch(()=>{});
    for(let i=0;i<4;i++)of('far'+i,20+i);of('study',1e6);await tick(80);
    assert.deepEqual(seen,['far0','far1','far2'],'scenes far ahead use three of six');
    of('now',4);of('next',5);await tick(60);assert.deepEqual(seen.slice(3),['now','next'],'the screen has its own');
    g.passed(20,[22,23]);await tick(60);assert.deepEqual(seen.slice(5),[],'the second of the scenes that come next lets the last one wait a few seconds for others to share it');
    g.passed(21,[23]);await tick(60);assert.deepEqual(seen.slice(5),['far3'],'once it is the very next, it takes it at once');
  }finally{stop.abort();g.close();globalThis.fetch=real}
});
test('When no file of a search can be fetched, the next source is asked before a form is made',async()=>{
  const asked=[],s=studio({async hand(r,send){if(r.viewerSays)send(row({see:'fox'}))},async mind(){},async eye(r,send){send(JSON.stringify({pick:1,true:'yes'})+'\n')}},
    {search:async()=>[{id:'down1',url:'https://down.example/1',title:'Fox',author:'A'}],next:async(q,found)=>{asked.push([q,found.map(p=>p.id)]);return [{id:'up1',url:'https://up.example/1',title:'Fox',author:'B'}]},
      file:async p=>{if(p.id==='down1')throw Error('424');return '/tmp/up1'},size:()=>({w:1600,h:1100}),share:p=>({...p})});
  const c=s.open({});c.connect('en');await tick(10);c.say('a fox');await tick(60);const step=c.snapshot().steps.find(x=>x.see==='fox');c.close();
  assert.deepEqual(asked,[['fox',['down1']]]);assert.equal(step.photo.id,'up1');assert.equal(s.of('shape').length,0,'nobody sculpts');assert.equal(s.of('eye').length,1,'and Eye is not asked about nothing');
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(new URL(u).hostname);return new Response('{}',{headers:{'content-type':'application/json'}})};
  const g=gallery({book:'/dev/null/never.json',count:false});
  try{await g.next('red fox',[{id:'x',url:'https://api.openverse.org/v1/images/x/thumb/'}],AbortSignal.timeout(5000),1);assert.ok(seen.length&&!seen.includes('api.openverse.org'),seen.join())}finally{g.close();globalThis.fetch=real}
});
test('Mind starts while Hand is still looking things up, told what Hand has written so far, and never repeats what Hand writes then',async()=>{
  const s=studio({
    async hand(r,send){if(!r.viewerSays)return;send(row({focus:'The wave',say:'One great wave stands over three narrow boats.'}));await tick(130);
      send(row({focus:'Red Fuji',say:'The same mountain glows red at dawn.'}));send(row({focus:'Indigo',say:'A pigment from Berlin made this blue.'}))},
    async mind(r,send){if(!r.viewerSays)return;
      send(row({focus:'The Red Fuji',say:'At dawn the same mountain glows deep red.'}));send(row({focus:'Red Fuji',say:'Forty-odd carved blocks survive in museum drawers.'}));
      send(row({focus:'Boats',say:'Rowers bend low under the crest.'}));
      await tick(120);send(row({focus:'Indigo',say:'Dye houses had known plant colours for centuries.'}));send(row({focus:'Indigo',say:'This blue was made by a pigment from Berlin.'}))}});
  const c=s.open({patience:40});c.connect('en');await tick(10);c.say('the great wave');await tick(320);
  const hand=s.of('hand').at(-1),mind=s.of('mind').find(a=>a.said.viewerSays),told=c.snapshot().steps.map(x=>x.say);c.close();
  assert.ok(mind.from<hand.to,'they overlap');assert.ok(mind.from-hand.from>=35,'after the wait, not before');
  assert.deepEqual(mind.said.alreadyWritten.map(x=>x.focus),['The wave']);assert.equal(mind.said.viewerSays,'the great wave');
  assert.ok(!told.includes('At dawn the same mountain glows deep red.')&&told.includes('The same mountain glows red at dawn.'),'the same subject and the same said: Hand\'s stands');
  assert.ok(told.includes('Forty-odd carved blocks survive in museum drawers.')&&told.includes('Dye houses had known plant colours for centuries.'),'another thing said of the same subject is no repeat, before Hand\'s or after');
  assert.ok(!told.includes('This blue was made by a pigment from Berlin.'),'what Hand has said is not said again');
});
test('The first thoughts after a line and at a cold start are asked for with low effort, every later batch as usual',async()=>{
  const s=studio({async hand(r,send){send(row())},async mind(r,send){for(let i=0;i<r.writeNext;i++)send(row())}}),c=s.open({}),last=()=>c.snapshot().steps.at(-1).id,efforts=()=>s.of('mind').map(a=>a.effort);
  c.connect('en');await tick(20);assert.deepEqual(efforts(),['low']);c.air(last());await tick(20);assert.deepEqual(efforts(),['low',undefined],'its own effort');
  c.say('something');await tick(20);assert.equal(efforts().at(-1),'low');c.air(last());await tick(20);assert.equal(efforts().at(-1),undefined);
  assert.ok(s.of('hand').every(a=>a.effort===undefined));c.close();
  // Each writer passes it on in its own way; a question that names none gets the role's.
  const sent=[],api=await import('../../main/js/extensions/writers/drivers/api.js'),m=api.models({url:'https://a.example/v1',writer:'w',eye:'e',effort:true,fetcher:async(u,o)=>{sent.push(JSON.parse(o.body).reasoning_effort);return new Response('data: [DONE]\n\n')}});
  const role=m.role({name:'mind',model:'w',effort:'medium',system:'s'});await role.ask('a',{effort:'low'});await role.ask('b');assert.deepEqual(sent,['low','medium']);m.close();
});
test('Mind still starts at once when Hand is done sooner, once; and a new line stops them both',async()=>{
  const quick=studio({async hand(r,send){send(row())},async mind(r,send){await tick(60);for(let i=0;i<r.writeNext;i++)send(row())}}),c=quick.open({patience:40});
  c.connect('en');await tick(5);c.say('one');await tick(90);assert.equal(quick.of('mind').filter(a=>a.said.viewerSays==='one').length,1);
  const h=quick.of('hand').at(-1),m=quick.of('mind').find(a=>a.said.viewerSays==='one');assert.ok(m.from-h.to<30);c.close();
  const long=studio({async hand(r,send){send(row());if(r.viewerSays==='one')await tick(200)},async mind(r,send){await tick(200)}}),d=long.open({patience:30});
  d.connect('en');await tick(5);d.say('one');await tick(70);d.say('two');await tick(10);
  assert.ok(long.of('hand').find(a=>a.said.viewerSays==='one').cut,'Hand');assert.ok(long.of('mind').find(a=>a.said.viewerSays==='one').cut,'Mind');d.close();
});
test('The Codex writer primes one conversation, not two, when the first question comes before it is ready',{skip:process.platform==='win32'},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-codex-')),cli=path.join(dir,'codex'),told=path.join(dir,'told');
  // A stand-in for the app-server: a question takes 400 ms.
  const script=path.join(dir,'server.cjs');fs.writeFileSync(cli,'#!/bin/sh\nexec "'+process.execPath+'" "'+script+'"\n',{mode:0o755});
  fs.writeFileSync(script,`const fs=require('node:fs'),say=m=>process.stdout.write(JSON.stringify(m)+'\\n');let n=0;
require('node:readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l);
  if(m.method==='initialize'||m.method==='config/read')say({id:m.id,result:{}});
  if(m.method==='thread/start'){fs.appendFileSync(${JSON.stringify(told)},'thread\\n');say({id:m.id,result:{thread:{id:'t'+ ++n,environments:[]}}})}
  if(m.method==='turn/start'){fs.appendFileSync(${JSON.stringify(told)},m.params.input[0].text+'\\n');say({id:m.id,result:{turn:{id:'x'}}});const threadId=m.params.threadId;
    setTimeout(()=>{say({method:'item/agentMessage/delta',params:{threadId,delta:'ok'}});say({method:'turn/completed',params:{threadId,turn:{status:'completed'}}})},400)}});
`);
  const m=codex.models({cli}),primes=()=>fs.readFileSync(told,'utf8').split('\n').filter(l=>/^Reply with/.test(l)).length;
  try{
    const hand=m.role({name:'hand',system:'s',model:'m',lasting:true,prime:true});hand.warm();
    assert.equal(await hand.ask('hello'),'ok');assert.equal(primes(),1,'the one being primed serves the next conversation');
    await tick(100);hand.forget();assert.equal(await hand.ask('again'),'ok');await tick(60);assert.equal(primes(),2,'and is replaced once it is taken');
  }finally{m.close();fs.rmSync(dir,{recursive:true,force:true})}
});
// An app-server that says no to threads without tools: at once ('thread'), or only when the first question is asked ('turn').
function server(no){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-codex-')),cli=path.join(dir,'codex'),told=path.join(dir,'told'),script=path.join(dir,'server.cjs');fs.writeFileSync(told,'');
  fs.writeFileSync(cli,'#!/bin/sh\nexec "'+process.execPath+'" "'+script+'"\n',{mode:0o755});
  fs.writeFileSync(script,`const fs=require('node:fs'),say=m=>process.stdout.write(JSON.stringify(m)+'\\n'),slim=new Set();let n=0;
require('node:readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l),p=m.params,note=t=>fs.appendFileSync(${JSON.stringify(told)},t+'\\n');
  if(m.method==='initialize'||m.method==='config/read')say({id:m.id,result:{}});
  if(m.method==='thread/start'){const lean=p.config?.['features.shell_tool']===false;note((lean?'slim':'usual')+' '+(p.config?.web_search||'-'));
    if(lean&&${JSON.stringify(no)}==='thread')return say({id:m.id,error:{message:'unknown feature'}});const id='t'+ ++n;if(lean)slim.add(id);say({id:m.id,result:{thread:{id,environments:[]}}})}
  if(m.method==='turn/start'){const threadId=p.threadId,bad=slim.has(threadId)&&${JSON.stringify(no)}==='turn';note('ask');say({id:m.id,result:{turn:{id:'x'}}});
    if(!bad)say({method:'item/agentMessage/delta',params:{threadId,delta:'ok'}});say({method:'turn/completed',params:{threadId,turn:bad?{status:'failed',error:{message:'bad options'}}:{status:'completed'}}})}});`);
  return {cli,told:()=>fs.readFileSync(told,'utf8').trim().split('\n'),clear:()=>fs.writeFileSync(told,''),gone:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
test('Codex threads carry no tools where that works, and the usual options for the rest of the process where it does not and the owner allows that',{skip:process.platform==='win32'},async()=>{
  for(const no of ['','thread','turn']){
    const s=server(no),m=codex.models({cli:s.cli,open:true});
    try{
      s.clear();
      const eye=m.role({name:'eye',system:'s',model:'m'}),scout=m.role({name:'scout',system:'s',model:'m',web:true});
      assert.equal(await eye.ask('look'),'ok',no||'works');assert.equal(await eye.ask('look again'),'ok');assert.equal(await scout.ask('find'),'ok');await tick(40);
      const told=s.told(),threads=told.filter(l=>l!=='ask');
      if(!no){assert.ok(threads.every(l=>/^slim/.test(l)));assert.ok(threads.includes('slim live'),'one that searches still can')}
      else{
        const last=threads.findLastIndex(l=>/^slim/.test(l));assert.ok(threads.slice(0,last+1).length<=3,'given up after the first: '+threads.join());
        assert.ok(threads.includes('usual live')&&threads.includes('usual disabled')&&!threads.includes('slim live'));
      }
      assert.equal(told.filter(l=>l==='ask').length,no==='turn'?4:3,'one question more at most');
    }finally{m.close();s.gone()}
  }
});
test('What was found too small, or refused, sends the same words to what has not been asked yet before anything wider; what names the sentence is looked at first; a work is a sheet that nobody cuts',async()=>{
  const p=(id,title,more={})=>({id,url:'https://a.example/'+id,title,author:'A '+id,...more}),asked=[],looked=[],masks=[];
  const run=async(row1,pictures,pick)=>{
    asked.length=looked.length=0;
    const s=studio({async hand(r,send){if(r.viewerSays)send(row(row1))},async mind(){},async eye(r,send){const q=JSON.parse(r[0].text);looked.push(q.titles.map(t=>t.slice(3).split(' - ')[0]));send(JSON.stringify({pick:pick(q.titles),true:'yes'})+'\n')}},
      {file:async x=>'/tmp/'+x.id,size:f=>/small/.test(f)?{w:640,h:480}:{w:1600,h:1100},share:x=>({...x}),mask:id=>{masks.push(id);return null},nearest:async q=>{asked.push('nearest '+q);return [p('n1','Axolotl in a tank',{sure:true})]},...pictures,search:async(q,...rest)=>{asked.push(q);return pictures.search(q,...rest)}});
    const c=s.open({});try{c.connect('en');await tick(10);await c.say('go');await tick(120);return c.snapshot().steps.find(x=>x.era===2)}finally{c.close()}
  };
  let step=await run({see:'axolotl',or:'salamander',say:'It breathes through feathery gills.'},{search:async()=>[p('small1','Axolotl'),p('small2','Axolotl')]},()=>1);
  assert.equal(step.photo.id,'n1');assert.deepEqual(asked,['axolotl','nearest axolotl'],'the same words again, not the wider ones');assert.equal(looked.length,1,'Eye is not asked about nothing');
  step=await run({see:'pangolin',or:'mammal',say:'A pangolin curls into a ball.'},{search:async()=>[p('a','Pangolin liquor',{sure:true}),p('b','Pangolin scales',{sure:true}),p('c','Armour plate',{sure:true,flat:true}),p('d','Pangolin curled up',{sure:true})]},()=>1);
  assert.equal(looked[0][0],'Pangolin curled up');assert.equal(step.photo.id,'d');assert.equal(step.photo.flat,undefined);
  step=await run({work:'The Great Wave off Kanagawa',by:'Hokusai',say:'A wave rears.'},{search:async()=>[],work:async()=>great,own:()=>true},()=>1);
  assert.equal(step.photo.flat,true);assert.equal(step.photo.author,'Hokusai','the maker, not a description');assert.deepEqual(masks,[]);
});
