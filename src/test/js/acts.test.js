import {studio,row,tick} from './stand-ins.js';
import {test,describe} from 'node:test';
import assert from 'node:assert/strict';

// What the viewer does may overlap with what is still being done for them. The newest line is answered, once and whole,
// and none is lost. The tests wait for real seconds, so they run side by side.
const fill=async(r,send)=>{for(let i=0;i<(r.writeNext||0);i++)send(row())};
const says=c=>c.snapshot().steps.map(s=>s.say),mcp='https://mcp.slow.example/mcp';
const cats=(ms=80)=>async(r,send)=>{if(/cats/.test(r.viewerSays||'')){await tick(ms);send(row({say:'Cats purr at twenty-five hertz.'}));return true}};
describe('Acts of the viewer that overlap',{concurrency:true},()=>{
test('A press whose point is still being named gives way to the line typed after it',async()=>{
  const answer=cats(),s=studio({async hand(r,send){if(await answer(r,send))return;send(row(r.viewerPointsAt?{say:'That is a rye ear.'}:{}))},
    async glance(){},async look(q,send){await tick(60);send('{"name":"ear of rye"}')},async mind(){}},{file:async()=>'/x.jpg'});
  const c=s.open({});c.connect('en');await tick(20);const id=c.snapshot().steps[0].id;c.air(id);c.snapshot().steps[0].photo={id:'p1'};
  c.look(id,[.5,.5]);await tick(20);c.say('tell me about cats');await tick(300);const said=says(c);c.close();
  assert.ok(!s.of('hand').find(a=>a.said.viewerSays).cut);assert.ok(said.some(t=>/Cats/.test(t)));assert.ok(!s.of('hand').some(a=>a.said.viewerPointsAt));
});
test('A press that turns out to name nothing does not cost the line before it',async()=>{
  const s=studio({async hand(r,send){send(row(r.viewerSays?{say:'The shop did not open.'}:{}))},async look(){},async mind(){}},{file:async()=>'/x.jpg'});
  const c=s.open({openSource:()=>({open:async()=>{await tick(80);throw Error('no')}})});c.connect('en');await tick(20);c.air(1);c.snapshot().steps[0].photo={id:'p1'};
  c.say(mcp+' what is there');c.look(1,[.5,.5]);await tick(200);const said=says(c);c.close();assert.ok(said.includes('The shop did not open.'),JSON.stringify(said));
});
test('A slow address gives way to the line typed after it, whether it opens or not',async()=>{
  for(const opens of [false,true]){
    const s=studio({async hand(r,send){if(/cats/.test(r.viewerSays||'')){send(row({say:'Cats purr at twenty-five hertz.'}));await tick(150);send(row({say:'Cats sleep sixteen hours daily.'}))}else if(r.viewerSays)send(row({say:'This shop sells kettles.'}));else send(row())},async mind(){}});
    const c=s.open({openSource:({url})=>({url,pictured:()=>false,open:async()=>{await tick(60);if(!opens)throw Error('no');return {host:'mcp.slow.example',tools:[{name:'find',input:{properties:{}}}]}}})});
    c.connect('en');await tick(20);c.air(1);c.say(mcp+' what is there');await tick(30);c.say('tell me about cats');await tick(400);const said=says(c);c.close();
    assert.ok(!s.of('hand').find(a=>/cats/.test(a.said.viewerSays||'')).cut);
    assert.deepEqual(said.filter(t=>/Cats|kettles|onnected/.test(t)),['Cats purr at twenty-five hertz.','Cats sleep sixteen hours daily.'],'nothing of the older line stands in the answer');
  }
});
test('While a zoomed detail is being described the stream writer does not write into its answer',async()=>{
  const s=studio({async hand(r,send){send(row())},mind:fill,async closer(q,send){await tick(60);send('{"name":"Ear","say":"An ear of rye."}')}},{file:async()=>'/x.jpg'});
  const c=s.open({});c.connect('en');await tick(20);c.air(1);c.snapshot().steps[0].photo={id:'p1'};
  await c.look(1,[.5,.5],undefined,true,[.3,.3,.4,.4]);const from=s.of('mind').length;c.air(c.snapshot().steps.at(-1).id);await tick(30);
  assert.equal(s.of('mind').length,from);await tick(120);assert.ok(s.of('mind').at(-1).said.viewerZoomsInto,'it goes on from the detail');c.close();
});
test('A question asked just before the tab is hidden is answered when it comes back, and nobody is told the viewer is silent',async()=>{
  const answer=cats(),s=studio({async hand(r,send){if(!await answer(r,send))send(row())},mind:fill});
  const c=s.open({});c.connect('en');await tick(30);c.air(1);const from=s.of('mind').length;
  c.say('tell me about cats');await tick(20);c.disconnect();await tick(20);c.connect('en');c.air(1);await tick(300);const said=says(c);c.close();
  assert.ok(said.some(t=>/Cats/.test(t)),JSON.stringify(said));const [first]=s.of('mind').slice(from);assert.equal(first.said.viewerSays,'tell me about cats');
  const hand=s.of('hand').filter(a=>a.said.viewerSays);assert.deepEqual(hand.map(h=>!!h.cut),[true,false]);assert.equal(hand[1].said.conversation,undefined,'asked again, it is still one line');
  assert.deepEqual(first.said.conversation.viewerSaid,['tell me about cats']);
});
test('An answered question is not asked again when the tab comes back',async()=>{
  const answer=cats(5),s=studio({async hand(r,send){if(!await answer(r,send))send(row())},mind:fill});
  const c=s.open({});c.connect('en');await tick(20);c.air(1);c.say('tell me about cats');await tick(60);c.disconnect();c.connect('en');await tick(60);c.close();
  assert.equal(s.of('hand').filter(a=>a.said.viewerSays).length,1);
});
test('A line whose address is still being read when the tab is hidden is answered once they are back',async()=>{
  for(const back of [20,90]){
    const s=studio({async hand(r,send){send(row(r.viewerSays?{say:'The shop did not open.'}:{}))},mind:fill});
    const c=s.open({openSource:()=>({open:async()=>{await tick(60);throw Error('no')}})});c.connect('en');await tick(20);c.air(1);
    c.say(mcp+' what is there');await tick(10);c.disconnect();await tick(back);assert.ok(!s.of('hand').some(a=>a.said.viewerSays),'nothing is asked while nobody is there');
    c.connect('en');await tick(150);const said=says(c);c.close();assert.ok(said.includes('The shop did not open.'),back+' ms: '+JSON.stringify(said));
  }
});
test('A wish about the screen right after a question does not lose the question',async()=>{
  const answer=cats(100),s=studio({async hand(r,send){if(await answer(r,send))return;if(/darker|larger/.test(r.viewerSays||''))send('{"look":{"theme":"light"}}\n');else send(row())},mind:fill});
  const c=s.open({});c.connect('en');await tick(30);const old=says(c);c.air(1);
  c.say('tell me about cats');await tick(20);c.say('darker please');await tick(1);c.say('larger too');await tick(300);const said=says(c);c.close();
  assert.ok(said.some(t=>/Cats/.test(t)),JSON.stringify(said));assert.ok(!said.some(t=>old.slice(1).includes(t)),'the scenes from before the question are let go');
});
test('What was prepared comes back after a wish, behind the word that it does',async()=>{
  const s=studio({async hand(r,send){send(r.viewerSays?'{"look":{"theme":"light"}}\n':row()+row())},async mind(){}});
  const c=s.open({});c.connect('en');await tick(20);c.air(1);const from=s.events.length;c.say('light, please');await tick(30);c.close();
  assert.deepEqual(s.events.slice(from).map(([e])=>e).filter(e=>['turn','again','step'].includes(e)),['turn','again','step']);
});
test('What was double-clicked and what was said go along again when a request fails',async()=>{
  let fail=0;const s=studio({async hand(r,send){if(!r.viewerSays)send(row())},async mind(r,send){if((r.viewerMarked||r.viewerSays)&&!fail++)throw Error('503');await fill(r,send)}});
  const c=s.open({});c.connect('en');await tick(30);c.air(1);c.act({kind:'marked',id:1,what:'escapement'});c.say('tell me about cats');await tick(3300);c.close();
  const told=s.of('mind').filter(a=>a.done&&a.said.viewerMarked);assert.equal(told.length,1);assert.equal(told[0].said.viewerMarked[0].what,'escapement');assert.equal(told[0].said.viewerSays,'tell me about cats');
});
test('What is gathered while a writer is at work changes what comes next',async()=>{
  const s=studio({async hand(r,send){send(row())},async mind(r,send,signal){await fill(r,send);await new Promise(d=>{const t=setTimeout(d,5400);signal.addEventListener('abort',()=>{clearTimeout(t);d()})})}});
  const c=s.open({});c.connect('en');await tick(30);c.act({kind:'took',id:1,thing:'7',basket:[{id:'7',name:'Rye bread',count:1}]});await tick(6300);c.close();
  assert.ok(s.of('mind').some(a=>/gather/.test(a.said.viewer||'')));
});
test('The line may arrive before the word that its scene is on the screen',async()=>{
  for(const told of [true,false]){
    const s=studio({async hand(r,send){if(r.viewerSays){await tick(30);send(row())}else send(row()+row())},async mind(){}});
    const c=s.open({});c.connect('en');await tick(20);const [one,two]=c.snapshot().steps.map(x=>x.id);c.air(one);
    c.say('what is this',told?two:undefined);c.air(two);await tick(60);const ids=c.snapshot().steps.map(x=>x.id);c.close();
    assert.ok(ids.includes(two),'the scene they look at stays');if(told)assert.ok(s.of('hand').at(-1).said.onScreenWhenTheySpoke.say);
  }
});
});
describe('Scenes that are not to be shown',{concurrency:true},()=>{
test('A scene with nothing to show is taken back and told, and does not count as one ahead; the next ones are asked for ever more slowly',async()=>{
  const none=()=>row({see:undefined}),s=studio({async hand(r,send){send(none())},async mind(r,send){for(let i=0;i<r.writeNext;i++)send(none())},async shape(){throw Error('down')}});
  const c=s.open({});c.connect('en');await tick(400);const left=c.snapshot().steps,calls=s.of('mind').length;c.close();
  assert.ok(calls>1,'the writer is asked for others');assert.ok(calls<5,'but not without end: '+calls);assert.deepEqual(left.map(x=>x.from),['hand'],'only the opening sentence stays');
  assert.ok(s.of('mind').some(a=>a.said.viewerTrouble?.some(t=>t.kind==='a step was left out')));
});
test('A scene the page gives up on is no longer counted, and one that has been seen stays',async()=>{
  const s=studio({async hand(r,send){send(row())},mind:fill}),c=s.open({});c.connect('en');await tick(40);
  const ids=c.snapshot().steps.map(x=>x.id),calls=s.of('mind').length;c.air(ids[0]);await tick(20);
  c.trouble({kind:'left out',id:ids[0],detail:'x'});for(const id of ids.slice(1))c.trouble({kind:'left out',id,what:'w'+id,detail:'nothing to show with it'});await tick(40);
  const now=c.snapshot().steps.map(x=>x.id);c.close();assert.ok(now.includes(ids[0]));assert.ok(!ids.slice(1).some(id=>now.includes(id)));assert.ok(s.of('mind').length>calls);
});
test('A scene that was passed over is let go when the viewer speaks',async()=>{
  let cut=0;const s=studio({async hand(r,send){send(row())},mind:fill},{search:(q,signal)=>new Promise((ok,no)=>signal?.addEventListener('abort',()=>{cut++;no(Error('left'))}))});
  const c=s.open({});c.connect('en');await tick(30);const old=c.snapshot().steps,ids=old.map(x=>x.id);c.air(ids[0]);c.air(ids[2]);
  c.say('something else');await tick(40);const now=c.snapshot().steps.map(x=>x.id);c.close();
  assert.ok(!now.includes(ids[1])&&now.includes(ids[0])&&now.includes(ids[2]));assert.ok(cut);assert.ok(s.events.some(([e,d])=>e==='drop'&&d.id===ids[1]),'the page hears of it');
  assert.ok(!s.of('mind').at(-1).said.toldSoFar.some(x=>x.say===old[1].say),'and it does not count as told');
});
test('A work of art goes on air with its picture or not at all, also when Eye answers nothing',async()=>{
  const s=studio({async hand(r,send){if(r.viewerSays)send(row({work:'The Great Wave',by:'Hokusai',see:undefined}))},async mind(){},async eye(){}},
    {work:async()=>({title:'The Great Wave',what:'a print',href:'https://a.example/',image:{url:'https://a.example/w.jpg',ratio:1.4}}),file:async()=>'/x.jpg',size:()=>({w:2000,h:1400}),share:p=>p});
  const c=s.open({});c.connect('en',{quiet:true});c.say('the wave');await tick(80);const w=c.snapshot().steps.find(x=>x.work);c.close();assert.ok(!w||w.photo);
});
test('A scene of the stream writer gives way only to one that is really there, and only after it has asked for the same article',async()=>{
  const order=[],s=studio({async hand(r,send){if(!r.viewerSays)return;send(row({say:'Amber basalt cedar delta ember fjord.'}));await tick(80);
    send(row({focus:'Stone',say:'Amber basalt cedar delta ember garnet.'}));send(row({focus:'Red Fuji',wiki:'Rye',say:'The same mountain glows bright red here.'}));await tick(40)},
    async mind(r,send){if(!r.viewerSays)return;send(row({focus:'Stone',say:'Basalt cedar delta ember garnet harbour.'}));send(row({focus:'Red Fuji',wiki:'Rye',say:'Here the same mountain glows deep bright red.'}));await tick(150)}},
    {article:(w,signal,id)=>new Promise((ok,no)=>{order.push('asked '+id);signal.addEventListener('abort',()=>{order.push('left '+id);no(Error('left'))},{once:true})})});
  const c=s.open({patience:30});c.connect('en',{quiet:true});c.say('stones');await tick(130);const said=says(c);c.close();
  assert.ok(said.includes('Basalt cedar delta ember garnet harbour.'),'its twin was refused as a repeat, so it stays: '+JSON.stringify(said));
  assert.ok(said.includes('The same mountain glows bright red here.')&&!said.includes('Here the same mountain glows deep bright red.'));
  assert.deepEqual(order.slice(0,3).map(o=>o.split(' ')[0]),['asked','asked','left']);
});
test('A web search that two scenes share goes on until both have left',async()=>{
  const s=studio({async hand(r,send){send(row()+row({from:'web',see:'a heron'})+row({from:'web',see:'a heron'}))},async mind(){},scout:(q,send,signal)=>new Promise((ok,no)=>signal.addEventListener('abort',()=>no(signal.reason),{once:true}))});
  const c=s.open({});c.connect('en');await tick(30);const [,two,three]=c.snapshot().steps.map(x=>x.id),[search,...more]=s.of('scout');
  assert.ok(search);assert.equal(more.length,0);c.trouble({kind:'left out',id:two});await tick(10);assert.ok(!search.cut,'the other one still waits for it');
  c.trouble({kind:'left out',id:three});await tick(10);const cut=search.cut;c.close();assert.ok(cut,'nobody does any more');
});
test('A sentence said again is known in scripts without spaces, and another one is let through',async()=>{
  const pairs=[['黑麦在寒冷的北方冬天里慢慢地生长。','黑麦在寒冷的北方冬天里缓慢地生长着。','铁匠用沉重的锤子敲打烧红的铁块。'],['ライ麦は寒い北国の冬にゆっくりと育つ。','ライ麦は寒い北国の冬にゆっくり育つ。','鍛冶屋は重い槌で赤い鉄を打つ。'],['ข้าวไรย์เติบโตช้าๆในฤดูหนาวที่หนาวเย็น','ข้าวไรย์เติบโตช้าในฤดูหนาวที่หนาวเย็น','ช่างตีเหล็กทุบแท่งโลหะร้อนแดงด้วยค้อน']];
  const s=studio({async hand(r,send){for(const p of pairs)for(const say of p)send(row({say}))},async mind(){}}),c=s.open({});c.connect('en');await tick(20);const said=says(c);c.close();
  assert.deepEqual(said,pairs.flatMap(([a,,b])=>[a,b]));
});
test('A sentence that is cut to length never ends in half an emoji',async()=>{
  const s=studio({async hand(r,send){send(row({say:'a'.repeat(179)+'🌾🌾'}))},async mind(){}}),c=s.open({});c.connect('en');await tick(20);const [say]=says(c);c.close();
  assert.ok(say.isWellFormed());assert.equal(say,'a'.repeat(179));
});
});
