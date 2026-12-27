// What the viewer cares about: what feeds it and what never does, how it fades, whose hand it is under, and who hears of it.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {start} from './closing.js';
import {unanswered} from './shut.js';
import {studio,row,tick} from './stand-ins.js';
import {keeper,plain,same,stands,worth} from '../../main/js/core/interests.js';
const day=864e5,folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'flow-interests-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
const lies=file=>JSON.parse(fs.readFileSync(file,'utf8')),names=k=>k.shown().subjects.map(s=>s.subject);

test('a subject fades by half in thirty days, is fed again under one name, and the weakest go first',t=>{
  const file=path.join(folder(t),'interests.json');let clock=new Date(2026,2,1,12).getTime();const k=keeper({file,now:()=>clock});
  k.feed('The Great Wave off Kanagawa','typed');assert.deepEqual(lies(file),{on:true,subjects:[{subject:'The Great Wave off Kanagawa',weight:3,fed:'2026-03-01'}]});
  if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o600);assert.deepEqual(fs.readdirSync(path.dirname(file)),['interests.json'],'no lock and no part is left');
  const strength=()=>k.shown().subjects[0]?.strength;
  assert.equal(strength(),'strong');clock+=30*day;assert.equal(strength(),'some');clock+=30*day;assert.equal(strength(),'faint');
  k.feed('Great Wave','pressed');assert.deepEqual(lies(file).subjects,[{subject:'The Great Wave off Kanagawa',weight:2.75,fed:'2026-04-30'}]);
  k.feed('great wave','hurried');assert.deepEqual(lies(file).subjects[0],{subject:'The Great Wave off Kanagawa',weight:2.25,fed:'2026-04-30'},'hurrying past is no feeding');
  clock+=400*day;assert.deepEqual(k.shown().subjects,[]);assert.equal(k.told(),undefined);
  k.feed('Rye','hurried');assert.deepEqual(k.shown().subjects,[],'nothing is kept only to speak against it');
  for(let i=0;i<70;i++)k.feed('Subject number '+i,i<5?'lingered':'typed');
  assert.equal(names(k).length,60);assert.ok(!names(k).some(s=>/ [0-4]$/.test(s)),'the weakest went');assert.equal(k.told().length,10);
  for(let i=0;i<9;i++)k.feed('Bread','typed');assert.equal(k.told()[0],'Bread');assert.equal(lies(file).subjects[0].weight,8,'no subject grows for ever');
  assert.ok(!k.told(['The bread']).includes('Bread'),'what the stream is about now need not be told');
  assert.ok(same('Vienna','vienna')&&!same('Vienna','Metro of Vienna')&&!same('',''));
});
test('an address, a path, a file, a long number, a moment or a whole sentence is no subject',()=>{
  for(const bad of ['https://shop.example/a','www.example.org','example.org','me@example.org','/Users/someone/notes','src/main/js','C:\\notes','report-final.pdf','README','10.0.0.1','+49 1512345678','Oslo tonight','Вечер сегодня','x','12',null,{},'one two three four five six seven eight nine','a'.repeat(61)])assert.equal(plain(bad),undefined,String(bad));
  for(const good of ['The Great Wave','J.S. Bach','AC/DC','St. Petersburg','Часы','東京の地下鉄','World War II','1984 (novel)'])assert.equal(plain(good),good);
});
test('a broken or foreign file is an empty list, and only subjects are read from it',t=>{
  const file=path.join(folder(t),'interests.json');
  for(const text of ['{"on":','[]','null','{"subjects":7}'])fs.writeFileSync(file,text),assert.deepEqual(keeper({file}).shown(),{allowed:true,on:true,subjects:[]});
  fs.writeFileSync(file,JSON.stringify({on:true,subjects:[{subject:'Rye',weight:2,fed:'2999-01-01'},{subject:'https://a.example/',weight:2,fed:'2026-01-01'},{subject:'Oats',weight:'9',fed:'2026-01-01'},{subject:'Wheat',weight:2,fed:'x'},null]}));
  assert.deepEqual(names(keeper({file})),['Rye']);
});
test('two instances on one folder lose nothing of each other\'s, in one process or in several',async t=>{
  const dir=folder(t),file=path.join(dir,'interests.json'),a=keeper({file}),b=keeper({file});
  a.feed('Rye','typed');b.feed('Oats','typed');a.feed('Wheat','typed');assert.deepEqual(names(a).sort(),['Oats','Rye','Wheat']);b.forget('Rye');assert.deepEqual(names(a).sort(),['Oats','Wheat']);
  // While another one writes, a change waits; the end of the run waits for it a little.
  fs.writeFileSync(file+'.lock','');a.feed('Barley','typed');assert.ok(names(a).includes('Barley')&&!names(b).includes('Barley'));fs.rmSync(file+'.lock');await tick(90);assert.ok(names(b).includes('Barley'));
  fs.writeFileSync(file+'.lock','');fs.utimesSync(file+'.lock',new Date(Date.now()-9000),new Date(Date.now()-9000));b.feed('Millet','typed');b.close();assert.ok(names(a).includes('Millet'),'a lock left by a crash is taken away');
  b.clear();
  const module=JSON.stringify(new URL('../../main/js/core/interests.js',import.meta.url).href),run=n=>once(spawn(process.execPath,['--input-type=module','-e',`const {keeper}=await import(${module});const k=keeper({file:${JSON.stringify(file)}});for(let i=0;i<12;i++){k.feed('Grain ${n} '+'abcdefghijkl'[i],'typed');await new Promise(r=>setTimeout(r,3))}k.close()`],{stdio:'inherit'}),'exit');
  await Promise.all(['one','two','three'].map(run));assert.equal(names(a).length,36);assert.deepEqual(fs.readdirSync(dir),['interests.json']);
});
test('off adds nothing, tells nothing and empties nothing; the owner\'s no is for good; --fresh leaves the file alone',t=>{
  const file=path.join(folder(t),'interests.json'),k=keeper({file});k.feed('Rye','typed');
  k.remember(false);k.feed('Oats','typed');assert.equal(k.told(),undefined);assert.deepEqual(k.shown(),{allowed:true,on:false,subjects:[{subject:'Rye',strength:'strong'}]});
  assert.equal(keeper({file}).shown().on,false,'kept like the other settings');k.remember(true);assert.deepEqual(k.told(),['Rye']);
  const before=fs.readFileSync(file,'utf8'),no=keeper({file,allowed:false});assert.equal(no.feed('Oats','typed'),false);no.clear();no.remember(false);assert.equal(no.told(),undefined);assert.deepEqual(no.shown(),{allowed:false,on:false,subjects:[]});assert.equal(fs.readFileSync(file,'utf8'),before);
  const fresh=keeper({file,fresh:true});assert.equal(fresh.told(),undefined);fresh.feed('Oats','typed');fresh.remember(false);assert.deepEqual(names(fresh),['Oats']);assert.equal(fs.readFileSync(file,'utf8'),before);
  fresh.clear();assert.deepEqual(lies(file),{on:true,subjects:[]},'what the viewer wants forgotten is forgotten everywhere');
});
test('a --fresh run of a viewer who has switched remembering off gathers and tells nothing',t=>{
  const file=path.join(folder(t),'interests.json');keeper({file}).remember(false);const k=keeper({file,fresh:true});k.feed('Rye','typed');
  assert.deepEqual(k.shown(),{allowed:true,on:false,subjects:[]});assert.equal(k.told(),undefined);k.remember(true);k.feed('Rye','typed');assert.deepEqual(k.told(),['Rye'],'until they switch it on');assert.equal(lies(file).on,false,'for this run only');
});
test('a name written with a dot is a subject, a file or a site is not',()=>{
  for(const good of ['Node.js','Vue.js','St.Petersburg','Mt.Fuji','history of Node.js'])assert.equal(plain(good),good);
  for(const bad of ['main.js','App.js','node.js.org','src/node.js','Example.org','St.Petersburg.pdf','report.Final.txt'])assert.equal(plain(bad),undefined,bad);
});
test('the lock of a run that has crashed costs no change, however young it is; one that somebody else has just made is left alone',t=>{
  const file=path.join(folder(t),'interests.json'),lock=file+'.lock',gone=spawnSync(process.execPath,['-e','']).pid;
  fs.writeFileSync(lock,String(gone));const k=keeper({file});k.feed('Rye','typed');k.close();assert.deepEqual(lies(file).subjects.map(s=>s.subject),['Rye']);
  fs.writeFileSync(lock,String(process.ppid));const held=keeper({file});held.feed('Oats','typed');assert.ok(fs.existsSync(lock),'one of a process that lives');fs.rmSync(lock);
  // Two find the same old lock; the other one has cleared it and made its own by the time this one takes it away.
  fs.writeFileSync(lock,'');const old=new Date(Date.now()-9000);fs.utimesSync(lock,old,old);const read=fs.readFileSync;let swapped=false;
  t.mock.method(fs,'readFileSync',(f,...a)=>{const said=read(f,...a);if(f===lock&&!swapped){swapped=true;fs.writeFileSync(lock+'.new',String(process.ppid));fs.renameSync(lock+'.new',lock)}return said});
  const late=keeper({file});late.feed('Wheat','typed');assert.ok(swapped);assert.equal(read(lock,'utf8'),String(process.ppid),'the new lock stands');assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(),['interests.json','interests.json.lock']);fs.rmSync(lock);late.close();held.close();
});
test('a forgotten subject does not come back by being looked at, only by the viewer\'s own word',t=>{
  const k=keeper({file:path.join(folder(t),'interests.json')});k.feed('Rye','typed');k.feed('Oats','typed');
  k.forget('Rye');k.feed('rye','lingered');assert.deepEqual(names(k),['Oats']);k.clear();k.feed('Oats','lingered');assert.deepEqual(names(k),[]);k.feed('Oats','pressed');assert.deepEqual(names(k),['Oats']);
});

