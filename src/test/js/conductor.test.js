import {page} from './conductor.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// When, and in what order, the page puts scenes on air (main.js alone, without a browser: see conductor.js). How they
// look is tested in page.js.
const bare=(id,o={})=>({id,era:0,from:'mind',focus:'f'+id,say:'A sentence number '+id+'.',...o}),scene=(id,o={})=>bare(id,{photo:{id:'photo-'+id,title:'t'},done:true,...o});
const hello=(steps=[],air=-1,era=0)=>({steps,air,era,build:'b',cut:'none',depth:'none'});
const hidden=(p,on)=>{p.doc.hidden=on;for(const f of p.heard['doc:visibilitychange'])f()};
const away=async(p,ms)=>{hidden(p,true);await p.run(ms,500);assert.ok(p.source.closed,'a hidden page lets the connection go');hidden(p,false)};
// Runs until that many scenes have been on air, and says how long it took.
const until=async(p,count,most=120000)=>{const from=p.T;while(p.onAir().length<count&&p.T-from<most)await p.run(100);return p.T-from};

test('Finished scenes go on air once each, in order, and each stays for as long as its sentence takes to read',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));p.emit('step',scene(2,{say:'A much longer sentence, which goes on and on for quite a while before it comes to its end at last.'}));p.emit('step',scene(3));p.emit('step',scene(4));
  await until(p,1);const short=await until(p,2),long=await until(p,3);await p.run(40000);
  assert.deepEqual(p.onAir(),[1,2,3,4]);assert.ok(short>2500&&short<9000,short+' ms');assert.ok(long>short+2000,long+' ms after '+short);
});
test('A ready scene passes an unready one, within one answer only after four seconds, and the one it passed comes next',async()=>{
  for(const [from,least,most] of [['mind',2000,3800],['hand',3600,5500]]){
    const p=await page(),q=await page();for(const x of [p,q]){x.emit('hello',hello());x.emit('step',scene(1));await until(x,1)}
    q.emit('step',scene(2,{from}));const plain=await until(q,2);p.emit('step',bare(2,{from}));p.emit('step',scene(3,{from}));const took=await until(p,2)-plain;
    assert.deepEqual(p.onAir(),[1,3]);assert.ok(took>=least&&took<=most,from+': '+took+' ms past its time');
    p.emit('step',scene(4,{from}));p.emit('patch',{id:2,patch:{photo:{id:'photo-2',title:'t'},done:true}});await until(p,4);assert.deepEqual(p.onAir(),[1,3,2,4]);
  }
});
test('The first step of an answer goes on air at once, before its picture; the next ones wait for theirs',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));p.emit('step',scene(2));await until(p,1);await p.run(1000);
  p.emit('turn',{era:1,after:1});p.emit('step',bare(3,{from:'hand',era:1,see:'cats'}));p.emit('step',bare(4,{from:'hand',era:1,see:'more cats'}));
  await p.run(9000);assert.deepEqual(p.onAir(),[1,3],'what was prepared before the line is gone');
  p.emit('patch',{id:3,patch:{photo:{id:'photo-3',title:'t'},done:true}});await p.run(15000);assert.deepEqual(p.onAir(),[1,3]);
});
test('The first scene of an answer, withdrawn when its work has no picture, makes room at once',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));await p.run(3000);
  p.emit('turn',{era:1,after:1});p.emit('step',bare(2,{from:'hand',era:1,work:'The Great Wave',see:'The Great Wave'}));p.emit('step',scene(3,{from:'hand',era:1}));
  await p.run(6000);assert.deepEqual(p.onAir(),[1,2],'on air with its frame open');
  p.emit('drop',{id:2});const took=await until(p,3);assert.ok(took<8000,'the empty frame stands for '+took/1000+' s more');
});
test('Scenes whose pictures came while the tab was hidden are shown when it comes back',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));for(const i of [2,3,4,5,6])p.emit('step',bare(i));
  await p.run(3000);assert.deepEqual(p.onAir(),[1]);await away(p,20000);p.emit('hello',hello([1,2,3,4,5,6].map(i=>scene(i)),1,1));
  await p.run(120000);assert.deepEqual(p.onAir(),[1,2,3,4,5,6]);
});
test('A scene withdrawn while the tab was hidden is not shown after it',async()=>{
  const p=await page();p.emit('hello',hello());for(const i of [1,2,3])p.emit('step',scene(i));await p.run(2000);
  await away(p,20000);p.emit('hello',hello([scene(1),scene(3)],1,1));await p.run(20000);assert.deepEqual(p.onAir(),[1,3]);
});
test('A finished scene with nothing to show is left out, and the server is told',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));p.emit('step',bare(2,{photo:null,done:true}));p.emit('step',scene(3));await p.run(20000);
  assert.deepEqual(p.onAir(),[1,3]);assert.ok(p.posts.some(([path,body])=>path==='trouble'&&body.kind==='left out'&&body.id===2));
});
test('After a wish about the screen a prepared scene that is not ready does not go on air empty',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));await p.run(3000);const waiting=bare(2,{from:'hand'}),ready=scene(3);p.emit('step',waiting);p.emit('step',ready);
  // As the server tells it: the turn, then "again", then what was set aside (channel.js, answer).
  p.emit('turn',{era:1,after:1});p.emit('again',{id:1});p.emit('step',waiting);p.emit('step',ready);await p.run(15000);
  const two=p.log.steps.find(s=>s.id===2);assert.ok(!two||two.photo,'scene 2 went on air as "'+two?.kind+'" though it answers nothing');
});
test('A line that could not be sent leaves what was waiting',async()=>{
  const p=await page();p.emit('hello',hello());for(const i of [1,2,3,4])p.emit('step',scene(i));await p.run(2000);
  const real=p.g.fetch;p.g.fetch=async(u,o)=>{if(u==='say')throw Error('down');return real(u,o)};
  p.els.line.value='cats';for(const f of p.heard['form:submit'])f({preventDefault(){}});await p.run(60000);assert.ok(p.onAir().length>2,'on air: '+p.onAir());
});
test('The status line counts complete scenes as ready',async()=>{
  const p=await page();p.emit('hello',hello([1,2,3,4,5,6,7,8,9].map(i=>scene(i))));await p.run(1500);
  assert.equal(p.reserveSeen.at(-1)[1].filter(x=>!x).length,0);
});
