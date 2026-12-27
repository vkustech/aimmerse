import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {channel} from './closing.js';
import {model,place,symbol} from '../../main/js/extensions/builders/drivers/bodies.js';
import {through,runs} from '../../main/js/extensions/builders/curves.js';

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
  const m=made('comet'),c=m.bodies.find(b=>b.orbit?.e),at=t=>place(c,t,()=>undefined),n=400,all=Array.from({length:n+1},(_,i)=>at(i/n*c.orbit.period));
  const steps=all.slice(1).map((p,i)=>[Math.hypot(...p),Math.hypot(...p.map((v,j)=>v-all[i][j]))]).sort((a,b)=>a[0]-b[0]);
  assert.ok(steps[0][1]>4*steps.at(-1)[1]);assert.ok(steps[0][0]>m.bodies.find(b=>b.id==='sun').r+c.r);
  assert.ok(Math.hypot(...all[0].map((v,i)=>v-all[n][i]))<1e-6);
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
test('Atoms that carry no name are what the first of them is: their angles and bonds are checked as if all were named',()=>{
  const at=(id,label,r,color,way)=>[id,label,r,color,way],water=(w,second)=>({bodies:[at('o','O',.23,'#e5484d',[0,0,0]),...[-1,1].map(s=>at('h'+(s+1),s<0?'H':second,.17,'#f4f4f4',[s*.44*Math.sin(w*Math.PI/360),-.44*Math.cos(w*Math.PI/360),0]))],links:[['o','h0',1],['o','h2',1]]});
  const four=name=>({bodies:[at('o','O',.2,'#e5484d',[0,0,0]),...[0,1,2,3].map(i=>at('h'+i,i?name:'H',.1,'#f4f4f4',[.5*Math.cos(i*1.57),.5*Math.sin(i*1.57),0]))],links:[0,1,2,3].map(i=>['o','h'+i,1])});
  for(const name of ['H','']){assert.throws(()=>model(water(180,name),'one water molecule'),/180 degrees/);assert.throws(()=>model(four(name),'a molecule'),/holds 4 bonds/);model(water(104.5,name),'one water molecule')}
});
test('No two bodies of a system touch: planets of any size, their moons, and bodies that share one ring',()=>{
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,o=(around,r,period,phase=0)=>({around,r,period,phase}),b=(id,name,r,way)=>[id,name,r,'#ffffff',way];
  const touching=m=>{for(let i=0;i<200;i++){const all=m.bodies.map(x=>{const p=place(x,i/5,id=>m.bodies.find(y=>y.id===id)).map((v,k)=>(v-m.centre[k])*m.scale),near=2.7/(2.7-p[2]);return [p[0]*near,p[1]*near,x.r*m.scale*near]});for(let a=0;a<all.length;a++)for(let c=0;c<a;c++)if(Math.hypot(all[a][0]-all[c][0],all[a][1]-all[c][1])<all[a][2]+all[c][2])return m.bodies[a].id+' on '+m.bodies[c].id}};
  for(let n=0;n<1500;n++){
    const count=2+Math.floor(rnd()*7),list=[b('s','S',100+rnd()*900,[0,0,0])];let r=50+rnd()*100;
    for(let i=0;i<count;i++){r*=1.15+rnd()*2;list.push(b('p'+i,'P'+i,1+rnd()*70,o('s',r,.3*r**1.5/50,rnd()*6.28)));if(rnd()<.3)list.push(b('m'+i,'M'+i,.5+rnd(),o('p'+i,1+rnd()*3,1+rnd()*5,rnd()*6.28)))}
    assert.equal(touching(model({bodies:list,note:'Not to scale.'},'planets on orbits')),undefined,'system '+n);
  }
  // Given at one and the same place of their ring, they are set apart evenly.
  const ring=model({bodies:[b('s','Sun',696,[0,0,0]),...['A','B','C'].map((name,i)=>b('t'+i,name,60,o('s',778,4333,.02*i)))],note:'Not to scale.'},'three planets share one orbit');assert.equal(touching(ring),undefined);
});
// As the real builder wrote them, shortened: Mercury's and Earth's planes edge-on, and a ring of points round the Sun.
const dot=(id,label,x,y,z=0,color='#60a5fa',r=.02)=>[id,label,r,color,[x,y,z]],middle=['sun','Sun',.17,'#ffbd42',[0,0,0]],about='static view of the orbit against the orbital plane';
const ringed=(names,more={})=>({loop:8,bodies:[middle,...names.map((n,i)=>dot('p'+i,n,2*Math.cos(i*Math.PI/4),.3*Math.cos(i*Math.PI/4),1.5*Math.sin(i*Math.PI/4),'#c4a0f4',i?.018:.09))],links:names.map((n,i)=>['p'+i,'p'+(i+1)%names.length,1,0,8]),...more});
const long=v=>Math.hypot(...v),less=(a,b)=>a.map((v,i)=>v-b[i]),most=v=>Math.max(...v),DEG=180/Math.PI;
// How far each piece of a line turns from the one before it, in degrees.
const bends=p=>p.slice(2).map((q,i)=>{const u=less(p[i+1],p[i]),v=less(q,p[i+1]);return Math.acos(Math.min(1,u.reduce((s,x,k)=>s+x*v[k],0)/(long(u)*long(v))))*DEG});
test('A path drawn at rest is let through: its points need no names of their own, and nothing has to go round',()=>{
  const edge=model({bodies:[middle,dot('e1','Earth\u2019s plane',-2.8,0),dot('e2','',2.8,0),dot('m1','Mercury\u2019s plane',-1.2,-.147,0,'#f59e0b'),dot('m2','',1.2,.147,0,'#f59e0b')],links:[['e1','e2',1],['m1','m2',1]]},about);
  // Two ends are a straight thread; the end without a name is no body any more.
  assert.deepEqual(edge.bodies.map(b=>b.id),['sun','e1','m1']);assert.equal(edge.links.length,0);assert.equal(edge.curves.length,2);
  for(const c of edge.curves)assert.ok(most(bends(c.at))<.5,'two points are not a straight line');
  const ring=model(ringed(['Pluto',...Array(7).fill('')],{note:'Sizes are not to scale.'}),about);
  assert.ok(ring.bodies.every(b=>b.r>=.02),'a point just too small is drawn at the limit');assert.equal(ring.beats.at(-1)[1],'Sizes are not to scale.');
  assert.equal(ring.curves.length,1);assert.deepEqual(ring.bodies.map(b=>b.label),['Sun','Pluto']);
  assert.equal(model({...ringed(['Pluto',...Array(7).fill('')]),links:[]},about).bodies.length,9);
});
test('What the viewer would miss in such a drawing is still refused, with the way out',()=>{
  assert.throws(()=>model(ringed(Array(8).fill('')),about),/p0 has no name.*same colour/);
  assert.throws(()=>model({bodies:[middle,dot('a','Venus',1,0,0,'#ffffff',.1),dot('b','Mars',2,0,0,'#ff0000',.1)],links:[['a','b',1]]},about),/Nothing goes round.*draw each path at rest/);
  assert.throws(()=>build([SUN,earth,dot('x','Earth\u2019s plane',1,0)]),/x|plane.*cannot stand among orbits/);
  assert.throws(()=>model({bodies:[['s','Sun',696,'#ffffff',[0,0,0]],dot('e','Earth',1,0)]},'the Sun beside the Earth'),/Radius of s is 696/);
  assert.throws(()=>model(ringed(Array.from({length:30},(_,i)=>i?'':'Pluto')),about),/There are 31 bodies, at most 28/);
});
test('A body that goes round alone keeps its ellipse; beside others an ellipse near a circle is drawn as one',()=>{
  const mercury=planet('mercury','Mercury',2.4,57.9,88,{e:.2056}),alone=build([SUN,mercury]).bodies[1];
  const at=t=>place(alone,t,()=>undefined),T=alone.orbit.period,far=Array.from({length:200},(_,i)=>long(at(i/200*T)));assert.ok(Math.abs(Math.max(...far)/Math.min(...far)-1.2056/.7944)<.02);
  // By Kepler's second law the speeds at the nearest and the farthest point are as those distances, the other way round.
  const pace=t=>long(less(at(t+1e-4),at(t-1e-4))),near=pace((-alone.orbit.phase/Math.PI/2+1)*T),away=pace((-alone.orbit.phase/Math.PI/2+1.5)*T);
  assert.ok(Math.abs(near/away-1.2056/.7944)<.01,'nearest '+near+', farthest '+away);
  assert.ok(build([SUN,mercury,earth]).bodies.every(b=>!b.orbit?.e));
  // The outermost keeps it, clear of the others at its nearest point; so do marks that follow it on the very same path.
  const [,e,p]=build([SUN,earth,planet('pluto','Pluto',1.2,5906,90560,{e:.2488})]).bodies;assert.equal(p.orbit.e,.2488);assert.ok(p.orbit.r*(1-.2488)>e.orbit.r+e.r+p.r);
  const beads=build([SUN,mercury,...Array.from({length:7},(_,i)=>planet('m'+i,i?'':'Mark',.5,57.9,88,{e:.2056,phase:(i+1)*Math.PI/4}))]).bodies.slice(1);
  assert.ok(beads.every(b=>b.orbit.e===.2056&&b.orbit.r===beads[0].orbit.r));assert.equal(new Set(beads.map(b=>(b.orbit.phase%(Math.PI*2)).toFixed(3))).size,8);
});
test('The builder may decline in one line, and mends in the conversation it wrote in',async()=>{
  const run=async answers=>{
    const asks=[],patches=[],models={close(){},role:({name})=>({warm(){},forget(){},async ask(input,{text=()=>{},talk}={}){
      if(name==='build'){asks.push({input,talk});if(talk)talk.kept=true;return answers[asks.length-1]}
      const out=name==='hand'&&/viewerSays/.test(input)?JSON.stringify({focus:'Orbit',say:'The Earth goes round the Sun.',model:'the Earth on its orbit round the Sun'})+'\n':'';text(out);return out;
    }})};
    const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish:(e,d)=>e==='patch'&&patches.push(d.patch),brands:async()=>null});
    c.connect('en');await c.say('the Earth and the Sun');for(let i=0;i<100&&!patches.some(p=>p.model||p.build===null);i++)await new Promise(r=>setTimeout(r,20));c.close();return {asks,patches};
  };
  const no=await run(['{"none":"the light of a face"}']);assert.equal(no.asks.length,1);assert.ok(no.patches.some(p=>p.build===null));
  const two=await run(['{"bodies":[}',JSON.stringify({bodies:[SUN,earth],note:'Not to scale.'})]);assert.equal(two.asks[0].talk,two.asks[1].talk);assert.match(two.asks[1].input,/^Your previous answer failed: it is not valid JSON/);assert.ok(two.patches.some(p=>p.model));
});
test('The unit of true numbers is free: an atom told in metres is the atom told in any other unit',()=>{
  const atom=k=>model({bodies:[['c','C',2.5e-15*k,'#6b7280',[0,0,0]],...[1,2].map(i=>['e'+i,'Electron '+i,1e-15*k,'#4f7cff',{around:'c',r:i*7e-11*k,period:i,phase:i}])],note:'A scheme.'},'a carbon atom'),flat=m=>JSON.stringify(m,(_,v)=>typeof v==='number'?+v.toFixed(6):v);
  assert.equal(flat(atom(1)),flat(atom(1e15)));
});
test('A place on a tilted orbit is where its inclination and its node put it',()=>{
  // The reference plane lies flat here (tilt 0): x to the right, z along the plane, y against its north.
  const at=(more,phase)=>place({orbit:{around:'s',r:2,period:1,phase,tilt:0,...more}},0,()=>undefined),near=(p,q)=>assert.ok(long(less(p,q))<1e-9,p+' is not '+q);
  near(at({},Math.PI/2),[0,0,2]);
  near(at({tip:Math.PI/6},0),[2,0,0]);near(at({tip:Math.PI/6},Math.PI/2),[0,-1,Math.sqrt(3)]);
  near(at({tip:Math.PI/6,node:Math.PI/2},0),[0,0,2]);near(at({tip:Math.PI/6,node:Math.PI/2},Math.PI/2),[-Math.sqrt(3),-1,0]);
  // The plane itself upright before the viewer: its north then points at them.
  near(at({tip:Math.PI/2,tilt:Math.PI/2},Math.PI/2),[0,0,2]);
});
const tiltOf=(m,id)=>{const b=m.bodies.find(x=>x.id===id),o=b.orbit,c=[0,1/3].map(k=>place({orbit:{...o,phase:0,e:0}},k*o.period,()=>undefined)),n=(([a,b])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]])(c),N=[0,-Math.cos(o.tilt),Math.sin(o.tilt)];return Math.acos(Math.abs(n.reduce((s,v,i)=>s+v*N[i],0))/long(n))*DEG};
test('A tilt told in degrees is drawn as the true angle, seen from low beside the crossing, with its number',()=>{
  const neptune=planet('neptune','Neptune',24.6,4495,60190),pluto=planet('pluto','Pluto',1.2,5906,90560,{tilt:17.16,node:110}),m=build([SUN,neptune,pluto],{plane:'Plane of the planets'});
  assert.ok(Math.abs(tiltOf(m,'pluto')-17.16)<.01);assert.ok(tiltOf(m,'neptune')<.01);assert.deepEqual(m.tilt,{of:'pluto',text:'17\u00b0',plane:'Plane of the planets'});
  // On the screen the long axes of the two orbits stand about that far from each other, wherever the node is.
  for(const node of [0,110,200,300])for(const tilt of [5.1,17.16,40]){
    const m=build([SUN,neptune,planet('pluto','Pluto',1.2,5906,90560,{tilt,node})]),p=m.bodies.find(b=>b.id==='pluto').orbit,far=k=>{const all=Array.from({length:360},(_,i)=>place({orbit:{...p,phase:i/DEG,...k}},0,()=>undefined)),a=all.reduce((q,v)=>Math.hypot(v[0],v[1])>Math.hypot(q[0],q[1])?v:q);return Math.atan(a[1]/a[0])*DEG};
    const shown=far({})-far({tip:0});assert.ok(Math.abs(shown-tilt)<tilt*.2,tilt+' degrees with its node at '+node+' look like '+shown);
  }
  // Without a tilt nothing changes, and less than half a degree is none.
  const plain=JSON.stringify(build([SUN,earth,mars]));assert.equal(JSON.stringify(build([SUN,earth,planet('mars','Mars',3.4,228,687,{tilt:.2,node:50})])),plain);assert.ok(!/"tilt":\{/.test(plain));
  assert.throws(()=>build([SUN,planet('mars','Mars',3.4,228,687,{tilt:-7})]),/true inclination of its orbit in degrees/);
  // One number after the point only where it is needed.
  for(const [tilt,text] of [[5.145,'5\u00b0'],[1.3,'1.3\u00b0'],[97.8,'98\u00b0']])assert.equal(build([SUN,planet('p','P',3,228,687,{tilt})]).tilt.text,text);
});
test('Tilted orbits leave each other room in space, also two of one size that cross, and fit the frame',()=>{
  let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const clash=(m,T=60)=>{for(let i=0;i<300;i++){const all=m.bodies.map(b=>place(b,i/300*T,id=>m.bodies.find(x=>x.id===id)));for(let a=0;a<all.length;a++)for(let c=0;c<a;c++)if(long(less(all[a],all[c]))<m.bodies[a].r+m.bodies[c].r)return m.bodies[a].id+' in '+m.bodies[c].id}};
  for(let n=0;n<300;n++){
    const list=[SUN],count=1+Math.floor(rnd()*6);let r=50+rnd()*100;
    for(let i=0;i<count;i++){r*=1.15+rnd()*2;list.push(planet('p'+i,'P'+i,1+rnd()*70,r,.3*r**1.5,{phase:rnd()*6,tilt:rnd()<.3?0:rnd()*180,node:rnd()*360}));if(rnd()<.3)list.push(['m'+i,'M'+i,.5,'#ffffff',{around:'p'+i,r:1+rnd()*3,period:1+rnd()*5,phase:rnd()*6,tilt:rnd()*60,node:rnd()*360}])}
    const m=build(list);assert.equal(clash(m),undefined,'system '+n);
    for(let i=0;i<100;i++)for(const [x,y] of seen(m,i))assert.ok(Math.abs(x)<1.45&&Math.abs(y)<1.1,'system '+n+' leaves the frame: '+[x,y]);
  }
  // Navigation satellites: one distance, one time, six planes.
  const six=Array.from({length:6},(_,i)=>['g'+i,'G'+i,.002,'#ffffff',{around:'earth',r:26.6,period:.5,phase:i,tilt:55,node:i*60}]),m=model({bodies:[['earth','Earth',6.4,'#4389dc',[0,0,0]],...six],note:'Not to scale.'},'the planes of the satellites');
  assert.equal(clash(m,m.loop),undefined);
});
test('A drawn path is smooth: a ring of few points is its ellipse, uneven points make a round line, two a straight one',()=>{
  const circle=n=>Array.from({length:n},(_,i)=>[2*Math.cos(i/n*Math.PI*2),0,Math.sin(i/n*Math.PI*2)]);
  for(const n of [4,8,12])for(const [x,y,z] of through(circle(n),true))assert.ok(Math.abs(Math.hypot(x/2,z)-1)<1e-6&&!y);
  const uneven=[0,.5,1.3,1.8,2.9,3.4,4.4,5.5].map(w=>[Math.cos(w),Math.sin(w)*.8,0]),line=through(uneven,true);
  assert.ok(most(bends(line))<5,'it turns by '+most(bends(line)));assert.ok(long(less(line[0],line.at(-1)))<1e-9);
  for(const p of uneven)assert.ok(Math.min(...line.map(q=>long(less(p,q))))<.04,'the line leaves out a point');
  assert.ok(most(bends(through([[0,0,0],[1,.4,0],[2,.5,0],[3,0,0]])))<6);
  assert.deepEqual(through([[0,0,0],[2,2,0]]).filter(p=>p[0]!==p[1]),[]);
  // The two sides of an angle stay two straight lines; a ring that lacks its last link is closed.
  const at={a:[1,0,0],b:[0,0,0],c:[1,1.2,0]};assert.deepEqual(runs([['a','b'],['b','c']],id=>at[id]).map(r=>r.ids.join('')),['ab','bc']);
  const open=Object.fromEntries(circle(8).map((p,i)=>['q'+i,p]));assert.deepEqual(runs(Array.from({length:7},(_,i)=>['q'+i,'q'+(i+1)]),id=>open[id]).map(r=>[r.ids.length,r.closed]),[[8,true]]);
  // A ring that is seen exactly from its edge leans, so that it opens.
  const flat=model({bodies:[middle,...circle(10).map((p,i)=>dot('p'+i,i?'':'Mercury',...p,'#e87943'))],links:circle(10).map((_,i)=>['p'+i,'p'+(i+1)%10,1])},about).curves[0].at.map(p=>p[1]);
  assert.ok(Math.max(...flat)-Math.min(...flat)>.3);
});
