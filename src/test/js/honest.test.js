// What a scene shows is true or is not shown: a form is declined, a picture is not shown again, a machine comes when it is built.
import {studio,row,tick} from './stand-ins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {quick} from './clock.js';
import {shape} from '../../main/js/extensions/builders/drivers/shape.js';
import {creator} from '../../main/js/core/plain.js';
import {build,scheme} from '../../main/js/extensions/transit/index.js';
import {configure} from '../../main/js/core/entrypoints.js';

const open=(acts,more={},pictures)=>{const s=studio({async mind(){},...acts},pictures),c=s.open({reach:configure({wikipedia:false}),...more});c.connect('en',{quiet:true});return {s,c}};
const until=async(f,ms=3000)=>{for(let t=0;t<ms&&!f();t+=10)await tick(10);return f()};
const at=(c,focus)=>c.snapshot().steps.find(x=>x.focus===focus),photo=id=>({id,url:'https://x.example/'+id+'.jpg',title:'T '+id,author:'A',license:'CC0'});
const spec='{"mechanism":"Quern","loop":8}\n{"id":"disc","make":"lathe","profile":[[0,0],[10,0],[10,4],[0,4]],"spin":0.2,"label":"Disc"}\n{"id":"base","make":"lathe","profile":[[0,-9],[10,-9],[10,-5],[0,-5]],"label":"Base"}\n{"beat":[0,"The disc turns.","disc"]}\n{"beat":[4,"The base stands still.","base"]}\n';
const shots={file:async()=>import.meta.filename,share:({url,...rest})=>rest},eye=async(q,send)=>send('{"pick":1,"core":[500,500],"true":"unclear"}\n');

