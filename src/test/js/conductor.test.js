import './home.js';
import {page} from './conductor.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// When, and in what order, the page puts scenes on air (main.js alone, without a browser: see conductor.js). How they
// look is tested in page.js.
const bare=(id,o={})=>({id,era:0,from:'mind',focus:'f'+id,say:'A sentence number '+id+'.',...o}),scene=(id,o={})=>bare(id,{photo:{id:'photo-'+String(id).replace('.','_'),title:'t'},done:true,...o});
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
test('A sentence on its own that is taken back comes later as a new scene, and one told to wait for its picture after all waits',async()=>{
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));await until(p,1);p.emit('step',bare(2,{alone:true,photo:null,done:true}));p.emit('step',scene(3));p.emit('drop',{id:2});p.emit('step',bare(4,{alone:true,photo:null,done:true}));p.emit('step',scene(5));
  await until(p,4);assert.deepEqual(p.onAir(),[1,3,4,5]);assert.ok(!p.posts.some(([path,b])=>path==='trouble'&&b.kind==='left out'));
  p.emit('step',bare(6,{alone:true}));p.emit('patch',{id:6,patch:{alone:null}});await p.run(9000);assert.deepEqual(p.onAir(),[1,3,4,5],'it does not go on air empty');
  p.emit('patch',{id:6,patch:{photo:{id:'photo-6',title:'t'},done:true}});await until(p,5);assert.equal(p.stage.thing.kind,'photo');
});
// A press as the page hears it: first the page, on the way down, then the control itself does what it does.
const press=(p,what,does=()=>{},place='')=>{const b={textContent:what,closest:s=>s.startsWith('button')||place&&s.includes(place)?b:null};for(const f of p.heard.click)f({target:b,clientX:p.T,clientY:0});does()};
const dead=p=>p.posts.filter(([path,b])=>path==='trouble'&&b.kind==='dead press').map(([,b])=>b.what);
const pressed=async()=>{const p=await page();p.emit('hello',hello());p.emit('step',scene(1));await until(p,1);await p.run(1000);const view=on=>()=>{p.stage.opened=on};view(true)();return {p,view}};
test('A press that changed something is not told as dead, also when the screen is back as it was by the end of its time',async()=>{
  for(const between of [0,100,1000,2800]){
    const {p,view}=await pressed();press(p,'Photograph',view(false));if(between)await p.run(between);press(p,'Scene',view(true));await p.run(8000);assert.deepEqual(dead(p),[],'pressed there and back within '+between+' ms');
  }
  // It goes back with no second press: a sheet closed with Esc, an offer that ends on the scene it began from.
  for(const [place,back,end] of [['',700,5000],['.offers',9000,30000]]){
    const {p,view}=await pressed();press(p,'Closer',view(false),place);await p.run(back);view(true)();await p.run(end);assert.deepEqual(dead(p),[]);
  }
});
test('A press that changes nothing is told as dead when its time is over, and of several in a row only the last',async()=>{
  for(const [place,time] of [['',3000],['.offers',25000]]){
    const {p}=await pressed();press(p,'Nothing',undefined,place);await p.run(time-300);assert.deepEqual(dead(p),[]);await p.run(500);assert.deepEqual(dead(p),['Nothing']);
  }
  const {p,view}=await pressed();press(p,'One');await p.run(1000);press(p,'Two');await p.run(8000);assert.deepEqual(dead(p),['Two']);
  // One that works excuses the one before it, not the one after it.
  press(p,'Photograph',view(false));await p.run(1000);press(p,'Three');await p.run(8000);assert.deepEqual(dead(p),['Two','Three']);
});
// What the server does about it is tested in repair.test.js; its scene has a number between those of its neighbours.
// The server marks its first scene with what it mends: only so is it told from the first scene of any other answer.
test('The repair of something that did not work goes on air next, before its picture if need be, and what waited follows it',async()=>{
  const p=await page();p.emit('hello',hello());for(const i of [1,2,3,4])p.emit('step',scene(i));await until(p,1);await p.run(1000);
  p.emit('step',bare(1.5,{from:'hand',first:true,mends:1}));p.emit('step',scene(1.75,{from:'hand'}));p.emit('step',scene(5));await until(p,2);await p.run(700);assert.equal(p.stage.thing.kind,'open');
  p.emit('patch',{id:1.5,patch:{photo:{id:'photo-r',title:'t'},done:true}});await until(p,7);assert.deepEqual(p.onAir(),[1,1.5,1.75,2,3,4,5]);assert.deepEqual(p.posts.filter(([path])=>path==='air').map(([,b])=>b.id),[1,1.5,1.75,2,3,4,5]);
  // A scene that was passed because it was not ready does not come before it either.
  const q=await page();q.emit('hello',hello());q.emit('step',scene(1));await until(q,1);q.emit('step',bare(2));q.emit('step',scene(3));await until(q,2);assert.deepEqual(q.onAir(),[1,3]);
  q.emit('step',scene(4));q.emit('patch',{id:2,patch:{photo:{id:'photo-2',title:'t'},done:true}});q.emit('step',scene(3.5,{from:'hand',first:true,mends:3}));await until(q,5);assert.deepEqual(q.onAir(),[1,3,3.5,2,4]);
});
test('The first scene of an answer that mends nothing keeps its place by its number, behind what the viewer opened just before it',async()=>{
  // Live in the page suite: the basket was pressed, its card (98) came, and Hand's first scene after it (99) went on air instead.
  const p=await page();p.emit('hello',hello());p.emit('step',scene(1));await until(p,1);
  p.emit('turn',{era:1,after:1});p.emit('step',bare(2,{from:'viewer'}));p.emit('step',scene(3,{from:'hand'}));
  p.emit('patch',{id:2,patch:{photo:{id:'photo-2',title:'t'},done:true}});await until(p,3);assert.deepEqual(p.onAir(),[1,2,3]);
});
test('A repair written while the connection was lost still comes before the scenes that waited, also on a page opened anew',async()=>{
  const all=[1,1.5,2,3].map(i=>scene(i)),p=await page();p.emit('hello',hello());for(const s of [all[0],all[2],all[3]])p.emit('step',s);await until(p,1);p.emit('hello',hello(all,1));await until(p,4);assert.deepEqual(p.onAir(),[1,1.5,2,3]);
  // The repair stands on the screen and the page is loaded again: what waited behind it is still to come.
  const q=await page();q.emit('hello',hello(all,1.5));await until(q,2);assert.deepEqual(q.onAir(),[2,3]);
});
// What stays open until the viewer leaves it: a card, a place.
const open={card:{things:[{id:'a',name:'Bread'}],card:{item:{id:'a',name:'Bread'},facts:[],actions:[],ready:true}},place:{things:[{id:'a',name:'Bread'}],place:{tabs:[{label:'All'}],sorts:[]}}};
const stuck=async kind=>{const p=await page();Object.assign(p.g,{grid:()=>({size:6}),token:()=>({}),arrange:()=>({canvas:{},spots:[[0,0]],cell:[.2]})});p.emit('hello',hello());p.emit('step',scene(1,{photo:null,...open[kind]}));p.emit('step',scene(2));await until(p,1);await p.run(20000);assert.deepEqual(p.onAir(),[1],'what is open stays');return p};
test('The repair of what did not work on a card or in a place comes over it by itself, and what is open can be gone back to',async()=>{
  for(const kind of ['card','place']){
    const p=await stuck(kind);p.emit('step',bare(1.5,{from:'hand',first:true,mends:1}));const took=await until(p,2,6000);assert.deepEqual(p.onAir(),[1,1.5]);assert.ok(took<2000,took+' ms');
    for(const f of p.heard.keydown)f({key:'ArrowLeft',target:{}});await p.run(3000);assert.equal(p.state.now,1,'the '+kind+' is lost');
    // One that has to be loaded first is not passed by what waits: that would close the card for a scene nobody asked for.
    const q=await stuck(kind);q.emit('step',bare(1.5,{from:'hand',first:true,mends:1,things:[],place:{tabs:[{label:'All'}],sorts:[]}}));await q.run(9000);assert.deepEqual(q.onAir(),[1]);
    q.emit('patch',{id:1.5,patch:{photo:null,things:[{id:'b',name:'Rye'}],done:true}});await until(q,2,4000);assert.deepEqual(q.onAir(),[1,1.5]);
  }
});
test('A repair does not come over a card the viewer went on to, nor while they hold the stream, nor does any other scene',async()=>{
  const p=await stuck('card');p.emit('step',bare(1.5,{from:'hand',first:true,mends:0}));await p.run(20000);assert.deepEqual(p.onAir(),[1]);
  // The first scene of what Hand writes after it has filled a card is no repair.
  const q=await stuck('card');q.emit('turn',{era:1,after:1});q.emit('step',scene(3,{from:'hand',era:1}));await q.run(20000);assert.deepEqual(q.onAir(),[1]);
  const r=await stuck('card');for(const f of r.heard.keydown)f({key:' ',preventDefault(){},target:{}});r.emit('step',bare(1.5,{from:'hand',first:true,mends:1}));await r.run(5000);assert.deepEqual(r.onAir(),[1]);
  for(const f of r.heard.keydown)f({key:' ',preventDefault(){},target:{}});await until(r,2,3000);assert.deepEqual(r.onAir(),[1,1.5]);
});
test('Presses that work on a card and in a shop are not told as trouble: an order, more things, a link, one more and one more',async()=>{
  const wrong=p=>p.posts.filter(([path,b])=>path==='trouble'&&/press/.test(b.kind)).map(([,b])=>b.kind+' '+b.what);
  // An order: its code comes after six seconds and then stands there.
  {const p=await stuck('card'),real=p.g.fetch,on=p.cast.step;p.g.makeSheet=(step,given)=>given;p.g.fetch=(u,o)=>u==='act'&&/"order"/.test(o.body)?new Promise(r=>p.g.setTimeout(()=>r({ok:true,json:async()=>({link:'https://shop.example.com/b/1'})}),6000)):real(u,o);
    const {order}=p.cast.given.sheet(on);press(p,'Order',()=>order(on),'.order');await p.run(1000);assert.equal(on.order.busy,true);press(p,'Preparing',()=>order(on),'.order');await p.run(40000);assert.ok(on.order.link);assert.deepEqual(wrong(p),[])}
  // More of a shop takes as long as its source does; one that never comes is told.
  {const p=await stuck('place');let names=['Rye'];p.doc.querySelectorAll=q=>/thing/.test(q)?names.map(textContent=>({textContent})):[];
    press(p,'More',undefined,'.more');await p.run(8000);names=['Oats'];await p.run(30000);assert.deepEqual(wrong(p),[]);press(p,'More',undefined,'.more');await p.run(30000);assert.deepEqual(wrong(p),['dead press More'])}
  // A link opens elsewhere: nothing changes here.
  {const p=await stuck('card'),a={textContent:'Open the order',closest:s=>s.split(',').includes('a')?a:null};for(const f of p.heard.click)f({target:a,clientX:1,clientY:1});await p.run(5000);assert.deepEqual(wrong(p),[])}
  // Five of the same, taken one by one, and four presses that bring nothing.
  const times=async(n,does)=>{const p=await stuck('card'),b={textContent:'+',closest:s=>s.startsWith('button')?b:null};p.doc.elementFromPoint=()=>b;for(let i=0;i<n;i++){for(const f of p.heard.click)f({target:b,clientX:1,clientY:1});does?.(p,i);await p.run(200)}await p.run(5000);return wrong(p)};
  assert.deepEqual(await times(5,(p,i)=>{p.els.basket.textContent='Basket · '+i}),[]);assert.equal((await times(4))[0],'repeated presses +');
});
