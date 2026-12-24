import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {channel} from './closing.js';
import {model,place,symbol} from '../../main/js/extensions/builders/drivers/bodies.js';

// Twelve answers of the real builder, as they came: {name: {asked, bodies, links, note}}.
const recorded=JSON.parse(fs.readFileSync(new URL('../resources/bodies.json',import.meta.url),'utf8')),made=k=>model(structuredClone(recorded[k]),recorded[k].asked);
const SUN=['sun','Sun',696,'#ffcc42',[0,0,0]],planet=(id,name,r,far,period,more)=>[id,name,r,'#4389dc',{around:'sun',r:far,period,phase:0,...more}];
const earth=planet('earth','Earth',6.4,150,365),mars=planet('mars','Mars',3.4,228,687),asked='the planets on their orbits round the Sun';
const build=(bodies,more={})=>model({bodies,note:'Not to scale.',...more},asked);
const seen=(m,t)=>m.bodies.map(b=>{const p=place(b,t,id=>m.bodies.find(x=>x.id===id)).map((v,i)=>(v-m.centre[i])*m.scale),near=2.7/(2.7-p[2]);return [p[0]*near,p[1]*near,b.r*m.scale*near]});

test('In the twelve recorded answers no body on an orbit ever hides or touches another, from the front as in space',()=>{
  assert.equal(Object.keys(recorded).length,12);
  for(const k in recorded){
    const m=made(k);if(!m.bodies.some(b=>b.orbit))continue;
    for(let i=0;i<500;i++){ // also past the end of the story, for the slow ones
      const all=seen(m,m.bodies.some(b=>b.path)?m.loop*i/500:i/5);
      all.forEach(([x,y,r],a)=>{
        assert.ok(Math.abs(x)-r<1.3&&Math.abs(y)-r<.9,k+': '+m.bodies[a].id+' leaves the frame');
        for(let b=0;b<a;b++)assert.ok(Math.hypot(x-all[b][0],y-all[b][1])>r+all[b][2],k+': '+m.bodies[a].id+' on '+m.bodies[b].id);
      });
    }
  }
});
test('Sizes, distances and periods are compressed and keep the order of nature',()=>{
  const m=made('solar'),raw=recorded.solar.bodies,by=(list,of)=>[...list].sort((a,b)=>of(a)-of(b)).map(b=>b.id??b[0]).join();
  assert.equal(by(m.bodies,b=>b.r),by(raw,b=>b[2]));
  const out=m.bodies.filter(b=>b.orbit),told=raw.filter(b=>b[4].around);
  assert.equal(by(out,b=>b.orbit.r),'mercury,venus,earth,mars,jupiter,saturn,uranus,neptune');
  assert.equal(by(out,b=>b.orbit.r),by(told,b=>b[4].r));assert.equal(by(out,b=>b.orbit.period),by(told,b=>b[4].period));
  const times=out.map(b=>b.orbit.period),sizes=m.bodies.map(b=>b.r);
  assert.ok(Math.min(...times)>=4&&Math.max(...times)<=73,'slow enough to follow: '+times);assert.ok(Math.max(...sizes)/Math.min(...sizes)<6.01);
  assert.match(m.beats.at(-1)[1],/not to scale/i);assert.ok(m.beats.at(-1)[0]<=m.loop-3,'the note has time to be read');
  // The order of the answer does not matter: the distance decides.
  const back=build([SUN,mars,earth]);assert.ok(back.bodies.find(b=>b.id==='mars').orbit.r>back.bodies.find(b=>b.id==='earth').orbit.r);
});
test('A system in a row, a body without an orbit and numbers that are not of nature are refused with the reason',()=>{
  const still=(id,name,x)=>[id,name,.2,'#ffffff',[x,0,0]];
  assert.throws(()=>build([still('s','Sun',0),still('m','Mercury',1),still('v','Venus',2)]),/Nothing goes round/);
  assert.throws(()=>build([SUN,earth,still('v','Venus',1)]),/Venus has no orbit/);
  assert.throws(()=>build([SUN,earth,planet('mars','Mars',3.4,228,365)]),/must take longer/);
  assert.throws(()=>build([SUN,earth,planet('mars','Mars',3.4,228,3000)]),/would go round in about 684/);
  assert.throws(()=>build([SUN,earth],{note:''}),/needs "note"/);
  assert.throws(()=>build([SUN,earth,['a','A',1,'#ffffff',{around:'b',r:1,period:1}],['b','B',1,'#ffffff',{around:'a',r:1,period:1}]]),/goes round something that goes round it/);
  // Two worlds side by side are a comparison and no system.
  assert.equal(model({bodies:[still('e','Earth',-1),still('m','Mars',1)]},'Earth and Mars side by side').bodies.length,2);
  assert.throws(()=>model({bodies:[still('e','Earth',0),still('m','Mars',.1)]},'Earth and Mars side by side'),/inside each other/);
});
test('Every body has its name, and of many alike one has it for all',()=>{
  assert.throws(()=>build([SUN,earth,planet('mars','',3.4,228,687)]),/no name/);
  assert.throws(()=>build([['sun','',696,'#ffffff',[0,0,0]],earth]),/no name/);
  assert.throws(()=>model({bodies:[['a','',.2,'#ffffff',[0,0,0]],['b','',.2,'#ffffff',[1,0,0]]]},'two moons side by side'),/no name/);
  const twice=[1,2,3].map(i=>['e'+i,'Electron',.04,'#60a5fa',{around:'n',r:i<3?1:2,period:i<3?1:2,phase:i}]);
  assert.deepEqual(model({bodies:[['n','Li',.2,'#ffffff',[0,0,0]],...twice],note:'A scheme.'},'a lithium atom').bodies.map(b=>b.label),['Li','Electron','','']);
  assert.equal(made('saturn').bodies.filter(b=>b.label).length,3);
});
test('Moons go round their planet inside its own room, a belt is one ring, two stars keep opposite sides',()=>{
  const m=build([SUN,earth,['moon','Moon',1.7,'#ffffff',{around:'earth',r:.384,period:27.3}],mars,...Array.from({length:10},(_,i)=>['a'+i,i?'':'Belt',.0001,'#ffffff',{around:'sun',r:400+i*8,period:1680,phase:i*.6}])]);
  const of=id=>m.bodies.find(b=>b.id===id);assert.ok(of('earth').orbit.r+of('moon').orbit.r<of('mars').orbit.r);
  assert.equal(new Set(m.bodies.filter(b=>/^a\d/.test(b.id)).map(b=>b.orbit.r)).size,1);
  for(let i=0;i<200;i++){const all=seen(m,m.loop*i/200);for(let a=0;a<all.length;a++)for(let b=0;b<a;b++)assert.ok(Math.hypot(all[a][0]-all[b][0],all[a][1]-all[b][1])>all[a][2]+all[b][2],m.bodies[a].id+' on '+m.bodies[b].id)}
  const two=made('binary'),[a,b]=two.bodies,p=place(a,3,()=>undefined),q=place(b,3,()=>undefined);
  assert.equal(two.bodies.length,2,'the empty point is no body');assert.equal(a.orbit.period,b.orbit.period);
  assert.ok(a.r>b.r&&a.orbit.r<b.orbit.r,'the heavier star is nearer to the centre');p.forEach((v,i)=>assert.ok(Math.abs(v/a.orbit.r+q[i]/b.orbit.r)<1e-6));
});
test('A comet is slow far away and fast near its Sun, and its path closes',()=>{
  const m=made('comet'),c=m.bodies.find(b=>b.path),steps=c.at.slice(1).map((k,i)=>[Math.hypot(...k.slice(1)),Math.hypot(...k.slice(1).map((v,j)=>v-c.at[i][j+1]))]).sort((a,b)=>a[0]-b[0]);
  assert.ok(steps[0][1]>4*steps.at(-1)[1]);assert.ok(steps[0][0]>m.bodies.find(b=>b.id==='sun').r+c.r);
  assert.ok(Math.hypot(...c.at[0].slice(1).map((v,i)=>v-c.at.at(-1)[i+1]))<.01);
});
test('The angles of a molecule are kept as they were given, and wrong ones are refused',()=>{
  const angle=(m,c,a,b)=>{const at=id=>m.bodies.find(x=>x.id===id).at[0].slice(1),[p,q]=[a,b].map(id=>at(id).map((v,i)=>v-at(c)[i]));return Math.acos(p.reduce((s,v,i)=>s+v*q[i],0)/Math.hypot(...p)/Math.hypot(...q))*180/Math.PI};
  assert.ok(Math.abs(angle(made('water'),'o','h1','h2')-104.5)<2);
  const m=made('methane');for(const [a,b] of [[1,2],[1,3],[1,4],[2,3],[2,4],[3,4]])assert.ok(Math.abs(angle(m,'c','h'+a,'h'+b)-109.5)<2);
  const water=w=>({bodies:[['o','O',.23,'#e5484d',[0,0,0]],...[-1,1].map(s=>['h'+(s+1),'H',.17,'#f4f4f4',[s*.44*Math.sin(w*Math.PI/360),-.44*Math.cos(w*Math.PI/360),0]])],links:[['o','h0',1],['o','h2',1]]});
  assert.equal(model(water(104.5),'one water molecule').bodies.length,3);assert.throws(()=>model(water(180),'one water molecule'),/H-O-H at o is 180 degrees, in nature 104.5/);
  assert.throws(()=>model({bodies:[['a','Na⁺',.2,'#ffffff',[0,0,0]],['b','Na⁺',.2,'#ffffff',[1,0,0]]],links:[['a','b',1]]},'a salt crystal'),/same charge/);
  assert.deepEqual(['Na⁺','Cl⁻','Fe3+','Io','Sun','C'].map(symbol),['Na','Cl','Fe',undefined,undefined,'C']);
});
test('The builder hears why its model was refused and mends it',async()=>{
  const asks=[],events=[],row={bodies:[['s','Sun',.3,'#ffffff',[0,0,0]],['e','Earth',.1,'#ffffff',[1,0,0]]]},good={bodies:[SUN,earth],note:'Not to scale.'};
  const models={close(){},role:({name})=>({warm(){},forget(){},async ask(input,{text=()=>{}}={}){
    if(name==='build'){asks.push(input);return JSON.stringify(asks.length>1?good:row)}
    const out=name==='hand'&&/viewerSays/.test(input)?JSON.stringify({focus:'Orbit',say:'The Earth goes round the Sun.',model:'the Earth on its orbit round the Sun'})+'\n':'';text(out);return out;
  }})};
  const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish:(e,d)=>events.push([e,d]),brands:async()=>null});
  try{
    c.connect('en');await c.say('the Earth and the Sun');
    for(let i=0;i<100&&!events.some(([e,d])=>e==='patch'&&d.patch.model);i++)await new Promise(r=>setTimeout(r,20));
    assert.equal(asks.length,2);assert.match(asks[1],/Nothing goes round anything here/);
    assert.ok(events.some(([e,d])=>e==='patch'&&d.patch.model?.bodies.some(b=>b.orbit?.around==='sun')));
  }finally{c.close()}
});