// The names differ from test to test, as an approved machine is kept in the data folder and is then there at once.
test('A machine outlives the scene that asked for it and comes as a scene of its own; meanwhile nobody waits for it',async()=>{
  let give,cut=false,asks=0;const built=new Promise(r=>{give=r});
  const {s,c}=open({eye,async hand(q,send){if(q.viewerSays){send(row({focus:'Handmill',see:'handmill',mechanism:'oat quern: the disc turning',part:'disc'}));send(row({focus:'Again',see:'millstone',mechanism:'oat quern: seen from above'}))}},
    async build(q,send,signal){asks++;signal.addEventListener('abort',()=>{cut=true},{once:true});await built;send(spec)}},{},{search:async q=>[photo(q)],...shots});
  await c.say('a quern');assert.ok(await until(()=>asks&&at(c,'Handmill')?.done));
  const first=at(c,'Handmill');assert.equal(first.mech,undefined,'the page is promised no machine');assert.equal(first.photo.id,'handmill');
  // The page gives the scene up, as it did in the plays; the build goes on.
  c.trouble({kind:'left out',id:first.id,detail:'nothing to show with it'});await tick(20);assert.equal(at(c,'Handmill'),undefined);assert.equal(cut,false);
  c.air(at(c,'Again').id);await until(()=>s.of('mind').at(-1)?.said.machinesBuilding);assert.deepEqual(s.of('mind').at(-1).said.machinesBuilding,['oat quern']);assert.equal(asks,1,'both scenes asked for one machine');
  give();assert.ok(await until(()=>c.snapshot().steps.some(x=>x.mechanism)));await tick(30);
  const made=c.snapshot().steps.filter(x=>x.mechanism);assert.equal(made.length,1);assert.equal(made[0].say,'The disc turns.');c.close();
});
test('A new line lets go of a machine its answer does not ask for, keeps one it asks for; a wish about the screen keeps all',async()=>{
  for(const [line,left] of [['bread',true],['the same mill',false],['darker',false]]){
    let cut=false;const {c,s}=open({async hand(q,send){if(q.viewerSays==='darker')send('{"look":{"theme":"dark"}}\n');else if(q.viewerSays)send(row(q.viewerSays==='bread'?{focus:'Loaf'}:{focus:'Mill',mechanism:'rye quern: turning'}))},
      build:(q,send,signal)=>new Promise((_,no)=>signal.addEventListener('abort',()=>{cut=true;no(signal.reason)},{once:true}))});
    await c.say('a mill');assert.ok(await until(()=>s.of('build').length));await c.say(line);await tick(40);assert.equal(cut,left,line);c.close();await tick(5);assert.equal(cut,true,'nothing is built once the flow is closed');
  }
});
test('What the sculptor declines stands on its sentence alone, without a form; never two such scenes in a row',async()=>{
  const {s,c}=open({async shape(q,send){send('{"none":"a cat needs a photograph"}')},async hand(q,send){if(q.viewerSays){send(row({focus:'Cat',see:'cat'}));send(row({focus:'Dog',see:undefined}))}}});
  await c.say('pets');assert.ok(await until(()=>at(c,'Cat')?.alone&&!at(c,'Dog')));
  const cat=at(c,'Cat');assert.equal(cat.form,null);assert.equal(cat.shape,undefined);assert.equal(cat.photo,null);
  assert.ok(s.events.some(([e,d])=>e==='patch'&&d.id===cat.id&&d.patch.alone===true),'the page is told');
  assert.equal(s.of('shape').filter(a=>/Cat/.test(a.said)).length,1,'a no is an answer and is not asked again');c.close();
});
test('While a photograph is still looked for, the next scene may go on air with its sentence, and the picture then takes it',async()=>quick(async()=>{
  let give;const {c}=open({eye,async shape(q,send){send('{"none":"a living thing"}')},async hand(q,send){if(q.viewerSays)send(row({focus:'Cat',see:'cat'}))}},{},{search:()=>new Promise(r=>{give=()=>r([photo('cat')])}),...shots});
  c.say('a cat');for(let t=0;t<14000&&!at(c,'Cat')?.alone;t+=100)await tick(100);assert.equal(at(c,'Cat').alone,true);assert.equal(at(c,'Cat').photo,undefined);
  give();for(let t=0;t<2000&&!at(c,'Cat').photo;t+=50)await tick(50);assert.equal(at(c,'Cat').photo.id,'cat');assert.ok(!at(c,'Cat').alone);c.close();
}));
test('Of an amount no form is asked for at all, nor of a chart, letters or a flag; the writers hear why once',async()=>{
  const sayings=['Sweden has about 10.6 million people.','The harbour handles 71% of all grain.','В стране живёт 5,6 млн человек.'];
  const told=[],{s,c}=open({async mind(q){told.push(...(q.viewerTrouble||[]).filter(t=>t.kind==='no form of an amount'))},async hand(q,send){if(q.viewerSays){sayings.forEach((say,i)=>send(row({focus:'N'+i,see:'n'+i,say})));send(row({focus:'Flag',see:undefined,form:'the flag of a country in the wind'}))}}});
  await c.say('people');await until(()=>at(c,'N0')?.alone);await tick(40);assert.equal(s.of('shape').length,0);assert.equal(at(c,'N0').alone,true);
  await until(()=>told.length);assert.equal(told.length,1);assert.match(told[0].detail,/"need":\{"data"/);c.close();
  // A size, a year or a count of parts is no such amount: an arch of 30 m is still an arch.
  const plain=open({async hand(q,send){if(q.viewerSays)send(row({focus:'Arch',see:'arch',say:'The arch of 1890 spans 30 m on 2 piers, 100 miles away.'}))}});
  await plain.c.say('an arch');assert.ok(await until(()=>at(plain.c,'Arch')?.shape));plain.c.close();
});
test('Bars on one line are refused as a chart, and the sculptor is told once; stairs and columns are no bars',async()=>{
  const n='floor(b*7)',x=`-1+(${n}+.15+.7*fract(b*7*31.7))/3.5`,tall=`(.3+.7*fract(sin(${n}*12.9+1)*43.7))`,bars={x,y:`-.8+a*1.5*${tall}`,z:'0',c:'.8'};
  assert.throws(()=>shape(bars),error=>error.chart&&/never imitates a chart/.test(error.message));
  assert.ok(shape({...bars,y:'-.8+a*1.5'}),'columns of one height');assert.ok(shape({...bars,x:`-1+(${n}+fract(b*7*31.7))/3.5`,y:`-.8+a*.2*(${n}+1)`}),'stairs');
  const {s,c}=open({async shape(q,send){send(JSON.stringify(bars))},async hand(q,send){if(q.viewerSays)send(row({focus:'Town',see:'town'}))}});
  await c.say('a town');assert.ok(await until(()=>at(c,'Town')?.alone));assert.equal(s.of('shape').length,2);assert.match(s.of('shape')[1].said,/It is a bar chart/);c.close();
});
test('A photograph that comes when its scene has left was seen by nobody: the next scene may have it, on the screen too',async()=>{
  // Live: seven scenes about a breaking wave stood as forms, as the only photograph had gone to scenes that were over.
  const gates={};const {c}=open({eye,async hand(q,send){if(q.viewerSays)for(const n of [1,2,3])send(row({focus:'Wave '+n,see:'wave '+n}))}},{},{search:q=>new Promise(r=>{(gates[q]??=[]).push(()=>r([photo('surf')]))}),...shots});
  await c.say('a wave');await until(()=>gates['wave 2']);const id=n=>at(c,'Wave '+n).id;
  c.air(id(1));c.air(id(2));gates['wave 1'].forEach(f=>f());await until(()=>at(c,'Wave 1').photo);gates['wave 2'].forEach(f=>f());
  assert.ok(await until(()=>at(c,'Wave 2').photo),'the scene on the screen gets it');assert.equal(at(c,'Wave 2').photo.id,'surf');c.close();
});
test('A picture seen in the last twelve scenes is not shown whole again; another one is looked for',async()=>{
  const names=[...Array(12)].map((_,i)=>'thing '+i),run=async between=>{
    const {c}=open({eye,async hand(q,send){if(q.viewerSays)for(const see of ['harbour',...names.slice(0,between),'port'])send(row({focus:see,see}))}},{},{search:async q=>q==='port'?[photo('harbour'),photo('crane')]:[photo(q.replace(' ',''))],...shots});
    await c.say('a harbour');await until(()=>at(c,'port')?.done);const id=at(c,'port').photo?.id;c.close();return id};
  assert.equal(await run(8),'crane');
});
test('A comparison keeps its second picture: a later scene that had it looks for another',async()=>{
  const {c}=open({async eye(q,send){const asked=JSON.parse(q[0].text);if(asked.state==='jaguar')await tick(60);send('{"pick":1,"shows":"yes","core":[500,500],"true":"unclear"}\n')},async hand(q,send){if(q.viewerSays){send(row({focus:'Both',see:'leopard',versus:{see:'jaguar',labels:['leopard','jaguar']}}));send(row({focus:'Body',see:'jaguar body'}))}}},{},
    {search:async q=>q==='leopard'?[photo('spots')]:[photo('jag'),photo('jag2')],...shots});
  await c.say('compare them');assert.ok(await until(()=>at(c,'Both')?.versus));assert.equal(at(c,'Both').versus.photo.id,'jag');
  assert.ok(await until(()=>at(c,'Body').photo?.id==='jag2'));c.close();
});
test('A figure of the writer\'s own numbers is not shown twice, and one of a forecast says its unit',async()=>{
  const fig=(a,b)=>({kind:'bars',title:'Wind',unit:'m/s',items:[['Gusts',a],['Wind',b]]});
  const {s,c}=open({async hand(q,send){if(q.viewerSays){send(row({focus:'One',fig:fig(5.83,3.08)}));send(row({focus:'Two',fig:fig(5.8,3.08)}))}else if(q.figureRefused)send(row({focus:'Two'}))}});
  await c.say('wind');await until(()=>at(c,'Two'));assert.equal(at(c,'One').fig.unit,'m/s');assert.equal(at(c,'Two').fig,undefined);assert.match(s.of('hand').at(-1).said.figureRefused.why,/just shown this very figure/);c.close();
  const w=open({async hand(q,send){if(q.viewerSays)send('{"need":{"weather":"Oslo"}}\n');else if(q.webAnswered)send(row({focus:'Week',fig:{...fig(5,3),unit:undefined}}));else if(q.figureRefused)send(row({focus:'Week',fig:fig(5,3)}))}},
    {fetcher:async u=>new Response(JSON.stringify(/geocoding/.test(u)?{results:[{name:'Oslo',latitude:59.9,longitude:10.7,country:'Norway'}]}:{}))});
  await w.c.say('the weather in Oslo');assert.ok(await until(()=>at(w.c,'Week')));assert.equal(at(w.c,'Week').fig.unit,'m/s');assert.match(w.s.of('hand').at(-1).said.figureRefused.why,/no "unit"/);w.c.close();
});
test('A credit names an author, never what was done to the file by somebody who is not named',()=>{
  assert.equal(creator('Bureau of Land Management, cleaned up and color-corrected by'),'Bureau of Land Management');
  assert.equal(creator('Bureau of Land Management, cleaned up and color-corrected by\n<a href="//commons.wikimedia.org/wiki/User:X">X</a>'),'Bureau of Land Management');
  assert.equal(creator('Jane Roe edited by'),'Jane Roe');assert.equal(creator('2010 by Jane Roe [user: jr, mail: jane at example.org, www: example.org]'),'Jane Roe');
  for(const name of ['NASA/JPL-Caltech, processed by Kevin Gill','Stephen by the Sea','Jorge Franganillo','Baby Jane'])assert.equal(creator(name),name);
});
// Five stops of two real lines of Vienna, as the open map gave them (OpenStreetMap contributors, ODbL). A viewer read the
// neighbour's name at the interchange: the names here are right, and each stands at its own place.
test('Neighbouring stations of a real network keep their own names, and the interchange its own',()=>{
  const stop=(id,name,lat,lon)=>({type:'node',id,lat,lon,tags:{name,network:'VOR',public_transport:'stop_position',railway:'stop'}}),line=(id,ref,colour,stops)=>({type:'relation',id,tags:{type:'route',route:'subway',ref,name:ref,colour},members:stops.map(s=>({type:'node',ref:s,role:'stop'}))});
  const net=build({place:'Vienna',mode:'subway',at:[48.208,16.372],elements:[stop(1,'Stephansplatz',48.20841,16.37215),stop(2,'Stephansplatz',48.20799,16.37161),stop(3,'Stubentor',48.20689,16.37918),stop(4,'Schwedenplatz',48.21171,16.37766),stop(5,'Landstraße',48.20572,16.38564),
    line(11,'U1','#e3000f',[4,1]),line(12,'U3','#ef7c00',[2,3,5])]},'en'),of=name=>net.stations.find(s=>s.name===name);
  assert.equal(net.stations.length,4);assert.ok(of('Stephansplatz').interchange);assert.deepEqual(of('Stephansplatz').lines.length,2);assert.ok(!of('Stubentor').interchange);
  assert.deepEqual(scheme(net,{names:['Stephansplatz']}).transit.names.map(i=>net.stations[i].name),['Stephansplatz']);
});
