// The stream goes on whatever fails around it: where no photograph is found and no form is made, sentences follow each
// other, and one that has nothing else to show waits only while something better is there.
import {studio,row,tick} from './stand-ins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {quick} from './clock.js';
import {configure} from '../../main/js/core/entrypoints.js';
const reach=()=>configure({wikipedia:false}),none=async(q,send)=>{send('{"none":"a living thing"}')};
const at=(c,focus)=>c.snapshot().steps.find(x=>x.focus===focus),shows=s=>!!(s.alone||s.photo||s.shape||s.map);
// Plays what is ready as the page does: the next scene in order that can be shown, one every `each` ms.
async function play(c,minutes,each=10000){const shown=[];
  for(let t=0;t<minutes*60000;t+=1000){await tick(1000);if(t%each)continue;const {steps,air}=c.snapshot(),next=steps.find(x=>x.id>air&&shows(x));if(next){c.air(next.id);shown.push(structuredClone(next))}}
  return shown}
test('Without one photograph or form the stream goes on for five minutes, and what is written is shown',()=>quick(async()=>{
  let writing=true,written=0;const s=studio({mind:async(q,send)=>{if(writing)for(let i=0;i<q.writeNext;i++){written++;send(row({}))}},shape:none,async hand(q,send){if(q.viewerSays){written++;send(row({focus:'Cat',see:'cat'}))}}}),c=s.open({reach:reach()});
  c.connect('en',{quiet:true});c.say('a cat');const shown=await play(c,5);assert.ok(shown.length>=25,'the screen always has a next scene: '+shown.length);
  writing=false;shown.push(...await play(c,3));c.close();
  assert.ok(shown.length>=written*.9,shown.length+' of '+written+' were shown');assert.equal(new Set(shown.map(x=>x.say)).size,shown.length,'none twice');assert.ok(!s.of('mind').some(a=>a.said.viewerTrouble?.some(t=>t.kind==='a step was left out')),'none was thrown away');
}));
test('While other scenes are ready at most one in three stands on its sentence, and the rest wait for their turn',()=>quick(async()=>{
  const map={at:[38.7,-9.1],span:20};let n=0;const s=studio({mind:async(q,send)=>{for(let i=0;i<q.writeNext;i++)send(row(n++%3?{map}:{}))},shape:none,async hand(q,send){if(q.viewerSays)send(row({focus:'Cat',see:'cat'}))}}),c=s.open({reach:reach()});
  c.connect('en',{quiet:true});c.say('a cat');const shown=await play(c,3);c.close();
  assert.ok(shown.some(x=>x.alone)&&shown.length>15);for(let i=1;i<shown.length;i++)assert.ok(!(shown[i].alone&&shown.slice(Math.max(0,i-2),i).some(x=>x.alone)),shown.map(x=>x.alone?'a':'m').join(''));
}));
test('A wish about the screen gives back the sentences that waited, and a new line lets go of them',()=>quick(async()=>{
  const s=studio({mind:async(q,send)=>{if(q.viewerSays==='pets')for(const f of ['One','Two','Three'])send(row({focus:f}))},shape:none,async hand(q,send){if(q.viewerSays==='darker')send('{"look":{"theme":"dark"}}\n');else if(q.viewerSays)send(row({focus:q.viewerSays}))}}),c=s.open({reach:reach()});
  c.connect('en',{quiet:true});c.say('pets');await tick(1000);c.air(at(c,'pets').id);await tick(17000);
  assert.deepEqual(c.snapshot().steps.map(x=>x.focus),['pets','One'],'the page has only what may be shown');assert.equal(at(c,'One').alone,true,'the first of them comes when nothing else does');
  c.say('darker');await tick(1000);assert.deepEqual(c.snapshot().steps.map(x=>x.focus),['pets','One']);c.air(at(c,'One').id);await tick(5000);assert.equal(at(c,'Two')?.alone,true);assert.ok(!at(c,'Three'));
  c.say('bread');await tick(60000);assert.ok(!['Two','Three'].some(f=>at(c,f)));c.close();
}));
test('A sentence that may go on air first is not joined by the one before it',()=>quick(async()=>{
  // The photographs are still looked for; the sculptor declines the later scene first.
  const map={at:[38.7,-9.1],span:20},s=studio({async mind(){},async shape(q,send){if(/One/.test(q))await tick(3000);send('{"none":"a living thing"}')},async hand(q,send){if(q.viewerSays){send(row({focus:'Zero',map}));for(const f of ['One','Two'])send(row({focus:f,see:f}))}}},{search:()=>new Promise(()=>{})}),c=s.open({reach:reach()});
  c.connect('en',{quiet:true});c.say('pets');await tick(1000);c.air(at(c,'Zero').id);await tick(14000);assert.equal(at(c,'Two').alone,true);await tick(4000);assert.ok(!at(c,'One').alone);c.close();
}));
test('A scene that comes to nothing while a line is answered is not shown after the answer, and only once after a wish',()=>quick(async()=>{
  for(const [line,times] of [['bread',0],['darker',1]]){
    let free;const s=studio({async mind(q,send){if(q.viewerSays==='pets')for(const f of ['One','Two'])send(row({focus:f}))},shape:none,async hand(q,send){if(q.viewerSays==='pets')return send(row({focus:'pets'}));await new Promise(r=>free=r);send(q.viewerSays==='darker'?'{"look":{"theme":"dark"}}\n':row({focus:'Loaf'}))}}),c=s.open({reach:reach()});
    c.connect('en',{quiet:true});c.say('pets');await tick(1000);c.air(at(c,'pets').id);await tick(5000);c.say(line);await tick(20000);free();const shown=(await play(c,2)).map(x=>x.focus);c.close();
    for(const f of ['One','Two'])assert.equal(shown.filter(x=>x===f).length,times,line+': '+shown);
  }
}));
