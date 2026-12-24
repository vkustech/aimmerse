import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {start} from './closing.js';
import {pack,unpack,write,read} from '../../main/js/core/reserve.js';
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms)),day=864e5;
const scene=(id,more={})=>({id,focus:'F'+id,say:'Sentence number '+id+'.',language:'en',made:Date.now(),done:true,photo:{id:'photo'+id,title:'T'},...more});
const brief=s=>({focus:s.focus,say:s.say}),keep={version:'1',brief,address:id=>({id,url:'https://a.example/'+id})},back={version:'1',adopt:()=>{},stored:()=>true};
test('Only finished scenes that stand by themselves are kept, and nothing private, live or of the hour',()=>{
  const bad={unfinished:{done:false},'being sculpted':{photo:null,form:'x'},'being built':{photo:null,done:undefined,solid:'x'},'not looked at yet':{done:undefined},shop:{place:{}},goods:{things:[]},card:{card:{}},weather:{source:{title:'Open-Meteo',live:true}},'their picture':{photo:{id:'own123',own:true}},'their second picture':{versus:{photo:{id:'own1'}}},
    now:{say:'Snow falls on Oslo right now.'},tonight:{say:'The moon is full tonight.'},'по-русски':{say:'Сегодня в Осло снег.'},nothing:{photo:null}};
  const kept=pack({ahead:[scene(1),...Object.values(bad).map((b,i)=>scene(10+i,b)),scene(2,{photo:null,shape:{glsl:[]},form:'x'}),scene(3,{photo:undefined,done:undefined,shape:{glsl:[]},form:'x'})],seen:[1,2,3,4].map(i=>scene(i)).concat(scene(9,{photo:{id:'own9',own:true}}))},keep);
  assert.deepEqual(kept.ahead.map(s=>s.id),[1,2,3],Object.keys(bad).join());
  assert.deepEqual([kept.ahead[2].photo,kept.ahead[2].done],[null,true],'its photograph never came: it is shown as it was made');
  assert.deepEqual(kept.seen.map(s=>s.focus),['F2','F3','F4']);assert.ok(!('photo' in kept.seen[0]),'words only');
  assert.deepEqual(pack({ahead:[scene(1,{offers:[{label:'Open',means:'join https://x.example/mcp'},{label:'More',means:'more'}]})]},keep).ahead[0].offers,[{label:'More',means:'more'}]);
});
test('What was kept comes back only fresh, of this version, and with its pictures still on the disk',()=>{
  const kept=pack({ahead:[scene(1),scene(2,{made:Date.now()-8*day}),scene(3),scene(4)],seen:[scene(5),scene(6,{made:Date.now()-8*day})]},keep),ids=o=>unpack(kept,{...back,...o}).ahead.map(s=>s.id);
  assert.deepEqual(ids(),[1,3,4]);assert.deepEqual(ids({stored:a=>a.id!=='photo3'}),[1,4]);assert.deepEqual(ids({adopt:a=>{if(a.id==='photo1')throw Error('no')}}),[3,4]);
  assert.deepEqual(ids({version:'2'}),[]);assert.deepEqual(unpack(kept,back).seen.map(s=>s.focus),['F5']);
  for(const raw of [null,[scene(1)],{},'x',{version:'1',ahead:[null,7],seen:[null]}])assert.deepEqual(unpack(raw,back),{ahead:[],seen:[],rest:[]},'an old or broken file is an empty one');
});
test('A scene of no known language is kept only if its sentence tells, and never under that of the page',()=>{
  const ls=(say,language,page='de')=>pack({ahead:[scene(1,{say,language})],language:page},keep).ahead.map(s=>s.language);
  assert.deepEqual(ls('The river is wide and the banks are low.'),['en']);assert.deepEqual(ls('Rye bends.'),[]);assert.deepEqual(ls('Rye bends.','en'),['en']);assert.deepEqual(ls('Der Roggen biegt sich.'),['de']);
  const kept=pack({ahead:[scene(1)]},keep),again=unpack(kept,back).ahead;assert.equal(pack({ahead:again,language:'de'},keep).ahead[0].language,'en','brought back unseen, it is still English');
});
test('The list is put in place whole',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-keep-')),file=path.join(dir,'deep','last.json');
  try{write(file,{a:1});write(file,{a:2});assert.deepEqual(read(file),{a:2});assert.deepEqual(fs.readdirSync(path.dirname(file)),['last.json'],'nothing is left beside it');
    fs.writeFileSync(file,'{"a":');assert.equal(read(file),null)}finally{fs.rmSync(dir,{recursive:true,force:true})}
});
// A channel on a folder, with stand-in writers and pictures that are all here.
function station(dir,more={}){
  const log=[];let n=station.n=(station.n||0)+100;const row=()=>JSON.stringify({see:'thing '+ ++n,focus:'Focus '+n,say:'Plain sentence number '+n+'.'})+'\n';
  const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{},effort}={}){
    if(name==='eye'){const out=JSON.stringify({pick:1,true:'yes'})+'\n';text(out);return out}
    if(name!=='hand'&&name!=='mind')return '{}';
    const r=JSON.parse(input);log.push([name,r,effort]);const out=name==='mind'?Array.from({length:r.writeNext},row).join(''):row();text(out);return out;
  }})};
  const known=new Map(),pictures={search:async q=>{const p={id:q.replace(/\W/g,'')+'-pic',url:'https://a.example/'+encodeURIComponent(q),title:q,author:'A'};known.set(p.id,p);return [p]},article:async()=>null,close(){},trust(){},name:u=>u,file:async p=>'/tmp/'+p.id,size:()=>({w:1600,h:1100}),share:p=>({...p}),
    adopt:p=>{known.set(p.id,p);return p.id},address:id=>known.get(id),stored:()=>true,passed(){}};
  return {log,run:o=>start({memory:path.join(dir,'last.json'),models,pictures,depth:false,outline:{prepare:async()=>false,file:()=>null,names:[]},atlas:{valid:()=>false,get:async()=>null},...more,...o})};
}
const watch=async(app,lang='en')=>{const stop=new AbortController(),r=(await fetch(app.url+'live?lang='+lang,{signal:stop.signal})).body.getReader(),hello=JSON.parse(/event: hello\ndata: (.*)\n/.exec(new TextDecoder().decode((await r.read()).value))[1]);
  return {hello,air:id=>fetch(app.url+'air',{method:'POST',headers:{'content-type':'application/json',origin:new URL(app.url).origin},body:JSON.stringify({id,language:'en'})}),leave:()=>stop.abort()}};
