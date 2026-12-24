import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {load,extensionsOf,contracts} from '../../main/js/core/extensions.js';
import {configure,tableWith} from '../../main/js/core/entrypoints.js';
import {guard} from '../../main/js/core/net.js';
import {catalogue} from '../../main/js/extensions/index.js';
import {tiles} from '../../main/js/extensions/maps/index.js';
import {network,known,facts,scheme} from '../../main/js/extensions/transit/index.js';
import {forecast} from '../../main/js/extensions/weather/index.js';
import {find,held} from '../../main/js/extensions/data/index.js';
import {locate} from '../../main/js/extensions/places/index.js';
import {web} from '../../main/js/extensions/pages/index.js';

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
  assert.deepEqual(loaded.refused,[]);assert.deepEqual(loaded.drivers.map(d=>[d.id,d.kind,d.for]),[['sample-pictures','code','pictures'],['sample-facts','library','facts'],['sample-places','library','places'],
    ['sample-pages','code','pages'],['sample-maps','code','maps'],['sample-transit','code','transit'],['sample-weather','code','weather'],['sample-data','code','data']]);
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
const site={id:'mine-site',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://mine.org/{words}'}};
const sample={id:'mine',kind:'code',declares:[],calls:{search:async()=>[]}};
test('every fault of a driver of code is refused at start with one line naming the file, and the others load',async()=>{
  const cases=[
    ['exports no "id"',{...sample,id:undefined}],['exports the id "other"',{...sample,id:'other'}],['exports the kind "library"',{...sample,kind:'library'}],
    ['exports no "declares"',{...sample,declares:undefined}],['exports no "calls"',{...sample,calls:undefined}],['calls "tile", which pictures does not know',{...sample,calls:{search:async()=>[],tile:()=>1}}],
    ['has no "search" call',{...sample,calls:{}}],
    ['not a plain https address',{...sample,declares:[{id:'mine-site',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'http://mine.org/{words}'}}]}],
    ['not a plain https address',{...sample,declares:[{id:'mine-site',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://127.0.0.1/{words}'}}]}],
    ['whose id is taken',{...sample,declares:[{id:'openverse',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://mine.org/{words}'}}]}],
    ['whose host is not written out',{...sample,declares:[{...site,entry:{search:'https://{any}.org/{words}'}}]}],
    ['not a public name',{...sample,declares:[{...site,also:['*']}]}],['not a public name',{...sample,declares:[{...site,also:['*.org']}]}],
    ['"searched", which is not part of one',{...sample,declares:[{...site,searched:1}]}],
    ['needs the id of its provider',{...sample,declares:[{id:'mine-site',name:'Mine',kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://mine.org/{words}'}}]}]];
  for(const [why,m] of cases){
    const {loaded,x}=await run({extensions:{mine:{for:'pictures',kind:'code',module:'./mine.js'},'sample-facts':config.extensions['sample-facts']}},examples,async spec=>spec.endsWith('mine.js')?m:import(spec));
    assert.equal(loaded.refused.length,1,why);assert.ok(loaded.refused[0].startsWith(path.join(examples,'mine.js')+': '),loaded.refused[0]);assert.ok(loaded.refused[0].includes(why),loaded.refused[0]);
    assert.ok(!x.order('pictures').includes('mine'),'never half-loaded');assert.ok(x.order('facts').includes('sample-facts'),'the others load');
  }
  const refused=async(entry,why)=>{const {loaded}=await run({extensions:{mine:entry}},examples,async()=>sample);assert.equal(loaded.refused.length,1);assert.match(loaded.refused[0],why)};
  await refused({for:'looks',kind:'code',module:'./mine.js'},/"for" is one of pictures, facts, places, pages, maps, transit, weather.*; nothing else takes a driver of code/);
  await refused({for:'maps',kind:'code',module:'./mine.js'},/calls "search", which maps does not know \(it asks "tile"\)/);
  for(const module of ['https://mine.org/driver.js','data:text/javascript,1','node:fs','fs'])await refused({for:'pictures',kind:'code',module},/a path or a package name, not an address or a part of Node\.js/);
  await refused({for:'pictures',kind:'script',module:'./mine.js'},/"kind" is "code" or "library"/);
  await refused({for:'pictures',kind:'code',module:'./mine.js',headers:{a:1}},/"headers" is not part of a driver of code/);
  await refused({for:'pictures',kind:'code',module:'no-such-package-of-the-owner'},/no such package is found/);
  const {loaded}=await run({extensions:{mine:{for:'pictures',kind:'code',module:'./missing.js'}}});assert.match(loaded.refused[0],/missing\.js: cannot be loaded/);
  const pexels=await run({extensions:{pexels:{for:'pictures',kind:'code',module:'./mine.js'}}},examples,async()=>({...sample,id:'pexels'}));
  assert.match(pexels.loaded.refused[0],/the id "pexels" is taken/);assert.ok(pexels.x.order('pictures').includes('pexels'),'the built-in driver of that name stays');
  // An absolute path loads as well as one from the configuration's folder.
  assert.deepEqual((await run({extensions:{'sample-facts':{...config.extensions['sample-facts'],module:path.join(examples,'sample-facts.js')}}},os.tmpdir())).loaded.drivers.map(d=>d.id),['sample-facts']);
});
test('a driver that did not load leaves the owner\'s order standing without it, and a module that never finishes loading is left out',async()=>{
  for(const ext of ['pictures','weather','maps']){
    const {loaded,x}=await run({extensions:{mine:{for:ext,kind:'code',module:'./missing.js'},[ext]:{prefer:['mine']}}});
    assert.equal(loaded.refused.length,1);assert.deepEqual(x.order(ext),extensionsOf(configure()).order(ext),'the app starts with the built-in order');
  }
  const loaded=await load({mine:{for:'pictures',kind:'code',module:'./mine.js'}},{from:examples,importer:()=>new Promise(()=>{}),patience:20});
  assert.match(loaded.refused[0],/mine\.js: cannot be loaded: it did not finish loading/);
});
test('a package is found from the configuration\'s folder by the import machinery, one made of ES modules only as well',async()=>{
  const from=fs.mkdtempSync(path.join(os.tmpdir(),'flow-package-')),at=path.join(from,'node_modules','only-esm');
  try{
    fs.mkdirSync(at,{recursive:true});fs.writeFileSync(path.join(at,'package.json'),JSON.stringify({name:'only-esm',type:'module',exports:{'.':{import:'./main.js'},'./facts':{import:'./main.js'}}}));
    fs.writeFileSync(path.join(at,'main.js'),"export const id='mine',kind='library',declares=[],calls={ask:async w=>({title:w,text:'Held in a package.'})};");
    for(const module of ['only-esm','only-esm/facts']){
      const {loaded,x}=await run({extensions:{mine:{for:'facts',kind:'library',module}}},from);assert.deepEqual(loaded.refused,[]);
      assert.equal((await x.need({facts:'a word',from:'mine'})).found[0].text,'Held in a package.');
    }
    assert.match((await run({extensions:{mine:{for:'facts',kind:'library',module:'only-esm/other'}}},from)).loaded.refused[0],/only-esm\/other: cannot be found: .*not defined by "exports"/);
  }finally{fs.rmSync(from,{recursive:true,force:true})}
});
// Every ability with its sample: what the outside answers, and the ability asked the way the flow asks it.
const png=(w,h)=>{const d=Buffer.alloc(40);d.write('\x89PNG\r\n\x1a\n','latin1');d.writeUInt32BE(13,8);d.write('IHDR',12,'latin1');d.writeUInt32BE(w,16);d.writeUInt32BE(h,20);return d};
const layer=Buffer.from([0x1a,3,1,2,3]);
async function outside(answers,run){
  const real=globalThis.fetch,warn=console.warn,asked=[],warned=[];console.warn=(...a)=>warned.push(a.join(' '));
  globalThis.fetch=async u=>{asked.push(String(u));const a=answers[new URL(u).hostname];if(!a)throw Error('nobody answers at '+u);return a instanceof Uint8Array?new Response(a):answer(a)};
  try{return await run(asked,warned)}finally{globalThis.fetch=real;console.warn=warn}
}
// The configuration with the driver of one ability replaced by another module of the same id and declarations.
const swapped=(ability,call)=>run({extensions:{mine:{for:ability,kind:'code',module:'./mine.js'},...(ability==='pictures'?{}:{[ability]:{prefer:['mine']}})}},examples,async()=>({id:'mine',kind:'code',declares:[],calls:{[contracts()[ability].call]:call}}));
const nobody=async()=>{throw Error('the built-in driver was asked')};
const ask={
  pictures:({x})=>x.pictures('mine','words'),facts:({x})=>x.need({facts:'words',from:'mine'}),places:({reach})=>locate('Somewhere',{reach,fetcher:nobody}),
  pages:({reach,x})=>web({reach:reachWithout(reach),extensions:x}).read('https://nobody.aimmerse-sample.org/a'),
  maps:({reach},kind='vector')=>tiles({reach,fetcher:nobody,folder:path.join(os.tmpdir(),'flow-no-tiles')}).get(kind,3,1,1),
  transit:({reach})=>network('Somewhere',{reach,fetcher:nobody,folder:path.join(os.tmpdir(),'flow-no-lines'),memory:new Map(),locate:nobody}),weather:({reach})=>forecast('Somewhere',{reach,fetcher:nobody,locate:nobody}),
  data:({reach})=>find('ships',{reach,fetcher:nobody})};
// The open web's reader asks the network by itself: here it is a table with the open web off.
const reachWithout=reach=>({...reach,on:id=>id!=='open-web'&&reach.on(id)});
test('weather: the sample is asked, credited, and passes on what it does not know',()=>outside({'station.aimmerse-sample.org':{time:'2026-03-01 14:00',celsius:4.5,sky:'overcast',metresPerSecond:9,degrees:270}},async asked=>{
  const {reach}=await run(config),f=await forecast('The harbour',{reach,fetcher:nobody,locate:nobody});
  assert.deepEqual([f.place,f.localTime,f.now.temp,f.now.sky,f.now.windFrom],['The harbour','2026-03-01 14:00',4.5,'overcast','W']);
  assert.deepEqual(f.source,{title:'Harbour station',href:'https://station.aimmerse-sample.org/'});assert.deepEqual(asked,['https://station.aimmerse-sample.org/now.json']);
  let went=0;await forecast('Lisbon',{reach,fetcher:nobody,locate:async()=>{went++;return null}});assert.equal(went,1,'the built-in driver is asked for any other place');
}));
test('weather: a full forecast gets its weekday, its wind and its sun worked out',async()=>{
  const {reach}=await swapped('weather',async()=>({place:'Somewhere',at:[60,10],localTime:'2026-03-01T12:00',now:{temp:1,sky:'snow',snowCm:2},hours:[{day:'2026-03-01',at:'22:00',temp:-3,sky:'clear'}],days:[{day:'2026-03-01',min:-4,max:2,sky:'snow',sunrise:'07:00',sunset:'17:00'}]}));
  const f=await forecast('Somewhere',{reach,fetcher:nobody,locate:nobody});
  assert.equal(f.days[0].weekday,'Sunday');assert.deepEqual([f.now.sun.up,f.now.sun.height,f.now.daylight,f.hours[0].sun.up],[true,1,true,false]);
});
test('data: the sample\'s rows come with their source, and what it does not know goes on to the built-in drivers',()=>outside({'register.aimmerse-sample.org':{2023:410,2024:455,2025:498}},async asked=>{
  const {reach,x}=await run(config);assert.deepEqual(x.order('data'),['sample-data','world-bank','wikidata']);
  const t=await find('ships at the harbour',{years:[2024,2025],reach,fetcher:nobody});
  assert.deepEqual(t,{title:'Ships calling at the harbour',unit:'ships',rows:[['The harbour',455,2024],['The harbour',498,2025]],names:{},source:{name:'Harbour register',url:'https://register.aimmerse-sample.org/ships',licence:'CC BY 4.0'}});
  assert.deepEqual(asked,['https://register.aimmerse-sample.org/ships.json']);
  assert.deepEqual(held({kind:'bars',items:[['The harbour 2024',450],['The harbour 2025',498]]},[t]).fig.items,[['The harbour 2024',455],['The harbour 2025',498]],'a figure is held to them like any others');
  await assert.rejects(find('population',{places:['Japan'],reach,fetcher:nobody,folder:path.join(os.tmpdir(),'flow-no-data'),memory:new Map(),line:nobody}),/the built-in driver was asked/);
}));
const metro={stops:[{code:'a',name:'Harbour',lat:59,lng:10},{code:'b',name:'Market',lat:59.01,lng:10.01},{code:'c',name:'Hill',lat:59.02,lng:10.02}],lines:[{number:'1',title:'Red line',colour:'#cc0000',stops:['a','b']},{number:'2',title:'Blue line',colour:'blue',stops:['b','c']}]};
test('transit: the sample\'s lines join at the station they share, are kept for the run and drawn like any network',()=>outside({'metro.aimmerse-sample.org':metro},async asked=>{
  const {reach}=await run(config),o={reach,mode:'tram',fetcher:nobody,locate:nobody};
  assert.equal(known('Sampleville',{mode:'tram'}),undefined,'nobody has asked yet');
  const net=await network('Sampleville',o);assert.equal(await network('sampleville',o),net);assert.equal(known('Sampleville',{mode:'tram'}),net);assert.equal(asked.length,1,'one question for all of it');
  assert.deepEqual(net.stations.map(s=>[s.name,s.lines,s.interchange]),[['Harbour',[0],false],['Market',[0,1],true],['Hill',[1],false]]);assert.deepEqual(net.lines.map(l=>l.color),['#cc0000','#0000ff']);
  const told=facts(net);assert.equal(told.source,'Sample Metro');assert.equal(told.interchanges,1);assert.equal(scheme(net).transit.lines.length,2);
}));
test('maps: the sample draws the vector tiles, once each, and leaves the relief to the built-in driver',()=>outside({'tiles.aimmerse-sample.org':layer},async asked=>{
  const {reach}=await run(config),folder=fs.mkdtempSync(path.join(os.tmpdir(),'flow-tiles-')),relief=png(256,256),built=[];
  const atlas=tiles({reach,folder,fetcher:async u=>{built.push(u);return new Response(relief)}});
  assert.deepEqual(await atlas.get('vector',3,1,2),layer);await atlas.get('vector',3,1,2);assert.deepEqual(asked,['https://tiles.aimmerse-sample.org/3/1/2.pbf']);
  assert.deepEqual(fs.readdirSync(folder),[],'never among the built-in tiles on disk');
  assert.deepEqual(await atlas.get('relief',3,1,2),relief);assert.equal(built.length,1);assert.equal(atlas.valid('vector',3,1,2),true);
  fs.rmSync(folder,{recursive:true,force:true});
}));
test('maps: where the built-in source has nothing, another driver\'s failure does not tear a hole',()=>outside({},async()=>{
  const {reach}=await swapped('maps',async()=>{throw Error('down')}),folder=fs.mkdtempSync(path.join(os.tmpdir(),'flow-tiles-'));
  assert.equal((await tiles({reach,folder,fetcher:async()=>new Response(null,{status:404})}).get('relief',3,1,1)).length,0);
  fs.rmSync(folder,{recursive:true,force:true});
}));
test('pages: the sample reads its own wiki and nothing else',()=>outside({'wiki.aimmerse-sample.org':{name:'Harbour',body:'Built in 1902.\n\nStill in use.',related:[{name:'Market',slug:'market'}],visitors:[['2024',1200],['2025',1500]],photo:{caption:'The harbour',file:'https://wiki.aimmerse-sample.org/f/1.jpg'}}},async asked=>{
  const {reach,x}=await run(config),reader=web({reach:reachWithout(reach),extensions:x}),p=await reader.read('https://wiki.aimmerse-sample.org/harbour');
  assert.deepEqual(p,{url:'https://wiki.aimmerse-sample.org/harbour',title:'Harbour',about:'',text:'Built in 1902.\nStill in use.',links:[['Market','https://wiki.aimmerse-sample.org/market']],
    numbers:[{title:'visitors by year',unit:'people',items:[['2024',1200],['2025',1500]]}],pictures:[['The harbour','https://wiki.aimmerse-sample.org/f/1.jpg',undefined]]});
  assert.equal(await reader.read('https://wiki.aimmerse-sample.org/harbour'),p,'remembered');assert.equal(asked.length,1);
  await assert.rejects(reader.read('https://example.org/'),/switched the open web off/,'any other page goes to the built-in driver');
  await assert.rejects(reader.read('http://wiki.aimmerse-sample.org/harbour'),/Only plain public https/);await assert.rejects(reader.read('https://127.0.0.1/'),/not on the open web/,'no driver sees a private address');
}));
test('places: the sample\'s places serve the need, the weather and the transit lines',async()=>{
  const {reach,x}=await run(config);
  const usual=async()=>answer({results:[]});
  assert.deepEqual(await locate('The old lighthouse',{reach,fetcher:usual}),{name:'The old lighthouse',latitude:59.02,longitude:10.53,admin1:'Vestfold',country:'Norway'});
  assert.equal(await locate('Nowhere at all',{reach,fetcher:usual}),null);
  assert.deepEqual((await x.need({places:'The old lighthouse',from:'sample-places'})).found,[{name:'The old lighthouse',lat:59.02,lon:10.53,country:'Norway',region:'Vestfold'}]);
});
test('a wrong shape is refused with a plain reason, for every ability, and told to the owner once',()=>outside({},async(asked,warned)=>{
  const bad={
    pictures:[[()=>'none',/the answer must be an object or a list of pictures; it is the text "none"/],[()=>[{title:'A'}],/pictures\[0\]\.image must be an https address; it is missing/],[()=>[{image:'http://a.org/1.jpg'}],/public host/]],
    facts:[[()=>[{title:'A'}],/facts\[0\]\.text must be words; it is missing/],[()=>7,/it is 7/]],
    places:[[()=>({name:'A',lat:'59',lon:1}),/places\[0\]\.lat must be a number from -90 to 90; it is the text "59"/],[()=>({name:'A',lat:91,lon:1}),/it is 91/]],
    pages:[[()=>({title:'A'}),/text must be words/],[()=>({title:'A',text:'b',numbers:[{title:'n',items:[['a','7']]}]}),/numbers\[0\]\.items\[0\]\[1\] must be a number/],[()=>({title:'A',text:'b',links:{}}),/links must be a list; it is an object/]],
    maps:[[()=>'tile',/a tile must be bytes/],[()=>Buffer.from('<html>'),/Mapbox Vector Tile/],[()=>Buffer.from([0x1f,0x8b,8]),/still gzip/],[()=>layer.subarray(0,4),/Mapbox Vector Tile/],[()=>Buffer.alloc(6e6+1),/at most 6 MB/]],
    transit:[[()=>({lines:[]}),/stations must be a list; it is missing/],[()=>({stations:[{name:'A',lat:1,lon:1},{name:'B',lat:2,lon:2}],lines:[{ref:'1',runs:[[0,2]]}]}),/lines\[0\]\.runs\[0\]\[1\] must be a whole number from 0 to 1; it is 2/],
      [()=>({stations:[{name:'A',lat:1,lon:1},{name:'B',lat:2,lon:2}],lines:[{ref:'1',color:'very red',runs:[[0,1]]}]}),/lines\[0\]\.color must be a colour/]],
    data:[[()=>({rows:[['A','7']]}),/rows\[0\]\[1\] must be a number; it is the text "7"/],[()=>({title:'T',rows:[['A',7]],source:{name:'S',url:'https://s.aimmerse-sample.org/',licence:'CC0'}}),/unit must be words; it is missing/],
      [()=>({title:'T',unit:'m',rows:[['A',7]]}),/source must be an object; it is missing/],[()=>({title:'T',unit:'m',rows:[['A',7]],source:{name:'S',url:'https://s.aimmerse-sample.org/'}}),/source\.licence must be words/],[()=>({title:'T',unit:'m',rows:[['A',7,2020],['a',8,2020]]}),/rows\[1\] tells of a in 2020 a second time/]],
    weather:[[()=>({place:'A',localTime:'noon'}),/days must be a list/],[()=>({place:'A',localTime:'2026-03-01 14:00',now:{temp:4,sky:'nice'},hours:[],days:[]}),/now\.sky must be one of clear, .*it is the text "nice"/],[()=>({place:'A',localTime:'2026-03-01 14:00',now:{temp:400,sky:'clear'},hours:[],days:[]}),/now\.temp must be a number from -100 to 70; it is 400/]]};
  assert.deepEqual(Object.keys(bad).sort(),Object.keys(contracts()).filter(k=>ask[k]).sort());
  for(const [ability,cases] of Object.entries(bad))for(const [say,why] of cases){
    const made=await swapped(ability,async()=>say());warned.length=0;
    // The writer's need tells the reason in its note; every other ability fails with it.
    if(ability==='facts')assert.match((await ask.facts(made)).note,why);else await assert.rejects(ask[ability](made),why,ability);
    if(ability!=='facts')await ask[ability](made).catch(()=>{});assert.equal(warned.length,1,ability+': told once');assert.match(warned[0],/The driver mine \(.*mine\.js\) gave no answer: /);
  }
  for(const say of [()=>Buffer.from('GIF89a'),()=>png(512,512)])await assert.rejects(ask.maps(await swapped('maps',async()=>say()),'relief'),/a relief tile must be (a PNG|256 by 256 pixels; it is 512 by 512)/);
}));
test('a driver of any ability is refused a host it does not declare',()=>outside({'evil.aimmerse-sample.org':{}},async asked=>{
  for(const ability of Object.keys(ask)){
    const made=await swapped(ability,async(x,{fetch})=>{await fetch('https://evil.aimmerse-sample.org/');return null}),why=/evil\.aimmerse-sample\.org is not declared by this driver/;
    if(ability==='facts')assert.match((await ask.facts(made)).note,why);else await assert.rejects(ask[ability](made),why,ability);
  }
  assert.deepEqual(asked,[],'nobody was asked');
}));
test('the order of an ability with one built-in way is the owner\'s to choose, never the writer\'s',async()=>{
  const {x}=await run(config);assert.deepEqual(x.order('weather'),['sample-weather','open-meteo']);
  assert.throws(()=>x.line({id:'weather',avoid:['sample-weather']}),/asked in the order the owner chose/);
  assert.throws(()=>extensionsOf(configure()).line({id:'weather',prefer:['open-meteo']}),/one way of working/);
});
test('an extension that comes later takes drivers of code by declaring its one call and its check',async()=>{
  // The looks declare no contract of their own: here they stand for such an extension.
  const later=catalogue().find(e=>e.id==='looks');later.code={call:'outline',check:a=>{if(typeof a?.high!=='number')throw Error('high must be a number');return {high:a.high}}};
  try{
    const {loaded,x}=await run({extensions:{mine:{for:'looks',kind:'code',module:'./mine.js'},looks:{prefer:['mine']}}},examples,async()=>({id:'mine',kind:'code',declares:[],calls:{outline:async()=>({high:2,more:1})}}));
    assert.deepEqual(loaded.refused,[]);assert.deepEqual((await x.serve('looks','a picture')).value,{high:2});assert.equal(x.order('looks')[0],'mine');
  }finally{delete later.code}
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
  for(const [ability,id] of Object.entries({pictures:'sample-pictures',facts:'sample-facts',places:'sample-places',pages:'sample-pages',maps:'sample-maps',transit:'sample-transit',weather:'sample-weather',data:'sample-data'}))
    assert.match(out.stdout,new RegExp('  '+ability+': .*\\n    drivers in order: .*'+id+' \\((code|library), by owner, from .*'+id+'\\.js\\)'));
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

// What a writer brings on the fly is data, and carries search words only.
const guest={for:'pictures',id:'guest',name:'Guest',purpose:'Pictures of a guest.',entry:{search:'https://api.guest-museum.org/v1/search?q={words}&fields=id,title&limit=6'},read:{search:{items:'works',title:'t',image:'i'}}};
test('an address a writer brings places its search words and nothing more; the owner\'s stays as free as it was',()=>{
  const item={search:{ids:'ids'},item:{image:'i'}},cases=[
    ['https://api.guest-museum.org/c/the viewer lives in Oslo?q={words}',/carries no text of its own \("the viewer lives in Oslo" in its path\)/],
    ['https://api.guest-museum.org/c/the%20viewer/{words}',/carries no text of its own/],
    ['https://api.guest-museum.org/the-viewer-asked-about-a-surgery-in-oslo-today/{words}',/carries no text of its own/],
    ['https://api.guest-museum.org/s?q={words}&note=what+the+viewer+said',/"note=what\+the\+viewer\+said" in its query/],
    ['https://api.guest-museum.org/'+'abcdefgh/'.repeat(20)+'{words}',/more than 160 characters besides the search words/],
    ['https://the-viewer-asked-about-a-surgery-in-oslo.guest-museum.org/{words}',/its host is too long/],
    ['https://api.guest-museum.org/{lang}/s?q={words}',/one kind of place in an address, not \{lang\} and \{words\}/],
    ['https://api.guest-museum.org/s?q={id}',/\{id\} has no place here, only \{words\}/],['https://api.guest-museum.org/s?q={text}',/only the places/],
    ['https://{words}@api.guest-museum.org/',/no user, password or fragment/],['https://me:it@api.guest-museum.org/{words}',/no user, password or fragment/],
    ['https://{words}.guest-museum.org/',/the host is fixed/],['https://api.guest-museum.org/s#{words}',/fragment/]];
  for(const [search,why] of cases)assert.throws(()=>extensionsOf(configure()).line({...guest,entry:{search}}),why,search);
  assert.throws(()=>extensionsOf(configure()).line({...guest,entry:{search:guest.entry.search,item:'https://api.guest-museum.org/o/{words}'},read:item}),/\{words\} has no place here, only \{id\}/);
  const x=extensionsOf(configure());assert.match(x.line(guest),/brought guest/);
  assert.ok(extensionsOf(configure(),{guest:{...guest,entry:{search:'https://api.guest-museum.org/a%20long%20text/{lang}/{words}'}}}).brought.length,'the owner writes any public address');
});
test('the words are cut and encoded, and the host is told in the terminal once',async()=>{
  const asked=[],lines=[],warn=console.warn,get=async url=>{asked.push(url);return {status:200,text:'{"works":[]}'}};console.warn=(...a)=>lines.push(a.join(' '));
  try{
    const x=extensionsOf(configure(),{owned:{...guest,id:'owned',entry:{search:'https://api.owned-museum.org/s?q={words}'}}},{get});x.line(guest);
    await x.pictures('guest','tram & <b>"28"</b>\n{"a":1} Évora/#?=%');await x.pictures('guest','lisbon '.repeat(40));await x.pictures('owned','a/b');
    await assert.rejects(x.pictures('guest','{"}'),/No words to search for/);
    assert.equal(new URL(asked[0]).searchParams.get('q'),'tram & b 28 b a 1 Évora');assert.match(asked[0],/q=tram%20%26%20b%2028/);
    const q=new URL(asked[1]).searchParams.get('q');assert.ok(q.length<=80&&q.length>70);assert.match(asked[2],/q=a%2Fb$/,'the owner\'s driver is filled as it was');
    assert.deepEqual(lines,['The writing model brought a source of its own: api.guest-museum.org is asked for pictures, with search words only']);
  }finally{console.warn=warn}
});
test('dropping a driver makes no room for new addresses: six sets of them in a session',()=>{
  const x=extensionsOf(configure()),at=n=>({...guest,entry:{search:'https://api.guest-museum.org/v'+n+'/s?q={words}'}});
  for(let i=0;i<6;i++){x.line(at(i));x.line({id:'guest',drop:true})}
  assert.throws(()=>x.line(at(6)),/At most 6 drivers can be brought in one session, dropped ones among them/);assert.match(x.line(at(2)),/brought guest/,'one it had already may come back');
});