// ---- the channel: which act feeds which subject
const recorder=told=>{const fed=[];return {fed,feed(s,kind){if(!plain(s))return false;fed.push([s,kind]);return true},told:recent=>told?.filter(x=>!recent?.includes(x))}};
const answers=(...rows)=>async(q,send)=>{send(rows.map(r=>row(r)).join(''))},five=async(q,send)=>{send(Array.from({length:5},()=>row()).join(''))};
async function clocked(run){const real=Date.now;let at=real();Date.now=()=>at;try{return await run(ms=>{at+=ms})}finally{Date.now=real}}
test('what is typed or pressed is kept as the subject the answering writer names, never as the line',async()=>{
  const interests=recorder(),s=studio({hand:async(q,send)=>{if(q.viewerSays)send(row({focus:'Rye bread',offers:[['The oven','show the oven']]})+row({focus:'Second thought'}));else if(q.viewerPressed)send(row({focus:'Stone ovens'}));else send(row({focus:'Winter light'}))},mind:five}),c=s.open({interests});
  c.connect('en');await tick(30);assert.deepEqual(interests.fed,[],'an opening is nobody\'s wish');
  await c.say('my secret line about bread for aunt Olga');await tick(20);assert.deepEqual(interests.fed,[['Rye bread','typed']]);
  const step=c.snapshot().steps.find(x=>x.focus==='Rye bread');c.air(step.id);await c.act({kind:'offer',id:step.id,index:0});await tick(30);assert.deepEqual(interests.fed.at(-1),['Stone ovens','pressed']);
  assert.ok(!JSON.stringify(interests.fed).includes('Olga'));c.close();
});
test('a mark, a dial and a zoom feed what they were on',async()=>{
  const interests=recorder(),s=studio({hand:answers({focus:'Rye bread',dial:{name:'People',min:1,max:8,step:1,at:2,ask:'for how many'}}),mind:five}),c=s.open({interests});c.connect('en');await c.say('bread');await tick(20);interests.fed.length=0;
  const step=c.snapshot().steps.find(x=>x.focus==='Rye bread');c.air(step.id);
  await c.act({kind:'marked',id:step.id,what:'sourdough'});assert.deepEqual(interests.fed.pop(),['sourdough','pressed']);
  await c.act({kind:'marked',id:step.id,what:'https://bakery.example/list'});assert.deepEqual(interests.fed.pop(),['Rye bread','pressed'],'an address is no subject; what it stood on is');
  await c.act({kind:'into',id:step.id});assert.deepEqual(interests.fed.pop(),['Rye bread','zoomed']);
  assert.ok(step.dial);await c.act({kind:'set',id:step.id,index:4});assert.deepEqual(interests.fed.pop(),['Rye bread','pressed']);
  c.close();
});
test('a scene held well beyond its time speaks for its subject, one hurried past against it; waiting and the settings say nothing',()=>clocked(async pass=>{
  // Maps are drawn by the page: such scenes are ready at once.
  const map={at:[38.7,-9.1],span:20},interests=recorder(),s=studio({hand:answers({focus:'Rye bread',map},{focus:'Oats',map}),mind:async(q,send)=>{send(Array.from({length:5},()=>row({map})).join(''))}}),c=s.open({interests,reserve:20});c.connect('en');await c.say('bread');await tick(60);interests.fed.length=0;
  const steps=c.snapshot().steps.filter(x=>x.era===c.snapshot().era),[a,b,d,e,f]=steps;assert.ok(steps.length>=6&&steps.every(x=>x.map&&x.done));
  const need=1000*(stands(a)*1.5+6);
  c.air(a.id);pass(need);c.air(b.id);assert.deepEqual(interests.fed,[['Rye bread','lingered']]);
  pass(1200);c.air(d.id);assert.deepEqual(interests.fed.at(-1),['Oats','hurried']);
  pass(need*2);c.covered();c.air(e.id);assert.equal(interests.fed.length,2,'the settings lay over it');
  pass(8000);c.air(f.id);assert.equal(interests.fed.length,2,'read at its own pace');
  pass(400000);c.air(steps[5].id);assert.equal(interests.fed.length,2,'nobody was there');c.close();
}));
test('a scene that stood because the next was not ready was not held',()=>clocked(async pass=>{
  let free;const interests=recorder(),s=studio({hand:answers({focus:'Rye bread'},{focus:'Oats'}),mind:async()=>{},shape:async(q,send)=>{await new Promise(r=>free=r);send('{"x":"2*a-1","y":"0.3*sin(6*pi*a+t)","z":"b-0.5","c":"0.8"}')}}),c=s.open({interests});
  c.connect('en');await c.say('bread');await tick(20);interests.fed.length=0;const [a,b]=c.snapshot().steps.filter(x=>x.era===c.snapshot().era);
  c.air(a.id);pass(90000);c.air(b.id);assert.deepEqual(interests.fed,[]);free?.();c.close();
}));
test('nothing is learned from an address, a picture the viewer brought, a live source or the weather',async t=>{
  const interests=recorder(),live={url:'https://mcp.shop.example/mcp',pictured:()=>false,open:async()=>info,call:async()=>[{id:'1',name:'Blue socks',price:3}]},info={host:'mcp.shop.example',name:'Shop',tools:[{name:'search_goods',input:{properties:{q:{type:'string'}}}}]};
  let hand;const s=studio({hand:async(q,send,signal)=>hand(q,send,signal),mind:five}),c=s.open({interests,source:live,info,fetcher:async()=>{throw Error('no network in tests')},register:async()=>[]});c.connect('en');await tick(20);
  hand=answers({focus:'The page about falcons'});const off=unanswered();t.after(off);await c.say('https://intranet.example/falcon what is this');await tick(30);off();assert.deepEqual(interests.fed,[],'an address');
  let page=c.snapshot().steps.find(x=>x.focus==='The page about falcons');c.air(page.id);await c.act({kind:'marked',id:page.id,what:'falcon team'});await c.act({kind:'into',id:page.id});assert.deepEqual(interests.fed,[],'nor anything done on what came of it');
  hand=async(q,send)=>{send(q.sourceAnswered?row({focus:'Woollen socks',fromSource:true}):JSON.stringify({need:{tool:'search_goods',args:{q:'socks'}}})+'\n')};await c.say('something warm for my feet');await tick(40);assert.ok(c.snapshot().steps.some(x=>x.focus==='Woollen socks'));assert.deepEqual(interests.fed,[],'a live source');
  hand=answers({focus:'A sleeping cat'});await c.show({picture:'own-picture-1',words:'what breed is it'});await tick(30);assert.deepEqual(interests.fed,[],'their picture');
  const own=c.snapshot().steps.find(x=>x.photo?.own);assert.ok(own);c.air(own.id);await c.say('and how old');await tick(30);assert.deepEqual(interests.fed,[],'a question beside it');
  hand=async(q,send)=>{send(q.webAnswered?row({focus:'Oslo skies'}):JSON.stringify({need:{weather:'Oslo'}})+'\n')};c.air(c.snapshot().steps.at(-1).id);await c.say('is it cold in Oslo');await tick(40);assert.ok(c.snapshot().steps.some(x=>x.focus==='Oslo skies'));assert.deepEqual(interests.fed,[],'the weather');
  // Something else altogether is theirs to like again.
  const other=c.snapshot().steps.at(-1);c.air(other.id);hand=answers({focus:'Quicksort'});await c.say('how does quicksort work');await tick(30);assert.deepEqual(interests.fed,[['Quicksort','typed']]);c.close();
});
test('both writers hear the strongest, and nothing when there is nothing; the journey and the log carry none of it',async t=>{
  const lines=[];for(const k of ['log','warn','error'])t.mock.method(console,k,(...a)=>{lines.push(a.join(' '))});
  const s=studio({hand:answers({focus:'Rye bread'}),mind:five}),c=s.open({interests:recorder(['Falconry','Rye bread']),debug:true});c.connect('en');await tick(30);
  assert.deepEqual(s.of('hand')[0].said.viewerInterests,['Falconry','Rye bread']);
  await c.say('bread');await tick(30);assert.deepEqual(s.of('mind').at(-1).said.viewerInterests,['Falconry'],'what is on the screen now is not told as something liked');
  assert.ok(!s.log.some(a=>!['hand','mind'].includes(a.role)&&JSON.stringify(a.said).includes('Falconry')),'nobody else hears it');
  for(const x of c.snapshot().steps)c.air(x.id);const kept=JSON.stringify(c.journey());assert.ok(kept.length>100&&!/Falconry|nterests/.test(kept));assert.ok(!JSON.stringify(s.events).includes('Falconry'));assert.ok(lines.length&&!lines.join('\n').includes('Falconry'));c.close();
  const none=studio({hand:answers({}),mind:five}),d=none.open({interests:recorder()});d.connect('en');await tick(30);assert.ok(none.log.length&&none.log.every(a=>!('viewerInterests' in Object(a.said))));d.close();
});

