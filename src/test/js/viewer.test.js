import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {screenOf,paceOf,expected,reading} from '../../main/js/core/viewer.js';
import {stands} from '../../main/js/core/interests.js';
import {channel,start} from './closing.js';
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));

test('The screen is told to the writers only in known words and clamped numbers; anything else is dropped',()=>{
  assert.deepEqual(screenOf({shape:'phone-upright',input:'touch',words:9.4,names:0,calm:true}),{shape:'phone, upright',input:'touch',sentenceWords:9,namesOnAThing:0,lessMotion:true});
  assert.deepEqual(screenOf({shape:'wide',input:'pointer',words:999,names:-3}),{shape:'wide desktop',input:'pointer',sentenceWords:40,namesOnAThing:0});
  assert.deepEqual(screenOf({shape:'phone-side',words:1}),{shape:'phone, on its side',sentenceWords:3});
  // What could tell who the viewer is never passes, whatever it is called.
  const garbage={shape:'iPhone 15 Pro',input:'stylus',words:'12',names:'4',calm:'yes',userAgent:'Mozilla/5.0',width:1179,height:2556,timeZone:'Europe/Berlin',locale:'de-DE',__proto__:{shape:'tablet'}};
  assert.equal(screenOf(garbage),null);
  for(const bad of [null,undefined,'desktop',42,[{shape:'desktop'}],{words:NaN,names:Infinity}])assert.equal(screenOf(bad),null);
  const out=screenOf({shape:'tablet',input:'touch',words:12,names:6,calm:true,userAgent:'x',width:800});
  assert.deepEqual(Object.keys(out).sort(),['input','lessMotion','namesOnAThing','sentenceWords','shape']);
});

test('A sentence takes about the same time in every script',()=>{
  const told={en:'Four boats fight the wind while Mount Fuji stands still and small behind the great wave.',ja:'四艘の舟が風と闘い、大波の向こうに富士山が小さく静かに立っている。',zh:'四条小船与狂风搏斗，巨浪背后的富士山显得渺小而宁静，一动不动。',ko:'배 네 척이 바람과 싸우는 동안, 큰 파도 뒤로 후지산이 작고 고요하게 서 있다.'};
  assert.equal(reading(told.en),told.en.length);assert.equal(reading(undefined),0);
  for(const [l,say] of Object.entries(told)){assert.ok(Math.abs(expected({say})/expected({say:told.en})-1)<.15,l+': '+expected({say})+' s, in English '+expected({say:told.en}));assert.ok(Math.abs(stands({say})/stands({say:told.en})-1)<.15,l)}
  // The page counts by the same function, and by nothing else.
  assert.doesNotMatch(fs.readFileSync(new URL('../../main/webapp/main.js',import.meta.url),'utf8'),/say\.length\s*\*/);
});
test('The pace is unknown until three scenes are behind, then read from the last six',()=>{
  const at=(seconds,acts=0,expected=7)=>({seconds,expected,acts});
  assert.equal(paceOf([]),null);assert.equal(paceOf([at(3),at(3)]),null);
  assert.deepEqual(paceOf([at(3),at(2),at(4)]),{pace:'hurries',secondsPerScene:3});
  assert.deepEqual(paceOf([at(20),at(16),at(30),at(18)]),{pace:'lingers',secondsPerScene:19});
  assert.equal(paceOf([at(8,2),at(9,1),at(7,1)]).pace,'lingers','a viewer who presses and zooms while reading lingers');
  assert.equal(paceOf([at(7),at(8),at(6)]).pace,'steady');
  assert.equal(paceOf([at(3,1),at(3,2),at(3,1)]).pace,'steady','quick but busy with the scene is no hurry');
  // Only the last six count: an old hurry is forgotten.
  assert.equal(paceOf([at(2),at(2),at(2),at(2),at(20),at(20),at(20),at(20),at(20),at(20)]).pace,'lingers');
});

// A channel whose writers only note what they are asked.
function studio(){
  const log={mind:[],hand:[]};let n=0;
  const row=o=>JSON.stringify({see:'rye',focus:'f'+ ++n,say:'A sentence of some length about rye bread '+n,...o})+'\n';
  const models={close(){},role:({name})=>({warm(){},forget(){},retune(){},async ask(input,{text=()=>{}}={}){
    if(name!=='mind'&&name!=='hand')return '{}';
    log[name].push(JSON.parse(input));const out=name==='hand'?row()+row():Array.from({length:5},()=>row()).join('');text(out);return out;
  }})};
  const pictures={search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id};
  return {log,open:extra=>channel({models,pictures,publish(){},brands:async()=>null,reserve:20,batch:5,...extra})};
}

