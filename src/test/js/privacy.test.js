// What leaves this computer and what stays on it, beyond what private.test.js holds: the past searches, the moment and the
// machine as the writers' provider is told them, the switch of the web search, the names requests carry, and the limits of
// what is kept. Everything outside is a stand-in.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
import {EventEmitter} from 'node:events';
import {studio,row,tick} from './stand-ins.js';
import {start,channel,gallery,codex,closing} from './closing.js';
import {program} from './program.js';
import {api} from '../../main/js/extensions/writers/index.js';
import {momentOf} from '../../main/js/core/viewer.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {client} from '../../main/js/core/contact.js';
import {CAPS,trim,tidy} from '../../main/js/core/shelves.js';
import {remembered} from '../../main/js/extensions/pictures/library.js';
import {wikipedia,studio as workshop} from '../../main/js/extensions/builders/drivers/mechanisms.js';
import {source} from '../../main/js/extensions/live/index.js';
import {get,speak} from '../../main/js/extensions/pages/index.js';

const DAY=864e5,data=process.env.AIMMERSE_HOME,at=(...p)=>path.join(data,...p);
const folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'flow-kept-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
const lay=(file,words='x',days=0)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,words);const then=new Date(Date.now()-days*DAY);fs.utimesSync(file,then,then)};
const silent={close(){},role:()=>({warm(){},ask:async()=>''})};
const onAir=o=>start({depth:false,models:silent,outline:{prepare:async()=>false,file:()=>null,names:[]},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)},...o});
const set=async(app,body)=>(await fetch(app.url+'setup',{method:'POST',headers:{'Content-Type':'application/json',Origin:new URL(app.url).origin},body:JSON.stringify(body)})).json();
async function heard(run){const said=[],real=console.error;console.error=(...a)=>said.push(a.join(' '));try{await run()}finally{console.error=real}return said}
const found=id=>[{id,title:id,url:'https://x.example/'+id},{id:id+'2',title:id,url:'https://x.example/'+id+'2'}];

