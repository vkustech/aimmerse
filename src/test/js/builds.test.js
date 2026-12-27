// Machines on their way: which are kept, when they come on air, what happens to one that cannot be built.
import {studio,row,tick} from './stand-ins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {configure} from '../../main/js/core/entrypoints.js';
const silent=async()=>{},until=async(f,ms=3000)=>{for(let t=0;t<ms&&!f();t+=10)await tick(10);return f()},at=(c,focus)=>c.snapshot().steps.find(x=>x.focus===focus);
const spec='{"mechanism":"Quern","loop":8}\n{"id":"disc","make":"lathe","profile":[[0,0],[10,0],[10,4],[0,4]],"spin":0.2,"label":"Disc"}\n{"id":"base","make":"lathe","profile":[[0,-9],[10,-9],[10,-5],[0,-5]],"label":"Base"}\n{"beat":[0,"The disc turns.","disc"]}\n{"beat":[4,"The base stands still.","base"]}\n';
const open=(acts,o)=>{const s=studio({mind:silent,...acts}),c=s.open({reach:configure({wikipedia:false}),...o});c.connect('en',{quiet:true});return {s,c}};
const hanging=cut=>(q,send,signal)=>new Promise((_,no)=>signal.addEventListener('abort',()=>{cut?.();no(signal.reason)},{once:true}));
// The names differ from test to test, as an approved machine is kept in the data folder and is then there at once.
test('A question that goes on about a machine being built keeps it, though its writer does not ask again; another subject lets go of it',async()=>{
  for(const [line,answer,gone] of [['why is it so heavy?',{focus:'Mill'},false],['why so heavy?',{focus:'Granite',subject:'barley quern'},false],['how is bread baked?',{focus:'Quern stone',subject:'bread'},true],['how is bread baked?',{focus:'Loaf'},true],['tell nothing',null,true]]){
    let cut=false,seen;const {s,c}=open({async hand(q,send){if(q.viewerSays===line){seen=q.machinesBuilding;if(answer)send(JSON.stringify({wants:'x',subject:answer.subject})+'\n'+row({focus:answer.focus}))}else if(q.viewerSays)send('{"wants":"x","subject":"quern"}\n'+row({focus:'Mill',mechanism:'barley quern: turning'}))},build:hanging(()=>{cut=true})});
    await c.say('how does a barley quern work');assert.ok(await until(()=>s.of('build').length));await c.say(line);await tick(40);const was=cut;c.close();
    assert.deepEqual(seen,['barley quern']);assert.equal(was,gone,line+' '+JSON.stringify(answer));
  }
});
test('A build that breaks off is tried once more, told to the writers, and not begun again by a scene that names it',async()=>{
  let n=0;const told=[],{s,c}=open({mind:async q=>{told.push(...(q.viewerTrouble||[]))},async hand(q,send){if(q.viewerSays)send(row({focus:'Mill '+ ++n,mechanism:'spelt quern: turning'}))},build:async()=>{throw Error('the model is out of quota')}});
  for(let i=0;i<4;i++){await c.say('a mill '+i);await tick(80)}c.trouble({kind:'x',what:'y'});await c.say('go on');await tick(60);const there=!!at(c,'Mill 5');c.close();
  assert.equal(s.of('build').length,2);assert.equal(told.filter(t=>t.kind==='a machine could not be built'&&t.what==='spelt quern').length,1);assert.ok(there,'the scene goes on without it');
});
test('A machine whose minutes have run out is not tried again',async()=>{
  const {s,c}=open({async hand(q,send){if(q.viewerSays)send(row({focus:'Mill',mechanism:'emmer quern: turning'}))},build:async()=>{throw new DOMException('too long','TimeoutError')}});
  await c.say('a mill');await tick(80);await c.say('the mill');await tick(80);c.close();assert.equal(s.of('build').length,1);
});
test('A finished machine waits for the answer to a press, and then comes',async()=>{
  let give,free;const built=new Promise(r=>give=r),{s,c}=open({async hand(q,send){if(q.viewerSays)send(row({focus:'Mill',mechanism:'millet quern: turning',offers:[['Bread','show the bread']]}));if(q.viewerPressed){await new Promise(r=>free=r);send(row({focus:'Bread'}))}},async build(q,send){await built;send(spec)}});
  await c.say('a mill');assert.ok(await until(()=>s.of('build').length));const id=at(c,'Mill').id;c.air(id);c.act({kind:'offer',id,index:0});assert.ok(await until(()=>free));give();await tick(150);assert.ok(!c.snapshot().steps.some(x=>x.mechanism));free();
  assert.ok(await until(()=>c.snapshot().steps.some(x=>x.mechanism)));const after=c.snapshot().steps.filter(x=>x.id>id);c.close();assert.equal(after[0].focus,'Bread');
});
test('A machine finished while a line is answered is shown after a wish about the screen or a question about it, and not after another subject',async()=>{
  for(const [name,line,rows,comes] of [['teff quern','darker','{"look":{"theme":"dark"}}\n',true],['fonio quern','why so heavy',()=>row({focus:'Fonio'}),true],['bulgur quern','bread',()=>row({focus:'Bread'}),false]]){
    let give,free;const built=new Promise(r=>give=r),{s,c}=open({async hand(q,send){if(q.viewerSays===line){await new Promise(r=>free=r);send(typeof rows==='string'?rows:rows())}else if(q.viewerSays)send(row({focus:'Mill',mechanism:name+': turning'}))},async build(q,send){await built;send(spec)}});
    await c.say('a mill');assert.ok(await until(()=>s.of('build').length));c.say(line);assert.ok(await until(()=>free));give();await tick(150);assert.ok(!c.snapshot().steps.some(x=>x.mechanism),'not before it is known');free();await tick(150);
    const there=c.snapshot().steps.some(x=>x.mechanism);c.close();assert.equal(there,comes,line);
  }
});
test('One machine under two names is built once; two are built at a time, and no third',async()=>{
  const build=async(...names)=>{const {s,c}=open({async hand(q,send){if(q.viewerSays)names.forEach((n,i)=>send(row({focus:'M'+i,mechanism:n+': turning'})))},build:hanging()});await c.say('mills');await until(()=>s.of('build').length>=names.length,300);const n=s.of('build').length;c.close();return n};
  assert.equal(await build('rye handmill','hand mill for rye'),1);assert.equal(await build('burr coffee grinder','burr grinder'),1);
  assert.equal(await build('einkorn sieve','durum winnower'),2);assert.equal(await build('einkorn sieve','durum winnower','kamut thresher'),2);
});
test('A machine that a scene still to come already shows does not get a second scene',async()=>{
  // Another run on the same data folder finishes the same machine first, and a scene here takes it from the shelf.
  let give;const built=new Promise(r=>give=r),mechanism='triticale quern: turning',{s,c}=open({async hand(q,send){if(q.viewerSays)send(row({focus:'Triticale',mechanism:q.viewerSays==='a mill'?mechanism:'triticale quern machine: turning'}))},async build(q,send){await built;send(spec)}});
  await c.say('a mill');assert.ok(await until(()=>s.of('build').length));
  const other=open({async hand(q,send){if(q.viewerSays)send(row({focus:'Else',mechanism}))},async build(q,send){send(spec)}});await other.c.say('a mill');assert.ok(await until(()=>other.c.snapshot().steps.some(x=>x.mechanism)));other.c.close();
  const of=()=>c.snapshot().steps.filter(x=>x.mechanism).length;await c.say('the same mill');assert.ok(await until(()=>of()));give();await tick(200);assert.equal(of(),1);c.close();
});