test('the subject the writer names for the whole question is kept, the first scene\'s focus only where no line said what they want',async()=>{
  let subject;const interests=recorder(),s=studio({hand:async(q,send)=>send((q.viewerSays?JSON.stringify({wants:'Explain how a wristwatch keeps time, and not only how its hands move.',see:'wristwatch',...(subject?{subject}:{})})+'\n':'')+row({focus:'Balance wheel'})),mind:five}),c=s.open({interests});c.connect('en');
  subject='wristwatch';await c.say('how does a wristwatch keep time');await tick(20);assert.deepEqual(interests.fed.pop(),['wristwatch','typed']);
  for(subject of ['https://a.example/x','a whole long sentence of nine words is no subject',undefined]){await c.say('how does a wristwatch keep time');await tick(20);assert.deepEqual(interests.fed,[],String(subject))}
  c.close();
  const old=studio({hand:answers({focus:'Balance wheel'}),mind:five}),d=old.open({interests});d.connect('en');await d.say('how does a wristwatch keep time');await tick(20);d.close();assert.deepEqual(interests.fed,[['Balance wheel','typed']],'a writer that sends no such line');
});
test('where the writer leaves the subject out nothing of that turn is learned, by any act, until another subject begins',()=>clocked(async pass=>{
  const map={at:[38.7,-9.1],span:20},dial={name:'Hours',min:1,max:8,step:1,at:2,ask:'how long'},offers=[['Rest','how to rest']],line='why does my migraine come back every week',wants=(o={})=>JSON.stringify({wants:'Help with it.',...o})+'\n';
  const paths={
    line:async()=>{},zoom:(c,x)=>c.act({kind:'into',id:x.id}),mark:(c,x)=>c.act({kind:'marked',id:x.id,what:'aura'}),dial:async(c,x)=>{await c.act({kind:'set',id:x.id,index:4});await tick(20);await c.act({kind:'into',id:x.id})},
    offer:async(c,x)=>{await c.act({kind:'offer',id:x.id,index:0});await tick(20);const y=c.snapshot().steps.findLast(s=>s.focus==='A quiet room');assert.ok(y);c.air(y.id);await c.act({kind:'into',id:y.id})},
    hold:async(c,x)=>{pass(1000*(stands(x)*1.5+20));c.air(c.snapshot().steps.find(s=>s.id>x.id).id)},
    'close view':async(c,x)=>{assert.equal(await c.look(x.id,[.5,.5],undefined,true,[.3,.3,.3,.3]),'detail');await tick(20);const y=c.snapshot().steps.at(-1);c.air(y.id);await c.act({kind:'into',id:y.id})},
  };
  for(const merged of [false,true])for(const [name,act] of Object.entries(paths)){
    const view=name==='close view',photo={id:'dinner',url:'https://x.example/d.jpg',title:'D',author:'A',license:'CC0'},interests=recorder(),first={focus:'Dinner tonight',...(view?{see:'dinner'}:{map}),dial,offers};
    const s=studio({async hand(q,send){if(/quicksort/.test(q.viewerSays))send(wants({subject:'quicksort'})+row({focus:'Sorting',map}));else if(q.viewerSays)send(merged?row({...first,wants:'Help with it.'}):wants()+row(first));else if(q.viewerPressed||q.viewerSet||q.viewerZoomsInto)send(row({focus:'A quiet room',map}))},
      async mind(q,send){if(q.viewerSays)send(row({focus:'Migraine diary',map}))},async eye(q,send){send('{"pick":1,"core":[500,500],"true":"unclear"}\n')},async closer(q,send){send('{"box":[300,300,300,300],"name":"Plate","say":"A plate of rice."}\n')}},
      {search:async()=>[photo],file:async()=>import.meta.filename,share:({url,...rest})=>rest,address:id=>({id,url:photo.url}),size:()=>({w:4000,h:3000})}),c=s.open({interests,reserve:20});
    c.connect('en',{quiet:true});await c.say(line);const on=()=>c.snapshot().steps.find(x=>x.focus==='Dinner tonight');for(let t=0;t<200&&!(on()&&(!view||on().photo));t++)await tick(5);await tick(10);
    c.air(on().id);await act(c,on());await tick(20);assert.deepEqual(interests.fed,[],name);
    await c.say('how does quicksort work');await tick(20);assert.deepEqual(interests.fed,[['quicksort','typed']],name+': another subject');c.close();
  }
}));
test('a scene that a dial fills anew with such an answer is theirs from then on, though it began as another subject',async()=>{
  const map={at:[38.7,-9.1],span:20},interests=recorder(),s=studio({async hand(q,send){if(q.viewerSays)send('{"wants":"x","subject":"walking"}\n'+row({focus:'Walking',map,dial:{name:'Weight',min:40,max:90,step:1,at:60,ask:'for which weight'}}));if(q.viewerSet)send('{"wants":"x"}\n'+row({inPlace:true,focus:'Losing weight',say:'Eighty steps a minute at first.'}))},async mind(){}}),c=s.open({interests});
  c.connect('en',{quiet:true});await c.say('walking');await tick(20);const {id}=c.snapshot().steps.at(-1);c.air(id);await c.act({kind:'set',id,index:80});await tick(30);interests.fed.length=0;
  assert.equal(c.snapshot().steps.find(x=>x.id===id).focus,'Losing weight');await c.act({kind:'into',id});c.close();assert.deepEqual(interests.fed,[]);
});
test('after three scenes near what they like the stream writer is told to leave, for a dozen scenes; a typed line ends the count',async()=>{
  const map={at:[38.7,-9.1],span:20},s=studio({hand:answers({map}),mind:async(q,send)=>{send(Array.from({length:q.writeNext},()=>row({map})).join(''))}}),c=s.open({interests:recorder(['Falconry','Rye'])});
  c.connect('en');await tick(30);let i=0;for(;s.of('mind').length<6&&i<60;i++){const next=c.snapshot().steps.find(x=>x.id>c.snapshot().air);if(next)c.air(next.id);await tick(10)}
  const asks=s.of('mind').map(a=>a.said),told=asks.map(q=>[!!q.viewerInterests,!!q.interestsServed,q.writeNext]);
  assert.deepEqual(s.of('hand')[0].said.viewerInterests,['Falconry','Rye']);assert.deepEqual(told[0],[true,false,2],'one was the opening: two are left');
  const back=told.findIndex((t,k)=>k&&t[0]),away=asks.slice(1,back);assert.ok(back>1);assert.ok(away.every(q=>/^the stream has just stayed with what they like for 3 steps \(w\d+, w\d+, w\d+\)\. /.test(q.interestsServed)&&!q.viewerInterests&&q.writeNext===5));
  assert.equal(away.length,3,'fifteen scenes: the dozen, in whole batches');
  await c.say('bread');await tick(30);const after=s.log.filter(a=>a.said.viewerSays);assert.deepEqual(after.map(a=>a.role),['hand','mind']);assert.ok(after.every(a=>a.said.viewerInterests&&!a.said.interestsServed));assert.equal(after[1].said.writeNext,5);
  c.air(c.snapshot().steps.at(-1).id);await tick(30);assert.ok(!s.of('mind').at(-1).said.interestsServed,'an answer is never told to leave');c.close();
  const none=studio({hand:answers({}),mind:five}),d=none.open({interests:recorder()});d.connect('en');await tick(30);assert.ok(none.of('mind').every(a=>!a.said.interestsServed&&a.said.writeNext===5));d.close();
});

