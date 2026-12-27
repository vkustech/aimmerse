// The checker of a sculpted form: what it lets through, what it refuses and how it says why, and how an answer is mended.
import './home.js';
import {program} from './program.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {parse,glsl,value,shape} from '../../main/js/extensions/builders/drivers/shape.js';
import {channel,codex} from './closing.js';
import {api} from '../../main/js/extensions/writers/index.js';

const why=source=>{try{parse(source)}catch(error){return error.message}assert.fail('was let through: '+source)};
test('Every scalar built-in of the language the page compiles is let through, written as that language has it',()=>{
  const cases={'tanh(a)':['tanh(clamp(a,-20.,20.))',Math.tanh(.3)],'sinh(a)':['sinh(clamp(a,-20.,20.))',Math.sinh(.3)],'cosh(a)':['cosh(clamp(a,-20.,20.))',Math.cosh(.3)],
    'asin(a)':['asin(clamp(a,-1.,1.))',Math.asin(.3)],'acos(a)':['acos(clamp(a,-1.,1.))',Math.acos(.3)],'asinh(a)':['asinh(a)',Math.asinh(.3)],'acosh(1+a)':['acosh(max((1.+a),1.))',Math.acosh(1.3)],'atanh(a)':['atanh(clamp(a,-.9999,.9999))',Math.atanh(.3)],
    'exp2(a)':['exp2(clamp(a,-80.,28.))',2**.3],'log2(a)':['log2(max(abs(a),1e-6))',Math.log2(.3)],'inversesqrt(a)':['inversesqrt(max(abs(a),1e-6))',1/Math.sqrt(.3)],
    'ceil(a)':['ceil(a)',1],'trunc(-a)':['trunc((-a))',0],'round(a+.4)':['floor((a+0.4)+.5)',1],'roundEven(2.5)':['roundEven(2.5)',2],'radians(180)':['radians(180.)',Math.PI],'degrees(pi)':['degrees(3.14159265)',180]};
  for(const [source,[code,worth]] of Object.entries(cases)){
    const tree=parse(source);assert.equal(glsl(tree),code);assert.ok(Math.abs(value(tree,{a:.3,b:.5,t:1})-worth)<1e-9,source);
  }
  assert.equal(value(parse('roundEven(3.5)'),{}),4);
});
test('The added built-ins stay finite where the language leaves them undefined, and take one argument',()=>{
  for(const e of ['sinh(1000)','cosh(-1000)','tanh(1e30)','asin(2)','acos(-2)','acosh(0)','atanh(1)','atanh(-1)','exp2(1e9)','log2(0)','inversesqrt(0)'])assert.ok(Number.isFinite(value(parse(e),{})),e);
  assert.match(why('tanh(a,b)'),/Wrong arguments for tanh at character 1.*it takes 1 argument, here it has 2/);
});
test('What the language has beyond scalars, and everything else, is refused as before',()=>{
  for(const e of ['texture(a)','dFdx(a)','vec3(a)','a;b','a.x','a[0]','gl_Position','constructor(a)','__proto__','toString()','a?b:t','a<b?1:0','a<b<t','a==b','a!=b','a<','<a','a<>b','a^2','a=b'])why(e);
  assert.throws(()=>parse('a+'.repeat(1500)+'a'),/too complex/);assert.throws(()=>parse('a'.repeat(6001)),/too long/);
});
test('A refusal names the place and what is allowed there',()=>{
  assert.equal(why('mix(mix(a,b,step(.4,b)),cos(a)'),'Expected ) near the end after "x(a,b,step(.4,b)),cos(a)": mix( opened at character 1 ("mix(mix(a,b,step(.4,b)),") is not closed; so far it has 2 of 3 arguments');
  assert.match(why('a+mix(a,cos(b))*2'),/^Wrong arguments for mix at character 3, in ".*": it takes 3 arguments, here it has 2 and closes at character 15$/);
  assert.match(why('cos()'),/cos at character 1.*takes 1 argument, here it has none/);
  assert.match(why('2*(a,b)'),/near , at character 5.*holds one value/);
  assert.match(why('sin(a^2)'),/near \^ at character 6.*a power is pow\(u,v\)/);assert.match(why('a^2'),/a power is pow/);
  assert.match(why('a>b?1:0'),/no conditions.*p\?u:v is mix\(v,u,p\)/);assert.match(why('.2<b<.4'),/Two comparisons in a row, near < at character 5.*\(l<u\)\*\(u<h\)/);
  assert.match(why('.27*y'),/^Unknown name y at character 5.*cannot use another one.*Allowed: the values a, b, t, pi and the functions sin .*tanh/);
  assert.match(why('ceilplaceholder(a)'),/^Unknown name ceilplaceholder at character 1.*Allowed: /);
  assert.match(why('a+b)'),/^Unexpected \) at character 4.*one \) too many/);assert.match(why('a*'),/^Expected a value near the end/);assert.match(why('sin a'),/^Expected \( after sin/);
});
test('A comparison is worth 1 or 0, on the edge too, and binds weaker than arithmetic',()=>{
  const at=(e,a,b=.5)=>value(parse(e),{a,b,t:1});
  for(const a of [.4,.5,.6])for(const [sign,f] of [['<',(x,y)=>x<y],['>',(x,y)=>x>y],['<=',(x,y)=>x<=y],['>=',(x,y)=>x>=y]])assert.equal(at('a'+sign+'b',a),+f(a,.5),a+sign);
  assert.equal(at('a+1>b*2',.2),1);assert.equal(at('a*(b<.6)+2',.25),2.25);assert.equal(at('mix(3,4,a>b)',.6),4);assert.equal(at('-a<b',.1),1);assert.equal(at('(.2<a)*(a<.4)',.3),1);
  assert.equal(glsl(parse('a>=b')),'step(b,a)');assert.equal(glsl(parse('a<=b')),'step(a,b)');assert.equal(glsl(parse('a>b')),'(1.-step(a,b))');assert.equal(glsl(parse('a<b')),'(1.-step(b,a))');
});
test('Characters that nobody sees and signs of print do not spoil an expression',()=>{
  for(const c of ['\u200b','\u200c','\u200d','\u2060','\ufeff','\u00ad','\u200b\u200b'])assert.equal(glsl(parse('.032*sin(211*f'+c+'loor(4000*b))')),glsl(parse('.032*sin(211*floor(4000*b))')));
  assert.equal(glsl(parse('a\u00a0−\u202fb × π')),'(a-(b*3.14159265))');assert.equal(glsl(parse('a≤b')),'step(a,b)');
});
test('No expression of a hostile shape takes the reader more than a moment',()=>{
  for(const s of ['<','a<','(a<','a<b*','<=','(','\u200b','−','a>b+','min(a<b,'])for(const n of [6000,300000]){const text=s.repeat(n/s.length),t=performance.now();why(text);assert.ok(performance.now()-t<500,s)}
});
test('All faults of an answer are told together, each with its expression',()=>{
  assert.throws(()=>shape({x:'tan(a',y:'b',z:'.3*y',c:undefined}),error=>/^"x": Expected \).*"z": Unknown name y.*"c": An expression is missing$/.test(error.message));
  assert.throws(()=>shape(undefined),/no JSON object with x, y, z and c/);
});