test('A past search is forgotten after thirty days, in memory and in the file; one written by an earlier version is as old as the file',async t=>{
  const file=path.join(folder(t),'library.json');let now=Date.now(),asked=0;
  fs.writeFileSync(file,JSON.stringify([['s:old',1,now-31*DAY],['s:young',2,now-29*DAY]]));
  const keep=remembered(file,{now:()=>now}),ask=keep('s',async()=>++asked+10);
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).map(e=>e[0]),['s:young'],'gone from the file at the start');
  assert.equal(await ask('young'),2);assert.equal(await ask('old'),11);
  now+=2*DAY;assert.equal(await ask('young'),12,'and while running');now+=30*DAY;keep.tidy();assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),[]);
  lay(file,JSON.stringify([['s:a',1]]),40);assert.equal(remembered(file).book.size,0);lay(file,JSON.stringify([['s:a',1]]),3);assert.equal(remembered(file).book.size,1);
});
test('Emptying the past searches removes the file, also when an answer is still on its way',async t=>{
  const file=path.join(folder(t),'library.json');fs.writeFileSync(file,JSON.stringify([['s:a',1,Date.now()]]));
  const keep=remembered(file),gate=Promise.withResolvers(),late=keep('s',()=>gate.promise)('b');
  keep.forget();assert.ok(!fs.existsSync(file));gate.resolve(5);assert.equal(await late,5);assert.equal(keep.book.size,0);
});
test('--fresh neither reads nor writes the past searches; "Empty" beside Pictures removes them from the disk in any run',async()=>{
  const file=at('library.json'),old=JSON.stringify([['search7:amber',found('amber'),Date.now()-40*DAY],['search7:basalt',found('basalt'),Date.now()]]);
  fs.writeFileSync(file,old);
  const g=gallery({fresh:true,count:false});assert.deepEqual(g.shelf('basalt'),[]);g.tidy();assert.equal(fs.readFileSync(file,'utf8'),old);
  let app=await onAir({memory:null});await tick(20);assert.equal(fs.readFileSync(file,'utf8'),old,'the server starts its library so');
  lay(at('data','a.json'));assert.ok((await set(app,{})).cache.pictures.files>=2,'what is emptied is counted');
  await set(app,{clear:'pictures'});assert.ok(!fs.existsSync(file));assert.deepEqual(fs.readdirSync(at('data')),[]);app.close();
  fs.writeFileSync(file,old);assert.equal(gallery({count:false}).shelf('basalt').length,2,'a usual run reads them');
  app=await onAir();assert.ok(!fs.readFileSync(file,'utf8').includes('amber'));await set(app,{clear:'maps'});assert.ok(fs.existsSync(file));await set(app,{clear:'pictures'});assert.ok(!fs.existsSync(file));app.close();
});
test('Each folder has a size and an age: the oldest files go, and what is no plain file is left alone',t=>{
  const dir=folder(t),names=()=>fs.readdirSync(dir).sort();
  lay(path.join(dir,'a'),'1234567890',9);lay(path.join(dir,'b'),'1234567890',5);lay(path.join(dir,'c'),'1234567890',1);fs.mkdirSync(path.join(dir,'sub'));
  assert.equal(trim(dir,{days:7}),1);assert.deepEqual(names(),['b','c','sub']);
  assert.equal(trim(dir,{most:10}),1);assert.deepEqual(names(),['c','sub']);assert.equal(trim(path.join(dir,'none'),{days:1}),0);
  for(const [name,cap] of Object.entries(CAPS)){assert.ok(cap.most>0&&cap.days>0,name);lay(at(...name.split('/'),'old.json'),'{}',cap.days+1);lay(at(...name.split('/'),'new.json'),'{}',cap.days-1)}
  assert.deepEqual(Object.values(tidy()),Object.keys(CAPS).map(()=>1));for(const name of Object.keys(CAPS))assert.ok(fs.existsSync(at(...name.split('/'),'new.json')),name);
  assert.equal(tidy({keep:3}).data,1,'the owner\'s own number of days');
});
test('The start trims what is kept, and says that a saved journey went; the acts empty what they name and nothing else',async()=>{
  lay(at('journeys','old.html'),'x',CAPS.journeys.days+1);lay(at('journeys','new.html'));lay(at('transit','old.json'),'{}',31);
  let app,forgot=0;const pictures={search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,forget:()=>forgot++};
  const said=await heard(async()=>{app=await onAir({memory:null,pictures})});
  assert.ok(!fs.existsSync(at('journeys','old.html'))&&fs.existsSync(at('journeys','new.html'))&&!fs.existsSync(at('transit','old.json')));assert.match(said.join('\n'),/^A saved journey was deleted/m);
  const full=()=>{for(const f of ['files/a','tiles/a','transit/a','journeys/a.html','mechanisms/a.json','mechanisms/refs/a.jpg','words.json'])lay(at(...f.split('/')),'[]')},there=f=>fs.existsSync(at(...f.split('/')));
  const goes={pictures:['files/a'],maps:['tiles/a','transit/a'],journeys:['journeys/a.html'],mechanisms:['mechanisms/a.json','mechanisms/refs/a.jpg','words.json']},all=Object.values(goes).flat();
  try{for(const [act,files] of Object.entries(goes)){
    full();const before=(await set(app,{})).cache;assert.ok(before[act].files>0&&before[act].bytes>0,act);
    const after=(await set(app,{clear:act})).cache;assert.equal(after[act].files,0,act);for(const f of all)assert.equal(there(f),!files.includes(f),act+': '+f);
  }
  full();await set(app,{clear:'constructor'});await set(app,{clear:['journeys']});for(const f of all)assert.ok(there(f),f);assert.equal(forgot,1,'what the run holds of the past searches goes with Pictures alone')}finally{app.close()}
});
test('A machine that is shown again is kept from then on, and Wikipedia\'s answers beside it go after thirty days',t=>{
  const dir=folder(t),file=path.join(dir,'wikipedia.json'),machine=path.join(dir,'pump.json');lay(machine,JSON.stringify({approved:true,subject:'pump',credit:'',text:''}),300);
  fs.writeFileSync(file,JSON.stringify([['https://x.example/?old',{},Date.now()-31*DAY],['https://x.example/?undated',{}],['https://x.example/?young',{},Date.now()]]));
  const w=workshop({models:silent,pictures:{},folder:dir});assert.ok(w.cached('pump'));assert.ok(Date.now()-fs.statSync(machine).mtimeMs<DAY);
  const mill=path.join(dir,'coffee-burr-grinder.json');lay(mill,JSON.stringify({approved:true,subject:'coffee burr grinder',credit:'',text:''}),300);assert.ok(w.cached('a burr grinder'));assert.ok(Date.now()-fs.statSync(mill).mtimeMs<DAY,'also by another name');
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).map(e=>e[0]),['https://x.example/?young']);assert.equal(typeof wikipedia(dir).forget,'function');w.forget();
});

