// The mechanism builder: what its checker takes for a fault and what for the contact of a working machine, and how an
// answer is mended. The answers in resources/mechanisms are recorded ones, cut down to the parts that matter.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import kit from '../../main/js/extensions/builders/drivers/mechanism.cjs';
import {examples,builder as instructions} from '../../main/js/extensions/builders/drivers/mechanisms.voices.js';
import {studio,amend,wiki} from '../../main/js/extensions/builders/drivers/mechanisms.js';

const recorded=name=>fs.readFileSync(path.join(import.meta.dirname,'../resources/mechanisms',name+'.ndjson'),'utf8').trim();
const write=(...parts)=>['{"mechanism":"m","loop":8}',...parts.map(p=>JSON.stringify(p))].join('\n'),faults=t=>kit.check(kit.build(t)),through=t=>faults(t).filter(f=>/pass through/.test(f));
const change=(text,id,f)=>text.split('\n').map(l=>{const v=JSON.parse(l);return v.id===id?JSON.stringify({...v,...f(v)}):l}).join('\n');

test('A plate keeps every one of its holes open, however many it has and wherever they lie',()=>{
  let seed=7;const r=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let n=0;n<150;n++){
    const holes=[];for(let k=0;k<40&&holes.length<6;k++){const rows=n%2,h=[rows?Math.round(r()*4-2)*8:r()*36-18,rows?Math.round(r()*4-2)*8:r()*36-18,.6+r()*2.4];if(holes.every(o=>Math.hypot(o[0]-h[0],o[1]-h[1])>o[2]+h[2]+.5))holes.push(h)}
    const m=kit.build(write({id:'p',make:'outline',points:[[-22,-22],[22,-22],[22,22],[-22,22]],holes,thick:4,bevel:0})).parts[0].mesh,P=m.pos;let top=0;
    for(let i=0;i<m.tri.length;i+=3){const [a,b,c]=[0,1,2].map(k=>m.tri[i+k]*3);if([a,b,c].every(k=>P[k+2]>1.99))top+=Math.abs((P[b]-P[a])*(P[c+1]-P[a+1])-(P[b+1]-P[a+1])*(P[c]-P[a]))/2}
    const want=44*44-holes.reduce((s,h)=>s+12*Math.sin(Math.PI/12)*h[2]**2,0);assert.ok(Math.abs(top-want)<want*1e-4,holes.length+' holes: '+top+' of '+want);
  }
});
test('Pins and springs in the holes they were given are no fault; the same pins beside their holes are',()=>{
  const tower=recorded('pin-tower');assert.deepEqual(through(tower),[]);
  const off=through(change(tower,'driver3',v=>({at:[v.at[0]+1.2,v.at[1],v.at[2]]})));assert.ok(off.some(f=>/driver3/.test(f)&&/tower/.test(f)),off.join());
});
test('A spring is as long as its pitch times its turns, and ends on the part that presses it, also when pressed',()=>{
  const spring={id:'s',make:'coil',radius:5,wire:1,pitch:5,turns:6,at:[0,0,0],stretch:'t'},t={id:'t',make:'lathe',profile:[[0,30],[8,30],[8,34],[0,34]],along:[0,-1,0],slide:[12,4]};
  const m=kit.build(write(spring,t)),c=m.parts[0].mesh;assert.ok(c.hi[1]-c.lo[1]>=0&&Math.abs(c.hi[2]-30)<.2&&c.lo[2]>-.2,[c.lo,c.hi].join(' '));
  assert.deepEqual(faults(write(spring,t)),[]);
  assert.equal(through(write({...spring,turns:8},t)).length,1,'one that is written too long is told');
});
test('A cam lifts a flat tappet where they touch, not only under its middle',()=>{
  const m=kit.build(examples.valve),valve=m.parts.find(p=>p.id==='valve'),cam=m.parts.find(p=>p.id==='cam');
  for(let t=0;t<8;t+=.25){const s=m.motion.state(t),W=s.W.get('cam');let low=1e9;for(let i=0;i<cam.mesh.pos.length;i+=3){const p=kit.M.point(W,[cam.mesh.pos[i],cam.mesh.pos[i+1],cam.mesh.pos[i+2]]);if(Math.abs(p[0])<8.5)low=Math.min(low,p[1])}
    assert.ok(52-s.q.get(valve.id)-low<.25,'at '+t+' the lobe is '+(52-s.q.get(valve.id)-low)+' inside')}
});
test('Touching parts may overlap a little where a word or "fits" says that they work on each other, and never much',()=>{
  const wheel={id:'w',make:'outline',points:[[-20,-20],[20,-20],[20,20],[-20,20]],thick:6},pawl=(deep,more={})=>({id:'p',make:'outline',points:[[0,-3],[30,-3],[30,3],[0,3]],thick:6,at:[20-deep,0,0],along:[1,0,0],slide:[4,4],...more});
  assert.equal(through(write(wheel,pawl(.5))).length,1,'strangers may not');
  assert.deepEqual(through(write(wheel,pawl(.5,{fits:['w']}))),[]);assert.deepEqual(through(write({...wheel,fits:['p']},pawl(.5))),[],'either side may say it');
  assert.equal(through(write(wheel,pawl(3,{fits:['w']}))).length,1,'a declared pair is held to the bound too');
  assert.equal(through(write(wheel,pawl(.5,{fits:['other']}))).length,1);
});
test('A fault says which parts, when, how deep, where, and the way out in the numbers of the description',()=>{
  const [f]=through(write({id:'block',make:'box',size:[40,40,40]},{id:'rod',make:'lathe',profile:[[0,-30],[3,-30],[3,30],[0,30]],at:[18,0,0],along:[0,1,0],slide:[4,4]}));
  const [,deep,x]=f.match(/pass through each other.*?: ([\d.]+) mm deep at \[([-\d.]+),/);assert.ok(+deep>3&&+deep<=5.2,f);assert.ok(+x>14&&+x<19,f);
  const way=f.match(/(rod|block) moved by \[([-\d.]+),/);assert.ok(way[1]==='rod'?+way[2]>3:+way[2]<-3,f);
});
test('A hole that leaves its outline is told as that, not as whatever then runs through the part',()=>{
  const plate=holes=>write({id:'plate',make:'outline',points:[[-10,-10],[10,-10],[10,10],[-10,10]],holes,thick:4},{id:'pin',make:'lathe',axis:[0,0,1],profile:[[0,-9],[2,-9],[2,9],[0,9]],spin:.25,at:[1,0,0]});
  assert.deepEqual(faults(plate([[1,0,2.2]])),[]);
  for(const [holes,why] of [[[[9,0,3]],/hole 1 crosses the outline/],[[[20,0,3]],/hole 1 lies outside/],[[[1,0,3],[4,0,2]],/hole 2 runs into hole 1/]]){const f=faults(plate(holes));assert.equal(f.length,1,f.join());assert.match(f[0],/^plate cannot be cut out as written/);assert.match(f[0],why)}
});
test('More lines of parts than a screen can show are told; copies in a ring are one line',()=>{
  const post=i=>({id:'p'+i,make:'box',size:[4,4,4],at:[i*4,0,0]}),row=n=>write({id:'d',make:'box',size:[4,4,4],at:[0,4,0],along:[1,0,0],slide:[3,4]},...Array.from({length:n-1},(_,i)=>post(i)));
  assert.ok(!faults(row(kit.LIMIT.told)).some(f=>/at most/.test(f)));assert.match(faults(row(kit.LIMIT.told+1)).join(),/There are 21 parts; at most 20/);
  assert.ok(!faults(write({id:'d',make:'lathe',profile:[[0,0],[20,0],[20,4],[0,4]],spin:.25},{id:'b',make:'ball',radius:2,at:[15,6,0],ring:[30,15],on:'d'})).some(f=>/at most/.test(f)));
});
test('A table of a true motion goes through its moments without stopping, and rests where it is written to rest',()=>{
  const at=(k,t)=>kit.build(write({id:'a',make:'box',size:[4,4,4],angle:k})).motion.state(t).q.get('a')*180/Math.PI,even=Array.from({length:40},(_,i)=>[i*.2,i*2]);
  for(let t=.4;t<7.4;t+=.05)assert.ok(Math.abs((at(even,t+.01)-at(even,t))/.01-10)<.5,'even speed at '+t);
  const step=[[0,0],[2,0],[2.5,20],[3,70],[3.5,90],[6,90],[8,90]];for(const [t,v] of step.slice(0,-1))assert.ok(Math.abs(at(step,t)-v)<1e-6);
  for(let t=0,last=0;t<7.9;t+=.05){const v=at(step,t);assert.ok(v>=last-1e-9&&v<=90+1e-9,'never past what was written');last=v}
  assert.ok(Math.abs(at(step,1.5))<1e-9);
});
test('What hangs on a refused line is not told as a fault of its own',()=>{
  const f=faults(write({id:'hub',make:'lathe',profile:[[0,0],[5,0]],spin:.2},{id:'a',make:'box',size:[4,4,4],on:'hub'},{id:'b',make:'box',size:[4,4,4],at:[0,4,0],by:'hub'}));
  assert.equal(f.length,1,f.join());assert.match(f[0],/line 2 \(hub\): profile/);
  assert.match(faults(write({id:'a',make:'box',size:[4,4,4],on:'nobody'})).join(),/a is on nobody, which does not exist/);
});
test('An escape wheel is turned to where its teeth clear the pallets; an answer without one stays as it is',()=>{
  const watch=recorded('escapement');assert.ok(through(watch).length>=1);
  const settled=kit.settle(watch);assert.deepEqual(through(settled),[]);
  assert.deepEqual(settled.split('\n').filter((l,i)=>l!==watch.split('\n')[i]).map(l=>JSON.parse(l).id),['escape']);
  assert.equal(kit.settle(examples.valve),examples.valve);
});
test('The examples the builder is given pass its own checker',()=>{for(const [name,t] of Object.entries(examples)){assert.deepEqual(faults(t),[],name);assert.ok(instructions.includes(t))}});
test('A correction changes the lines it names and leaves the rest',()=>{
  const old='{"mechanism":"m","loop":8}\n{"id":"a","make":"box","size":[1,1,1]}\n{"id":"b","make":"box","size":[1,1,1]}\n{"cut":{"parts":["a"]}}\n{"beat":[0,"One.","a"]}\n{"beat":[4,"Two.","b"]}';
  const next=amend(old,'{"id":"a","make":"box","size":[2,2,2]}\n{"id":"b","gone":true}\n{"id":"c","make":"box","size":[3,3,3]}\n{"beat":[1,"New.","c"]}').split('\n');
  assert.deepEqual(next.map(l=>{const v=JSON.parse(l);return v.id?v.id+v.size[0]:Object.keys(v)[0]}),['mechanism','a2','c3','cut','beat']);
  assert.equal(amend(old,old),old,'a whole description takes the place of the old one');assert.equal(amend(old,'I cannot.'),old);
});
// The studio with a recorded builder and nothing to look at. keeps: whether the writer holds a conversation.
function shop(answers,keeps=true){
  const asked=[],roles=[];
  const models={role:spec=>{roles.push(spec);return {warm(){},async ask(input,{talk,text=()=>{}}={}){asked.push({role:spec.name,said:input.map(x=>x.text).join(''),talk});if(keeps&&talk)talk.kept=true;const out=answers.shift();text(out);return out}}}};
  return {asked,roles,make:()=>studio({models,pictures:{search:async()=>[]},ask:async()=>null,folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-shop-'))}).make('pin tumbler lock: the key lifts the pins')};
}
test('A recorded lock with five overlaps is mended in the conversation it was written in, by the two lines that change',async()=>{
  const s=shop([recorded('lock'),recorded('lock.correction')]),r=await s.make();
  assert.equal(r.tries,2);assert.deepEqual(r.facts,[]);assert.equal(r.approved,true);
  const [first,second]=s.asked;assert.ok(first.talk&&first.talk===second.talk);
  assert.match(second.said,/^Code found these facts:\n- .*pass through each other/);assert.ok(!second.said.includes('"make"'),'it is not told its own answer again');
  assert.equal(r.text.split('\n').length,recorded('lock').split('\n').length);assert.ok(r.text.includes('"Sectioned plug"'));
});
test('A writer that keeps no conversation is told the request and its description again',async()=>{
  const s=shop([recorded('lock'),recorded('lock.correction')],false),r=await s.make();assert.deepEqual(r.facts,[]);
  assert.match(s.asked[1].said,/^Build: \{.*\nYour description:\n\{"mechanism"/);assert.ok(s.asked[1].said.includes(recorded('lock').split('\n')[3]));
});
test('A correction that makes it worse is not taken, and the next question says so; what stays wrong is never shown',async()=>{
  const worse='{"id":"plug","make":"box","size":[30,30,30],"spin":0.2}',s=shop([recorded('lock'),worse,recorded('lock.correction')]),r=await s.make();
  assert.match(s.asked[2].said,/^Your last correction is not taken/);assert.deepEqual(r.facts,[]);
  const bad=await shop([recorded('lock'),worse,worse]).make();assert.equal(bad.approved,false);assert.equal(bad.tries,3,'two corrections and no more');
});
test('A diagram is asked of Commons in a width it keeps ready-made, and an original is never asked for',async()=>{
  const asked=[],at='https://upload.wikimedia.org/wikipedia/commons/',copy='https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Big.png/960px-Big.png',file=(title,info)=>({title:'File:'+title,imageinfo:[info]});
  const ask=async p=>{asked.push(p);return p.list==='search'?{query:{search:[{title:'Lock'}]}}:p.prop==='imageinfo'?{query:{pages:[file('Big.png',{url:at+'a/ab/Big.png',thumburl:copy+'?utm_source=x'}),
    file('Small.png',{url:at+'c/cd/Small.png',thumburl:at+'c/cd/Small.png'}),file('Bare.png',{url:at+'e/ef/Bare.png'})]}}:{query:{pages:[{pageid:1,title:'Lock',extract:'A lock.',images:['Big','Small','Bare'].map(n=>({title:'File:'+n+'.png'}))}]}}};
  const {media}=await wiki(ask,'lock');assert.deepEqual(media.map(m=>m.url),[copy]);assert.equal(asked.find(p=>p.prop==='imageinfo').iiurlwidth,'960');
});
test('The credit of a mechanism stored by an earlier version is cleaned as it is read',()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'flow-credit-')),put=(subject,more)=>fs.writeFileSync(path.join(folder,subject.replace(/ /g,'-')+'.json'),JSON.stringify({approved:true,subject,text:'',...more}));
  const by=(author,license,source='wikimedia')=>({author,license,source});
  put('lever escapement',{credit:'After a diagram by Ada Pine (CC BY-SA 3.0), a diagram by Fred the Oyster i The source code of this SVG is valid . Thi (CC BY-SA 4.0)',references:[by('Ada Pine','CC BY-SA 3.0'),by('Fred the Oyster i The source code of this SVG is valid . Thi','CC BY-SA 4.0')]});
  put('weather vane',{credit:'After a photograph by Wikimedia Commons (), a diagram by .mw-parser-output .box{margin:4px (CC0)',references:[by('Wikimedia Commons',''),by('.mw-parser-output .box{margin:4px','CC0')],backdrop:by('Wikimedia Commons','')});
  put('hand press',{credit:'After ',references:[by('Ada Pine','CC0')]});
  const models={role:()=>({warm(){},ask:async()=>''})},s=studio({models,pictures:{search:async()=>[]},ask:async()=>null,folder});
  assert.equal(s.cached('lever escapement').credit,'After a diagram by Ada Pine (CC BY-SA 3.0), a diagram by Fred the Oyster (CC BY-SA 4.0)');
  assert.equal(s.cached('weather vane').credit,'After a photograph, author not named, a diagram, author not named (CC0)');assert.equal(s.cached('weather vane').backdrop.author,'');
  assert.equal(s.cached('hand press').credit,'From general knowledge; no reference pictures were found');
  fs.rmSync(folder,{recursive:true,force:true});
});
