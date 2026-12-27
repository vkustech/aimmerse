import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {studio,row,tick} from './stand-ins.js';
import {still,journey} from '../../main/js/core/journey.js';
import {pack} from '../../main/js/core/reserve.js';
import * as voices from '../../main/js/core/voices.js';
import {nobody} from './shut.js';
// A machine named in a scene is looked up: the encyclopedia knows none.
nobody();
// Moving pictures in the flow. The writers, the judge, the pictures and the films are stand-ins: nothing reaches the network.
const film={seconds:8,width:1920,height:1080,bytes:2e6,kind:'webm'},px={w:1920,h:1080};
const reel=(id,more={})=>({id,url:'https://a.example/'+id,title:'A film '+id,author:'Ada Pine',license:'CC BY 4.0',href:'https://a.example/page/'+id,flat:true,sure:true,px,film,clip:'https://a.example/'+id+'.webm',...more});
const shot=(id,more={})=>({id,url:'https://a.example/'+id,title:'A photograph '+id+' '+'abcdefghi'[id.at(-1)]?.repeat(3),author:'Bo Elm',sure:true,...more});
const until=async f=>{for(let i=0;i<300&&!f();i++)await tick();assert.ok(f(),'it never came')};
// first: the steps of the opening. eye: what the judge says of the titles it is shown.
async function run(first,{films=async()=>[],film:fetched=async()=>({bytes:5}),search=async()=>[shot('p1'),shot('p2'),shot('p3')],pictures={},eye=()=>({pick:1,true:'unclear'}),screen,open,acts={}}={},then=async()=>{}){
  const asked=[],looked=[];let n=0;
  const s=studio({hand:async(q,send)=>{if(!n++)for(const r of first)send(row(r))},mind:async()=>{},eye:async(q,send)=>{const said=JSON.parse(q[0].text);looked.push(said);send(JSON.stringify(eye(said))+'\n')},...acts},
    {films:async(words,signal,order,wiki)=>{asked.push(['films',words,wiki,order]);return films(words,signal)},film:async id=>{asked.push(['film',id]);return fetched(id)},search:async(words,...a)=>{asked.push(['photographs',words]);return search(words,...a)},
      nearest:async()=>[],file:async p=>'/tmp/'+p.id,size:()=>({w:1920,h:1080}),share:({url,px,sure,clip,...p})=>p,passed(){},...pictures});
  const c=s.open(open);if(screen)c.viewer(screen);c.connect('en');
  try{await until(()=>c.snapshot().steps.length>=first.length&&c.snapshot().steps.every(x=>x.done));await tick(20);await then({c,s,asked,looked});return {steps:c.snapshot().steps,asked,looked,events:s.events}}finally{c.close()}
}
const kinds=asked=>asked.map(a=>a[0]),wave={see:'wave breaking',wiki:'Breaking wave',moving:true};