test('Each writer that makes scenes hears the screen and the pace at its next ask, and a saved journey carries neither',async()=>{
  const s=studio(),c=s.open();
  const real=Date.now;let clock=real();Date.now=()=>clock;
  try{
    c.connect('en');await tick(30);
    assert.ok(s.log.hand.length);assert.equal(s.log.hand[0].viewerScreen,undefined,'nothing is told before the page has measured');
    c.viewer({shape:'phone-upright',input:'touch',words:8,names:0,calm:true});
    // The viewer skips through four scenes of one reply, two seconds each.
    const ids=c.snapshot().steps.map(x=>x.id);
    for(const id of ids.slice(0,5)){c.air(id);clock+=2000}
    await tick(30);
    const mind=s.log.mind.at(-1);
    assert.deepEqual(mind.viewerScreen,{shape:'phone, upright',input:'touch',sentenceWords:8,namesOnAThing:0,lessMotion:true});
    // The phone is turned: the next ask has it.
    c.viewer({shape:'phone-side',input:'touch',words:14,names:4});
    await c.say('tell me about rye');await tick(30);
    const hand=s.log.hand.at(-1);
    assert.equal(hand.viewerScreen.shape,'phone, on its side');assert.equal(hand.viewerScreen.lessMotion,undefined);assert.deepEqual(hand.viewerPace,{pace:'hurries',secondsPerScene:2});
    assert.deepEqual(s.log.mind.at(-1).viewerPace,{pace:'hurries',secondsPerScene:2},'Mind, who thinks on from the answer, hears it too');
    // Garbage keeps what was known and adds nothing.
    c.viewer({userAgent:'Mozilla/5.0',width:812});await c.say('and wheat?');await tick(30);
    assert.equal(s.log.hand.at(-1).viewerScreen.shape,'phone, on its side');assert.ok(!JSON.stringify(s.log.hand.at(-1)).includes('Mozilla'));
    // What was seen, as a journey would carry it: no trace of the screen or the pace.
    const kept=JSON.stringify(c.journey());
    assert.ok(kept.length>100);
    for(const word of ['viewerScreen','viewerPace','phone','sentenceWords','namesOnAThing','lessMotion','hurries','secondsPerScene'])assert.ok(!kept.includes(word),word);
  }finally{Date.now=real;c.close()}
});

test('A scene left because the viewer spoke, or one that waited for the writer, is not counted as their pace',async()=>{
  const s=studio(),c=s.open();
  const real=Date.now;let clock=real();Date.now=()=>clock;
  try{
    c.connect('en');await tick(30);
    const first=c.snapshot().steps.map(x=>x.id);c.air(first[0]);clock+=40000;
    // They spoke: the next scene belongs to another reply.
    await c.say('something else');await tick(30);
    const next=c.snapshot().steps.filter(x=>x.id>first[0]).map(x=>x.id);
    c.air(next[0]);clock+=3000;c.air(next[1]);clock+=3000;await c.say('more');await tick(30);
    assert.equal(s.log.hand.at(-1).viewerPace,undefined,'one counted scene is not yet a pace');
  }finally{Date.now=real;c.close()}
});

test('The page reports its screen to the server, which passes only known values to the writers',async()=>{
  const asked=[];
  const models={close(){},role:({name})=>({warm(){},forget(){},retune(){},async ask(input,{text=()=>{}}={}){if(name==='hand')asked.push(String(input));text('');return ''}})};
  const app=await start({memory:null,models,depth:false,outline:{prepare:async()=>false,file:()=>null,names:[]},atlas:{valid:()=>false,get:async()=>Buffer.alloc(0)},
    pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id}});
  const origin=new URL(app.url).origin,post=(p,body)=>fetch(app.url+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
  try{
    assert.equal((await post('viewer',{shape:'desktop',input:'pointer',words:22,names:9,userAgent:'Mozilla/5.0 (Macintosh)',width:1512,height:982,timeZone:'Asia/Tokyo',language:'ja-JP'})).status,204);
    assert.equal((await post('viewer',null)).status,204);assert.equal((await post('viewer',[1,2])).status,204);
    assert.equal((await fetch(app.url+'viewer',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.com'},body:'{}'})).status,403,'another site may not speak for the viewer');
    assert.equal((await post('say',{input:'hello'})).status,204);await tick(40);
    const said=asked.find(a=>a.includes('viewerScreen'));assert.ok(said,'the writer heard the screen');
    assert.deepEqual(JSON.parse(said).viewerScreen,{shape:'desktop',input:'pointer',sentenceWords:22,namesOnAThing:9});
    for(const word of ['Mozilla','Macintosh','1512','982','Tokyo','ja-JP'])assert.ok(!said.includes(word),word);
  }finally{app.close()}
});
