import './home.js';
import {page} from './conductor.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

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
// The real figures.js, and a stage that knows a chart when it gets one.
const playing=id=>bare(id,{photo:null,done:true,fig:{kind:'amounts',form:'bars',unit:'t',title:'Sizes',items:[{n:'a',v:5},{n:'b',v:2}],frames:[1,2,3].map(k=>({at:String(2000+k),items:[{n:'a',v:k},{n:'b',v:2}]}))}});
async function charted(){
  const p=await page(),make=p.stage.make;p.stage.make=o=>({...make(o),...(o.chart?{kind:'marks',chart:o.chart}:{})});p.stage.frame=()=>({w:4,h:2.4,px:.005});p.stage.remark=(m,c)=>{m.chart=c;return true};
  p.g.OffscreenCanvas=class{constructor(w,h){this.width=w;this.height=h}getContext(){return {measureText:t=>({width:String(t).length*8}),fillRect(){},drawImage(){},getImageData:(a,b,w,h)=>({data:new Uint8ClampedArray(w*h*4)})}}};
  vm.runInContext(fs.readFileSync(new URL('../../main/webapp/figures.js',import.meta.url),'utf8'),p.g);return p;
}
test('A figure that plays goes on where it was after a reconnection, and the next scene comes',async()=>{
  const p=await charted(),server=[playing(1),scene(2)];p.emit('hello',hello());for(const s of server)p.emit('step',s);
  await p.run(4000);assert.deepEqual(p.onAir(),[1]);await away(p,20000);p.emit('hello',hello(server,1));await p.run(60000);
  assert.deepEqual(p.onAir(),[1,2]);const wrong=p.posts.find(([path,b])=>path==='trouble'&&b.kind==='page error');assert.ok(!wrong,'something went wrong on the way: '+JSON.stringify(wrong));
});
test('A mistake in the drawing of a scene is told once and the flow goes on',async()=>{
  const errors=p=>p.posts.filter(([path,b])=>path==='trouble'&&b.kind==='page error').length;
  // The stage fails for as long as the first scene stands.
  {const p=await page();p.emit('hello',hello());p.stage.draw=()=>{if(p.onAir().at(-1)===1)throw Error('made up')};for(const i of [1,2,3])p.emit('step',scene(i));await p.run(60000);
    assert.deepEqual(p.onAir(),[1,2,3]);assert.equal(errors(p),1)}
  // The second scene cannot be laid out at all (this page has no way to lay out a figure's moments): it is left out.
  {const p=await page();p.emit('hello',hello());p.emit('step',scene(1));p.emit('step',playing(2));p.emit('step',scene(3));await p.run(60000);assert.deepEqual(p.onAir(),[1,3]);assert.ok(errors(p)>0&&errors(p)<4,errors(p)+' times')}
});
test('After a restart of the server nothing of the run before is left, and its scenes are taken as new',async()=>{
  const p=await page(),asked=[],real=p.g.fetch;p.g.fetch=(u,o)=>{asked.push(String(u));return real(u,o)};
  p.emit('hello',{...hello(),run:'one'});for(const i of [1,2,3,4,5])p.emit('step',scene(i));await until(p,3);await p.run(1000);
  // The same run says hello again: everything stays. (So it does for a journey, which names no run.)
  for(const o of [{run:'one'},{}]){p.emit('hello',{...hello([1,2,3,4,5].map(i=>scene(i)),3),...o});assert.equal(p.state.now,3)}
  p.emit('hello',{...hello([1,2].map(i=>scene(i,{say:'A new sentence '+i,photo:{id:'other-'+i,title:'t'}}))),run:'two'});
  assert.equal(p.state.kept,2);assert.equal(p.state.past,0);assert.equal(p.state.now,undefined);await p.run(20000);
  assert.deepEqual(p.onAir(),[1,2,3,1,2]);assert.deepEqual(Array.from(p.log.steps.slice(-2),s=>s.say),['A new sentence 1','A new sentence 2']);assert.ok(!asked.includes('photo/other-3'));
});
// A page whose film can be moved by hand: the video that main.js makes, with its events.
async function filmed(){
  const p=await page({calm:false}),videos=[],plain=p.doc.createElement;
  p.doc.createElement=t=>{if(t!=='video')return plain(t);const on={},v={on,paused:true,ended:false,readyState:4,videoWidth:1920,duration:30,addEventListener:(k,f)=>on[k]=f,play(){v.paused=false;return Promise.resolve()},pause(){v.paused=true},load(){},removeAttribute(){}};videos.push(v);return v};
  p.stage.roll=m=>{m.reel={share:1};return true};p.stage.halt=()=>{};
  p.emit('hello',hello());p.emit('step',scene(1,{photo:{id:'photo-1',title:'t',film:{seconds:30}}}));p.emit('step',scene(2));
  await until(p,1);await p.run(1500);for(const v of videos){v.on.loadedmetadata?.();v.on.seeked?.()}await p.run(1000);assert.equal(videos[0].paused,false,'the film plays');return {p,film:videos[0]};
}
test('A scene whose film broke stands no longer than its sentence needs',async()=>{
  const times=[];for(const broken of [false,true]){const {p,film}=await filmed();if(broken){film.error={code:3};film.on.error()}times.push(await until(p,2))}
  assert.ok(times[1]<times[0]-5000,'with the film '+times[0]+' ms, with one that broke '+times[1]+' ms');
});
test('A hidden page stops its film, and one that is seen again goes on with it',async()=>{
  const {p,film}=await filmed();hidden(p,true);assert.equal(film.paused,true,'the film plays on in a tab nobody sees');hidden(p,false);await p.run(400);assert.equal(film.paused,false);
});
test('A sentence that stands alone goes on air at once, is not told as left out, and its picture grows in when it comes',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));p.emit('step',bare(2,{alone:true,photo:null,done:true}));await until(p,2);await p.run(500);
  assert.equal(p.stage.thing.kind,'river');assert.ok(!p.posts.some(([path,b])=>path==='trouble'&&b.kind==='left out'));
  p.emit('patch',{id:2,patch:{alone:null,photo:{id:'photo-2',title:'t'}}});await p.run(3000);assert.equal(p.stage.thing.kind,'photo');assert.deepEqual(p.onAir(),[1,2]);
  // The first one of an answer does not hold a frame open for what will never come.
  p.emit('turn',{era:1,after:2});p.emit('step',bare(3,{from:'hand',era:1}));await until(p,3);await p.run(700);assert.equal(p.stage.thing.kind,'open');p.emit('patch',{id:3,patch:{alone:true,photo:null,done:true}});await p.run(1500);assert.equal(p.stage.thing.kind,'river');
});
test('Two things compared go on air together, and one that cannot be had holds the other for six seconds at most',async()=>{
  const pair={versus:{photo:{id:'photo-b',title:'b'},labels:['A','B']}};
  for(const lost of [false,true]){
    const p=await page({photos:lost?{'photo-b':false}:{}}),slow=p.g.fetch;let free;const gate=new Promise(r=>{free=r});p.g.fetch=async(u,o)=>{if(u==='photo/photo-b')await gate;return slow(u,o)};
    p.emit('hello',hello());p.emit('step',scene(1));await until(p,1);p.emit('step',scene(2,pair));await p.run(3000);assert.deepEqual(p.onAir(),[1],'one of the two is shown without the other');
    free();await until(p,2,20000);assert.deepEqual(p.onAir(),[1,2]);assert.equal(!!p.stage.thing.second,!lost);
  }
  const p=await page(),slow=p.g.fetch;p.g.fetch=(u,o)=>u==='photo/photo-b'?new Promise(()=>{}):slow(u,o);p.emit('hello',hello());p.emit('step',scene(1));p.emit('step',scene(2,pair));const took=await until(p,2);assert.ok(took<14000,took+' ms');
});
test('A late photograph takes the place of the form that stood in for it, also when the scene has grown before',async()=>{
  const p=await page();p.emit('hello',hello([{...bare(1),form:'a cat',insured:true}],0));p.emit('patch',{id:1,patch:{shape:{glsl:[]},photo:null,done:true}});await until(p,1);await p.run(2500);assert.equal(p.stage.thing.kind,'shape');
  p.emit('patch',{id:1,patch:{photo:{id:'photo-1',title:'t'},form:null,shape:null}});await p.run(2500);assert.equal(p.stage.thing.kind,'photo');
});