test('A scene whose motion is the point asks for films first; two are enough, fewer are joined by photographs',async()=>{
  let r=await run([wave],{films:async()=>[reel('f1'),reel('f2')]});
  assert.deepEqual(r.asked[0],['films','wave breaking','Breaking wave',r.steps[0].id]);assert.ok(!kinds(r.asked).includes('photographs'));assert.equal(r.looked[0].titles.length,2);
  assert.deepEqual(r.steps[0].photo.film,film);assert.equal(r.steps[0].photo.author,'Ada Pine');assert.ok(!JSON.stringify(r.events).includes('.webm'),'the page is not told where it lies');
  r=await run([wave],{films:async()=>[reel('f1')]});assert.deepEqual(kinds(r.asked).slice(0,2),['films','photographs']);assert.match(r.looked[0].titles[0],/A film f1 - Ada Pine \[film, 8 s\]/);assert.equal(r.looked[0].moving,true);assert.equal(r.looked[0].titles.length,3);
  for(const films of [async()=>[],async()=>{throw Error('busy')},async()=>[reel('small',{px:{w:500,h:375}})]]){r=await run([wave],{films});assert.equal(r.steps[0].photo.id,'p1');assert.ok(!r.steps[0].photo.film);assert.equal(r.looked[0].moving,undefined)}
  r=await run([{...wave,moving:undefined}],{films:async()=>[reel('f1'),reel('f2')]});assert.deepEqual(kinds(r.asked),['photographs']);
});
test('A question for films waits in the line while its scene is far, and gives way to photographs soon after it comes near',async()=>{
  const left=[],films=(words,signal)=>new Promise((_,no)=>signal.addEventListener('abort',()=>{left.push(words);no(signal.reason)},{once:true}));
  const s=studio({hand:async(q,send)=>{for(const see of ['one','two','three'])send(row({see,moving:true}))},mind:async()=>{},eye:async(q,send)=>send('{"pick":1}\n')},{films,film:async()=>({}),search:async w=>[shot(w)],nearest:async()=>[],file:async p=>'/tmp/'+p.id,size:()=>({w:1920,h:1080}),share:({url,...p})=>p}),c=s.open({filmWait:60});
  try{c.connect('en');await until(()=>c.snapshot().steps.length===3);await until(()=>left.length===2);await tick(120);assert.deepEqual(left,['one','two']);
    const steps=()=>c.snapshot().steps;await until(()=>steps()[1].photo);assert.equal(steps()[2].photo,undefined);c.air(steps()[0].id);await until(()=>steps()[2]?.photo);assert.deepEqual(left,['one','two','three']);assert.equal(steps()[2].photo.id,'three')}finally{c.close()}
});
test('The line is told which scenes near the screen wait for a film, and a question for a scene that has passed is let go',async()=>{
  const told=[],left=[],films=(words,signal)=>new Promise((_,no)=>signal.addEventListener('abort',()=>{left.push(signal.reason.message);no(signal.reason)},{once:true}));
  const s=studio({hand:async(q,send)=>{for(const m of [true,undefined,true])send(row({see:'x',moving:m}))},mind:async()=>{}},{films,film:async()=>({}),search:async()=>[],passed:(...a)=>told.push(a)}),c=s.open();
  try{c.connect('en');await until(()=>c.snapshot().steps.length===3);const [a,b,d]=c.snapshot().steps.map(x=>x.id);assert.deepEqual(told.at(-1)[2],[a]);
    c.air(b);await until(()=>left.length);assert.match(left[0],/has passed/);assert.deepEqual(told.at(-1)[2],[d])}finally{c.close()}
});
test('Films that the judge refuses give way to photographs',async()=>{
  const r=await run([wave],{films:async()=>[reel('f1'),reel('f2')],eye:q=>q.titles.some(t=>/film,/.test(t))?{pick:0}:{pick:1}});
  assert.equal(r.steps[0].photo.id,'p1');assert.equal(kinds(r.asked).filter(k=>k==='films').length,1,'films are asked for once a scene');assert.ok(!kinds(r.asked).includes('film'));
});
test('A film is not ranked behind every photograph for being marked flat, but one that does not name the subject is',async()=>{
  const say='The crest curls over the shallow reef.',search=async()=>[shot('p1',{title:'Crest curls over a shallow reef'}),shot('p2',{author:'Cy Oak'}),shot('p3',{author:'Di Fir'})];
  let r=await run([{...wave,say}],{films:async()=>[reel('f1')],search});assert.match(r.looked[0].titles[0],/A film f1/);
  r=await run([{...wave,say}],{films:async()=>[reel('f1',{sure:false})],search});assert.ok(!r.looked[0].titles.some(t=>/film,/.test(t)));
});
test('The film is fetched ahead for the scene on the screen and the next two; one that cannot be had leaves its still',async()=>{
  let n=0;const four=Array.from({length:4},()=>wave),films=async()=>{n++;return [reel('f'+n),reel('g'+n)]};
  await run(four,{films},async({c,asked})=>{
    const got=()=>asked.filter(a=>a[0]==='film').map(a=>a[1]),ids=c.snapshot().steps.map(s=>s.photo.id);assert.deepEqual(got().sort(),ids.slice(0,2).sort(),'those further on wait: a file takes a place in the minute');
    c.air(c.snapshot().steps[0].id);await tick(20);assert.deepEqual(got().sort(),ids.slice(0,3).sort());c.air(c.snapshot().steps[1].id);await tick(20);assert.deepEqual(got().sort(),[...ids].sort(),'each once');
  });
  const r=await run([wave],{films:async()=>[reel('f1'),reel('f2')],film:async()=>{throw Object.assign(Error('asked for a pause'),{status:503})}});
  const {photo}=r.steps[0];assert.equal(photo.id,'f1');assert.ok(!('film' in photo));assert.equal(photo.license,'CC BY 4.0');
  const last=r.events.filter(([e,d])=>e==='patch'&&d.patch.photo).at(-1)[1].patch.photo;assert.ok(!('film' in last),'the page is told');
});
test('A scene with a film takes no tour, no marks and no close view; its still does not stand moving behind the next one',async()=>{
  const eye=()=>({pick:1,part:[100,100,400,400],marks:[{at:[200,200],text:'crest'}],tour:[{part:[500,500,300,300],say:'The foam runs up the sand.'}]});
  const r=await run([wave],{films:async()=>[reel('f1'),reel('f2')],eye,acts:{closer:async(q,send)=>send('{"name":"foam","box":[300,300,200,200],"say":"Foam."}'),look:async(q,send)=>send('{"name":"foam"}')}},async({c,s})=>{
    const step=c.snapshot().steps[0];assert.ok(!step.photo.tour);assert.deepEqual(step.photo.marks,[]);assert.equal(step.photo.part,false);
    c.air(step.id);assert.equal(await c.look(step.id,[.5,.5],undefined,true,[.3,.3,.2,.2]),'foam','answered in words');assert.equal(s.of('closer').length,0);assert.ok(!c.snapshot().steps.some(x=>x.photo?.crop));
  });
  assert.ok(r);
  const next=await run([wave,{see:'nothing',list:{title:'One',rows:[['a','b'],['c','d']]}},{see:'nothing',list:{title:'Two',rows:[['e','f'],['g','h']]}}],{films:async()=>[reel('f1'),reel('f2')],eye:q=>({pick:q.subject==='nothing'?0:1})});
  assert.equal(next.steps[2].photo?.id,'f1','lent, as any picture');for(const s of next.steps.slice(1))assert.ok(!s.photo?.film);
});
test('Two scenes in a row never show the same film',async()=>{
  const r=await run([wave,{...wave}],{films:async()=>[reel('f1'),reel('f2')]});
  assert.notEqual(r.steps[0].photo?.id,r.steps[1].photo?.id);
  const only=await run([wave,{...wave}],{films:async()=>[reel('f1')],search:async()=>[]});
  assert.equal(only.steps.filter(s=>s.photo?.id==='f1').length,1);
});
test('moving stays only beside a plain photograph, and not for who asked for less motion',async()=>{
  const films=async()=>[reel('f1'),reel('f2')],fig={kind:'bars',title:'T',unit:'m',items:[['a',1],['b',2]]};
  for(const more of [{work:'The Great Wave',by:'Hokusai'},{fig},{close:true},{map:{at:[10,10],span:300}},{mechanism:'a pump: how it moves'},{solid:'a hull: its planks'},{list:{title:'L',rows:[['a','b'],['c','d']]}},{form:'a swell'},{model:'two water molecules'},{versus:{see:'calm sea',labels:['then','now']}},{moving:'yes'}]){
    const asked=[],s=studio({hand:async(q,send)=>send(row({...wave,...more})),mind:async()=>{}},{films:async(...a)=>{asked.push(a);return films()},film:async()=>({}),work:async()=>null}),c=s.open();
    try{c.connect('en');await until(()=>s.events.some(([e])=>e==='step'));await tick(20);const [,step]=s.events.find(([e])=>e==='step');assert.equal(step.see?.length>0,true);assert.ok(!step.moving,JSON.stringify(more));assert.equal(asked.length,0,JSON.stringify(more))}finally{c.close()}
  }
  const r=await run([wave],{films,screen:{shape:'desktop',input:'pointer',words:14,names:9,calm:true}});assert.ok(!r.steps[0].moving);assert.deepEqual(kinds(r.asked),['photographs']);
});
test('The next start gets a film\'s scene as its still',async()=>{
  let once=0;const mind=async(q,send)=>{if(!once++)send(row({...wave,see:'heron taking off'}))};
  await run([wave],{films:async w=>[reel(w[0]+'1'),reel(w[0]+'2')],acts:{mind}},async({c})=>{
    c.air(c.snapshot().steps[0].id);await until(()=>c.snapshot().steps[1]?.photo);const {ahead,brief}=c.reserve();assert.equal(ahead.length,1);assert.ok(!('film' in ahead[0].photo));assert.ok(c.snapshot().steps[1].photo.film,'here it goes on moving');
    const kept=pack({ahead},{version:'1',brief,address:id=>({id,url:'https://a.example/'+id})}).ahead;assert.equal(kept.length,1);assert.equal(kept[0].photo.id,'h1');assert.ok(!('film' in kept[0].photo));
  });
});
test('A saved journey shows a film as its still and names no film',async()=>{
  const step={id:1,focus:'Wave',say:'It breaks.',photo:{id:'f1',title:'A film',author:'Ada Pine',license:'CC BY 4.0',href:'https://a.example/page',flat:true,film}};
  assert.ok(!('film' in still(step).photo));assert.equal(still(step).photo.author,'Ada Pine');
  const asked=[],made=await journey({steps:[step],look:{},pictures:{get:async id=>{asked.push(id);return {type:'image/jpeg',data:Buffer.from('still')}},mask:async()=>null},read:name=>name==='index.html'?'<title>x</title><script src="main.js"></script>':''});
  assert.deepEqual([made.scenes,made.pictures,asked],[1,1,['f1']]);assert.ok(!/\/film|"film"|video|webm/.test(made.html));
});
test('Whoever writes scenes is told of films, and the judge of what a film is',()=>{
  for(const who of ['mind','hand'])assert.match(voices[who],/\nmoving true only when the motion itself is the point.*at most one scene in five or six/);
  assert.match(voices.eye,/If a title says "film"/);
});