const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms)),good='{"x":"2*a-1","y":"b-.5","z":"0","c":"1"}',bad='{"x":"2*a-1","y":"mix(a,b)","z":"0","c":"1"}';
async function sculpted(answers,keeps){
  const all=[],patches=[],row=JSON.stringify({focus:'Trust',say:'An idea no camera can show.'})+'\n';
  const models={close(){},role:({name})=>({warm(){},async ask(input,{effort,talk,text}={}){
    if(name==='hand'){if(JSON.parse(input).viewerSays)text(row);return ''}
    if(name!=='shape')return '';
    if(keeps)talk.kept=true;all.push({input,effort,talk});return answers[all.filter(a=>a.talk===talk).length-1]??bad;
  }})};
  const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish:(e,d)=>{if(e==='patch')patches.push(d.patch)},brands:async()=>null});
  c.connect('en');await tick(10);await c.say('trust');await tick(80);c.close();
  // Each talk is one asking for the form, with its mending.
  return {asked:all.filter(a=>a.talk===all[0].talk),talks:new Set(all.map(a=>a.talk)).size,patches};
}
test('A refused form is mended once, at low effort, in the conversation it was written in',async()=>{
  const {asked,patches}=await sculpted([bad,good],true);
  assert.equal(asked.length,2);assert.deepEqual(asked.map(a=>a.effort),['low','low']);
  assert.match(asked[0].input,/^Subject: Trust/);assert.match(asked[1].input,/^Your previous answer failed: "y": Wrong arguments for mix at character 1/);
  assert.ok(patches.some(p=>p.shape?.glsl),'the mended form is shown');
  const never=await sculpted([bad,bad,good],true);assert.equal(never.asked.length,2,'and only once');assert.ok(!never.patches.some(p=>p.shape?.glsl));
});
test('A scene with nothing to photograph has its form asked for once, not by two at the same time',async()=>{
  assert.equal((await sculpted([good],true)).talks,1);
});
test('A writer that keeps no conversation is told the subject again with the reason, and broken JSON is called that',async()=>{
  const {asked}=await sculpted(['{"x":"a" "y":"b"}',good],false);
  assert.equal(asked.length,2);assert.match(asked[1].input,/^Subject: Trust[^]*Your previous answer failed: it is not valid JSON/);
});
test('Codex mends in the same thread; two conversations at once stay apart',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-codex-')),cli=path.join(dir,'codex'),told=path.join(dir,'told'),script=path.join(dir,'server.cjs');
  program(cli,script);
  fs.writeFileSync(script,`const fs=require('fs');let n=0;const say=m=>console.log(JSON.stringify(m));
require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l);
  if(m.method==='thread/start')return say({id:m.id,result:{thread:{id:'t'+ ++n,environments:[]}}});
  if(m.method==='turn/start'){const threadId=m.params.threadId;fs.appendFileSync(${JSON.stringify(told)},threadId+' '+m.params.input[0].text+'\\n');say({id:m.id,result:{turn:{id:'u'}}});
    say({method:'item/agentMessage/delta',params:{threadId,delta:'ok'}});return say({method:'turn/completed',params:{threadId,turn:{status:'completed'}}})}
  if(m.id!==undefined)say({id:m.id,result:{}})})`);
  const m=codex.models({cli});
  try{
    const r=m.role({name:'shape',model:'x',system:'s',spare:2}),one={},two={};
    await Promise.all([r.ask('one',{talk:one}),r.ask('two',{talk:two})]);await r.ask('one again',{talk:one});await r.ask('two again',{talk:two});await r.ask('alone');
    const by=Object.fromEntries(fs.readFileSync(told,'utf8').trim().split('\n').map(l=>[l.slice(l.indexOf(' ')+1),l.split(' ')[0]]));
    assert.equal(by['one again'],by.one);assert.equal(by['two again'],by.two);assert.equal(new Set([by.one,by.two,by.alone]).size,3);assert.ok(one.kept);
  }finally{m.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('An endpoint is sent the conversation when an answer is mended, and nothing of it afterwards',async()=>{
  const asked=[],server=http.createServer(async(req,res)=>{let raw='';for await(const p of req)raw+=p;asked.push(JSON.parse(raw).messages);res.end('data: '+JSON.stringify({choices:[{delta:{content:'ok'}}]})+'\n\n')});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const r=api.models({url:'http://127.0.0.1:'+server.address().port+'/v1',writer:'w'}).role({name:'shape',system:'s'}),talk={};
    await r.ask('one',{talk});await r.ask('again',{talk});await r.ask('two',{talk:{}});
    assert.deepEqual(asked.map(m=>m.map(x=>x.content)),[['s','one'],['s','one','ok','again'],['s','two']]);
  }finally{server.close();server.closeAllConnections()}
});
