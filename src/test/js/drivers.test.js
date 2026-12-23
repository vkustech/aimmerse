import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {load,extensionsOf} from '../../main/js/core/extensions.js';
import {configure,tableWith} from '../../main/js/core/entrypoints.js';
import {guard} from '../../main/js/core/net.js';

// Drivers of the owner's own code: loaded from the configuration only, checked at start, fenced in by their own
// declaration. The examples live in src/test/resources/drivers and are never published.
const examples=path.join(import.meta.dirname,'..','resources','drivers'),config=JSON.parse(fs.readFileSync(path.join(examples,'config.json'),'utf8'));
const answer=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
async function run(config,from=examples,importer){
  const loaded=await load(config.extensions,{from,...(importer?{importer}:{})}),reach=configure(config.entrypoints,tableWith(loaded.declares));
  return {loaded,reach,x:extensionsOf(reach,config.extensions,{loaded})};
}
test('the example drivers load from the configuration, join the table and the registry, and lead where the owner put them',async()=>{
  const {loaded,reach,x}=await run(config);
  assert.deepEqual(loaded.refused,[]);assert.deepEqual(loaded.drivers.map(d=>[d.id,d.kind,d.for]),[['sample-pictures','code','pictures'],['sample-facts','library','facts']]);
  assert.ok(reach.get('sample-museum'),'its declared entry is in the one table');assert.deepEqual(reach.hosts('sample-museum'),['museum.aimmerse-sample.org']);
  assert.match(reach.describe(),/Sample Museum \(sample-museum\) \[loaded by the owner from .*sample-pictures\.js\]/);
  assert.equal(x.order('pictures')[0],'sample-pictures');assert.ok(x.order('facts').includes('sample-facts'));
  assert.match(x.describe(),/sample-pictures \(code, by owner, from .*sample-pictures\.js\)/);
  assert.ok(JSON.stringify(x.answer()).includes('sample-pictures code by owner'),'the writers see it like any other driver');
  x.line({id:'facts',prefer:['sample-facts']});assert.equal(x.order('facts')[0],'sample-facts','the writer may prefer it');
  x.line({id:'facts',avoid:['sample-facts']});assert.ok(!x.order('facts').includes('sample-facts'),'and avoid it');
  x.line({id:'pictures',avoid:['sample-pictures']});assert.equal(x.order('pictures')[0],'sample-pictures','but the owner\'s preference outranks a writer\'s avoidance');
});
test('a driver of code asks only its own declared hosts, through the fetch the host hands it',async()=>{
  const {x}=await run(config),real=globalThis.fetch,asked=[];
  globalThis.fetch=async(u,o)=>{asked.push(String(u));return answer({works:[{name:'Sunflowers',picture:'https://museum.aimmerse-sample.org/i/1.jpg',maker:'A Painter',link:'https://museum.aimmerse-sample.org/w/1',open:true,w:1600,h:1200}]})};
  try{
    const found=await x.pictures('sample-pictures','sunflowers');
    assert.deepEqual(found.map(p=>[p.title,p.author,p.from,p.guest,p.license]),[['Sunflowers','A Painter','sample-pictures',true,'public domain']]);
    assert.deepEqual(asked,['https://museum.aimmerse-sample.org/api/search?q=sunflowers']);
    const facts=await x.need({facts:'Tram 28',from:'sample-facts'});
    assert.equal(facts.found[0].title,'Tram 28');
  }finally{globalThis.fetch=real}
  // A driver that declares nothing gets a fetch that refuses every host; one that reaches beyond its own is refused.
  const nosy={id:'nosy',kind:'library',declares:[],calls:{ask:async(w,{fetch})=>(await fetch('https://en.wikipedia.org/wiki/'+w)).json()}};
  const other=await run({extensions:{nosy:{for:'facts',kind:'library',module:'./nosy.js'}}},examples,async()=>nosy);
  assert.match((await other.x.need({facts:'x',from:'nosy'})).note,/en\.wikipedia\.org is not declared by this driver/);
});
const sample={id:'mine',kind:'code',declares:[],calls:{search:async()=>[]}};
test('every fault of a driver of code is refused at start with one line naming the file, and the others load',async()=>{
  const cases=[
    ['exports no "id"',{...sample,id:undefined}],['exports the id "other"',{...sample,id:'other'}],['exports the kind "library"',{...sample,kind:'library'}],
    ['exports no "declares"',{...sample,declares:undefined}],['exports no "calls"',{...sample,calls:undefined}],['calls "tile", which pictures does not know',{...sample,calls:{search:async()=>[],tile:()=>1}}],
    ['has no "search" call',{...sample,calls:{}}],
    ['not a plain https address',{...sample,declares:[{id:'mine-site',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'http://mine.org/{words}'}}]}],
    ['not a plain https address',{...sample,declares:[{id:'mine-site',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://127.0.0.1/{words}'}}]}],
    ['whose id is taken',{...sample,declares:[{id:'openverse',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://mine.org/{words}'}}]}],
    ['needs the id of its provider',{...sample,declares:[{id:'mine-site',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://mine.org/{words}'}}]}]];
  for(const [why,m] of cases){
    const {loaded,x}=await run({extensions:{mine:{for:'pictures',kind:'code',module:'./mine.js'},'sample-facts':config.extensions['sample-facts']}},examples,async spec=>spec.endsWith('mine.js')?m:import(spec));
    assert.equal(loaded.refused.length,1,why);assert.ok(loaded.refused[0].startsWith(path.join(examples,'mine.js')+': '),loaded.refused[0]);assert.ok(loaded.refused[0].includes(why),loaded.refused[0]);
    assert.ok(!x.order('pictures').includes('mine'),'never half-loaded');assert.ok(x.order('facts').includes('sample-facts'),'the others load');
  }
  const refused=async(entry,why)=>{const {loaded}=await run({extensions:{mine:entry}},examples,async()=>sample);assert.equal(loaded.refused.length,1);assert.match(loaded.refused[0],why)};
  await refused({for:'maps',kind:'code',module:'./mine.js'},/other abilities take no code drivers/);
  await refused({for:'pictures',kind:'script',module:'./mine.js'},/"kind" is "code" or "library"/);
  await refused({for:'pictures',kind:'code',module:'./mine.js',headers:{a:1}},/"headers" is not part of a driver of code/);
  await refused({for:'pictures',kind:'code',module:'no-such-package-of-the-owner'},/no such package is found/);
  const {loaded}=await run({extensions:{mine:{for:'pictures',kind:'code',module:'./missing.js'}}});assert.match(loaded.refused[0],/missing\.js: cannot be loaded/);
  const pexels=await run({extensions:{pexels:{for:'pictures',kind:'code',module:'./mine.js'}}},examples,async()=>({...sample,id:'pexels'}));
  assert.match(pexels.loaded.refused[0],/the id "pexels" is taken/);assert.ok(pexels.x.order('pictures').includes('pexels'),'the built-in driver of that name stays');
  // An absolute path loads as well as one from the configuration's folder.
  assert.deepEqual((await run({extensions:{'sample-facts':{...config.extensions['sample-facts'],module:path.join(examples,'sample-facts.js')}}},os.tmpdir())).loaded.drivers.map(d=>d.id),['sample-facts']);
});
test('a writer\'s line never brings code',async()=>{
  const {x}=await run(config);
  for(const raw of [{for:'pictures',id:'mine',kind:'code',module:'./mine.js'},{for:'facts',id:'mine',kind:'library',module:'left-pad'},
    {for:'pictures',id:'mine',name:'Mine',purpose:'Mine.',path:'/tmp/mine.js',entry:{search:'https://mine.org/{words}'},read:{search:{items:'a',image:'b'}}},
    {for:'pictures',id:'mine',code:'export const id="mine"'},{for:'pictures',id:'mine',kind:'code'}])
    assert.throws(()=>x.line(raw),/A line never brings code/,JSON.stringify(raw));
});
test('--sources shows the drivers the configuration loads, with their kind and where they came from',async()=>{
  const out=await new Promise(done=>execFile(process.execPath,[path.join(import.meta.dirname,'..','..','main','js','cli.js'),'--config',path.join(examples,'config.json'),'--sources'],
    {env:{...process.env,AIMMERSE_HOME:fs.mkdtempSync(path.join(os.tmpdir(),'flow-cli-'))},timeout:20000},(error,stdout,stderr)=>done({code:error?.code??0,stdout,stderr})));
  assert.equal(out.code,0,out.stderr);assert.match(out.stdout,/sample-pictures \(code, by owner, from .*sample-pictures\.js\)/);assert.match(out.stdout,/sample-facts \(library, by owner/);
  assert.match(out.stdout,/Sample Museum \(sample-museum\) \[loaded by the owner from/);
});
// Redirects are followed by the guard itself, each hop checked.
const hop=(status,location)=>new Response(null,{status,headers:location?{location}:{}});
test('the guard follows redirects hop by hop, only to declared hosts, at most five',async()=>{
  const reach=configure(),go=async(script,options)=>{const asked=[];const f=guard(reach,['open-meteo'],async(u,o)=>{asked.push([u,o.method||'GET',o.redirect]);return script(u,asked.length)});return {res:await f('https://api.open-meteo.com/a',options),asked}};
  let r=await go((u,n)=>n===1?hop(302,'/b'):answer({ok:1}));
  assert.deepEqual(r.asked.map(a=>a[0]),['https://api.open-meteo.com/a','https://api.open-meteo.com/b']);assert.ok(r.asked.every(a=>a[2]==='manual'),'the fetch underneath never follows by itself');
  await assert.rejects(go((u,n)=>n===1?hop(301,'https://geocoding-api.open-meteo.com/x'):n===2?hop(307,'https://evil.example.org/y'):answer({})),/evil\.example\.org is not declared by open-meteo/);
  await assert.rejects(go((u,n)=>hop(302,'/again'+n)),/More than 5 redirects/);
  r=await go((u,n)=>n<=5?hop(302,'/n'+n):answer({ok:1}));assert.equal(r.asked.length,6,'five hops are allowed');
  r=await go(()=>hop(302,'https://evil.example.org/'),{redirect:'manual'});assert.equal(r.res.status,302,'a caller that handles redirects itself gets the redirect');
  await assert.rejects(go(()=>hop(302,'/b'),{redirect:'error'}),/redirects, which is refused/);
  r=await go((u,n)=>n===1?hop(303,'/done'):answer({}),{method:'POST',body:'x=1'});assert.deepEqual(r.asked.map(a=>a[1]),['POST','GET'],'a 303 goes on as a GET');
});
test('an extension reaches another only through the host',()=>{
  const x=extensionsOf(configure());
  assert.equal(typeof x.use('looks','lifter'),'function');assert.equal(typeof x.use('pages','reader'),'function');assert.equal(typeof x.use('pages','address'),'function');
  assert.equal(extensionsOf(configure({'open-web':false})).use('pages','reader'),undefined,'not from a driver the owner switched off');
  const library=fs.readFileSync(path.join(import.meta.dirname,'..','..','main','js','extensions','pictures','library.js'),'utf8');
  assert.ok(!/from '\.\.\/(looks|pages)\//.test(library),'the pictures import neither the looks nor the pages');
});