// ---- the server: across sessions, and the settings
function station(dir,more={}){
  const s=studio({hand:async(q,send)=>send(row({focus:q.viewerSays?'Rye bread':'Winter light'})),mind:five}),asked=s.log,models={close(){},role:spec=>({warm(){},forget(){},retune(){},async ask(input,o={}){
    const said=typeof input==='string'&&input[0]==='{'?JSON.parse(input):input;asked.push({role:spec.name,said});let out='';if(spec.name==='hand')out=row({focus:said.viewerSays?'Rye bread':'Winter light'});if(spec.name==='mind')out=Array.from({length:5},()=>row()).join('');o.text?.(out);return out||'{}'}})};
  return {asked,run:o=>start({memory:path.join(dir,'last.json'),models,depth:false,outline:{prepare:async()=>false,file:()=>null,names:[]},atlas:{valid:()=>false,get:async()=>null},pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},...more,...o})};
}
test('what was typed in one session is told in the next; the settings show it and take the three acts',async t=>{
  const dir=folder(t),file=path.join(dir,'interests.json'),one=station(dir);let app=await one.run();
  const post=body=>fetch(app.url+'setup',{method:'POST',headers:{'Content-Type':'application/json',Origin:new URL(app.url).origin},body:JSON.stringify(body)}).then(r=>r.json()).then(s=>s.interests);
  app.flow.connect('en');await app.flow.say('bread for aunt Olga');await tick(30);app.close();assert.deepEqual(lies(file).subjects.map(s=>s.subject),['Rye bread']);assert.ok(!fs.readFileSync(file,'utf8').includes('Olga'));
  const two=station(dir);app=await two.run();app.flow.connect('en');await tick(30);assert.deepEqual(two.asked.find(a=>a.said.viewerInterests)?.said.viewerInterests,['Rye bread']);
  assert.deepEqual((await (await fetch(app.url+'setup')).json()).interests,{allowed:true,on:true,subjects:[{subject:'Rye bread',strength:'strong'}]});
  assert.equal((await post({remember:'no'})).on,true,'only a plain yes or no');assert.deepEqual(await post({remember:false}),{allowed:true,on:false,subjects:[{subject:'Rye bread',strength:'strong'}]});
  two.asked.length=0;await app.flow.say('more');await tick(30);assert.ok(two.asked.length&&two.asked.every(a=>!a.said.viewerInterests));assert.equal(lies(file).subjects[0].weight,3,'off adds nothing');
  await post({remember:true});assert.deepEqual((await post({forget:'Rye bread'})).subjects,[]);keeper({file}).feed('Oats','typed');keeper({file}).feed('Wheat','typed');assert.equal((await post({theme:'dark'})).subjects.length,2);assert.deepEqual((await post({clear:'interests'})).subjects,[]);app.close();
  keeper({file}).feed('Oats','typed');const before=fs.readFileSync(file,'utf8');
  for(const o of [{memory:null,data:dir},{config:{remember:false}}]){
    const quiet=station(dir);app=await quiet.run(o);app.flow.connect('en');await app.flow.say('bread');await tick(30);const shown=(await (await fetch(app.url+'setup')).json()).interests;app.close();
    assert.ok(!quiet.asked.some(a=>JSON.stringify(a.said.viewerInterests||'').includes('Oats')));assert.equal(fs.readFileSync(file,'utf8'),before);assert.equal(shown.allowed,!o.config);
  }
});