test('A returning viewer sees at once what was ready and never seen; what was seen only the writers hear of',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-back-'));let app;
  try{
    const one=station(dir);app=await one.run();let v=await watch(app);await tick(120);
    const first=app.flow.snapshot().steps;assert.ok(first.length>=6);assert.equal(v.hello.steps.length,0);
    await v.air(first[0].id);await v.air(first[1].id);await v.air(first[2].id);await tick(80);
    const unseen=app.flow.snapshot().steps.filter(s=>s.id>first[2].id).map(s=>s.say),opening=first[0].say;v.leave();app.close();
    const two=station(dir);app=await two.run();v=await watch(app);
    assert.deepEqual(v.hello.steps.map(s=>s.say),unseen.slice(0,9));assert.ok(v.hello.steps.every(s=>s.era===0));
    assert.ok(!v.hello.steps.some(s=>first.slice(0,3).some(f=>f.say===s.say)));await tick(60);
    assert.ok(!two.log.some(([w])=>w==='hand'),'nobody has to open');assert.equal(app.flow.journey().length,0,'nothing of it is in a saved journey');
    let aired=0;while(!two.log.some(([w])=>w==='mind')&&aired<v.hello.steps.length){await v.air(v.hello.steps[aired++].id);await tick(30)}
    const [,asked,effort]=two.log.find(([w])=>w==='mind');
    assert.deepEqual(asked.toldSoFar.slice(0,2).map(s=>s.say),first.slice(1,3).map(s=>s.say),'the end of the last run');assert.ok(!asked.toldSoFar.some(s=>s.say===opening),'but not what was written for the hour of the opening');
    assert.equal(effort,undefined);assert.equal(app.flow.journey().length,aired);
    assert.ok(!read(path.join(dir,'last.json')).ahead.some(s=>s.say===unseen[0]),'seen now, so not shown a third time');
    v.leave();app.close();app=null;
  }finally{app?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('A prompt, a typed line and a start from an empty screen leave the kept scenes out',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-line-')),file=path.join(dir,'last.json'),version=JSON.parse(fs.readFileSync(new URL('../../../package.json',import.meta.url),'utf8')).version;let app;
  const fill=()=>write(file,pack({ahead:[1,2,3,4,5].map(i=>scene(i)),seen:[scene(8)]},{...keep,version})),says=()=>app.flow.snapshot().steps.map(s=>s.say),old=/^Sentence number/;
  try{
    fill();app=await station(dir).run({say:'what is a sextant'});let v=await watch(app);assert.equal(v.hello.steps.length,0);await tick(80);assert.ok(!says().some(s=>old.test(s)));assert.ok(!read(file).ahead.some(s=>old.test(s.say)));v.leave();app.close();
    fill();app=await station(dir).run();v=await watch(app);assert.equal(v.hello.steps.length,5);await app.flow.say('something else');await tick(60);assert.ok(!says().some(s=>old.test(s)));assert.ok(!read(file).ahead.some(s=>old.test(s.say)));v.leave();app.close();
    fill();const before=fs.readFileSync(file,'utf8');app=await station(dir).run({memory:null});v=await watch(app);assert.equal(v.hello.steps.length,0);await tick(60);assert.equal(fs.readFileSync(file,'utf8'),before,'--fresh neither reads nor writes it');v.leave();
  }finally{app?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('A scene that has its photograph and waits for something to be built is kept as a plain picture',()=>{
  const parts={mech:'a lock',part:'bolt',build:'x',solid:'x',solidOf:'picture',form:'x'},[kept]=pack({ahead:[scene(1,{...parts,done:undefined})]},keep).ahead;
  for(const k of Object.keys(parts))assert.ok(!(k in kept),k);assert.equal(kept.photo.id,'photo1');assert.equal(kept.done,true);
  assert.equal(pack({ahead:[scene(1,{mech:'a lock',mechanism:{text:'t'}})]},keep).ahead[0].mech,'a lock','a finished one stays what it is');
});
test('Kept scenes come back in the language the page asks for; the others wait in the file until they expire',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-lang-')),file=path.join(dir,'last.json'),version=JSON.parse(fs.readFileSync(new URL('../../../package.json',import.meta.url),'utf8')).version;let app;
  const ru=[1,2].map(i=>scene(i,{say:'Стрелка идёт ровно, круг '+i+'.'})),en=[3,4,5].map(i=>scene(i)),lies=()=>read(file).ahead.map(s=>s.say);
  try{
    write(file,pack({ahead:[...ru,...en,scene(6,{say:'Старая сцена.',made:Date.now()-8*day})],seen:[]},{...keep,version}));const whole=fs.readFileSync(file,'utf8');
    app=await station(dir).run();app.close();assert.equal(fs.readFileSync(file,'utf8'),whole,'a start nobody watched changes nothing');
    app=await station(dir).run();let v=await watch(app,'en-GB');assert.deepEqual(v.hello.steps.map(s=>s.say),en.map(s=>s.say));
    await app.flow.say('something else');await tick(60);assert.deepEqual(lies().filter(s=>/\p{Script=Cyrillic}/u.test(s)),ru.map(s=>s.say),'a line clears only what it could have shown; the expired one is gone');v.leave();app.close();
    app=await station(dir).run();v=await watch(app,'ru');assert.deepEqual(v.hello.steps.map(s=>s.say),ru.map(s=>s.say));v.leave();
  }finally{app?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
