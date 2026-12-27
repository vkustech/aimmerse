import {studio,row,tick} from './stand-ins.js';
import {page} from './conductor.js';
import {test,describe} from 'node:test';
import assert from 'node:assert/strict';

// A press that does nothing is told by the page, and Hand sets it right (channel.js, repair). That is no new question: what
// was prepared stays and goes on, and the repair comes before it.
const fill=async(r,send)=>{for(let i=0;i<(r.writeNext||0);i++)send(row())},dead={kind:'dead press',what:'Photograph',where:'step "rye"'};
const ids=c=>c.snapshot().steps.map(s=>s.id),ahead=c=>ids(c).filter(id=>id>c.snapshot().air),until=async(is,most=3000)=>{for(let t=0;t<most&&!is();t+=5)await tick(5);assert.ok(is(),'it never came')};
// The first scene is on the screen and five wait. mend: what Hand does when it hears of the trouble.
async function full(mend,more={}){
  const s=studio({async hand(r,send,signal){if(r.viewerTrouble)return mend(send,signal,r);send(row(r.viewerSays?{say:'Cats purr at twenty-five hertz.'}:{}))},mind:fill,...more}),c=s.open({reserve:5,batch:5});
  c.connect('en');await until(()=>ids(c).length>5);const [on]=ids(c);c.air(on);await tick(20);const waiting=ahead(c);assert.ok(waiting.length>=5);s.events.length=0;
  return {s,c,on,waiting,press:o=>c.trouble({...dead,id:on,...o}),told:()=>s.of('hand').filter(a=>a.said.viewerTrouble)};
}
const events=(s,name)=>s.events.filter(([e])=>e===name).map(([,d])=>d);
describe('The repair of something that did not work',{concurrency:true},()=>{
test('Scenes that wait stay while a repair is written, and the stream goes on beside it',async()=>{
  for(const kind of ['dead press','repeated presses']){
    let free;const {s,c,waiting,press,told}=await full(()=>new Promise(r=>{free=r}));press({kind});await until(()=>free);
    assert.deepEqual(ahead(c),waiting);assert.equal(events(s,'turn').length+events(s,'drop').length,0,'the page is told to let them go');
    const asked=s.of('mind').length;for(const id of waiting.slice(0,3))c.air(id);await until(()=>s.of('mind').length>asked&&ahead(c).length>=5);
    assert.equal(told().length,1);assert.ok(!told()[0].cut);free();await tick(20);c.close();
  }
});
test('A repair is shown first, and the scenes that waited follow it in their order',async()=>{
  const {s,c,on,waiting,press,told}=await full(async send=>{await tick(40);send(row({say:'Here is the photograph.'}));send(row({say:'And here is its other side.'}))});
  press();await until(()=>ids(c).length>7);const [one,two]=ahead(c),steps=c.snapshot().steps;
  assert.deepEqual(steps.slice(1,3).map(s=>s.say),['Here is the photograph.','And here is its other side.']);assert.deepEqual(ahead(c),[one,two,...waiting]);assert.ok(on<one&&one<two&&two<waiting[0],'the page goes by the order of numbers');
  // Only the first of them does not wait for its picture, as the first scene of an answer does not, and names the scene it sets right.
  assert.deepEqual(events(s,'step').filter(d=>d.id<waiting[0]).map(d=>[!!d.first,d.mends]),[[true,on],[false,undefined]]);
  assert.deepEqual(told()[0].said.waitingNext.map(w=>w.id),waiting);
  c.air(one);assert.deepEqual(ahead(c),[two,...waiting]);c.air(two);c.air(waiting[0]);assert.equal(c.snapshot().air,waiting[0]);assert.deepEqual(ahead(c).slice(0,4),waiting.slice(1));
  assert.deepEqual(c.journey().map(s=>s.id),[on,one,two,waiting[0]]);c.close();
});
test('Whether a repair makes a scene that waits pointless is for its writer to say, and holds only with a repair',async()=>{
  for(const comes of [true,false]){
    const {c,waiting,press}=await full(async(send,_,r)=>{send(JSON.stringify({drop:[r.waitingNext[1].id,999]})+'\n');if(comes)send(row({say:'Here is the photograph.'}))});
    press();await tick(80);assert.deepEqual(ahead(c).filter(id=>waiting.includes(id)),comes?waiting.filter((_,i)=>i!==1):waiting);c.close();
  }
});
test('A repair that brings nothing or fails costs nothing: the stream goes on, and Mind hears what was wrong',async()=>{
  for(const mend of [async()=>{},async()=>{throw Error('down')},async send=>send('no row at all\n')]){
    const {s,c,waiting,press}=await full(mend);press();await tick(60);
    assert.deepEqual(ahead(c),waiting);assert.equal(events(s,'turn').length+events(s,'drop').length,0);
    const from=s.of('mind').length;for(const id of waiting.slice(0,3))c.air(id);await until(()=>ahead(c).length>=5);
    assert.ok(s.of('mind').slice(from).some(a=>a.said.viewerTrouble?.[0].what==='Photograph'));c.close();
  }
});
test('A line typed meanwhile still sets aside what waits, and the repair with it',async()=>{
  const {s,c,waiting,press,told}=await full(async send=>{await tick(120);send(row({say:'Here is the photograph.'}))});
  press();await tick(30);await c.say('tell me about cats');await tick(150);const said=c.snapshot().steps.map(s=>s.say);
  assert.ok(told()[0].cut);assert.equal(events(s,'turn').length,1);assert.ok(!ids(c).some(id=>waiting.includes(id)));assert.ok(said.includes('Cats purr at twenty-five hertz.')&&!said.includes('Here is the photograph.'));c.close();
});
test('A line typed while a repair is on the screen lets go of the scenes behind it too',async()=>{
  const {s,c,waiting,press}=await full(async send=>send(row({say:'Here is the photograph.'})));press();await until(()=>ahead(c)[0]<waiting[0]);
  const [one]=ahead(c);c.air(one);await c.say('tell me about cats');await tick(40);
  assert.equal(events(s,'turn')[0].after,one);assert.ok(!ids(c).some(id=>waiting.includes(id)));assert.ok(ahead(c).every(id=>id>waiting.at(-1)));c.close();
});
test('A press that does nothing while Hand is still at an answer waits for its end and does not cut it',async()=>{
  const s=studio({async hand(r,send){if(r.viewerTrouble)return send(row({say:'Here is the photograph.'}));if(!r.viewerSays)return send(row());send(row({say:'Cats purr at twenty-five hertz.'}));await tick(80);send(row({say:'Cats sleep sixteen hours daily.'}))},mind:fill}),c=s.open({});
  c.connect('en');await until(()=>ids(c).length>3);c.air(ids(c)[0]);c.say('tell me about cats');await until(()=>c.snapshot().steps.some(s=>/purr/.test(s.say)));const {id}=c.snapshot().steps.find(s=>/purr/.test(s.say));c.air(id);
  c.trouble({...dead,id});await tick(20);assert.ok(!s.of('hand').some(a=>a.said.viewerTrouble),'one writer is asked two things at once');await until(()=>c.snapshot().steps.some(s=>/photograph/.test(s.say)));
  assert.ok(!s.of('hand').some(a=>a.cut));assert.deepEqual(c.snapshot().steps.filter(s=>s.id>id).slice(0,2).map(s=>s.say),['Here is the photograph.','Cats sleep sixteen hours daily.']);c.close();
});
// The page's own code and the channel joined, without a browser: from the press to the order in which scenes come on air.
test('From a press that does nothing to the screen: the stream never stands still, whether a repair comes or not',async()=>{
  for(const comes of [true,false]){
    // Drawings of three parts, as they are ready at once: nobody has to look for a picture.
    const ready=o=>row({see:undefined,graph:{nodes:['Sun','Rain','Wind'],links:[]},...o});let free;
    const p=await page(),s=studio({async hand(r,send){if(!r.viewerTrouble)return send(ready());await new Promise(r=>{free=r});if(comes)send(ready({say:'Here is the photograph.'}))},async mind(r,send){for(let i=0;i<(r.writeNext||0);i++)send(ready())}}),c=s.open({reserve:5,batch:5,publish:(e,d)=>{if(p.source.on[e])p.emit(e,d)}});
    const real=p.g.fetch;p.g.fetch=(u,o)=>{if(o?.method==='POST'){const b=JSON.parse(o.body);if(u==='air')c.air(b.id);if(u==='trouble')c.trouble(b)}return real(u,o)};
    const run=async is=>{for(let i=0;i<900&&!is();i++){await p.run(100);await tick(1)}assert.ok(is(),'on air: '+p.onAir())},gaps=()=>Array.from(p.log.gaps);
    p.emit('hello',{...structuredClone(c.snapshot()),build:'b',cut:'none',depth:'none'});c.connect('en');await run(()=>p.onAir().length===2&&p.state.kept>2);
    const b={textContent:'Photograph',closest:q=>q.startsWith('button')?b:null};for(const f of p.heard.click)f({target:b,clientX:1,clientY:1});
    // The scene is held for as long as the press has: a stream that moves on in that time has answered it.
    p.stage.gripped=true;await run(()=>free);p.stage.gripped=false;const on=p.onAir().at(-1),before=p.onAir().length;
    await run(()=>p.onAir().length>before+1);assert.deepEqual(p.onAir().slice(before),[on+1,on+2],'the stream goes on while the repair is written');
    free();await tick(20);const then=p.onAir().at(-1),count=p.onAir().length;await run(()=>p.onAir().length>=count+3);
    assert.deepEqual(p.onAir().slice(count,count+3),comes?[then+.5,then+1,then+2]:[then+1,then+2,then+3]);assert.equal(p.log.steps.some(s=>s.say==='Here is the photograph.'),comes);
    assert.ok(Math.max(...gaps().slice(2))<30000,'longest wait for a scene: '+gaps());c.close();
  }
});
});