test('A real request to the writers\' provider tells the date, the weekday and the hour, and nothing else of this computer',async t=>{
  // The machine under names that would be found anywhere.
  const env={TZ:process.env.TZ,LANG:process.env.LANG,USER:process.env.USER};Object.assign(process.env,{TZ:'Pacific/Chatham',LANG:'mi_NZ.marked',USER:'marked-user'});
  const real={hostname:os.hostname,userInfo:os.userInfo};os.hostname=()=>'marked-host';os.userInfo=(...a)=>({...real.userInfo(...a),username:'marked-user',homedir:'/marked-home'});syncBuiltinESMExports();
  t.after(()=>{Object.assign(os,real);syncBuiltinESMExports();for(const [k,v] of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v});
  const picture=path.join(folder(t),'marked-file.jpg');fs.writeFileSync(picture,Buffer.from([0xff,0xd8,0xff,0xd9]));
  const sent=[],answer=body=>new Response('data: '+JSON.stringify({choices:[{delta:{content:body}}]})+'\n\ndata: [DONE]\n\n');
  const models=api.models({url:'http://localhost:9/v1',writer:'w',eye:'e',fetcher:async(url,o)=>{const said=JSON.parse(o.body);sent.push({url,headers:o.headers,said});return answer(/writeNext/.test(JSON.stringify(said.messages.at(-1)))?row({list:{rows:[['a','b'],['c','d']]}}):'{}')}});
  const c=channel({models,publish(){},brands:async()=>null,pictures:{search:async()=>[{id:'p',title:'rye',url:'https://x.example/p',author:'',license:'',href:''}],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,share:p=>p,file:async()=>picture,size:()=>({w:1600,h:1200}),address:id=>({id,url:id})}});
  c.connect('sv-SE');await tick(60);await c.say('how does rye grow');await tick(120);c.close();
  assert.ok(sent.length>3);assert.ok(sent.some(s=>JSON.stringify(s.said).includes('image_url')),'a picture went along');
  const whole=JSON.stringify(sent.map(s=>({...s,said:{...s.said,messages:s.said.messages.filter(m=>m.role!=='system')}})));
  for(const mark of ['Chatham','+13:45','+12:45','UTC','GMT','marked','mi_NZ','sv-SE',real.hostname(),os.homedir(),os.tmpdir(),data,process.cwd()])assert.ok(!whole.includes(mark)&&!whole.includes(JSON.stringify(mark).slice(1,-1)),'told: '+mark);
  const moments=[...whole.matchAll(/\\"(?:now|localTime)\\":\\"(.*?)\\"/g)].map(m=>m[1]);assert.ok(moments.length>2);
  for(const m of moments)assert.match(m,/^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,? \d{1,2} \p{L}+ \d{4}, between \d\d:00 and \d\d:00$/u);
  assert.match(momentOf(new Date(2026,2,1,23,59)),/^Sunday,? 1 March 2026, between 23:00 and 00:00$/);
});

test('With the web search switched off no role holds it, nobody is asked to search, and the writers are told so',async()=>{
  const run=async owner=>{
    const s=studio({async hand(q,send){if(!q.lookedUp&&!/web search/.test(JSON.stringify(q)))send(JSON.stringify({need:{search:'rye bread'}})+'\n');send(row({from:'web',see:'a heron'}))},async mind(){}});
    const c=s.open({reach:configure(owner)}),ask=()=>s.log.filter(a=>['mind','hand'].includes(a.role)&&typeof a.said==='object');
    c.connect('en');await tick(30);await c.say('rye');await tick(60);c.close();
    const roles=[],models={close(){},role:spec=>{roles.push(spec);return {warm(){},ask:async()=>''}}};channel({models,publish(){},brands:async()=>null,reach:configure(owner),pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id}}).close();
    return {asked:s.of('scout').length,told:ask(),holds:roles.filter(r=>r.web).map(r=>r.name),systems:roles.map(r=>r.system)};
  };
  const on=await run(),off=await run({'web-search':false});
  assert.deepEqual(on.holds,['scout']);assert.ok(on.asked>0);assert.ok(on.told.every(a=>!('webSearch' in a.said)));
  assert.deepEqual(off.holds,[]);assert.equal(off.asked,0);assert.ok(off.told.length>0&&off.told.every(a=>/switched off by the owner/.test(a.said.webSearch)||a.said.webSearch===undefined&&!a.said.now));
  assert.deepEqual(off.systems,on.systems,'the instructions are the same');
  assert.match(configure({'web-search':false}).describe(),/\(web-search\) \[switched off by the owner\]/);
});
test('--sources says what the writing model\'s provider receives, whichever writes',()=>{
  const all=configure();
  for(const id of ['codex','anthropic','api'])for(const what of [/every line the viewer types/,/what was shown/,/facts about the screen and the viewer's pace/,/local date and hour, without the time zone/,/lasting interests, while remembering is on/])assert.match(all.get(id).sends,what,id);
});
test('A page is asked for in the language of the viewer\'s page, then in English, and in no other',async t=>{
  const asked=[],real=https.get;https.get=(u,o)=>{asked.push(o.headers['Accept-Language']);const req=new EventEmitter();req.destroy=()=>{};setImmediate(()=>req.emit('error',Error('a stand-in')));return req};t.after(()=>{https.get=real;speak('en')});
  const ask=()=>get('https://x.example/a').catch(()=>{}),c=studio({}).open({});
  await ask();c.connect('de');await ask();c.speak('ja');await ask();c.speak('xx');await ask();c.speak('en');await ask();c.close();
  assert.deepEqual(asked,['en','de,en;q=.8','ja,en;q=.8','ja,en;q=.8','en']);
});
test('Codex and live sources hear the name every request carries, and Codex is told to keep the time zone to itself',async t=>{
  assert.equal(client.name,'aimmerse');assert.match(client.version,/^\d+\.\d+\.\d+/);
  const dir=folder(t),told=path.join(dir,'told'),script=path.join(dir,'server.cjs');fs.writeFileSync(told,'');
  fs.writeFileSync(script,`const say=m=>console.log(JSON.stringify(m));require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l);require('fs').appendFileSync(${JSON.stringify(told)},l+'\\n');if(m.id!==undefined)say({id:m.id,result:m.method==='thread/start'?{thread:{id:'t',environments:[]}}:{}})})`);
  const m=codex.models({cli:program(path.join(dir,'codex'),script)});await m.check();m.close();
  const lines=fs.readFileSync(told,'utf8').trim().split('\n').map(l=>JSON.parse(l));
  assert.deepEqual(lines.find(l=>l.method==='initialize').params.clientInfo,{name:client.name,title:client.name,version:client.version});
  assert.equal(lines.find(l=>l.method==='thread/start').params.config.include_environment_context,false);
  const sent=[],real=https.request;https.request=(u,o)=>{const req=new EventEmitter();req.destroy=()=>{};req.end=body=>{sent.push(JSON.parse(body));setImmediate(()=>req.emit('error',Error('a stand-in')))};return req};t.after(()=>{https.request=real});
  await assert.rejects(source({url:'https://source.example.org/mcp'}).open());assert.deepEqual(sent[0].params.clientInfo,{...client});
});
test('The PNG of a see-through picture the viewer brought goes to the page alone, and no copy of it is left behind',async()=>{
  const jpeg=Buffer.concat([Buffer.from('ffd8ffc0000b080010001801011100','hex'),Buffer.from('over white'),Buffer.from('ffd9','hex')]),clear=Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452','hex'),Buffer.alloc(17),Buffer.from('its own outline')]);clear.writeUInt32BE(24,16);clear.writeUInt32BE(16,20);
  const g=gallery({count:false}),app=await onAir({memory:null,pictures:g}),shown=[];app.flow.show=x=>{shown.push(x)};
  try{
    const r=await fetch(app.url+'picture',{method:'POST',headers:{'Content-Type':'application/json',Origin:new URL(app.url).origin},body:JSON.stringify({image:jpeg.toString('base64'),clear:clear.toString('base64')})});assert.equal(r.status,200);
    const {id}=await r.json();assert.deepEqual(shown,[{picture:id,words:'',at:undefined}],'the stream is told of the picture and not of its PNG');
    const page=await fetch(app.url+'photo/'+id);assert.equal(page.headers.get('content-type'),'image/png');assert.ok(Buffer.from(await page.arrayBuffer()).equals(clear));assert.equal(page.headers.get('cache-control'),'no-store');
    // What the models, a close view and a saved journey are given.
    const file=await g.file(g.address(id));for(const given of [fs.readFileSync(file),(await g.get(id)).data,(await g.large(id)).data])assert.ok(given.equals(jpeg));
    for(const dir of [path.dirname(file),data])for(const f of fs.readdirSync(dir,{recursive:true}).map(f=>path.join(dir,f)).filter(f=>fs.statSync(f).isFile()))assert.ok(!fs.readFileSync(f).includes('its own outline'),f);
  }finally{app.close();g.close()}
});
