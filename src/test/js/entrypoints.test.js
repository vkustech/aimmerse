import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {table as builtIn,tableOf,KINDS,configure,defaults as builtInReach,steering,describe} from '../../main/js/core/entrypoints.js';
const table=builtIn(),defaults=builtInReach();
import {gallery} from '../../main/js/extensions/pictures/index.js';
import {forecast as asked} from '../../main/js/extensions/weather/index.js';
import {locate} from '../../main/js/extensions/places/index.js';
// The core gives the weather its places: so does this test.
const forecast=(place,o={})=>asked(place,{...o,locate:(q,x)=>locate(q,{...x,fetcher:o.fetcher,...(o.reach?{reach:o.reach}:{})})});
import {network as askedNet} from '../../main/js/extensions/transit/index.js';
// The core gives transit its places: so does this test.
const network=(place,o={})=>askedNet(place,{...o,locate:(q,x)=>locate(q,{...x,fetcher:o.fetcher,...(o.reach?{reach:o.reach}:{})})});
import {tiles} from '../../main/js/extensions/maps/index.js';
import {outliner} from '../../main/js/extensions/looks/index.js';
import {web,address} from '../../main/js/extensions/pages/index.js';
import {register} from '../../main/js/extensions/live/index.js';

const main=path.join(import.meta.dirname,'..','..','main','js');
// The table of entry points declares addresses; a driver may declare them too, but only in its `declares`.
const declaring=f=>/(^|\/)entrypoints\.js$/.test(f),driver=f=>/\/drivers\/[^/]+\.js$/.test(f);
const outsideDeclares=(f,text)=>{if(!driver(f))return text;const i=text.indexOf('declares=[');if(i<0)return text;const j=text.indexOf('\n]',i);return j<0?text:text.slice(0,i)+' '.repeat(j-i)+text.slice(j)};
// The only addresses written outside entrypoints.js, each with the reason it is not an outside service.
const allowed=[
  {file:'api.js',text:'begin with http:// or https://',why:'words of an error message'},
  {file:'server.js',text:"'http://127.0.0.1:'",why:'the address of this channel itself, on this computer'},
  {file:'cli.js',text:'https://openrouter.ai/api/v1',why:'an example in the --help text'},
  {file:'cli.js',text:'http://localhost:11434/v1',why:'an example in the --help text'},
  {file:'cli.js',text:'https://.../mcp',why:'an example in the --help text'},
  {file:'voices.js',text:'https://...',why:'a placeholder in the instructions to the writer'},
  {file:'extensions.js',text:'https://...',why:'a placeholder in the line formats told to the writer'},
  {file:'voices.js',text:'https://that page',why:'a placeholder in the instructions to the writer'},
  {file:'voices.js',text:'https://another page',why:'a placeholder in the instructions to the writer'},
  {file:'journey.js',text:"'https://'+host",why:'a scheme put before a bare host to judge it; nothing is asked'},
  {file:'channel.js',text:"'https://'+found",why:'a scheme put before an address the viewer typed'}
];
test('no file but entrypoints.js holds the address of an outside service',()=>{
  const wrong=[];
  // Every file below src/main/js, by its path from there; the declarations of the drivers are where addresses live.
  for(const file of fs.readdirSync(main,{recursive:true}).filter(f=>/\.(c|m)?js$/.test(f)&&!declaring(f))){
    const text=outsideDeclares(file,fs.readFileSync(path.join(main,file),'utf8')),covered=[];
    for(const a of allowed.filter(a=>path.basename(file)===a.file))for(let i=text.indexOf(a.text);i>=0;i=text.indexOf(a.text,i+1))covered.push([i,i+a.text.length]);
    for(const m of text.matchAll(/https?:\/\//g))if(!covered.some(([a,b])=>m.index>=a&&m.index<b))wrong.push(file+': '+text.slice(m.index,m.index+60).split('\n')[0]);
  }
  assert.deepEqual(wrong,[],'take these from entrypoints.js, or allow them here with a reason');
  const files=fs.readdirSync(main,{recursive:true});
  for(const a of allowed)assert.ok(files.filter(f=>path.basename(f)===a.file).some(f=>fs.readFileSync(path.join(main,f),'utf8').includes(a.text)),'an allowance that is no longer needed: '+a.file+' '+a.text);
});
const looksSecret=v=>/(^|[^a-z])(sk|pk|ghp|gho|ghs|github_pat|xox[abp])[-_][A-Za-z0-9]{6,}|Bearer\s+\S|[?&](api_?key|token|secret|password|auth)=/i.test(v)||(v.match(/[A-Za-z0-9+=_-]{32,}/g)||[]).some(w=>!/^[0-9a-f]{40}$/.test(w)&&!/^[a-z0-9-]+$/.test(w));
test('every entry says what it is, what it is for, where it goes and what it sends, and holds no key',()=>{
  assert.ok(table.length>=25&&Object.isFrozen(table)&&table.every(Object.isFrozen));
  const ids=new Set();
  for(const e of table){
    assert.ok(!ids.has(e.id),e.id);ids.add(e.id);
    assert.ok(e.name&&e.provider&&KINDS.includes(e.kind)&&e.purpose.length>20&&e.sends,e.id);
    assert.ok(e.entry||e.rule,e.id+' has addresses or a rule');
    for(const address of Object.values(e.entry||{}).flat()){
      const host=new URL(address.replace(/\{\w+\}/g,'x')).hostname,patterns=e.hosts.map(h=>h==='*'?/./:new RegExp('^'+h.replace(/\./g,'\\.').replace(/^\*/,'[\\w-]+')+'$'));
      assert.ok(patterns.some(p=>p.test(host)),e.id+': '+host+' is among its hosts');
    }
    assert.ok(!looksSecret(JSON.stringify(e)),e.id+' holds nothing like a key');
  }
  const text=describe();
  for(const e of table)assert.ok(text.includes('('+e.id+')')&&text.includes(e.name),'describe() names '+e.id);
  for(const kind of ['pictures','knowledge','maps','weather','transit','code','models','registry','open web'])assert.ok(text.includes(kind.toUpperCase()),kind);
  // Each entry stands by itself: a table can be made of any of them, and the providers own whole groups.
  assert.equal(tableOf(table.filter(e=>e.provider==='wikimedia')).map(e=>e.id).join(),'commons,wikipedia');
  assert.throws(()=>tableOf([{id:'xx',provider:'xx',name:'X',kind:'pictures',purpose:'Something to look at.',sends:'words',entry:{search:'http://x.org/'}}]),/only https/);
});
const owner={pexels:false,overpass:{entry:{query:['https://overpass.example.org/api/interpreter']}},commons:{purpose:'Old maps and engravings first.'},
  'city-archive':{name:'City archive',kind:'open web',purpose:'old photographs of the city, by street name',entry:{search:'https://archive.example.org/search?q={words}'}}};
test('the owner switches a source off, points one elsewhere, rewords one and adds one of their own',()=>{
  const r=configure(owner);
  assert.equal(r.on('pexels'),false);assert.deepEqual(r.hosts('pexels'),[]);
  assert.deepEqual(r.entries('overpass','query'),['https://overpass.example.org/api/interpreter']);assert.deepEqual(r.hosts('overpass'),['overpass.example.org']);
  assert.equal(r.get('commons').purpose,'Old maps and engravings first.');assert.equal(r.get('commons').owner,'changed');
  assert.equal(r.get('city-archive').kind,'open web');assert.equal(r.get('city-archive').key,null);
  assert.ok(r.fits('https://archive.example.org/search?q=old%20tram'),'an address made from it is the owner\'s');
  assert.ok(address('https://archive.example.org/search?q=old%20tram'),'and the open web reads it by its usual rules');
  assert.ok(!r.fits('https://archive.example.org/other?q=x')&&!r.fits('https://evil.example.org/search?q=x'));
  assert.equal(defaults.on('pexels'),true,'the built-in table stays as it was');
  const text=r.describe();
  for(const mark of ['Pexels (pexels) [switched off by the owner]','Overpass API (overpass) [changed by the owner]','City archive (city-archive) [added by the owner]'])assert.ok(text.includes(mark),mark);
});
test('a malformed "entrypoints" is refused with the reason',()=>{
  for(const [bad,why] of [[[],/must be an object/],[{pexels:true},/false or an object/],[{nope:false},/no such source/],[{codex:false},/--llm/],
    [{overpass:{entry:{query:'ftp://x.org/'}}},/only https/],[{overpass:{entry:{other:'https://x.org/'}}},/no such entry point/],[{overpass:{hosts:['x']}}, /only "entry"/],
    [{overpass:{entry:{query:'https://x.org/?api_key={k}'}}},/key/],[{overpass:{entry:{query:'https://u:p@x.org/'}}},/password/],
    [{mine:{name:'Mine',purpose:'mine',entry:'https://192.168.1.4/q?{w}'}},/public https/],[{mine:{name:'Mine',purpose:'mine',entry:'https://a.org/{w}',headers:{a:'b'}}},/no key or headers/],
    [{mine:{name:'Mine',purpose:'mine',kind:'pictures',entry:'https://a.org/{w}'}},/open web/],[{github:{key:'lower case'}},/environment variable/]])
    assert.throws(()=>configure(bad),why,JSON.stringify(bad));
  // A mirror on this computer, named on purpose, is the owner's choice.
  assert.deepEqual(configure({overpass:{entry:{query:'http://localhost:12345/api/interpreter'}}}).entries('overpass','query'),['http://localhost:12345/api/interpreter']);
});
const answer=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
async function fetching(run){const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(String(u));return answer({})};try{return await run(seen)}finally{globalThis.fetch=real}}
test('a source switched off is never asked, and what uses it finds nothing',()=>fetching(async seen=>{
  const g=gallery({book:'/dev/null/never.json',count:false,keys:{pexels:'k'},reach:configure(owner)});
  try{await g.search('red fox',AbortSignal.timeout(9000),1);assert.ok(seen.length&&!seen.some(u=>/pexels/.test(u)),seen.join(' '))}finally{g.close()}
  const off=configure({'open-meteo':false,overpass:false,terrain:false,'mcp-registry':false,'open-web':false,'depth-anything':false}),asked=[],fetcher=async u=>{asked.push(u);return answer({})};
  assert.equal(await forecast('Lisbon',{fetcher,reach:off}),null);
  assert.equal(await network('Vienna',{fetcher,reach:off,folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-net-')),memory:new Map()}),null);
  assert.equal((await tiles({folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-tiles-')),fetcher,reach:off}).get('relief',3,1,1)).length,0);
  assert.deepEqual(await register('hotel',undefined,off),[]);
  await assert.rejects(web({reach:off}).read('https://example.org/'),/switched the open web off/);
  assert.equal(await outliner({folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-depth-')),fetcher,say(){},reach:off}).prepareDepth(),false);
  assert.deepEqual(asked,[],'nobody was asked');
}));
test('a changed entry point is the one asked',()=>fetching(async seen=>{
  const g=gallery({book:'/dev/null/never.json',count:false,reach:configure({openverse:{entry:{search:'https://openverse.example.org/v1/images/'}}})});
  try{await g.search('grey heron',AbortSignal.timeout(9000),1);assert.ok(seen.some(u=>u.startsWith('https://openverse.example.org/v1/images/?q=grey+heron')),seen.join(' '));assert.ok(!seen.some(u=>/api\.openverse\.org/.test(u)))}finally{g.close()}
  const asked=[];await forecast('Lisbon',{fetcher:async u=>{asked.push(u);return answer({results:[]})},reach:configure({'open-meteo':{entry:{place:'https://geo.example.org/v1/search'}}})});
  assert.match(asked[0],/^https:\/\/geo\.example\.org\/v1\/search\?name=Lisbon/);
}));
test('the writer reorders the picture sources and undoes it; the order asked follows',()=>fetching(async seen=>{
  const reach=configure(),steer=steering(reach),g=gallery({book:'/dev/null/never.json',count:false,keys:{pexels:'k',contact:'https://example.org/flow'},reach});
  try{
    await g.search('blue whale',AbortSignal.timeout(9000),1);assert.match(seen[0],/api\.pexels\.com/,'the usual order asks the stock photographs first');
    steer.steer({sources:{prefer:['commons'],avoid:['pexels']}});g.steer(steer.ranked());seen.length=0;
    await g.search('blue whale',AbortSignal.timeout(9000),1);assert.match(seen[0],/commons\.wikimedia\.org/);assert.ok(!seen.some(u=>/pexels/.test(u)));
    assert.deepEqual(steer.order(reach.order),['commons','openverse','wikipedia','inaturalist']);
    assert.match(steer.told(),/prefer commons and to avoid pexels/);
    steer.steer({sources:'default'});g.steer(steer.ranked());assert.equal(steer.ranked(),null);assert.deepEqual(steer.order(reach.order),reach.order);
  }finally{g.close()}
}));
test('the writer cannot touch the owner\'s sources, switch one on, or add one that is private, keyed or too many',()=>{
  const reach=configure(owner),steer=steering(reach);
  assert.throws(()=>steer.steer({sources:{prefer:['pexels']}}),/no picture source that is on/,'switched off stays off');
  assert.throws(()=>steer.steer({sources:{prefer:['nope']}}),/no picture source/);
  assert.throws(()=>steer.steer({sources:{prefer:['open-meteo']}}),/no picture source/);
  for(const source of [{name:'Openverse',purpose:'mine',entry:'https://x.org/{w}'},{name:'A',purpose:'b',entry:'https://localhost/{w}'},{name:'A',purpose:'b',entry:'https://10.0.0.2/{w}'},
    {name:'A',purpose:'b',entry:'http://a.org/{w}'},{name:'A',purpose:'b',entry:'https://u:p@a.org/{w}'},{name:'A',purpose:'b',entry:'https://a.org/?token={w}'},
    {name:'A',purpose:'b',entry:'https://a.org/{w}',headers:{Authorization:'x'}},{name:'A',purpose:'b',entry:'https://a.org/{w}',key:'X'},{name:'A',purpose:'b',entry:'https://a.org:8443/{w}'}])
    assert.throws(()=>steer.steer({source}),undefined,JSON.stringify(source));
  for(let i=0;i<8;i++)steer.steer({source:{name:'Page '+i,purpose:'something to read',entry:'https://page'+i+'.example.org/{words}'}});
  assert.throws(()=>steer.steer({source:{name:'Page 9',purpose:'one more',entry:'https://p9.example.org/{w}'}}),/At most 8/);
  assert.ok(steer.told().includes('Page 7: something to read'),'what it added is in what it is told');
  assert.equal(steer.fits('https://page1.example.org/x?y=1'),false,'what it added gets no more than the usual rules of the open web');
  assert.equal(reach.get('overpass').entry.query[0],'https://overpass.example.org/api/interpreter','the table is as the owner made it');
  assert.ok(Object.isFrozen(reach.table)&&Object.isFrozen(reach.get('commons')));
});
test('no key is ever told to the writer or printed',()=>{
  const was={g:process.env.GITHUB_TOKEN,k:process.env.MY_TOKEN},secret='ghp_'+'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';process.env.GITHUB_TOKEN=secret;process.env.MY_TOKEN=secret;
  try{
    const reach=configure({...owner,github:{key:'MY_TOKEN'}}),said=steering(reach).told()+reach.describe()+describe();
    assert.ok(!said.includes(secret)&&!looksSecret(said));assert.match(reach.describe(),/key: MY_TOKEN in the environment/);
  }finally{for(const [k,v] of [['GITHUB_TOKEN',was.g],['MY_TOKEN',was.k]])if(v===undefined)delete process.env[k];else process.env[k]=v}
});
const cli=(...args)=>new Promise(done=>execFile(process.execPath,[path.join(main,'cli.js'),...args],{env:{...process.env,AIMMERSE_HOME:fs.mkdtempSync(path.join(os.tmpdir(),'flow-cli-'))},timeout:20000},(error,stdout,stderr)=>done({code:error?.code??0,stdout,stderr})));
test('--sources prints the table, as the configuration has it; a malformed one stops the start',async()=>{
  const plain=await cli('--sources');
  assert.equal(plain.code,0);for(const e of table)assert.ok(plain.stdout.includes('('+e.id+')'),e.id);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-config-')),file=path.join(dir,'config.json');fs.writeFileSync(file,JSON.stringify({entrypoints:owner}));
  const own=await cli('--config',file,'--sources');
  assert.equal(own.code,0);assert.match(own.stdout,/Pexels \(pexels\) \[switched off by the owner\]/);assert.match(own.stdout,/City archive \(city-archive\) \[added by the owner\]/);
  const relative=await cli('--config',path.relative(process.cwd(),file),'--sources');assert.equal(relative.code,0,'a path from here works too');
  fs.writeFileSync(file,JSON.stringify({entrypoints:{pexels:'off'}}));
  const bad=await cli('--config',file,'--sources');assert.equal(bad.code,2);assert.match(bad.stderr,/entrypoints\.pexels must be false or an object/);
  const missing=await cli('--config',path.join(dir,'none.json'),'--sources');assert.equal(missing.code,2);assert.match(missing.stderr,/There is no configuration at/);
  fs.writeFileSync(file,'{"entrypoints":');const broken=await cli('--config',file,'--sources');assert.equal(broken.code,2);assert.match(broken.stderr,/is not valid JSON/);
});
