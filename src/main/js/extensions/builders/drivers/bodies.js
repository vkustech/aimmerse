// Solid bodies that move: molecules, atoms, crystals, planets. A model writes
// who is where and when; this file checks that it can be true and fits the stage.
import {arrange,atomic,CENTRE,onWay,goneRound} from '../orbits.js';
import {through,runs} from '../curves.js';
const name=(v,max)=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').trim().slice(0,max):undefined;
const hex=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v:undefined,num=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
// How many bonds an element can hold, counting the common charged forms.
const valence={H:1,F:1,Cl:1,Br:1,I:1,Na:1,K:1,Li:1,Ag:1,O:3,S:6,N:4,C:4,P:5,Si:4,Mg:2,Ca:2,Zn:2,Cu:4,Fe:6,Al:4,B:4};
// The same symbol as chemistry writes it, with a count and a charge: Na⁺, SO4 2-. A name such as Io is none.
const elements=new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Zr Mo Ag Cd Sn Sb Te I Xe Cs Ba W Pt Au Hg Pb Bi U'.split(' '));
const symbol=v=>{const m=/^([A-Z][a-z]?)[\d₀-₉]*([\d⁰¹²³-⁹]*[+\-−⁺⁻])?$/.exec(v||'');return m&&elements.has(m[1])?m[1]:undefined},charge=v=>/[+⁺]$/.test(v)?1:/[-−⁻]$/.test(v)?-1:0;
// The angle at an atom between two of its neighbours, where nature allows one only: [atom, neighbours, degrees].
const angles=[['O',['H','H'],104.5],['S',['H','H'],92],['N',['H','H','H'],107],['C',4,109.5],['Si',4,109.5],['C','double',180]];
function place(body,t,find,depth=0){
  if(body.orbit){
    const o=body.orbit,host=find(o.around),c=host&&depth<3?place(host,t,find,depth+1):[0,0,0];
    return onWay(o,goneRound(o,t)).map((v,i)=>v+c[i]);
  }
  const k=body.at;
  if(t<=k[0][0])return k[0].slice(1);
  for(let i=1;i<k.length;i++)if(t<=k[i][0]){
    const u=(t-k[i-1][0])/Math.max(.01,k[i][0]-k[i-1][0]),e=u*u*u*(u*(u*6-15)+10);
    return [1,2,3].map(j=>k[i-1][j]+(k[i][j]-k[i-1][j])*e);
  }
  return k.at(-1).slice(1);
}
// The angles of the molecules as they stand at one moment. While atoms still move they may be some way off.
function bent(bodies,links,t,find,slack,symbolOf){
  const standing=links.filter(l=>l.from<=t&&l.to>=t);
  for(const b of bodies){
    const mine=standing.filter(l=>l.a===b.id||l.b===b.id),near=mine.map(l=>find(l.a===b.id?l.b:l.a)),kinds=near.map(symbolOf).sort().join();
    const known=angles.find(([at,who])=>at===symbolOf(b)&&(who==='double'?near.length===2&&mine.every(l=>l.order===2):who===near.length||Array.isArray(who)&&who.join()===kinds));
    if(!known)continue;
    const c=place(b,t,find),out=near.map(n=>place(n,t,find).map((v,i)=>v-c[i])),ends=near.map(n=>standing.filter(l=>l.a===n.id||l.b===n.id).length<2);
    for(let i=0;i<out.length;i++)for(let j=0;j<i;j++)if(ends[i]||ends[j]){ // two that are both bonded further may stand in a ring
      const [p,q]=[out[i],out[j]],turn=Math.acos(Math.max(-1,Math.min(1,p.reduce((s,v,k)=>s+v*q[k],0)/(Math.hypot(...p)*Math.hypot(...q)||1))))*180/Math.PI;
      if(Math.abs(turn-known[2])>slack)throw Error('The angle '+near[i].label+'-'+b.label+'-'+near[j].label+' at '+b.id+' is '+Math.round(turn)+' degrees, in nature '+known[2]+': move the atoms');
    }
  }
}
// Paths drawn at rest, as a model draws the tilt of an orbit or the shape of an ellipse: bodies of one colour that stand
// still, linked to each other or five and more of them. Only one that carries a name somewhere counts. Atoms are no points.
function traced(bodies,links){
  const out=new Set(),still=new Map(),on=new Set();
  for(const b of bodies)if(b.at?.length===1&&!symbol(b.label))still.set(b.color,[...still.get(b.color)||[],b]);
  for(const l of Array.isArray(links)?links:[])if(Array.isArray(l)){on.add(l[0]+' '+l[1]);on.add(l[1]+' '+l[0])}
  for(const group of still.values()){
    if(!group.some(b=>b.label))continue;
    for(const b of group)if(group.length>4||group.some(c=>on.has(b.id+' '+c.id)))out.add(b);
  }
  return out;
}
// Whether a closed path has no width as the viewer sees it from the front.
const OPEN=.2,edgeOn=p=>{
  if(Math.hypot(...p[0].map((v,i)=>v-p.at(-1)[i]))>1e-3)return false;
  let least=9,most=0;for(let a=0;a<Math.PI;a+=.05){const v=p.map(q=>q[0]*Math.cos(a)+q[1]*Math.sin(a)),w=Math.max(...v)-Math.min(...v);least=Math.min(least,w);most=Math.max(most,w)}
  return least<most*.08;
};
// asked: what a model was asked to build, in English. With it the bodies are a model's own words about nature and must
// be true: what goes round another has an orbit, and orbits are laid out by orbits.js from true numbers. Without it
// they are a drawing of the code's own (a graph) and only have to fit.
function model(raw,asked){
  let loop=num(raw?.loop,3,18)?raw.loop:10;const ids=new Set(),bodies=[],told=typeof asked==='string',given=loop;
  for(const b of (Array.isArray(raw?.bodies)?raw.bodies:[]).slice(0,28)){
    if(!Array.isArray(b))throw Error('Every body is a list');
    const [id,label,r,color,way]=b,key=name(String(id??''),12);
    if(told&&key===CENTRE&&r===0)continue; // an empty point needs no body
    if(!key||ids.has(key))throw Error('Body ids must be unique');
    if(!num(r,told?1e-30:.02,told?1e30:.9))throw Error('Radius of '+key+' must be '+(told?'a number above 0':'0.02..0.9'));
    const body={id:key,label:name(String(label??''),26)||'',r,color:hex(color)||'#9fb4c8'};
    if(way&&!Array.isArray(way)){
      const most=told?1e30:3;
      if(!name(way.around,12)||!num(way.r,told?1e-30:.02,most)||!num(way.period,told?1e-30:.3,told?1e30:60))throw Error('Orbit of '+key+' needs around, r and period'+(told?', all true and above 0':''));
      body.orbit={around:name(way.around,12),r:way.r,period:way.period,tilt:!told&&num(way.tilt,-3.2,3.2)?way.tilt:.3,phase:num(way.phase,-7,7)?way.phase:0,...(told&&num(way.e,.1,.9999)?{e:way.e}:{})};
      // The inclination of nature, in degrees as almanacs give it. What is less than half a degree no eye can see.
      if(told&&way.tilt!=null){
        if(!num(way.tilt,0,180))throw Error('"tilt" of '+key+' is the true inclination of its orbit in degrees, 0..180');
        if(way.tilt>=.5)Object.assign(body.orbit,{tip:way.tilt*Math.PI/180,node:(Number.isFinite(way.node)?way.node%360:0)*Math.PI/180});
      }
    }else{
      const keys=(Array.isArray(way?.[0])?way:[[0,...(way||[])]]).slice(0,12);
      if(!keys.length||!keys.every((k,i)=>Array.isArray(k)&&k.length===4&&num(k[0],0,loop)&&k.slice(1).every(v=>num(v,-6,6))&&(!i||k[0]>keys[i-1][0])))throw Error('Path of '+key+' must be [[t,x,y,z],...] in order of time');
      body.at=keys;
    }
    ids.add(key);bodies.push(body);
  }
  if(!bodies.length)throw Error('There are no bodies');
  const find=id=>bodies.find(b=>b.id===id),round=bodies.some(b=>b.orbit);
  // An ellipse that is nearly a circle would cross its neighbours' orbits as drawn: only the outermost body keeps it, and
  // those that go round on the very same one.
  for(const b of bodies)if(b.orbit?.e<.3&&bodies.some(c=>c!==b&&c.orbit?.around===b.orbit.around&&c.orbit.r>=b.orbit.r*.99&&!(Math.abs(c.orbit.r/b.orbit.r-1)<.01&&Math.abs((c.orbit.e||0)-b.orbit.e)<.01)))delete b.orbit.e;
  for(const b of bodies)if(b.orbit&&(!find(b.orbit.around)&&!(told&&b.orbit.around===CENTRE)||b.orbit.around===b.id))throw Error(b.id+' orbits something that does not exist');
  let beats=(Array.isArray(raw.beats)?raw.beats:[]).filter(b=>Array.isArray(b)&&num(b[0],0,loop)&&name(b[1],110)).sort((l,r)=>l[0]-r[0]).slice(0,5).map(([t,say])=>[t,name(say,110)]);
  let laid,curves=[];const lines=told&&!round?traced(bodies,raw.links):new Set();
  if(told&&round){
    // The scale of such a picture is never nature's, and the picture says so: the last words of its story.
    const note=name(raw.note,110);if(!note)throw Error('A model with orbits needs "note": that sizes, distances and speeds are not to scale, or that the picture of an atom is schematic');
    loop=Math.max(12,Math.min(18,loop));beats=beats.filter(b=>b[0]<=loop-6&&b[1]!==note).slice(0,4);beats.push([Math.max(loop-4,(beats.at(-1)?.[0]||0)+3),note]);
    laid=arrange(bodies,loop,asked);bodies.splice(0,bodies.length,...laid.bodies);
  }else if(told){
    const plain=bodies.filter(b=>!symbol(b.label));
    for(const b of bodies){
      if(b.r>1.2)throw Error('Radius of '+b.id+' is '+b.r+', without orbits it must be 0.02..0.9: true sizes belong only to bodies on orbits');
      // A little outside is drawn at the limit: no eye tells the difference.
      b.r=Math.min(.9,Math.max(.02,b.r));
      if(!b.label&&!lines.has(b)&&!bodies.some(c=>c.label&&c.r===b.r))throw Error('Body '+b.id+' has no name. Every body carries its name; "" is only for one of the size of a named one, or for a point of a drawn path that has a named point or body of the same colour');
    }
    // What such a drawing says of its scale is told last, as with orbits.
    const note=lines.size&&name(raw.note,110);if(note){loop=Math.max(12,loop);beats=beats.filter(b=>b[0]<=loop-6&&b[1]!==note).slice(0,4);beats.push([loop-4,note])}
    // Words that speak of going round, and bodies that only stand in a row or walk round in steps.
    if((!lines.size||bodies.some(b=>b.at.length>1))&&plain.length>1&&plain.length===bodies.length&&!atomic.test(asked)&&/\b(orbit\w*|circl\w*|revolv\w*|solar system|goes round|going round|around|round (?:the|its|their|each|a|an))\b/i.test(asked))throw Error('Nothing goes round anything here: give every body that moves round another an orbit with its host, true distance and period, and its tilt if that is the thought, or draw each path at rest as small linked points of one colour');
    const joined=(a,b)=>(raw.links||[]).some?.(l=>Array.isArray(l)&&l.includes(a.id)&&l.includes(b.id));
    for(const [i,a] of bodies.entries())for(const b of bodies.slice(0,i)){
      const d=Math.hypot(...place(a,0,find).map((v,k)=>v-place(b,0,find)[k]));
      if(d<.9*(a.r+b.r)&&!joined(a,b)&&!(lines.has(a)&&a.r<.07||lines.has(b)&&b.r<.07))throw Error(a.id+' and '+b.id+' stand inside each other: move them apart');
    }
  }
  const links=(Array.isArray(raw.links)?raw.links:[]).slice(0,60).map(l=>{
    const [a,b,order=1,from=0,to=loop]=Array.isArray(l)?l:[];
    if(!find(a)||!find(b)||a===b)throw Error(raw.bodies.length>28?'There are '+raw.bodies.length+' bodies, at most 28 are possible':'A link must join two different bodies; '+a+' and '+b+' are not');
    if(told&&charge(find(a).label)*charge(find(b).label)>0)throw Error('The ions '+a+' and '+b+' have the same charge and cannot be neighbours');
    return {a,b,order:[1,2,3].includes(order)?order:1,from:num(from,0,loop)?from:0,to:num(to,0,loop)&&to<given?to:loop};
  }).filter(l=>l.to>l.from+.05);
  // A path at rest is one smooth thread. The nameless points that led it are not drawn, nor the links between them.
  if(lines.size){
    const on=l=>{const a=find(l.a),b=find(l.b);return lines.has(a)&&lines.has(b)&&a.color===b.color},all=links.filter(on);
    curves=runs(all.map(l=>[l.a,l.b]),id=>find(id).at[0].slice(1)).map(({ids,closed})=>({color:find(ids[0]).color,at:through(ids.map(id=>find(id).at[0].slice(1)),closed).map(p=>p.map(v=>+v.toFixed(4)))}));
    // A line from a path to anything else, such as its distance from the Sun, is a straight thread.
    const off=l=>!on(l)&&(lines.has(find(l.a))||lines.has(find(l.b)));
    for(const l of links.filter(off))curves.push({color:find(lines.has(find(l.a))?l.a:l.b).color,at:[l.a,l.b].map(id=>find(id).at[0].slice(1))});
    links.splice(0,links.length,...links.filter(l=>!on(l)&&!off(l)));
    // A ring seen exactly from its edge is a mere stroke: the whole drawing leans a little, so that it opens.
    if(curves.some(c=>c.at.length>2&&edgeOn(c.at))){
      const c=Math.cos(OPEN),s=Math.sin(OPEN),leant=([x,y,z])=>[x,y*c-z*s,y*s+z*c].map(v=>+v.toFixed(4));
      for(const q of curves)q.at=q.at.map(leant);for(const b of bodies)b.at=b.at.map(([t,...p])=>[t,...leant(p)]);
    }
    const led=new Set(all.flatMap(l=>[l.a,l.b]));bodies.splice(0,bodies.length,...bodies.filter(b=>b.label||b.r>=.07||!led.has(b.id)));
  }
  // Chemistry has to add up at every moment, or the picture teaches a mistake.
  // Of many alike only the first is named: the others are what it is, by its size and colour.
  const named=b=>b.label||bodies.find(c=>c.label&&c.r===b.r&&c.color===b.color)?.label||'',symbolOf=b=>symbol(named(b));
  if(bodies.every(b=>valence[named(b)]))for(let t=.05;t<loop;t+=loop/24)for(const b of bodies){
    const used=links.reduce((s,l)=>s+((l.a===b.id||l.b===b.id)&&t>l.from+.3&&t<l.to-.3?l.order:0),0);
    if(used>valence[named(b)])throw Error(named(b)+' ('+b.id+') holds '+used+' bonds at '+t.toFixed(1)+' s, at most '+valence[named(b)]+' are possible');
  }
  if(told&&!laid){const rest=bodies.every(b=>b.at.length<2);bent(bodies,links,rest?0:loop,find,rest?8:30,symbolOf)}
  const low=[9,9,9],high=[-9,-9,-9];
  for(let t=0;t<=loop;t+=loop/40)for(const b of bodies)place(b,t,find).forEach((v,i)=>{low[i]=Math.min(low[i],v-b.r);high[i]=Math.max(high[i],v+b.r)});
  for(const c of curves)for(const p of c.at)p.forEach((v,i)=>{low[i]=Math.min(low[i],v);high[i]=Math.max(high[i],v)});
  const size=high.map((v,i)=>v-low[i]),scale=laid?.scale||Math.min(2.4/Math.max(size[0],.1),1.6/Math.max(size[1],.1),2.6/Math.max(size[2],.1)),centre=laid?.centre||high.map((v,i)=>(v+low[i])/2);
  // What the most tilted orbit is counted from is drawn beside it, with the angle between them and the name of that plane.
  const tilt=laid?.tilt&&{...laid.tilt,plane:name(raw.plane,40)||''};
  return {loop,bodies,links,scale,centre,...(curves.length?{curves}:{}),...(tilt?{tilt}:{}),
    flashes:(Array.isArray(raw.flashes)?raw.flashes:[]).filter(f=>Array.isArray(f)&&num(f[0],0,loop)&&find(f[1])).slice(0,6).map(([t,at])=>[t,at]),beats};
}
export {model,place,symbol};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='bodies',kind='model',calls={model};
export const declares=[];
