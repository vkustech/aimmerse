import {studio,row,tick} from './stand-ins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {load,extensionsOf} from '../../main/js/core/extensions.js';
import {configure,tableWith} from '../../main/js/core/entrypoints.js';
import {sealed} from '../../main/js/core/journey.js';

// What is on the screen names whoever gave it: the owner's own driver where that answered, the usual service where not.
const net={place:'Sampleville',stations:[{name:'Mill',lat:50,lon:10},{name:'Dock',lat:50.1,lon:10.1},{name:'Gate',lat:50.2,lon:10}],lines:[{ref:'1',name:'One',color:'#0072ba',runs:[[0,1,2]]}]};
const sky={place:'The harbour',localTime:'2026-03-01 14:00',now:{temp:4,sky:'overcast'},hours:[],days:[]};
async function owner(ability,call,answer){
  const id='own-'+ability,config={[id]:{for:ability,kind:'code',module:'./own.js'},[ability]:{prefer:[id]}},loaded=await load(config,{from:import.meta.dirname,importer:async()=>({id,kind:'code',calls:{[call]:async()=>answer},
    declares:[{id:id+'-host',provider:id,name:'Harbour office',kind:ability,purpose:'Of the harbour.',entry:{now:'https://office.aimmerse-sample.org/now.json'},sends:'nothing',credit:{title:'Harbour office',href:'https://office.aimmerse-sample.org/'}}]})});
  assert.deepEqual(loaded.refused,[]);const reach=configure(undefined,tableWith(loaded.declares));return {reach,extensions:extensionsOf(reach,config,{loaded})};
}
const nobody=async()=>{throw Error('no network in tests')};
async function shown(options,ask,step){
  const told=[],s=studio({async hand(r,send){if(r.webAnswered){told.push(r.webAnswered);send(row(step))}else if(r.viewerSays)send(JSON.stringify({need:ask})+'\n')},async mind(){}});
  const c=s.open({fetcher:nobody,...options});c.connect('en',{quiet:true});await c.say('go');await tick(60);const one=c.snapshot().steps.find(x=>x.from==='hand');
  assert.ok(one,JSON.stringify(told));
  // Seen, and kept as a saved journey keeps it.
  c.air(one.id);const kept=sealed(c.journey()[0]);c.close();return {source:one.source,kept:kept.source,told:told[0]};
}
const lined={transit:'Sampleville',mode:'subway'},drawn={transit:{place:'Sampleville',mode:'subway'}};
test('The weather and the lines of a city from the owner\'s driver carry the driver\'s credit, in a saved journey too',async()=>{
  const w=await shown(await owner('weather','forecast',sky),{weather:'the harbour'},{}),office={title:'Harbour office',href:'https://office.aimmerse-sample.org/',live:true};
  assert.deepEqual(w.source,office);assert.deepEqual(w.kept,office);
  const t=await shown(await owner('transit','network',net),lined,drawn);
  assert.deepEqual(t.source,{title:'Harbour office',live:true});assert.deepEqual(t.kept,t.source);assert.match(t.told.note,/from Harbour office\./);
});
test('An answer that names nobody, or the usual service, carries the usual credit',async()=>{
  for(const source of [undefined,'OpenStreetMap']){
    const lines={place:'Sampleville',mode:'subway',lines:[{ref:'1',name:'One',color:'#0072ba',stations:[0,1,2],runs:[[0,1,2]]}],stations:net.stations.map(s=>({...s,lines:[0],interchange:false})),bounds:[[50,10],[50.2,10.1]],source};
    const t=await shown({transit:{network:async()=>lines,known:()=>lines}},lined,drawn);
    assert.match(t.source.title,/OpenStreetMap/);assert.match(t.source.href,/openstreetmap\.org/);assert.match(t.told.note,/from OpenStreetMap\./);
  }
});
test('What is known of a city is asked of the registry of this very channel, not of the one made last',async()=>{
  const mine=await owner('transit','network',net);let drawnAtOnce;
  const s=studio({async hand(r,send){if(r.webAnswered){extensionsOf(configure());send(row(drawn));drawnAtOnce=!!s.events.filter(([e])=>e==='step').at(-1)?.[1].map}else if(r.viewerSays)send(JSON.stringify({need:lined})+'\n')},async mind(){}});
  const c=s.open({fetcher:nobody,...mine});c.connect('en',{quiet:true});await c.say('go');await tick(20);c.close();
  assert.equal(drawnAtOnce,true,'the lines are there the moment the scene is');
});
