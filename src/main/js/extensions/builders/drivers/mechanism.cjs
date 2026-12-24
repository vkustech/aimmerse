'use strict';
// Real mechanisms, written by a model one part per line. This file reads the
// lines, builds every part as a closed solid, works out exactly how the parts
// move together and answers in plain facts when something cannot be true.
// It has no dependencies and runs the same on the server and on the page.
// That is why it stays a classic script: the page loads it as kit.js with a
// plain <script> and starts it again as a classic worker; the server imports it.
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.MechanismKit=make()})(typeof self!=='undefined'?self:globalThis,function(){
const TAU=Math.PI*2,DEG=Math.PI/180;
// ---- vectors and 4x4 matrices (column-major)
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l]};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=t=>{t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10)};
const M={
  id:()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],
  basis:(x,y,z,o=[0,0,0])=>[...x,0,...y,0,...z,0,...o,1],
  mul(a,b){const r=new Array(16);for(let c=0;c<4;c++)for(let i=0;i<4;i++)r[c*4+i]=a[i]*b[c*4]+a[4+i]*b[c*4+1]+a[8+i]*b[c*4+2]+a[12+i]*b[c*4+3];return r},
  point:(m,p)=>[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]],
  dir:(m,p)=>[m[0]*p[0]+m[4]*p[1]+m[8]*p[2],m[1]*p[0]+m[5]*p[1]+m[9]*p[2],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]],
  move:v=>[1,0,0,0,0,1,0,0,0,0,1,0,v[0],v[1],v[2],1],
  turn(a,w){const [x,y,z]=unit(a),c=Math.cos(w),s=Math.sin(w),t=1-c;
    return [t*x*x+c,t*x*y+s*z,t*x*z-s*y,0, t*x*y-s*z,t*y*y+c,t*y*z+s*x,0, t*x*z+s*y,t*y*z-s*x,t*z*z+c,0, 0,0,0,1]},
  // Rigid transforms only, as every part pose is.
  invert(m){const r=[m[0],m[4],m[8],0,m[1],m[5],m[9],0,m[2],m[6],m[10],0,0,0,0,1];const t=M.dir(r,[m[12],m[13],m[14]]);r[12]=-t[0];r[13]=-t[1];r[14]=-t[2];return r}
};
// The turn that brings z onto an axis by the shortest way, so that an axis
// towards the viewer leaves x and y as they are.
function frameOf(axis,turn=0){
  const z=unit(axis),k=cross([0,0,1],z),s=len(k);
  let r=s<1e-9?(z[2]>0?M.id():M.turn([1,0,0],Math.PI)):M.turn(k,Math.atan2(s,z[2]));
  return turn?M.mul(r,M.turn([0,0,1],turn)):r;
}
// ---- reading what a model wrote
const KINDS=['lathe','outline','gear','thread','coil','pipe','box','ball','link','belt'];
// colour, metal, roughness, brushed, kind (0 plain, 1 wood, 2 glass, 3 enamel, 4 stone)
const MATERIALS={steel:['#c9cdd2',1,.2,.7,0],iron:['#2f3134',.45,.7,0,0],aluminium:['#d4d7db',1,.36,.35,0],brass:['#e3b45e',1,.24,.3,0],copper:['#d27d52',1,.28,.2,0],
  wood:['#a06c3e',0,.62,0,1],stone:['#a09b92',0,.9,0,4],glass:['#e8f2f6',0,.03,0,2],rubber:['#1f2022',0,.85,0,0],plastic:['#dcd8d0',0,.4,0,0],enamel:['#b8281f',0,.1,0,3]};
const finite=(v,lo=-1e4,hi=1e4)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
const words=(v,max)=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):undefined;
const name=v=>typeof v==='string'&&/^[\w.-]{1,24}$/.test(v)?v:undefined;
const hex=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v.toLowerCase():undefined;
const vec=(v,lo,hi)=>Array.isArray(v)&&v.length===3&&v.every(x=>finite(x,lo,hi))?v.slice():undefined;
const pairs=(v,min,max,test)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(p=>Array.isArray(p)&&test(p))?v.map(p=>p.slice()):undefined;
const keys=(v,lo,hi)=>pairs(v,1,LIMIT.moments,p=>p.length===2&&finite(p[0],0,120)&&finite(p[1],lo,hi))?.sort((a,b)=>a[0]-b[0]);
const LIMIT={lines:120,parts:64,told:20,moments:80,text:80000,triangles:170000};
function partOf(raw,line){
  const fail=why=>{throw Error('line '+line+(raw.id?' ('+String(raw.id).slice(0,24)+')':'')+': '+why)};
  const id=name(raw.id);if(!id)fail('id must be 1-24 letters, digits, dots or dashes');
  if(!KINDS.includes(raw.make))fail('make must be one of '+KINDS.join(', '));
  const p={id,make:raw.make,line,label:words(raw.label,40),mat:MATERIALS[raw.mat]?raw.mat:'steel',color:hex(raw.color)};
  const pos=(k,lo=1e-4)=>{const v=raw[k];if(!finite(v,lo,1e4))fail(k+' must be a positive number');return v};
  const opt=(k,lo,hi,d)=>raw[k]===undefined?d:finite(raw[k],lo,hi)?raw[k]:fail(k+' must be a number from '+lo+' to '+hi);
  p.at=raw.at===undefined?[0,0,0]:vec(raw.at)||fail('at must be [x,y,z]');
  const round=['lathe','gear','thread','coil','ball'].includes(p.make)&&!(p.make==='gear'&&raw.kind==='rack');
  p.axis=raw.axis===undefined?(round?[0,1,0]:[0,0,1]):vec(raw.axis,-1e3,1e3)||fail('axis must be [x,y,z]');
  if(len(p.axis)<1e-6)fail('axis must not be zero');
  p.turn=opt('turn',-720,720,0)*DEG;
  if(raw.on!==undefined)p.on=name(raw.on)||fail('on must be the id of another part');
  if(raw.ring!==undefined){const r=raw.ring;if(!Array.isArray(r)||!Number.isInteger(r[0])||r[0]<2||r[0]>48||!finite(r[1],0,1e4))fail('ring must be [count 2-48, radius]');p.ring=[r[0],r[1]]}
  if(raw.along!==undefined)p.along=vec(raw.along,-1e3,1e3)||fail('along must be [x,y,z]');
  if(raw.by!==undefined)p.by=name(raw.by)||fail('by must be the id of the part that drives it');
  if(raw.ratio!==undefined)p.ratio=finite(raw.ratio,-1e3,1e3)?raw.ratio:fail('ratio must be a number');
  p.phase=opt('phase',-3600,3600,0)*DEG;
  if(raw.stretch!==undefined)p.stretch=name(raw.stretch)||fail('stretch must be the id of a part');
  if(raw.fits!==undefined)p.fits=(Array.isArray(raw.fits)?raw.fits:[raw.fits]).map(name).filter(Boolean).slice(0,12);
  if(raw.spin!==undefined)p.spin=finite(raw.spin,-30,30)?raw.spin:fail('spin is turns per second, -30..30');
  const wave=(k,lo,hi)=>{const v=raw[k];if(v===undefined)return;const w=typeof v==='number'?[v]:v;
    if(!Array.isArray(w)||!finite(w[0],lo,hi)||w[1]!==undefined&&!finite(w[1],.1,120)||w[2]!==undefined&&!finite(w[2],-720,720))fail(k+' must be [amount, period s, phase deg]');
    return [w[0],w[1]??4,(w[2]??0)*DEG]};
  p.swing=wave('swing',-360,360);p.slide=wave('slide',-1e4,1e4);
  if(raw.angle!==undefined)p.angle=keys(raw.angle,-1e5,1e5)||fail('angle must be [[t,deg],...] with up to '+LIMIT.moments+' moments');
  if(raw.shift!==undefined)p.shift=keys(raw.shift,-1e4,1e4)||fail('shift must be [[t,distance],...] with up to '+LIMIT.moments+' moments');
  const g=p.geo={};
  if(p.make==='lathe'){
    g.profile=pairs(raw.profile,3,96,q=>q.length===2&&finite(q[0],0,1e4)&&finite(q[1]))||fail('profile must be 3-96 points [[r,h],...] with r >= 0');
    g.arc=opt('arc',10,360,360)*DEG;g.sides=Number.isInteger(raw.sides)&&raw.sides>=3&&raw.sides<=12?raw.sides:0;
    const list=raw.ribs===undefined?[]:Array.isArray(raw.ribs)?raw.ribs:[raw.ribs];
    if(list.length>3)fail('at most 3 sets of ribs');
    g.ribs=list.map(r=>{
      if(!r||!Number.isInteger(r.count)||r.count<1||r.count>160||!finite(r.depth,-1e3,1e3))fail('ribs need count 1-160 and depth');
      return {count:r.count,depth:r.depth,width:finite(r.width,.05,1)?r.width:.5,twist:(finite(r.twist,-7200,7200)?r.twist:0)*DEG,from:finite(r.from)?r.from:-1e9,to:finite(r.to)?r.to:1e9,
        side:r.side==='in'?'in':'out',shape:['saw','round','square'].includes(r.shape)?r.shape:'round'};
    });
  }else if(p.make==='outline'){
    g.points=pairs(raw.points,3,200,q=>q.length===2&&q.every(x=>finite(x)))||fail('points must be 3-200 points [[x,y],...]');
    g.holes=(Array.isArray(raw.holes)?raw.holes:[]).slice(0,16).map(h=>Array.isArray(h)&&h.length===3&&h.every(x=>finite(x))?circle(h[0],h[1],Math.abs(h[2]),24):pairs(h,3,100,q=>q.length===2&&q.every(x=>finite(x)))||fail('a hole is [x,y,radius] or [[x,y],...]'));
    g.thick=pos('thick');g.bevel=opt('bevel',0,1e3,undefined);
  }else if(p.make==='gear'){
    g.kind=['spur','ring','bevel','rack','escape'].includes(raw.kind)?raw.kind:'spur';
    g.teeth=Number.isInteger(raw.teeth)&&raw.teeth>=6&&raw.teeth<=300?raw.teeth:g.kind==='rack'&&raw.teeth===undefined?20:fail('teeth must be a whole number 6-300');
    g.module=raw.module!==undefined?pos('module'):raw.radius!==undefined&&g.kind!=='rack'?2*pos('radius')/g.teeth:fail('give module'+(g.kind==='rack'?'':' or radius'));
    g.width=pos('width');g.bore=opt('bore',0,1e4,0);g.helix=opt('helix',-45,45,0)*DEG;g.cone=opt('cone',5,85,45)*DEG;
    g.rim=opt('rim',0,1e4,0);g.length=g.kind==='rack'?pos('length'):0;
  }else if(p.make==='thread'){
    g.radius=pos('radius');g.pitch=pos('pitch');g.length=pos('length');g.depth=opt('depth',0,1e3,g.pitch*.55);g.inner=raw.inner===true;g.rim=opt('rim',0,1e4,g.radius*1.7);g.sides=Number.isInteger(raw.sides)&&raw.sides>=3&&raw.sides<=12?raw.sides:0;
  }else if(p.make==='coil'){
    g.radius=pos('radius');g.wire=pos('wire');g.pitch=pos('pitch');g.turns=opt('turns',.5,80,6);g.flat=raw.flat===true;
  }else if(p.make==='pipe'){
    g.path=pairs(raw.path,2,48,q=>q.length===3&&q.every(x=>finite(x)))||fail('path must be 2-48 points [[x,y,z],...]');
    g.radius=pos('radius');g.wall=opt('wall',0,1e4,0);g.closed=raw.closed===true;
  }else if(p.make==='box'){
    g.size=vec(raw.size,1e-4,1e4)||fail('size must be [x,y,z]');g.round=opt('round',0,1e4,0);
  }else if(p.make==='ball'){
    g.radius=pos('radius');
  }else if(p.make==='link'){
    const end=v=>Array.isArray(v)&&v.length===2&&name(v[0])&&vec(v[1])?{part:v[0],at:v[1].slice()}:vec(v)?{at:v.slice()}:fail('from and to are ["part",[x,y,z]] or [x,y,z]');
    g.from=end(raw.from);g.to=end(raw.to);g.width=pos('width');g.thick=pos('thick');g.bore=opt('bore',0,1e4,g.width*.25);
  }else if(p.make==='belt'){
    if(!Array.isArray(raw.around)||raw.around.length!==2||!raw.around.every(name))fail('around must be two pulley ids');
    g.around=raw.around.slice();g.width=pos('width');g.thick=pos('thick');
  }
  return p;
}
function circle(cx,cy,r,n){return Array.from({length:n},(_,i)=>[cx+r*Math.cos(i/n*TAU),cy+r*Math.sin(i/n*TAU)])}
// Lines that are not parts: the title, a cut, a stream of grains, a beat, an explosion.
function extraOf(raw,line,spec){
  const fail=why=>{throw Error('line '+line+': '+why)};
  if(raw.mechanism!==undefined||raw.loop!==undefined&&raw.id===undefined){
    spec.title=words(raw.mechanism,80)||spec.title;
    if(raw.loop!==undefined)spec.loop=finite(raw.loop,4,40)?raw.loop:fail('loop must be 4-40 seconds');
    if(raw.view!==undefined)spec.view=Array.isArray(raw.view)&&finite(raw.view[0],-360,360)&&finite(raw.view[1],-89,89)?[raw.view[0]*DEG,raw.view[1]*DEG]:fail('view is [yaw, pitch] in degrees');
    if(raw.credit!==undefined)spec.credit=words(raw.credit,200);
    return true;
  }
  if(raw.cut!==undefined){
    const c=raw.cut;if(!c||typeof c!=='object')fail('cut must be an object');
    const n=vec(c.normal,-1e3,1e3)||[0,0,1];if(len(n)<1e-6)fail('cut normal must not be zero');
    const n2=c.wedge===undefined?null:vec(c.wedge,-1e3,1e3)||fail('wedge is a second normal [x,y,z]');
    spec.cuts.push({parts:Array.isArray(c.parts)?c.parts.filter(name).slice(0,64):null,normal:unit(n),wedge:n2&&unit(n2),through:vec(c.through)||null,
      open:keys(c.open,0,1)||[[0,1]],line});
    return true;
  }
  if(raw.stream!==undefined){
    const s=raw;
    const path=pairs(s.path,2,32,q=>q.length===3&&q.every(x=>finite(x)))||fail('a stream needs path [[x,y,z],...] with 2-32 points');
    const shapes=['bean','grain','drop','spark','ball','dust','chip'];
    const stages=pairs(s.stages,1,8,q=>q.length>=3&&finite(q[0],0,1)&&finite(q[1],0,1e4)&&hex(q[2])&&(q[3]===undefined||Number.isInteger(q[3])&&q[3]>=1&&q[3]<=40)&&(q[4]===undefined||finite(q[4],0,1e4))&&(q[5]===undefined||finite(q[5],.05,20)))?.sort((a,b)=>a[0]-b[0])||fail('stages must be [[u, size, "#rrggbb", count, spread, pace, "shape"],...] with u 0..1');
    const shape=shapes.includes(s.shape)?s.shape:'grain';
    const place=v=>v&&typeof v==='object'&&vec(v.at)&&finite(v.radius,1e-4,1e4)&&finite(v.height,0,1e4)?{at:v.at.slice(),radius:v.radius,height:v.height}:null;
    spec.streams.push({name:words(s.stream,40)||'',path,stages:stages.map(q=>[q[0],q[1],hex(q[2]),q[3]||1,q[4]??(finite(s.spread,0,1e4)?s.spread:0),q[5]??1,shapes.includes(q[6])?q[6]:shape]),count:Number.isInteger(s.count)?clamp(s.count,1,600):60,
      time:finite(s.time,.3,60)?s.time:4,spread:finite(s.spread,0,1e4)?s.spread:0,shape,heap:place(s.heap),pile:place(s.pile),
      during:pairs(s.during,1,8,q=>q.length===2&&finite(q[0],0,120)&&finite(q[1],0,120))||null,line});
    return true;
  }
  if(raw.beat!==undefined){
    const b=raw.beat;if(!Array.isArray(b)||!finite(b[0],0,120)||!words(b[1],120))fail('beat is [t, "sentence", "part"]');
    spec.beats.push([b[0],words(b[1],120),name(b[2])||null]);spec.beats.sort((a,c)=>a[0]-c[0]);
    return true;
  }
  if(raw.explode!==undefined){spec.explode=keys(raw.explode,0,1)||fail('explode is [[t, 0..1],...]');return true}
  return false;
}
// The whole text, or line by line while it is still being written.
function reader(){
  const spec={title:'',loop:12,view:null,parts:[],cuts:[],streams:[],beats:[],explode:null,facts:[],credit:'',lost:[]};
  let rest='',line=0,size=0;
  function one(text){
    text=text.trim().replace(/^```\w*|```$/g,'').trim();if(!text)return null;
    line++;size+=text.length;
    if(line>LIMIT.lines||size>LIMIT.text){if(line===LIMIT.lines+1||size-text.length<=LIMIT.text)spec.facts.push('The description is too long: at most '+LIMIT.lines+' lines; the rest was left out.');return null}
    let raw;try{raw=JSON.parse(text)}catch{spec.facts.push('line '+line+' is not one JSON object');return null}
    if(!raw||typeof raw!=='object'||Array.isArray(raw)){spec.facts.push('line '+line+' is not one JSON object');return null}
    try{
      if(extraOf(raw,line,spec))return {extra:true};
      if(raw.make===undefined){spec.facts.push('line '+line+': unknown line; a part needs id and make');return null}
      const p=partOf(raw,line);
      if(spec.parts.some(q=>q.id===p.id))throw Error('line '+line+': id '+p.id+' is used twice');
      spec.parts.push(p);return p;
    }catch(error){spec.facts.push(error.message);if(name(raw.id))spec.lost.push(raw.id);return null}
  }
  return {spec,
    write(delta){rest+=delta;const out=[];let i;while((i=rest.indexOf('\n'))>=0){const r=one(rest.slice(0,i));rest=rest.slice(i+1);if(r)out.push(r)}return out},
    end(){const r=one(rest);rest='';return r?[r]:[]}};
}
const read=text=>{const r=reader();r.write(String(text));r.end();return r.spec};

// ---- solids. Every builder gives indexed triangles of one closed surface.
function solid(){
  const p=[],f=[];
  return {p,f,v(x,y,z){p.push(x,y,z);return p.length/3-1},t(a,b,c){if(a!==b&&b!==c&&a!==c)f.push(a,b,c)},q(a,b,c,d){this.t(a,b,c);this.t(a,c,d)}};
}
// Ear clipping with holes: each hole is joined to the outline through its
// rightmost point, then ears are cut while no other point lies inside them.
function triangulate(contours){
  const pts=[],tris=[];
  const area=c=>{let s=0;for(let i=0,j=c.length-1;i<c.length;j=i++)s+=(c[j][0]-c[i][0])*(c[j][1]+c[i][1]);return s};
  let base=0;const lists=[];
  contours.forEach((c,k)=>{
    const want=k===0?area(c)>0:area(c)<0,order=want?c.map((_,i)=>i):c.map((_,i)=>c.length-1-i);
    let first,prev;
    for(const i of order){const n={i:base+i,x:c[i][0],y:c[i][1]};if(prev){prev.next=n;n.prev=prev}else first=n;prev=n}
    prev.next=first;first.prev=prev;lists.push(first);c.forEach(q=>pts.push(q));base+=c.length;
  });
  const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const inside=(a,b,c,p)=>turn(a,b,p)>=0&&turn(b,c,p)>=0&&turn(c,a,p)>=0;
  let outer=lists[0];
  const holes=lists.slice(1).map(h=>{let r=h,n=h;do{if(n.x>r.x)r=n;n=n.next}while(n!==h);return r}).sort((a,b)=>b.x-a.x);
  const same=(p,q)=>p.x===q.x&&p.y===q.y,around=(n,f)=>{let p=n;do{if(f(p))return true;p=p.next}while(p!==n);return false};
  // Whether a point lies on the side of the material as seen from this corner.
  const facing=(n,p)=>{const u=turn(n.prev,n,p)>0,v=turn(n,n.next,p)>0;return turn(n.prev,n,n.next)>0?u&&v:u||v};
  const crosses=(p,q,a,b)=>turn(p,q,a)>0!==turn(p,q,b)>0&&turn(a,b,p)>0!==turn(a,b,q)>0||[a,b].some(r=>turn(p,q,r)===0&&(r.x-p.x)*(r.x-q.x)+(r.y-p.y)*(r.y-q.y)<0);
  for(const m of holes){
    // The nearest corner that is seen from the hole's rightmost point, past every other hole. A bridge that ran through
    // another hole, or left a doubled corner on the wrong side, once closed the holes of most plates that have several.
    const corners=[];around(outer,n=>{corners.push(n)});corners.sort((p,q)=>Math.hypot(p.x-m.x,p.y-m.y)-Math.hypot(q.x-m.x,q.y-m.y));
    const best=corners.find(n=>facing(n,m)&&facing(m,n)&&![outer,...lists.slice(1)].some(l=>around(l,e=>!same(e,m)&&!same(e,n)&&!same(e.next,m)&&!same(e.next,n)&&crosses(m,n,e,e.next))))||corners[0];
    const b2={...best},m2={...m};
    b2.next=best.next;best.next.prev=b2;m2.prev=m.prev;m.prev.next=m2;
    best.next=m;m.prev=best;m2.next=b2;b2.prev=m2;
  }
  let ear=outer,count=0,n=outer;do{count++;n=n.next}while(n!==outer);
  let stop=count*count+10,stall=0;
  while(count>3&&stop-->0){
    const a=ear.prev,b=ear,c=ear.next;let ok=turn(a,b,c)>1e-14;
    if(ok){let p=c.next;while(p!==a){if(!(p.x===a.x&&p.y===a.y||p.x===b.x&&p.y===b.y||p.x===c.x&&p.y===c.y)&&inside(a,b,c,p)){ok=false;break}p=p.next}}
    if(ok||stall>count){tris.push(a.i,b.i,c.i);a.next=c;c.prev=a;count--;ear=c;stall=0}else{ear=ear.next;stall++}
  }
  if(count===3)tris.push(ear.prev.i,ear.i,ear.next.i);
  return {pts,tris};
}
// Where a hole does not lie wholly inside its outline, or runs into another hole: no solid can be made of that, and what is
// drawn all the same is closed where it should be open. Holes and outlines that only touch are let pass.
function spilt(points,holes){
  const over=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),edges=c=>c.map((p,i)=>[p,c[(i+1)%c.length]]);
  const within=(c,p)=>{let n=false;for(const [a,b] of edges(c))if(a[1]>p[1]!==b[1]>p[1]&&p[0]<a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]))n=!n;return n};
  const cross=(c,d)=>{for(const [a,b] of edges(c))for(const [p,q] of edges(d))if(over(a,b,p)*over(a,b,q)<0&&over(p,q,a)*over(p,q,b)<0){const k=over(p,q,a)/(over(p,q,a)-over(p,q,b));return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]}};
  for(const [i,h] of holes.entries()){
    const at=cross(h,points);if(at)return {hole:i+1,at,by:'crosses the outline'};
    if(!h.some(p=>within(points,p)))return {hole:i+1,at:h[0],by:'lies outside the outline'};
    for(const [j,o] of holes.slice(0,i).entries()){const at=cross(h,o);if(at)return {hole:i+1,at,by:'runs into hole '+(j+1)}}
  }
}
// A stack of rings of the same contours, joined by walls and closed by caps.
// Every layer may be shrunk, turned and moved along z: chamfers, helices, bevels.
function extrude(s,contours,layers,caps){
  const rings=layers.map(L=>contours.map((c,k)=>{
    const pts=L.inset?inset(c,L.inset,k>0):c,cs=Math.cos(L.rot||0),sn=Math.sin(L.rot||0),sc=c.fixed?1:L.scale??1;
    return pts.map(([x,y])=>s.v((x*cs-y*sn)*sc,(x*sn+y*cs)*sc,L.z));
  }));
  for(let l=0;l+1<rings.length;l++)rings[l].forEach((r,k)=>{const r2=rings[l+1][k],n=r.length;for(let i=0;i<n;i++){const j=(i+1)%n;s.q(r[i],r[j],r2[j],r2[i])}});
  const put=(ring,top)=>{const all=ring.flat();for(let i=0;i<caps.length;i+=3)top?s.t(all[caps[i]],all[caps[i+1]],all[caps[i+2]]):s.t(all[caps[i]],all[caps[i+2]],all[caps[i+1]])};
  put(rings[0],false);put(rings.at(-1),true);
}
// Moves every point of a contour into the material by d, along the bisector.
function inset(c,d){
  const n=c.length,out=[];
  for(let i=0;i<n;i++){
    const a=c[(i+n-1)%n],b=c[i],e=c[(i+1)%n];
    const n1=unit2([-(b[1]-a[1]),b[0]-a[0]]),n2=unit2([-(e[1]-b[1]),e[0]-b[0]]),m=unit2([n1[0]+n2[0],n1[1]+n2[1]]);
    const k=d/Math.max(.35,m[0]*n1[0]+m[1]*n1[1]);
    out.push([b[0]+m[0]*k,b[1]+m[1]*k]);
  }
  return out;
}
const unit2=([x,y])=>{const l=Math.hypot(x,y)||1;return [x/l,y/l]};
const ccw=c=>{let s=0;for(let i=0,j=c.length-1;i<c.length;j=i++)s+=(c[j][0]-c[i][0])*(c[j][1]+c[i][1]);return s>0?c:c.slice().reverse()};
const cw=c=>ccw(c).slice().reverse();
// Builds a flat body from contours: the outline counter-clockwise, holes clockwise.
function slab(s,contours,thick,bevel,layers){
  contours=contours.map((c,k)=>{const o=k?cw(c):ccw(c);o.fixed=c.fixed;return o});
  const {tris}=triangulate(contours),h=thick/2;
  const b=Math.min(bevel,thick*.3);
  extrude(s,contours,layers||(b>1e-6?[{z:-h,inset:b},{z:-h+b},{z:h-b},{z:h,inset:b}]:[{z:-h},{z:h}]),tris);
}
// Involute gear teeth. Tooth number k is centred at angle 2*pi*k/z; a ring gear
// has material teeth there and spaces between them.
function toothline(z,m,addendum,dedendum,kind){
  const R=m*z/2,Rb=R*Math.cos(20*DEG),Ra=R+addendum,Rf=Math.max(R-dedendum,m*.4),inv=a=>Math.tan(a)-a,pts=[];
  // A little backlash, so that meshing teeth never quite touch.
  const half=r=>Math.PI/(2*z)*.97+inv(20*DEG)-inv(Math.acos(Math.min(1,Rb/Math.max(r,Rb))));
  const tip=Math.max(half(Ra),Math.PI/z*.12);
  for(let k=0;k<z;k++){
    const c=k/z*TAU,g=Math.PI/z;
    if(kind==='escape'){
      // Pointed teeth that lean forward: a long back slope and a steep front.
      const pitch=TAU/z;
      pts.push([c-g,Rf],[c-g*.45,Rf],[c+g*.55,Ra],[c+g*.72,Ra],[c+g*.8,Rf*1.02+(Ra-Rf)*.25]);
      continue;
    }
    const flank=[];for(let i=0;i<=6;i++){const r=Rf+(Ra-Rf)*(i/6)**1.25;flank.push([r,Math.max(r>=Rb?half(r):half(Rb),r>Ra-1e-9?tip:0)])}
    const root=Math.min(half(Rf),g*.95);
    pts.push([c-g,Rf],[c-(g+root)/2,Rf]);
    for(const [r,b] of flank)pts.push([c-b,r]);
    pts.push([c,Ra]);
    for(const [r,b] of flank.slice().reverse())pts.push([c+b,r]);
    pts.push([c+(g+root)/2,Rf]);
  }
  return pts.map(([a,r])=>[r*Math.cos(a),r*Math.sin(a)]);
}
const rackTeeth=g=>Math.max(2,Math.round(g.length/(Math.PI*g.module)));
function gearSolid(g){
  const s=solid(),m=g.module,z=g.teeth,R=m*z/2,w=g.width;
  if(g.kind==='rack'){
    // Straight flanks at 20 degrees; spaces at x0 + k*pitch, teeth between them.
    const p=Math.PI*m,n=rackTeeth(g),x0=-n/2*p,t=Math.tan(20*DEG),pts=[[x0,-2.6*m],[x0+n*p,-2.6*m],[x0+n*p,-1.25*m]];
    for(let k=n-1;k>=0;k--){const c=x0+p/2+k*p;pts.push([c+p/4+1.25*m*t,-1.25*m],[c+p/4-m*t,m],[c-p/4+m*t,m],[c-p/4-1.25*m*t,-1.25*m])}
    pts.push([x0,-1.25*m]);
    slab(s,[pts],w,Math.min(m*.15,w*.1));return s;
  }
  if(g.kind==='ring'){
    const outer=Math.max(g.rim,R+3.2*m),hole=toothline(z,m,1.25*m,m).map(([x,y])=>{const c=Math.cos(Math.PI/z),sn=Math.sin(Math.PI/z);return [x*c-y*sn,x*sn+y*c]});
    return ringSlab(s,circle(0,0,outer,Math.max(96,z*2)),hole,w,{bevel:m*.15}),s;
  }
  const line=toothline(z,m,m,1.25*m,g.kind),bore=g.bore>0?Math.min(g.bore,R-1.6*m):0;
  if(g.kind==='bevel'){
    // Teeth on a cone: every layer shrinks towards the common apex.
    const H=R/Math.tan(g.cone),L=Math.min(w,H*.45),layers=[0,.34,.67,1].map(u=>({z:u*L,scale:1-u*L/H}));
    return ringSlab(s,line,bore?circle(0,0,bore,48):null,0,{layers,inner:true}),s;
  }
  const twist=g.helix?w*Math.tan(g.helix)/R:0,n=g.helix?Math.max(4,Math.ceil(Math.abs(twist)/.05)):1;
  const layers=g.helix?Array.from({length:n+1},(_,i)=>({z:-w/2+w*i/n,rot:-twist/2+twist*i/n})):null;
  ringSlab(s,line,bore?circle(0,0,bore,Math.max(24,Math.round(48*bore/R))):null,w,{bevel:g.helix?0:Math.min(m*.18,w*.12),layers,inner:true});
  return s;
}
// A body between an outer loop and an optional inner loop, both round the
// origin: caps are zipped by angle, which suits a thousand teeth.
function ringSlab(s,outer,inner,w,{bevel=0,layers,inner:keep}={}){
  outer=ccw(outer);
  const ls=layers||(bevel>1e-6?[{z:-w/2,inset:bevel},{z:-w/2+bevel},{z:w/2-bevel},{z:w/2,inset:bevel}]:[{z:-w/2},{z:w/2}]);
  const hole=inner?cw(inner):null;if(hole)hole.fixed=!!keep;
  const contours=hole?[outer,hole]:[outer];
  const rings=ls.map(L=>contours.map((c,k)=>{
    const pts=L.inset?c.map(([x,y])=>{const r=Math.hypot(x,y),q=Math.max(1e-6,r+(k>0?L.inset:-L.inset))/Math.max(r,1e-9);return [x*q,y*q]}):c,cs=Math.cos(L.rot||0),sn=Math.sin(L.rot||0),sc=c.fixed?1:L.scale??1;
    return pts.map(([x,y])=>[s.v((x*cs-y*sn)*sc,(x*sn+y*cs)*sc,L.z),Math.atan2(x*sn+y*cs,x*cs-y*sn)]);
  }));
  for(let l=0;l+1<rings.length;l++)rings[l].forEach((r,k)=>{const r2=rings[l+1][k],n=r.length;for(let i=0;i<n;i++){const j=(i+1)%n;s.q(r[i][0],r[j][0],r2[j][0],r2[i][0])}});
  const cap=(ring,top)=>{
    const o=ring[0];
    if(!hole){const c=s.v(0,0,s.p[o[0][0]*3+2]);for(let i=0;i<o.length;i++){const j=(i+1)%o.length;top?s.t(c,o[i][0],o[j][0]):s.t(c,o[j][0],o[i][0])}return}
    // The denser loop is first joined point by point to a circle between the
    // two loops; that circle and the other loop are then zipped by angle.
    const b=ring[1].slice().reverse(),P=s.p,r=e=>Math.hypot(P[e[0]*3],P[e[0]*3+1]),z=P[o[0][0]*3+2];
    const [D,L]=o.length>=b.length?[o,b]:[b,o],outerDense=D===o;
    const rmid=outerDense?(Math.min(...o.map(r))+Math.max(...b.map(r)))/2:(Math.max(...b.map(r))+Math.min(...o.map(r)))/2;
    const C=D.map(e=>{const x=P[e[0]*3],y=P[e[0]*3+1],k=rmid/Math.hypot(x,y);return [s.v(x*k,y*k,z),e[1]]});
    const tri=(p,q,u)=>top?s.t(p,q,u):s.t(p,u,q);
    for(let i=0;i<D.length;i++){const j=(i+1)%D.length;outerDense?(tri(C[i][0],D[i][0],D[j][0]),tri(C[i][0],D[j][0],C[j][0])):(tri(D[i][0],C[i][0],C[j][0]),tri(D[i][0],C[j][0],D[j][0]))}
    const [A,B]=outerDense?[C,L]:[L,C],wrap=x=>((x%TAU)+TAU)%TAU;
    let i0=0,best=9;A.forEach((v,i)=>{const d=Math.abs(wrap(v[1]-B[0][1]+Math.PI)-Math.PI);if(d<best){best=d;i0=i}});
    const a=[...A.slice(i0),...A.slice(0,i0)];
    const un=v=>{const q=[];let prev=B[0][1];for(const x of v){let y=x[1];while(y<prev-Math.PI)y+=TAU;while(y>prev+Math.PI)y-=TAU;q.push(y);prev=y}return q};
    const UA=un(a),UB=un(B),na=a.length,nb=B.length,ga=k=>k<na?UA[k]:UA[k-na]+TAU,gb=k=>k<nb?UB[k]:UB[k-nb]+TAU;
    let i=0,j=0;
    while(i<na||j<nb){
      const ai=a[i%na][0],bj=B[j%nb][0];
      if(j>=nb||i<na&&ga(i+1)<=gb(j+1)){tri(bj,ai,a[(i+1)%na][0]);i++}
      else{tri(bj,ai,B[(j+1)%nb][0]);j++}
    }
  };
  cap(rings[0],false);cap(rings.at(-1),true);
  return s;
}
// A closed profile [[r,h],...] turned round the axis, with ribs, flats or an open arc.
function latheSolid(g,detail=1){
  const s=solid();let prof=g.profile.map(q=>[Math.max(0,q[0]),q[1]]);
  let A=0;for(let i=0,j=prof.length-1;i<prof.length;j=i++)A+=(prof[j][0]-prof[i][0])*(prof[j][1]+prof[i][1]);
  if(A<0)prof.reverse();
  // Long edges are divided, finer where ribs run, so that ribs can be cut into them.
  const hs=prof.map(q=>q[1]),rs=prof.map(q=>q[0]),size=Math.max(Math.max(...hs)-Math.min(...hs),Math.max(...rs),1e-6);
  const ribbed=g.ribs.length>0,fine=[];
  for(let i=0;i<prof.length;i++){
    const a=prof[i],b=prof[(i+1)%prof.length],inRib=ribbed&&g.ribs.some(r=>Math.max(a[1],b[1])>=r.from&&Math.min(a[1],b[1])<=r.to);
    const step=inRib?size/(48*detail):size/(10*detail),n=Math.max(1,Math.min(64,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step)));
    for(let k=0;k<n;k++)fine.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);
  }
  prof=fine;
  const n=prof.length,full=g.arc>=TAU-1e-6,sides=g.sides;
  const want=Math.max(sides?sides*12:0,...g.ribs.map(r=>r.count*(r.shape==='square'?10:8)),72);
  const seg=Math.min(720,Math.ceil(want*detail*g.arc/TAU/(sides||1))*(sides||1));
  // Which way each profile point faces: out from the axis or in towards it.
  const face=prof.map((b,i)=>{const a=prof[(i+n-1)%n],c=prof[(i+1)%n],e1=unit2([b[1]-a[1],-(b[0]-a[0])]),e2=unit2([c[1]-b[1],-(c[0]-b[0])]);return e1[0]+e2[0]});
  const rib=(r,ph)=>{const x=((ph%1)+1)%1;
    if(r.shape==='saw')return x<r.width?x/r.width:Math.max(0,1-(x-r.width)/Math.max(.02,(1-r.width)*.12));
    if(r.shape==='square')return smooth((r.width/2-Math.abs(x-.5))/.03+.5);
    return Math.max(0,Math.cos(Math.min(1,Math.abs(x-.5)/(r.width/2))*Math.PI/2))};
  const grid=[];
  for(let j=0;j<=seg;j++){
    if(full&&j===seg){grid.push(grid[0]);break}
    const phi=g.arc*j/seg,col=[];
    for(let i=0;i<n;i++){
      let [r,h]=prof[i];
      if(r>1e-9){
        const out=face[i]>.35,inn=face[i]<-.35;
        if(sides&&out){const w=TAU/sides,x=((phi%w)+w)%w-w/2;r=r/Math.cos(x)}
        for(const q of g.ribs){
          if(q.side==='out'?!out:!inn)continue;
          if(h<q.from||h>q.to)continue;
          const span=Math.min(q.to,1e8)-Math.max(q.from,-1e8),u=span>0&&span<1e8?(h-Math.max(q.from,-1e8))/span:0,fade=span<1e8?smooth(Math.min(u,1-u)/.06):1;
          const v=rib(q,(phi+q.twist*u)*q.count/TAU)*q.depth*fade;
          r=Math.max(0,r+(q.side==='out'?v:-v));
        }
      }
      col.push(r<1e-9?null:[r,h]);
    }
    grid.push(col.map((q,i)=>q?s.v(q[0]*Math.cos(phi),q[0]*Math.sin(phi),q[1]):null));
  }
  // Points on the axis are one point for all angles.
  const axis=prof.map(([r,h])=>r<1e-9?s.v(0,0,h):null);
  const at=(j,i)=>grid[j][i]??axis[i];
  for(let j=0;j<seg;j++)for(let i=0;i<n;i++){const k=(i+1)%n;s.t(at(j,i),at(j+1,k),at(j,k));s.t(at(j,i),at(j+1,i),at(j+1,k))}
  if(!full){
    const {tris}=triangulate([prof]);
    for(const [j,sign] of [[0,1],[seg,-1]]){const ids=prof.map((_,i)=>at(j,i));
      for(let t=0;t<tris.length;t+=3)sign>0?s.t(ids[tris[t]],ids[tris[t+1]],ids[tris[t+2]]):s.t(ids[tris[t]],ids[tris[t+2]],ids[tris[t+1]])}
  }
  return s;
}
// A tube along a centre line, closed at both ends or round on itself.
function tube(s,line,radius,wall,closed,ringN=14){
  const n=line.length,T=line.map((p,i)=>unit(sub(line[closed?(i+1)%n:Math.min(n-1,i+1)],line[closed?(i+n-1)%n:Math.max(0,i-1)])));
  let N=unit(cross(T[0],Math.abs(T[0][1])<.9?[0,1,0]:[1,0,0]));const frames=[];
  for(let i=0;i<n;i++){if(i){const b=cross(T[i-1],T[i]),sl=len(b);if(sl>1e-9){const a=Math.asin(Math.min(1,sl));N=M.dir(M.turn(b,dot(T[i-1],T[i])<0?Math.PI-a:a),N)}}N=unit(sub(N,mul(T[i],dot(N,T[i]))));frames.push([N,cross(T[i],N)])}
  let twist=0;
  if(closed){const [a]=frames.at(-1),[b,c]=frames[0];twist=Math.atan2(dot(a,c),dot(a,b))}
  const ringAt=(r,flip)=>line.map((p,i)=>{const [a,b]=frames[i],o=twist*i/n;return Array.from({length:ringN},(_,k)=>{const w=k/ringN*TAU*(flip?-1:1)+o;return s.v(...add(add(p,a,Math.cos(w)*r),b,Math.sin(w)*r))})});
  const outer=ringAt(radius,false),inner=wall>0&&wall<radius?ringAt(radius-wall,true):null;
  const join=(rings,swap)=>{for(let i=0;i<(closed?n:n-1);i++){const A=rings[i],B=rings[(i+1)%n];for(let k=0;k<ringN;k++){const l=(k+1)%ringN;swap?s.q(A[k],A[l],B[l],B[k]):s.q(A[k],B[k],B[l],A[l])}}};
  join(outer,false);if(inner)join(inner,false);
  if(!closed)for(const [i,end] of [[0,-1],[n-1,1]]){
    if(inner){const a=outer[i],b=inner[i];for(let k=0;k<ringN;k++){const l=(k+1)%ringN,kb=(ringN-k)%ringN,lb=(ringN-l)%ringN;end<0?s.q(a[k],a[l],b[lb],b[kb]):s.q(a[k],b[kb],b[lb],a[l])}}
    else{const c=s.v(...line[i]),a=outer[i];for(let k=0;k<ringN;k++){const l=(k+1)%ringN;end<0?s.t(c,a[k],a[l]):s.t(c,a[l],a[k])}}
  }
  // Built inside out; turned so that every face looks outwards.
  for(let i=0;i<s.f.length;i+=3){const t=s.f[i+1];s.f[i+1]=s.f[i+2];s.f[i+2]=t}
  return s;
}
function smoothLine(pts,closed,per=6){
  if(pts.length<3)return pts.map(p=>p.slice());
  const n=pts.length,get=i=>closed?pts[(i+n)%n]:pts[clamp(i,0,n-1)],out=[];
  for(let i=0;i<(closed?n:n-1);i++){
    const p0=get(i-1),p1=get(i),p2=get(i+1),p3=get(i+2);
    for(let k=0;k<per;k++){const t=k/per,t2=t*t,t3=t2*t;out.push([0,1,2].map(j=>.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}
  }
  if(!closed)out.push(pts[n-1].slice());
  return out;
}
function boxSolid(g){
  const s=solid(),[X,Y,Z]=g.size.map(v=>v/2),r=Math.min(g.round,X*.98,Y*.98,Z*.98),n=r>0?6:1,map=new Map();
  const at=(x,y,z)=>{const k=[x,y,z].map(v=>Math.round(v*1e6)).join();if(!map.has(k)){let p=[x,y,z];if(r>0){const c=[clamp(x,-X+r,X-r),clamp(y,-Y+r,Y-r),clamp(z,-Z+r,Z-r)];p=add(c,unit(sub(p,c)),r)}map.set(k,s.v(...p))}return map.get(k)};
  const faces=[[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]];
  for(const [nn,u,v] of faces)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const P=(a,b)=>{const q=[0,1,2].map(k=>nn[k]*[X,Y,Z][k]+u[k]*[X,Y,Z][k]*(a*2/n-1)+v[k]*[X,Y,Z][k]*(b*2/n-1));return at(...q)};
    s.q(P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1));
  }
  return s;
}
function ballSolid(r,detail=1){
  const s=solid(),la=Math.round(14*detail),lo=Math.round(28*detail),top=s.v(0,0,r),bot=s.v(0,0,-r),rows=[];
  for(let i=1;i<la;i++){const a=Math.PI*i/la;rows.push(Array.from({length:lo},(_,j)=>s.v(r*Math.sin(a)*Math.cos(j/lo*TAU),r*Math.sin(a)*Math.sin(j/lo*TAU),r*Math.cos(a))))}
  for(let j=0;j<lo;j++){const k=(j+1)%lo;s.t(top,rows[0][j],rows[0][k]);s.t(bot,rows.at(-1)[k],rows.at(-1)[j]);for(let i=0;i+1<rows.length;i++)s.q(rows[i][j],rows[i+1][j],rows[i+1][k],rows[i][k])}
  return s;
}
function coilSolid(g){
  // Its whole length is pitch times turns, the wire included: a spring written to reach a part ends on it, not in it.
  const steps=Math.ceil(g.turns*28),line=[],rise=Math.max(g.pitch*.3,g.pitch-2*g.wire/g.turns);
  for(let i=0;i<=steps;i++){const a=i/steps*g.turns*TAU;
    line.push(g.flat?[(g.radius+g.pitch*a/TAU)*Math.cos(a),(g.radius+g.pitch*a/TAU)*Math.sin(a),0]:[g.radius*Math.cos(a),g.radius*Math.sin(a),g.wire+rise*a/TAU])}
  return tube(solid(),line,g.wire,0,false,12);
}
function linkSolid(g,L){
  const r=g.width/2,n=20,pts=[];
  for(let i=0;i<=n;i++){const a=-Math.PI/2+Math.PI*i/n;pts.push([L+r*Math.cos(a),r*Math.sin(a)])}
  for(let i=0;i<=n;i++){const a=Math.PI/2+Math.PI*i/n;pts.push([r*Math.cos(a),r*Math.sin(a)])}
  const holes=g.bore>0&&g.bore<r*.9?[circle(0,0,g.bore,20),circle(L,0,g.bore,20)]:[];
  const s=solid();slab(s,[pts,...holes],g.thick,Math.min(g.thick,g.width)*.12);return s;
}
// ---- what the page draws: split normals at creases, and the crease lines
function finish(s){
  // Points that coincide are one point, so that the surface is truly closed.
  const P=s.p,F=s.f;let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  for(let i=0;i<P.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],P[i+k]);hi[k]=Math.max(hi[k],P[i+k])}
  const q=Math.max(...sub(hi,lo),1e-9)*1e-5,map=new Map(),re=new Int32Array(P.length/3),pos=[];
  for(let i=0;i<P.length/3;i++){const k=Math.round((P[i*3]-lo[0])/q)+Math.round((P[i*3+1]-lo[1])/q)*2e5+Math.round((P[i*3+2]-lo[2])/q)*4e10;let v=map.get(k);if(v===undefined){v=pos.length/3;map.set(k,v);pos.push(P[i*3],P[i*3+1],P[i*3+2])}re[i]=v}
  const tri=[];
  for(let i=0;i<F.length;i+=3){const a=re[F[i]],b=re[F[i+1]],c=re[F[i+2]];if(a!==b&&b!==c&&a!==c)tri.push(a,b,c)}
  const nv=pos.length/3,nt=tri.length/3,fn=new Float32Array(nt*3),area=new Float32Array(nt);let total=0;
  for(let t=0;t<nt;t++){const [a,b,c]=[tri[t*3],tri[t*3+1],tri[t*3+2]].map(i=>[pos[i*3],pos[i*3+1],pos[i*3+2]]),n=cross(sub(b,a),sub(c,a)),l=len(n);area[t]=l/2;total+=l/2;if(l>0)fn.set([n[0]/l,n[1]/l,n[2]/l],t*3)}
  const around=Array.from({length:nv},()=>[]);for(let t=0;t<nt;t++)for(let k=0;k<3;k++)around[tri[t*3+k]].push(t);
  // Each corner takes the normals of neighbouring faces that bend less than 38 degrees.
  const crease=Math.cos(38*DEG),out=[],idx=new Uint32Array(nt*3),keyOf=new Map();
  for(let t=0;t<nt;t++)for(let k=0;k<3;k++){
    const v=tri[t*3+k];let n=[0,0,0];
    for(const u of around[v])if(fn[u*3]*fn[t*3]+fn[u*3+1]*fn[t*3+1]+fn[u*3+2]*fn[t*3+2]>crease)n=add(n,[fn[u*3],fn[u*3+1],fn[u*3+2]],area[u]+1e-12);
    // A sliver of no area borrows the normal of its neighbours.
    if(len(n)<1e-12)for(const u of around[v])n=add(n,[fn[u*3],fn[u*3+1],fn[u*3+2]],area[u]);
    n=unit(n);const key=v*2.2e6+(Math.round(n[0]*64)+64)+(Math.round(n[1]*64)+64)*129+(Math.round(n[2]*64)+64)*16641;
    let o=keyOf.get(key);if(o===undefined){o=out.length/6;keyOf.set(key,o);out.push(pos[v*3],pos[v*3+1],pos[v*3+2],n[0],n[1],n[2])}
    idx[t*3+k]=o;
  }
  // Lines where the surface folds sharply: they let shapes read at once.
  const edges=new Map(),lines=[];
  const fold=Math.cos(40*DEG);
  for(let t=0;t<nt;t++)for(let k=0;k<3;k++){
    const a=tri[t*3+k],b=tri[t*3+(k+1)%3],key=a<b?a*nv+b:b*nv+a,u=edges.get(key);
    if(u===undefined){edges.set(key,t);continue}
    if(u>=0&&area[u]>total*1e-7&&area[t]>total*1e-7&&fn[u*3]*fn[t*3]+fn[u*3+1]*fn[t*3+1]+fn[u*3+2]*fn[t*3+2]<fold)lines.push(pos[a*3],pos[a*3+1],pos[a*3+2],pos[b*3],pos[b*3+1],pos[b*3+2]);
    edges.set(key,-1);
  }
  return {pos:new Float32Array(pos),tri:new Uint32Array(tri),vertices:new Float32Array(out),index:idx,lines:new Float32Array(lines),area,total,lo,hi};
}
// Every edge belongs to exactly two triangles, in opposite directions.
function closed(mesh){
  const seen=new Map(),t=mesh.tri;
  for(let i=0;i<t.length;i+=3)for(let k=0;k<3;k++){const a=t[i+k],b=t[i+(k+1)%3],key=a+','+b;if(seen.has(key))return false;seen.set(key,1)}
  for(const key of seen.keys()){const [a,b]=key.split(',');if(!seen.has(b+','+a))return false}
  return true;
}
// ---- assembly: rings unfolded, frames at rest, meshes corrected and built
function assemble(spec,{detail=1,cache}={}){
  const facts=[...spec.facts],parts=[],byId=new Map();
  for(const p of spec.parts){
    const copies=p.ring?p.ring[0]:1;
    if(parts.length+copies>LIMIT.parts){facts.push('Too many parts: at most '+LIMIT.parts+' counting ring copies; '+p.id+' and later were left out.');break}
    for(let k=0;k<copies;k++){const q={...p,id:k?p.id+'.'+(k+1):p.id,base:p.id,copy:k,label:k?undefined:p.label};parts.push(q);byId.set(q.id,q)}
  }
  const get=id=>byId.get(id)||byId.get(id+'');
  // A part that hangs on one whose line was refused has no fault of its own: the refused line is told, once.
  const absent=(p,id,what)=>{if(!spec.lost?.includes(id)||id===p.base)facts.push(p.id+what+id+', which does not exist')};
  for(const p of parts){
    if(p.on&&(!get(p.on)||p.on===p.base)){absent(p,p.on,' is on ');delete p.on}
    if(p.by&&(!get(p.by)||p.by===p.base)){absent(p,p.by,' is driven by ');delete p.by}
    if(p.stretch&&!get(p.stretch)){absent(p,p.stretch,' stretches to ');delete p.stretch}
  }
  // A part may sit on a parent that comes later; a loop of parents is broken.
  for(const p of parts){let q=p,seen=new Set();while(q.on&&!seen.has(q.id)){seen.add(q.id);q=get(q.on)}if(q.on){facts.push(p.id+' is on a chain of parts that leads back to itself');delete p.on}}
  // Rest frames in the coordinates of the whole mechanism.
  for(const p of parts){
    let o=p.at,R=frameOf(p.axis,p.turn);
    if(p.ring){
      const host=p.on&&get(p.on),c=host?host.at:[0,0,0],a=host?unit(host.axis):[0,1,0];
      const d=sub(p.at,c),h=dot(d,a);let rd=sub(d,mul(a,h));if(len(rd)<1e-9)rd=cross(a,Math.abs(a[1])<.9?[0,1,0]:[1,0,0]);
      const T=M.turn(a,p.copy/p.ring[0]*TAU);
      o=add(c,M.dir(T,add(mul(a,h),mul(unit(rd),p.ring[1]))));R=M.mul(T,R);p.ringAxis={c,a};
    }
    p.rest=M.mul(M.move(o),R);
  }
  const centre=p=>[p.rest[12],p.rest[13],p.rest[14]],axisOf=p=>[p.rest[8],p.rest[9],p.rest[10]];
  const shiftTree=(p,d)=>{for(const q of parts){let x=q,hit=x===p;while(!hit&&x.on){x=get(x.on);hit=x===p}if(hit){q.rest[12]+=d[0];q.rest[13]+=d[1];q.rest[14]+=d[2];if(q.ringAxis&&q===p){}}}};
  // Gears that are said to mesh are put at exactly the right distance.
  const gear=p=>p?.make==='gear'?p.geo:null,R=p=>p.geo.module*p.geo.teeth/2;
  for(const p of parts){
    const A=get(p.by),ga=gear(A),gb=gear(p);
    if(!ga||!gb)continue;
    if(Math.abs(ga.module-gb.module)>Math.max(ga.module,gb.module)*.02){facts.push(p.id+' cannot mesh with '+A.id+': module '+fmt(gb.module)+' against '+fmt(ga.module)+'; meshing gears need the same module (tooth size)');continue}
    if(ga.kind==='rack'||gb.kind==='rack'){
      const [rack,pin]=ga.kind==='rack'?[A,p]:[p,A],n=[rack.rest[4],rack.rest[5],rack.rest[6]],pc=centre(pin),rc=centre(rack),h=dot(sub(pc,rc),n);
      const want=R(pin);if(Math.abs(h-want)>want*.3){facts.push(pin.id+' is '+fmt(Math.abs(h-want))+' away from meshing with the rack '+rack.id+': its centre must be '+fmt(want)+' above the rack pitch line');continue}
      shiftTree(p===rack?rack:pin,mul(n,(h-want)*(p===rack?1:-1)));continue;
    }
    if(ga.kind==='bevel'||gb.kind==='bevel'){
      const aa=axisOf(A),ab=axisOf(p);
      if(Math.abs(dot(aa,ab))>.2){facts.push(p.id+' and '+A.id+' are bevel gears, so their axes must cross at an angle; they are nearly parallel');continue}
      // Both cones share one apex; the driven gear moves along its axis to it.
      ga.cone=Math.atan2(ga.teeth,gb.teeth);gb.cone=Math.atan2(gb.teeth,ga.teeth);
      const apex=add(centre(A),aa,R(A)/Math.tan(ga.cone)),want=sub(apex,mul(ab,R(p)/Math.tan(gb.cone))),d=sub(want,centre(p));
      if(len(d)>R(p)*.6)facts.push(p.id+' was '+fmt(len(d))+' away from meshing with '+A.id+'; it was moved so that both cones meet in one apex');
      shiftTree(p,d);continue;
    }
    const aa=axisOf(A),ab=axisOf(p);
    if(Math.abs(dot(aa,ab))<.995){facts.push(p.id+' and '+A.id+' are spur gears with axes that are not parallel; use kind "bevel" for crossing axes');continue}
    const inner=ga.kind==='ring'||gb.kind==='ring';
    if(ga.kind==='ring'&&gb.kind==='ring'){facts.push(p.id+' and '+A.id+' are both ring gears and cannot mesh');continue}
    const want=inner?Math.abs(R(A)-R(p)):R(A)+R(p);
    const [fixed,moving]=gb.kind==='ring'?[p,A]:[A,p];
    let d=sub(centre(moving),centre(fixed));d=sub(d,mul(aa,dot(d,aa)));const dist=len(d);
    if(inner&&ga.kind!=='ring'&&gb.kind!=='ring')continue;
    if(Math.abs(dist-want)>want*.35+1e-9){facts.push(p.id+' is '+fmt(Math.abs(dist-want))+' away from meshing with '+A.id+': their centres must be '+fmt(want)+' apart');continue}
    if(moving.ring&&moving.ringAxis&&len(sub(fixed.ringAxis?.c??centre(fixed),moving.ringAxis.c))<want*.05+1e-9&&Math.abs(dist-want)>1e-9){
      // A ring of planets keeps its shape: its radius is corrected for all copies.
      for(const q of parts)if(q.base===moving.base){const c=centre(q),dd=sub(c,moving.ringAxis.c),r=sub(dd,mul(moving.ringAxis.a,dot(dd,moving.ringAxis.a)));shiftTree(q,mul(unit(r),want-len(r)))}
    }else if(dist>1e-9)shiftTree(moving,mul(unit(d),want-dist));
  }
  // Planets between a sun and a ring: the ring must have the right number of teeth.
  for(const p of parts)if(gear(p)?.kind==='ring'){
    for(const q of parts)if(gear(q)&&gear(q).kind==='spur'&&Math.abs(gear(q).module-p.geo.module)<1e-9){
      const d=sub(centre(q),centre(p)),a=axisOf(p),r=len(sub(d,mul(a,dot(d,a))));
      if(r<1e-6||Math.abs(dot(a,axisOf(q)))<.995)continue;
      const off=Math.abs(r-(R(p)-R(q)));if(off>p.geo.module*.6&&off<R(p)*.4&&q.by!==p.id&&p.by!==q.id&&q.ring)facts.push('the ring gear '+p.id+' has '+p.geo.teeth+' teeth; with planets of '+q.geo.teeth+' around a sun at this distance it needs '+Math.round(2*(r+R(q))/p.geo.module)+' teeth');
    }
  }
  // Meshes are built in each part's own frame, at rest.
  const mesh=new Map();let triangles=0;
  for(const p of parts){
    const twin=p.copy?mesh.get(p.base):null;
    if(twin){p.mesh=twin;continue}
    // A part that has not changed keeps its mesh, while lines are still coming.
    const key=p.make+JSON.stringify(p.geo)+detail+(p.make==='link'||p.make==='belt'?JSON.stringify(p.rest)+JSON.stringify(parts.filter(q=>p.geo.around?.includes(q.id)).map(q=>q.rest)):'');
    if(cache?.has(key)&&p.make!=='link'&&p.make!=='belt'){const m=cache.get(key);p.mesh=m;mesh.set(p.id,m);triangles+=m.tri.length/3;continue}
    let s;const g=p.geo;
    try{
      if(p.make==='lathe')s=latheSolid(g,detail);
      else if(p.make==='outline')s=(()=>{
        const bad=spilt(g.points,g.holes);if(bad){p.spilt=true;facts.push(p.id+' cannot be cut out as written: its hole '+bad.hole+' '+bad.by+' at ['+bad.at.map(fine).join(',')+'] of its own x and y; keep holes inside, and draw an open notch as part of "points"')}
        const x=solid(),xs=g.points.map(q=>q[0]),ys=g.points.map(q=>q[1]),small=Math.min(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),g.thick);slab(x,[g.points,...g.holes],g.thick,g.bevel??small*.06);return x})();
      else if(p.make==='gear')s=gearSolid(g);
      else if(p.make==='thread'){
        const turns=g.length/g.pitch,r=g.radius,d=Math.min(g.depth,g.inner?g.rim-r:r*.45);
        const prof=g.inner?[[r,0],[g.rim,0],[g.rim,g.length],[r,g.length]]:[[0,0],[r-d,0],[r,d*.5],[r,g.length-d*.5],[r-d,g.length],[0,g.length]];
        s=latheSolid({profile:prof,arc:TAU,sides:g.inner?g.sides:0,ribs:[{count:1,depth:g.inner?-d:-d,width:.5,twist:-turns*TAU,from:0,to:g.length,side:g.inner?'in':'out',shape:'round'}]},detail);
      }
      else if(p.make==='coil')s=coilSolid(g);
      else if(p.make==='pipe')s=tube(solid(),smoothLine(g.path,g.closed),g.radius,g.wall,g.closed,16);
      else if(p.make==='box')s=boxSolid(g);
      else if(p.make==='ball')s=ballSolid(g.radius,detail);
      else if(p.make==='link'){
        const end=e=>e.part&&get(e.part)?M.point(get(e.part).rest,M.dir(M.invert(get(e.part).rest),sub(e.at,centre(get(e.part))))):e.at;
        // Ends are given in mechanism coordinates; the link lies along its x axis.
        const a=g.from.at,b=g.to.at,L=len(sub(b,a));
        if(L<g.width*.6){facts.push(p.id+' is shorter than it is wide; from and to must be its two pin centres');continue}
        g.L=L;const x=unit(sub(b,a)),zz=unit(sub(axisOf(p),mul(x,dot(axisOf(p),x))));
        p.rest=len(zz)>.5?M.basis(x,cross(zz,x),zz,a):M.mul(M.move(a),frameOf(x));
        s=linkSolid(g,L);
      }
      else if(p.make==='belt'){
        const [A,B]=g.around.map(get);if(!A||!B){facts.push(p.id+' goes around a pulley that does not exist');continue}
        const rad=q=>q.make==='gear'?R(q):q.make==='lathe'?Math.max(...q.geo.profile.map(v=>v[0])):q.make==='ball'?q.geo.radius:q.geo.radius||10;
        const a=axisOf(A),c1=centre(A),c2=centre(B),r1=rad(A)+g.thick/2,r2=rad(B)+g.thick/2,x=unit(sub(sub(c2,c1),mul(a,dot(sub(c2,c1),a)))),y=cross(a,x),D=len(sub(sub(c2,c1),mul(a,dot(sub(c2,c1),a))));
        if(D<=Math.abs(r1-r2)+1e-6){facts.push(p.id+': the pulleys '+A.id+' and '+B.id+' are inside each other');continue}
        const phi=Math.asin((r1-r2)/D),line=[];
        // Round the larger part of each pulley, straight between them.
        const arc=(c,r,from,to,k)=>{for(let i=0;i<=k;i++){const w=from+(to-from)*i/k;line.push(add(add(c,x,r*Math.cos(w)),y,r*Math.sin(w)))}};
        arc(c1,r1,Math.PI/2+phi,TAU-Math.PI/2-phi,40);arc(add(c1,x,D),r2,-Math.PI/2-phi,Math.PI/2+phi,40);
        const clean=line.filter((q,i)=>!i||len(sub(q,line[i-1]))>1e-6);
        const t=tube(solid(),clean,g.thick/2,0,true,4);
        // A flat band: the round section is pressed along the axis to its width.
        const o=add(c1,a,dot(sub(centre(p),c1),a)*0);for(let i=0;i<t.p.length;i+=3){const v=sub([t.p[i],t.p[i+1],t.p[i+2]],c1),h=dot(v,a),q=add(c1,add(sub(v,mul(a,h)),a,h/(g.thick/2)*g.width/2));t.p[i]=q[0];t.p[i+1]=q[1];t.p[i+2]=q[2]}
        p.rest=M.id();p.belt={A:A.id,B:B.id,r1:rad(A),r2:rad(B)};s=t;
      }
    }catch(error){facts.push(p.id+' could not be built: '+error.message)}
    if(!s){p.broken=true;continue}
    const m=finish(s);
    if(!m.tri.length){facts.push(p.id+' has no volume; check its numbers');p.broken=true;continue}
    m.key=key;cache?.set(key,m);
    triangles+=m.tri.length/3;p.mesh=m;mesh.set(p.id,m);
  }
  if(triangles>LIMIT.triangles&&detail>.4)return assemble(spec,{detail:detail*.6,cache});
  const live=parts.filter(p=>p.mesh);
  return {spec,parts:live,byId:new Map(live.map(p=>[p.id,p])),facts,triangles,detail};
}
const fmt=v=>String(Math.round(v*10)/10),fine=v=>String(Number(v.toPrecision(3)));
// ---- motion. Drivers move by themselves; everything else follows exactly.
// Each part has one coordinate: a turn about its own axis, or a shift along
// a direction. Gears, belts and ratios are solved together as one linear
// system, so that a planetary train or a locked train is found by itself.
function wave(w,t){const u=t/w[1]+w[2]/TAU;return {u,q:w[0]*Math.sin(u*TAU)}}
// Total distance an oscillation has travelled since time zero, for escapements.
function travel(fn,amp,u){const s=u+.25,n=Math.floor(s),f=s-n,q=fn(u);return 4*amp*n+(f<.5?q+amp:3*amp-q)}
const snap=(u,w=.07)=>{const x=((u+.25)%1+1)%1-.25;return 2*(smooth((x+w)/(2*w))-smooth((x-.5+w)/(2*w)))-1};
// A story in time. It rests where it turns back or stands still, and goes through every other moment without stopping, so
// that a table of a true motion (a slotted wheel, a click over a tooth) moves as one motion and not in jerks.
function keyed(k,t){
  if(t<=k[0][0])return k[0][1];
  for(let i=1;i<k.length;i++)if(t<=k[i][0]){
    const h=Math.max(1e-3,k[i][0]-k[i-1][0]),u=(t-k[i-1][0])/h,rise=n=>n>0&&n<k.length?(k[n][1]-k[n-1][1])/Math.max(1e-3,k[n][0]-k[n-1][0]):0;
    // The speed at a moment: between those of its two sides, never past either, so nothing swings beyond what was written.
    const pace=n=>{const a=rise(n),b=rise(n+1);return a*b>0?2*a*b/(a+b):0},a=pace(i-1),b=pace(i),d=k[i][1]-k[i-1][1];
    if(!a&&!b)return k[i-1][1]+d*smooth(u);
    return k[i-1][1]+d*u*u*(3-2*u)+h*u*(1-u)*(a*(1-u)-b*u);
  }
  return k.at(-1)[1];
}
function kinematics(model){
  const {parts,byId,facts}=model,spec=model.spec,loop=spec.loop;
  const get=id=>byId.get(id);
  const centre=p=>[p.rest[12],p.rest[13],p.rest[14]],axisOf=p=>[p.rest[8],p.rest[9],p.rest[10]];
  // Rest pose relative to the parent; children of moved parents move with them.
  for(const p of parts){const host=p.on&&get(p.on);p.parent=host||null;p.local=host?M.mul(M.invert(host.rest),p.rest):p.rest.slice()}
  const kind=p=>p.make==='gear'?p.geo.kind:p.make;
  // Which coordinate each part has.
  // A part driven by a plain solid (a cam, a key, another pin) is its follower:
  // it slides along its axis unless it is told to swing or given a ratio.
  const belted=(a,b)=>parts.some(q=>q.belt&&[q.belt.A,q.belt.B].includes(a)&&[q.belt.A,q.belt.B].includes(b));
  for(const p of parts){const A=p.by&&get(p.by);if(A&&!p.swing&&p.ratio===undefined&&!['gear','thread','link'].includes(A.make)&&p.make!=='gear'&&!belted(p.id,A.id))p.follows=true}
  for(const p of parts){
    p.slides=!!(p.along||p.follows||p.slide||p.shift||(p.make==='gear'&&p.geo.kind==='rack'&&p.by));
    const along=p.along?unit(p.along):p.make==='gear'&&p.geo.kind==='rack'?[p.rest[0],p.rest[1],p.rest[2]]:axisOf(p);
    p.dir=M.dir(M.invert(p.rest),along); // in the part's own frame
  }
  // How each driven part follows its driver.
  for(const p of parts){
    const A=p.by&&get(p.by);
    if(!A){p.rel=p.spin!==undefined||p.swing||p.slide||p.angle||p.shift?'own':'fixed';continue}
    if(A.make==='link')p.rel='link';
    else if(p.slides&&A.make==='thread')p.rel='screw';
    else if(p.make==='gear'&&A.make==='gear'&&(p.geo.kind==='rack'||A.geo.kind==='rack'))p.rel='rack';
    else if(p.make==='gear'&&A.make==='gear')p.rel='mesh';
    else if(p.slides)p.rel='follow';
    else if(p.swing&&(A.swing||A.rel==='snap'))p.rel='snap';
    else if(p.make==='gear'&&(A.swing||A.rel==='snap'))p.rel='escape';
    else if(parts.some(b=>b.belt&&[b.belt.A,b.belt.B].includes(p.id)&&[b.belt.A,b.belt.B].includes(A.id)))p.rel='belt';
    else if(p.ratio!==undefined)p.rel='ratio';
    // Driven through other parts, as the carrier of a planetary train.
    else p.rel='train';
  }
  // ---- the linear system of turning parts
  const turning=parts.filter(p=>!p.slides);
  const index=new Map(turning.map((p,i)=>[p.id,i]));
  const unknown=turning.filter(p=>['mesh','belt','ratio','train'].includes(p.rel));
  // Each world turn about a direction is the sum of the turns of the chain.
  const chain=p=>{const c=[];let q=p;while(q){if(!q.slides)c.push(q);q=q.parent}return c};
  const wsum=(p,a,stopAt)=>{const row=new Map();for(const q of chain(p)){if(stopAt&&q===stopAt)break;const d=dot(axisOf(q),a);if(Math.abs(d)>.99)row.set(q.id,(row.get(q.id)||0)+Math.sign(d))}return row};
  const ancestors=p=>{const s=[];let q=p.parent;while(q){s.push(q);q=q.parent}return s};
  const rows=[],meshes=[];
  const relRow=(p,a,F)=>{const r=wsum(p,a);if(F)for(const [k,v] of wsum(F,a))r.set(k,(r.get(k)||0)-v);return r};
  // The frame in which both centres stay put: the deeper of the two parents.
  const frameFor=(A,B)=>{const aa=ancestors(A),bb=ancestors(B);return aa.length>=bb.length?A.parent:B.parent};
  function meshRow(A,B){
    const F=frameFor(A,B),aA=axisOf(A),aB=axisOf(B),cA=centre(A),cB=centre(B),gA=A.geo,gB=B.geo,RA=gA.module*gA.teeth/2,RB=gB.module*gB.teeth/2;
    let P;
    const perp=(v,a)=>unit(sub(v,mul(a,dot(v,a))));
    if(gA.kind==='ring')P=add(cA,perp(sub(cB,cA),aA),RA);
    else if(gB.kind==='ring')P=add(cB,perp(sub(cA,cB),aB),RB);
    else if(gA.kind==='bevel')P=add(cA,perp(sub(cB,cA),aA),RA);
    else P=add(cA,perp(sub(cB,cA),aA),RA);
    const rA=sub(P,cA),rB=sub(P,cB),tA=cross(aA,rA),t=unit(tA),kA=dot(tA,t),kB=dot(cross(aB,rB),t);
    const row=new Map();for(const [k,v] of relRow(A,aA,F))row.set(k,(row.get(k)||0)+v*kA);for(const [k,v] of relRow(B,aB,F))row.set(k,(row.get(k)||0)-v*kB);
    // Where the contact lies in each gear's own frame, for the phase of the teeth.
    const own=(X,p)=>{const v=M.point(M.invert(X.rest),p);return Math.atan2(v[1],v[0])};
    meshes.push({A,B,F,k:kA/kB,psiA:own(A,P),psiB:own(B,P),aA,aB});
    rows.push({row,who:A.id+' and '+B.id});
  }
  for(const p of turning){
    const A=p.by&&get(p.by);
    if(p.rel==='mesh')meshRow(A,p);
    else if(p.rel==='belt'||p.rel==='ratio'){
      const b=parts.find(q=>q.belt&&[q.belt.A,q.belt.B].includes(p.id)&&[q.belt.A,q.belt.B].includes(A.id));
      const k=p.rel==='belt'?(b.belt.A===A.id?b.belt.r1/b.belt.r2:b.belt.r2/b.belt.r1):p.ratio;
      const a=axisOf(p),F=p.parent,row=relRow(p,a,F);for(const [kk,v] of relRow(A,axisOf(A),F))row.set(kk,(row.get(kk)||0)-v*k);
      rows.push({row,who:A.id+' and '+p.id});p.ratioK=k;
    }
  }
  // Gears that touch as gears mesh, even if nobody said so: a planet and its ring.
  const said=new Set(meshes.map(m=>m.A.id+'|'+m.B.id));
  for(let i=0;i<turning.length;i++)for(let j=i+1;j<turning.length;j++){
    const A=turning[i],B=turning[j];if(A.make!=='gear'||B.make!=='gear'||said.has(A.id+'|'+B.id)||said.has(B.id+'|'+A.id))continue;
    const gA=A.geo,gB=B.geo;if(['rack','bevel'].includes(gA.kind)||['rack','bevel'].includes(gB.kind)||Math.abs(gA.module-gB.module)>1e-6)continue;
    const a=axisOf(A);if(Math.abs(dot(a,axisOf(B)))<.995)continue;
    let d=sub(centre(B),centre(A));const h=dot(d,a);d=sub(d,mul(a,h));
    if(Math.abs(h)>(gA.width+gB.width)/2)continue;
    const RA=gA.module*gA.teeth/2,RB=gB.module*gB.teeth/2,inner=gA.kind==='ring'||gB.kind==='ring',want=inner?Math.abs(RA-RB):RA+RB;
    if(Math.abs(len(d)-want)<gA.module*.25)meshRow(A,B);
  }
  // Solve rows for the unknown turns, as linear combinations of the known ones.
  const U=unknown.map(p=>p.id),K=turning.filter(p=>!unknown.includes(p)).map(p=>p.id),ui=new Map(U.map((id,i)=>[id,i])),ki=new Map(K.map((id,i)=>[id,i]));
  const nU=U.length,nK=K.length;
  const A=rows.map(({row:r,who})=>{const a=new Float64Array(nU),b=new Float64Array(nK);for(const [k,v] of r){if(ui.has(k))a[ui.get(k)]+=v;else b[ki.get(k)]-=v}return {a,b,who}});
  // Normal equations with a check of rank: least squares, then the residual.
  const N=Array.from({length:nU},()=>new Float64Array(nU+nK));
  for(const {a,b} of A)for(let i=0;i<nU;i++){if(!a[i])continue;for(let j=0;j<nU;j++)N[i][j]+=a[i]*a[j];for(let j=0;j<nK;j++)N[i][nU+j]+=a[i]*b[j]}
  const free=new Set();
  for(let c=0,r=0;c<nU;c++){
    let best=r;for(let i=r;i<nU;i++)if(Math.abs(N[i][c])>Math.abs(N[best][c]))best=i;
    if(Math.abs(N[best]?.[c]??0)<1e-9){free.add(c);continue}
    [N[r],N[best]]=[N[best],N[r]];const piv=N[r][c];for(let j=0;j<nU+nK;j++)N[r][j]/=piv;
    for(let i=0;i<nU;i++)if(i!==r&&N[i][c]){const f=N[i][c];for(let j=0;j<nU+nK;j++)N[i][j]-=f*N[r][j]}
    r++;
  }
  const G=new Map();
  {let r=0;for(let c=0;c<nU;c++){if(free.has(c))continue;G.set(U[c],N[r].slice(nU));r++}}
  for(const c of free){facts.push(U[c]+' is driven, but nothing fixes how fast it turns; connect it to a driver');G.set(U[c],new Float64Array(nK))}
  // A train in which the known turns contradict each other locks.
  const varying=K.map(id=>get(id).rel!=='fixed');
  for(const {a,b,who} of A){
    for(let j=0;j<nK;j++){if(!varying[j])continue;let s=-b[j];for(let i=0;i<nU;i++)s+=a[i]*(G.get(U[i])[j]);if(Math.abs(s)>1e-6*(1+Math.abs(b[j]))){
      facts.push('the gear train locks: '+who+' are forced to turn at two different speeds at once');break}}
  }
  // ---- phases: the teeth of meshing gears must interlock, never collide
  const phi=new Map();
  const setFrom=new Set(parts.filter(p=>p.make!=='gear'||p.rel==='own').map(p=>p.id));
  const rel0=(X,a,F)=>{let s=0;for(const [k,v] of relRow(X,a,F))s+=v*(phi.get(k)||0);return s};
  for(let pass=0;pass<4;pass++){
    let progress=false;
    for(const m of meshes){
      const {A,B}=m,hasA=setFrom.has(A.id),hasB=setFrom.has(B.id);
      if(hasA===hasB&&!(pass===3&&!hasA))continue;
      const [X,Y,k,psiX,psiY,aX,aY]=hasA||!hasB?[A,B,m.k,m.psiA,m.psiB,m.aA,m.aB]:[B,A,1/m.k,m.psiB,m.psiA,m.aB,m.aA];
      if(!setFrom.has(X.id)){setFrom.add(X.id);phi.set(X.id,0)}
      // When X has a tooth at the contact, Y must have a space there.
      const K0=psiY-Math.PI/Y.geo.teeth-k*psiX,now=rel0(Y,aY,m.F)-k*rel0(X,aX,m.F);
      phi.set(Y.id,(phi.get(Y.id)||0)+K0-now);setFrom.add(Y.id);progress=true;
    }
    if(!progress&&pass<3)pass=2;
  }
  for(const m of meshes){
    const {A,B}=m,miss=rel0(B,m.aB,m.F)-m.k*rel0(A,m.aA,m.F)-(m.psiB-Math.PI/B.geo.teeth-m.k*m.psiA),pitch=TAU/B.geo.teeth,off=((miss%pitch)+pitch*1.5)%pitch-pitch/2;
    if(Math.abs(off)>pitch*.04)facts.push(A.id+' and '+B.id+' cannot both mesh where they are: their teeth meet tip to tip ('+Math.round(Math.abs(off)/pitch*100)+'% of a tooth off); planets must be spaced so that (sun + ring teeth) / planets is whole');
  }
  // ---- a coordinate for every part at time t
  const link=parts.filter(p=>p.make==='link');
  for(const p of parts)if(p.rel==='follow'){
    // The lowest point of the follower along its direction, at rest.
    const d=p.dir,m=p.mesh.pos;let lo=Infinity;for(let i=0;i<m.length;i+=3)lo=Math.min(lo,m[i]*d[0]+m[i+1]*d[1]+m[i+2]*d[2]);p.foot=lo;
    // It rests on whatever part of its foot is touched first: a flat tappet meets a cam beside its middle.
    let hi=-Infinity;const sole=[];for(let i=0;i<m.length;i+=3)hi=Math.max(hi,m[i]*d[0]+m[i+1]*d[1]+m[i+2]*d[2]);
    for(let i=0;i<m.length;i+=3)if(m[i]*d[0]+m[i+1]*d[1]+m[i+2]*d[2]<lo+(hi-lo)*.03)sole.push([m[i],m[i+1],m[i+2]]);
    // How wide the sole of a turned follower is: the corners of a cam press on it anywhere.
    p.sole=p.make==='lathe'&&Math.abs(d[2])>.99?Math.max(0,...sole.map(q=>Math.hypot(q[0],q[1]))):0;
    p.feet=[mul(d,lo),...sole.filter((_,i)=>i%Math.ceil(sole.length/16)===0)];
  }
  for(const p of parts)if(p.stretch){const d=p.dir;let lo=Infinity,hi=-Infinity;const m=p.mesh.pos;for(let i=0;i<m.length;i+=3){const v=m[i]*d[0]+m[i+1]*d[1]+m[i+2]*d[2];lo=Math.min(lo,v);hi=Math.max(hi,v)}p.span=[lo,hi]}
  const explode=spec.explode;
  // Exploded views: each part moves away from its parent along its own axis.
  {
    const all=parts.map(p=>{const m=p.mesh;return M.point(p.rest,[(m.lo[0]+m.hi[0])/2,(m.lo[1]+m.hi[1])/2,(m.lo[2]+m.hi[2])/2])});
    const mid=all.reduce((s,c)=>add(s,c,1/all.length),[0,0,0]);
    let size=0;for(const p of parts){const m=p.mesh;size=Math.max(size,...sub(m.hi,m.lo))}
    parts.forEach((p,i)=>{const host=p.parent,c=host?all[parts.indexOf(host)]:mid,a=axisOf(p),h=dot(sub(all[i],c),a);p.apart=mul(a,(Math.abs(h)>1e-6*size?Math.sign(h):0)*(size*.18+Math.abs(h)*.7))});
  }
  function state(t){
    const q=new Map(),W=new Map(),extra={};
    const tt=((t%loop)+loop)%loop;
    const own=p=>{
      if(p.spin!==undefined)return TAU*p.spin*t+p.phase;
      if(p.swing)return wave(p.swing,t).q*DEG;
      if(p.slide){const w=p.slide,u=t/w[1]+w[2]/TAU;return w[0]*(1-Math.cos(u*TAU))/2}
      if(p.angle)return keyed(p.angle,tt)*DEG;
      if(p.shift)return keyed(p.shift,tt);
      return 0;
    };
    const e=explode?keyed(explode,tt):0;
    const pose=(p,v)=>{
      const base=p.parent?M.mul(world(p.parent),M.move(M.dir(M.invert(p.parent.rest),mul(p.apart,e)))):M.move(mul(p.apart,e));
      let L=M.mul(base,p.local);
      if(p.slides)L=M.mul(L,M.move(mul(p.dir,v)));else if(v)L=M.mul(L,M.turn([0,0,1],v));
      return L;
    };
    function value(p){
      if(q.has(p.id))return q.get(p.id);
      q.set(p.id,0);// guards against loops of drivers
      let v=0;const A=p.by&&get(p.by);
      switch(p.rel){
        case 'own':v=own(p);break;
        case 'fixed':v=phi.get(p.id)||0;break;
        case 'mesh':case 'belt':case 'ratio':case 'train':{
          // Solved turns follow the motion of the known ones; phases stay apart.
          const g=G.get(p.id);v=(phi.get(p.id)||0)+(p.rel==='ratio'?p.phase:0);
          if(g)K.forEach((id,j)=>{if(g[j])v+=g[j]*(value(get(id))-(phi.get(id)||0))});break;
        }
        case 'snap':{const w=A.swing||[0,4,0],u=wave(w,t).u;v=(p.swing[0]*DEG)*snap(u)+p.phase;break}
        case 'escape':{
          // One tooth for every full swing of the lever, in two half steps.
          const w=A.rel==='snap'?get(A.by).swing:A.swing,amp=Math.abs(A.swing?.[0]||1),fn=A.rel==='snap'?u=>amp*snap(u):u=>amp*Math.sin(u*TAU);
          v=Math.sign(p.ratio??1)*TAU/p.geo.teeth*travel(fn,amp,wave(w,t).u)/(4*amp)+(phi.get(p.id)||0)+p.phase;break;
        }
        case 'rack':{
          const [rack,pin]=p.geo.kind==='rack'?[p,A]:[A,p],th=p===rack?value(pin):0,P=centre(pin),n=[rack.rest[4],rack.rest[5],rack.rest[6]];
          const tdir=M.dir(rack.rest,rack.dir),vel=dot(cross(axisOf(pin),mul(n,-pin.geo.module*pin.geo.teeth/2)),tdir);
          // The rack has a space under the pinion whenever the pinion has a tooth there.
          if(rack.rackPhase===undefined){const pitch=Math.PI*rack.geo.module,x0=-rackTeeth(rack.geo)/2*pitch,xc=dot(sub(P,centre(rack)),tdir),c=M.point(M.invert(pin.rest),add(P,mul(n,-pin.geo.module*pin.geo.teeth/2))),psi=Math.atan2(c[1],c[0]);rack.rackPhase=xc-x0-vel*psi}
          v=p===rack?vel*th+rack.rackPhase:(value(rack)-rack.rackPhase)/vel;break;
        }
        case 'screw':v=A.geo.pitch*value(A)/TAU*(p.ratio??1);break;
        case 'link':{
          const g=A.geo,ends=linkEnds(A),pa=ends[0];
          // The driven end: a slider keeps its line, a rocker its circle.
          const base=pose(p,0),pb0=M.point(base,M.point(M.invert(p.rest),ends.rest[1]));
          if(p.slides){const d=M.dir(base,p.dir),w=sub(pb0,pa),b=dot(d,w),c=dot(w,w)-g.L*g.L,disc=b*b-c;
            if(disc<0){extra.miss=p.id;v=q.get(p.id)||0}else v=-b+p.branch*Math.sqrt(disc);}
          else{const a=M.dir(base,[0,0,1]),c=[base[12],base[13],base[14]],r=sub(pb0,c),par=mul(a,dot(r,a)),u1=sub(r,par),u2=cross(a,u1),o=sub(add(c,par),pa);
            const al=2*dot(o,u1),be=2*dot(o,u2),ga=g.L*g.L-dot(o,o)-dot(u1,u1),R=Math.hypot(al,be);
            if(R<1e-12||Math.abs(ga)>R){extra.miss=p.id;v=0}else v=Math.atan2(be,al)+p.branch*Math.acos(ga/R);}
          break;
        }
        case 'follow':{
          const base=pose(p,0),way=M.dir(M.invert(world(A)),M.dir(base,p.dir)),to=M.mul(M.invert(world(A)),base);
          for(const o of p.feet)v=Math.max(v,probe(A.mesh,M.point(to,o),way)??0);
          if(p.sole){const from=back(to),P=A.mesh.pos;for(let i=0;i<P.length;i+=3){const q=M.point(from,[P[i],P[i+1],P[i+2]]);if(Math.hypot(q[0],q[1])<p.sole*.999)v=Math.max(v,q[2]*p.dir[2]-p.foot)}}
          break;
        }
      }
      q.set(p.id,v);return v;
    }
    function linkEnds(L){
      const g=L.geo,f=e=>e.part&&get(e.part)?M.point(world(get(e.part)),M.point(M.invert(get(e.part).rest),e.at)):e.at;
      const r=[f(g.from),f(g.to)];r.rest=[g.from.at,g.to.at];return r;
    }
    function world(p){
      if(W.has(p.id))return W.get(p.id);
      W.set(p.id,p.rest);
      let m;
      if(p.make==='link'){
        const [a,b]=linkEnds(p),x=unit(sub(b,a)),z0=M.dir(p.parent?world(p.parent):M.id(),M.dir(p.parent?M.invert(p.parent.rest):M.id(),[p.rest[8],p.rest[9],p.rest[10]])),z=unit(sub(z0,mul(x,dot(z0,x))));
        m=M.basis(x,cross(z,x),z,a);
        const stretch=len(sub(b,a))/p.geo.L;if(Math.abs(stretch-1)>.03)extra.stretched=p.id;
      }else m=pose(p,value(p));
      if(p.stretch){
        const S=get(p.stretch),Sw=world(S),moved=sub(M.point(Sw,[0,0,0]),M.point(S.rest,[0,0,0])),d=M.dir(m,p.dir),k=1+dot(moved,d)/Math.max(1e-9,p.span[1]-p.span[0]);
        // A spring is pressed or pulled along its own axis, from its foot.
        const f=p.span[0],s=Math.max(.05,k);m=M.mul(m,[1+(s-1)*p.dir[0]*p.dir[0],(s-1)*p.dir[0]*p.dir[1],(s-1)*p.dir[0]*p.dir[2],0,(s-1)*p.dir[1]*p.dir[0],1+(s-1)*p.dir[1]*p.dir[1],(s-1)*p.dir[1]*p.dir[2],0,(s-1)*p.dir[2]*p.dir[0],(s-1)*p.dir[2]*p.dir[1],1+(s-1)*p.dir[2]*p.dir[2],0,...mul(p.dir,-f*(s-1)),1]);
      }
      W.set(p.id,m);return m;
    }
    for(const p of parts)world(p);
    return {q,W,extra,explode:e};
  }
  // Branches of links are chosen so that the rest pose is a solution.
  for(const p of parts)if(p.rel==='link'){
    p.branch=1;const a=state(0).q.get(p.id);p.branch=-1;const b=state(0).q.get(p.id);
    p.branch=Math.abs(a)<=Math.abs(b)?1:-1;
  }
  return {state,G,phi,meshes,unknown:U};
}
// The highest point of a solid along a line, as a distance from the line's origin.
function probe(m,o,d){
  const P=m.pos,T=m.tri;let best=null;
  for(let i=0;i<T.length;i+=3){
    const a=T[i]*3,b=T[i+1]*3,c=T[i+2]*3;
    const e1=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],e2=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]],h=cross(d,e2),det=dot(e1,h);
    if(Math.abs(det)<1e-12)continue;
    const s=[o[0]-P[a],o[1]-P[a+1],o[2]-P[a+2]],u=dot(s,h)/det;if(u<0||u>1)continue;
    const qq=cross(s,e1),v=dot(d,qq)/det;if(v<0||u+v>1)continue;
    const t=dot(e2,qq)/det;if(best===null||t>best)best=t;
  }
  return best;
}
// ---- one call: read, assemble, solve, fit to the stage
function build(text,options){
  const spec=typeof text==='string'?read(text):text;
  return complete(assemble(spec,options));
}
function complete(model){
  model.byId=new Map(model.parts.map(p=>[p.id,p]));
  model.motion=kinematics(model);
  // Size and centre at rest, for fitting the stage.
  let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  for(const p of model.parts){const m=p.mesh;for(const c of [[m.lo[0],m.lo[1],m.lo[2]],[m.hi[0],m.lo[1],m.lo[2]],[m.lo[0],m.hi[1],m.lo[2]],[m.lo[0],m.lo[1],m.hi[2]],[m.hi[0],m.hi[1],m.lo[2]],[m.hi[0],m.lo[1],m.hi[2]],[m.lo[0],m.hi[1],m.hi[2]],[m.hi[0],m.hi[1],m.hi[2]]]){const w=M.point(p.rest,c);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],w[k]);hi[k]=Math.max(hi[k],w[k])}}}
  if(!model.parts.length){lo=[-1,-1,-1];hi=[1,1,1]}
  model.lo=lo;model.hi=hi;model.centre=mul(add(lo,hi),.5);model.size=Math.max(...sub(hi,lo),1e-6);
  // The same frame as bodies on the stage: wide, not quite as tall, a little deep.
  {const d=sub(model.hi,model.lo);model.scale=Math.min(2.4/Math.max(d[0],1e-6),1.6/Math.max(d[1],1e-6),2.6/Math.max(d[2],1e-6))}
  return model;
}
// ---- streams of grains along a path that change on the way
function hash(n){n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);n^=n>>>16;return (n>>>0)/4294967296}
const SHAPES={bean:0,grain:1,spark:2,drop:3,ball:3,dust:1,chip:4};
// Grains go along the path at their own pace: fast where they fall, slow where
// they are caught. A heap lies at the start and sinks; a pile grows at the end.
function grains(stream,t,loop){
  const cache=stream.cache??={};
  if(!cache.path){
    const path=smoothLine(stream.path,false,8),acc=[0];for(let i=1;i<path.length;i++)acc.push(acc[i-1]+len(sub(path[i],path[i-1])));
    // Time along the path: the integral of 1/pace, so that a slow stage holds grains longer.
    const n=200,T=[0];for(let k=1;k<=n;k++)T.push(T[k-1]+1/look(stream.stages,(k-.5)/n).pace);
    Object.assign(cache,{path,acc,T:T.map(v=>v/T[n]),n});
  }
  const {path,acc,T,n}=cache,total=acc.at(-1)||1;
  const at=u=>{const d=u*total;let i=1;while(i<acc.length-1&&acc[i]<d)i++;const k=(d-acc[i-1])/Math.max(1e-9,acc[i]-acc[i-1]);return [add(path[i-1],sub(path[i],path[i-1]),k),unit(sub(path[i],path[i-1]))]};
  const uOf=a=>{let lo=0,hi=n;while(hi-lo>1){const m=(lo+hi)>>1;if(T[m]<=a)lo=m;else hi=m}return (lo+(a-T[lo])/Math.max(1e-9,T[hi]-T[lo]))/n};
  const out=[],tt=((t%loop)+loop)%loop,first=stream.stages[0],last=stream.stages.at(-1);
  const look1=(q,f=1)=>({size:q[1],color:mixHex(q[2],q[2],0),shape:SHAPES[q[6]]??1,fade:f});
  // The heap at the start: grains lying in a cone, its top sinking as the loop goes on.
  if(stream.heap){const {at:c,radius:r,height:h}=stream.heap,level=1-.55*tt/loop,m=Math.min(700,Math.round(stream.count*3));
    for(let i=0;i<m;i++){const a=hash(i*7+101)*TAU,q=Math.sqrt(hash(i*7+102)),y=hash(i*7+103)*h*(1-q*.85);if(y>h*level*(1-q*.6))continue;
      out.push({p:[c[0]+Math.cos(a)*q*r,c[1]+y,c[2]+Math.sin(a)*q*r],...look1(first)})}}
  // The pile at the end grows from a thin layer to its full height.
  if(stream.pile){const {at:c,radius:r,height:h}=stream.pile,level=.12+.88*tt/loop,m=Math.round(Math.min(1600,stream.count*last[3]*2.5)*level);
    for(let i=0;i<m;i++){const a=hash(i*7+201)*TAU,q=Math.sqrt(hash(i*7+202)),top=h*level*(1-q*.8),y=hash(i*7+203)*top;
      out.push({p:[c[0]+Math.cos(a)*q*r,c[1]+y,c[2]+Math.sin(a)*q*r],...look1(last,smooth(top/(h*.05+1e-9)))})}}
  const most=Math.max(...stream.stages.map(s=>s[3]));
  for(let i=0;i<stream.count;i++){
    const h=hash(i*7+3),age=t/stream.time+i/stream.count+h*.02,cycle=Math.floor(age),a=age-cycle;
    // A grain released while the stream is closed does not exist.
    const ts=(((t-a*stream.time)%loop)+loop)%loop;if(stream.during&&!stream.during.some(([x,y])=>ts>=x&&ts<=y))continue;
    const u=uOf(a),s=look(stream.stages,u),[p,d]=at(u),side=unit(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0])),up=cross(d,side);
    // Grains fill the passage, not a single file: each keeps its own place across it.
    const w=TAU*hash(i*13+cycle),r=s.spread*Math.sqrt(hash(i*31+cycle*5+1)),wob=Math.sin(u*9+h*20)*.25;
    const base=add(add(p,side,Math.cos(w+wob)*r),up,Math.sin(w+wob)*r);
    for(let j=0;j<Math.min(most,s.count);j++){
      // Pieces leave their grain where it broke and drift apart.
      const born=s.splitAt(j),apart=born===null?0:smooth((u-born)/.12),dj=TAU*hash(i*131+j*17+cycle*7),rj=(s.spread*.5+s.size)*apart*(.4+.6*hash(i*29+j*3));
      const q=j?add(add(base,side,Math.cos(dj)*rj),up,Math.sin(dj)*rj):base;
      out.push({p:q,size:s.size*(.7+.6*hash(i*131+j*17+cycle*7+1))*(j?.85:1),color:s.color,shape:s.shape,fade:smooth(a/.03)*smooth((1-a)/.05)});
    }
  }
  return out;
}
// The look of a stream at u: everything blends from one stage to the next.
function look(st,u){
  let i=0;while(i+1<st.length&&st[i+1][0]<=u)i++;
  const a=st[i],b=st[i+1]||a,k=b===a?0:smooth((u-a[0])/Math.max(1e-6,b[0]-a[0])),m=(x,y)=>x+(y-x)*k;
  return {size:m(a[1],b[1]),color:mixHex(a[2],b[2],k),count:Math.max(1,Math.round(m(a[3],b[3]))),spread:m(a[4],b[4]),pace:Math.max(.05,m(a[5],b[5])),shape:SHAPES[k<.5?a[6]:b[6]]??1,
    // Piece j exists from the first stage that has more than j pieces.
    splitAt:j=>{if(!j)return null;for(let q=1;q<st.length;q++)if(st[q][3]>j&&st[q-1][3]<=j)return (st[q-1][0]+st[q][0])/2;return st[0][3]>j?null:null}};
}
const mixHex=(a,b,k)=>{const x=a.slice(1).match(/../g).map(h=>parseInt(h,16)),y=b.slice(1).match(/../g).map(h=>parseInt(h,16));return x.map((v,i)=>(v+(y[i]-v)*k)/255)};
// ---- checks: plain facts for the model to correct
// Each part is turned into a coarse grid of what lies inside it, in its own frame.
function voxels(m,n=40){
  const lo=m.lo,hi=m.hi,size=sub(hi,lo).map(v=>Math.max(v,1e-6)),step=Math.max(...size)/n,dim=size.map(v=>Math.max(1,Math.ceil(v/step)+4));
  const grid=new Uint8Array(dim[0]*dim[1]*dim[2]),at=(x,y,z)=>x+dim[0]*(y+dim[1]*z),cell=p=>[0,1,2].map(k=>Math.floor((p[k]-lo[k])/step+1e-6)+2);
  const P=m.pos,T=m.tri;
  for(let i=0;i<T.length;i+=3){
    const a=[P[T[i]*3],P[T[i]*3+1],P[T[i]*3+2]],b=[P[T[i+1]*3],P[T[i+1]*3+1],P[T[i+1]*3+2]],c=[P[T[i+2]*3],P[T[i+2]*3+1],P[T[i+2]*3+2]];
    const k=Math.ceil(Math.max(len(sub(b,a)),len(sub(c,a)),len(sub(c,b)))/step*2)+1;
    for(let u=0;u<=k;u++)for(let v=0;u+v<=k;v++){const p=add(add(a,sub(b,a),u/k),sub(c,a),v/k),[x,y,z]=cell(p);if(x>=0&&y>=0&&z>=0&&x<dim[0]&&y<dim[1]&&z<dim[2])grid[at(x,y,z)]=1}
  }
  // Everything the outside can reach is outside; the rest is the solid.
  const stack=[0];grid[0]=2;
  while(stack.length){const i=stack.pop(),x=i%dim[0],y=Math.floor(i/dim[0])%dim[1],z=Math.floor(i/dim[0]/dim[1]);
    for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const X=x+dx,Y=y+dy,Z=z+dz;if(X<0||Y<0||Z<0||X>=dim[0]||Y>=dim[1]||Z>=dim[2])continue;const j=at(X,Y,Z);if(!grid[j]){grid[j]=2;stack.push(j)}}}
  // Inside: solid, and not touched by the surface itself.
  const deep=p=>{const [x,y,z]=cell(p);if(x<1||y<1||z<1||x>=dim[0]-1||y>=dim[1]-1||z>=dim[2]-1)return false;return grid[at(x,y,z)]===0};
  return {deep,step};
}
// Points spread evenly over a surface by area.
function sample(m,count,seed=1){
  const out=[],T=m.tri,P=m.pos,cum=[];let s=0;
  for(let i=0;i<m.area.length;i++){s+=m.area[i];cum.push(s)}
  for(let k=0;k<count;k++){
    const r=hash(seed*7919+k*3)*s;let lo=0,hi=cum.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(cum[mid]<r)lo=mid+1;else hi=mid}
    let u=hash(seed*31+k*5+1),v=hash(seed*17+k*11+2);if(u+v>1){u=1-u;v=1-v}
    const a=T[lo*3]*3,b=T[lo*3+1]*3,c=T[lo*3+2]*3;
    out.push([P[a]+(P[b]-P[a])*u+(P[c]-P[a])*v,P[a+1]+(P[b+1]-P[a+1])*u+(P[c+1]-P[a+1])*v,P[a+2]+(P[b+2]-P[a+2])*u+(P[c+2]-P[a+2])*v,lo]);
  }
  return out;
}
// The way back from a pose that may also press or pull, as a stretched spring's does; M.invert knows rigid poses only.
function back(m){
  const x=[m[0],m[1],m[2]],y=[m[4],m[5],m[6]],z=[m[8],m[9],m[10]],a=cross(y,z),b=cross(z,x),c=cross(x,y),k=1/(dot(x,a)||1e-12),o=[m[12],m[13],m[14]];
  return [a[0]*k,b[0]*k,c[0]*k,0,a[1]*k,b[1]*k,c[1]*k,0,a[2]*k,b[2]*k,c[2]*k,0,-dot(a,o)*k,-dot(b,o)*k,-dot(c,o)*k,1];
}
// How far a point lies from the nearest surface of a mesh, in the mesh's own frame, and the way to that surface.
// walls: only what stands along its axis counts, not the two flat faces.
function nearest(m,q,enough=0,walls=false){
  const P=m.pos,T=m.tri;let best=Infinity,way=[0,0,0];
  for(let i=0;i<T.length;i+=3){
    const A=T[i]*3,B=T[i+1]*3,C=T[i+2]*3;let far=0;
    // The box round a triangle that is already farther away is passed over.
    for(let k=0;k<3;k++){const a=P[A+k],b=P[B+k],c=P[C+k],lo=Math.min(a,b,c)-q[k],hi=q[k]-Math.max(a,b,c),d=lo>0?lo:hi>0?hi:0;far+=d*d}
    if(far>=best)continue;
    const a=[P[A],P[A+1],P[A+2]],ab=[P[B]-a[0],P[B+1]-a[1],P[B+2]-a[2]],ac=[P[C]-a[0],P[C+1]-a[1],P[C+2]-a[2]],ap=sub(q,a);
    if(walls){const n=cross(ab,ac);if(Math.abs(n[2])>.8*len(n))continue}
    const d1=dot(ab,ap),d2=dot(ac,ap),aa=dot(ab,ab),bb=dot(ac,ac),cc=dot(ab,ac),det=aa*bb-cc*cc;
    let u=det>1e-18?(bb*d1-cc*d2)/det:-1,v=det>1e-18?(aa*d2-cc*d1)/det:-1;
    const near=(o,e,l)=>{const w=sub(q,o),k=l>0?clamp(dot(w,e)/l,0,1):0,r=sub(w,mul(e,k));return [dot(r,r),r]};
    let hit;if(u>=0&&v>=0&&u+v<=1){const r=sub(ap,add(mul(ab,u),ac,v));hit=[dot(r,r),r]}
    else{const bc=sub(ac,ab);hit=[near(a,ab,aa),near(a,ac,bb),near(add(a,ab),bc,dot(bc,bc))].sort((x,y)=>x[0]-y[0])[0]}
    if(hit[0]<best){best=hit[0];way=mul(hit[1],-1);if(best<=enough*enough)break}
  }
  return [Math.sqrt(best),way];
}
const SNUG=.012,GRAZE=.002;
// only: asks about the overlaps of some pairs and nothing else, as {b,a,depth,over} with over the part of it that is a fault.
const solids=new WeakMap();
function check(model,only){
  const facts=[...model.facts],{parts}=model,motion=model.motion,loop=model.spec.loop,size=model.size;
  if(!parts.length)return ['There are no parts that could be built.',...facts];
  const times=Array.from({length:8},(_,i)=>i*loop/8),states=times.map(t=>motion.state(t));
  // Nothing moves.
  const first=states[0];let moves=!!model.spec.lost?.length;
  for(const s of states.slice(1))for(const p of parts){const a=s.W.get(p.id),b=first.W.get(p.id);if(a.some((v,i)=>Math.abs(v-b[i])>1e-4*(i>=12?size:1))){moves=true;break}}
  if(!moves&&!model.spec.streams.length)facts.push('Nothing moves. Give the part that drives everything a spin, swing, slide, angle or shift.');
  for(const s of states){if(s.extra.miss){facts.push('the link to '+s.extra.miss+' cannot reach it at some moment: the linkage jams; check lengths and positions');break}}
  for(const s of states){if(s.extra.stretched){facts.push('the link '+s.extra.stretched+' would have to stretch: both its ends are driven by other parts; let the part at one end be "by" the link');break}}
  // More parts than a viewer can read in one scene, and than a builder can write while they wait.
  const written=model.spec.parts.length;if(written>LIMIT.told)facts.push('There are '+written+' parts; at most '+LIMIT.told+' lines of parts can be read on the screen: leave out what does not work or hold, join what never moves apart, show fewer of what repeats');
  // Tiny parts cannot be seen. One that carries others is no more than their second motion, and need not be.
  for(const p of parts)if(!p.copy&&!parts.some(q=>q.on===p.id)&&Math.max(...sub(p.mesh.hi,p.mesh.lo))<size*.006)facts.push(p.id+' is too small to be seen beside the rest ('+fmt(Math.max(...sub(p.mesh.hi,p.mesh.lo)))+' against '+fmt(size)+')');
  // Parts that leave the picture.
  for(const [i,s] of states.entries())for(const p of parts){const c=M.point(s.W.get(p.id),mul(add(p.mesh.lo,p.mesh.hi),.5));if(len(sub(c,model.centre))>size*1.6){facts.push(p.id+' leaves the picture at '+fmt(times[i])+' s');break}}
  // Touching and running through, from points on every surface.
  const vox=new Map(),pts=new Map();
  for(const p of parts){if(!solids.has(p.mesh))solids.set(p.mesh,voxels(p.mesh));vox.set(p.base,solids.get(p.mesh));if(!pts.has(p.base))pts.set(p.base,sample(p.mesh,Math.min(500,120+Math.round(p.mesh.total/(size*size)*4000))))}
  const tol=size*.012,touch=new Map(parts.map(p=>[p.id,new Set()]));
  const meshed=new Set(motion.meshes.flatMap(m=>[m.A.id+'|'+m.B.id,m.B.id+'|'+m.A.id]));
  const related=(a,b)=>meshed.has(a.id+'|'+b.id)||a.on===b.id||b.on===a.id||a.by===b.id||b.by===a.id||a.make==='link'&&[a.geo.from.part,a.geo.to.part].includes(b.id)||b.make==='link'&&[b.geo.from.part,b.geo.to.part].includes(a.id)||a.belt&&[a.belt.A,a.belt.B].includes(b.id)||b.belt&&[b.belt.A,b.belt.B].includes(a.id)||a.stretch===b.id||b.stretch===a.id;
  const through=new Map();
  // Contact that a working mechanism must have: a part and what drives it, holds it, meshes with it or presses it, with
  // whatever is fixed to either, and pairs the builder declares with "fits". There a bounded overlap is a tight fit and no
  // fault: SNUG of the whole, about what a tooth, a cam or a seat needs, and never half through the thinner of the two.
  // Between all others only what flat facets do to round things is let pass.
  const fixed=(a,b)=>a!==b&&!apart(a,b),slim=(p,walls)=>Math.min(...sub(p.mesh.hi,p.mesh.lo).slice(0,walls?2:3));
  const paced=(a,b)=>a.rel==='escape'&&b.rel==='snap'&&(a.by===b.id||a.by===b.by),drives=(a,b)=>paced(a,b)||paced(b,a)||a.by===b.id||b.by===a.id||a.stretch===b.id||b.stretch===a.id||meshed.has(a.id+'|'+b.id);
  const fitted=(a,b)=>related(a,b)||[[a,b],[b,a]].some(([x,y])=>(x.fits||[]).some(id=>id===y.id||id===y.base)||parts.some(c=>c!==x&&c!==y&&drives(x,c)&&fixed(c,y)));
  const flat=p=>['outline','gear','link'].includes(p.make)&&!(p.make==='gear'&&p.geo.kind==='bevel');
  // Two flat parts of one plane work edge to edge: slipping out sideways, over the thin of it, is no way out for them.
  const level=(a,b)=>flat(a)&&flat(b)&&Math.abs(dot(M.dir(a.rest,[0,0,1]),M.dir(b.rest,[0,0,1])))>.98;
  const slack=(a,b)=>fitted(a,b)?Math.min(size*SNUG,Math.max(size*GRAZE,.5*Math.min(slim(a,level(a,b)),slim(b,level(a,b))))):size*GRAZE;
  // Parts that never move against each other are one body, however they overlap.
  const together=new Map(),apart=(a,b)=>{const k=a.id+'|'+b.id;if(!together.has(k)){const r=s=>M.mul(M.invert(s.W.get(a.id)),s.W.get(b.id)),r0=r(states[0]);together.set(k,states.some(s=>r(s).some((v,i)=>Math.abs(v-r0[i])>1e-6*(i>=12?size:1))))}return together.get(k)};
  for(const [ti,s] of states.entries()){
    const world=new Map(parts.map(p=>[p.id,pts.get(p.base).map(q=>M.point(s.W.get(p.id),q))]));
    // A grid of all points, to find neighbours fast.
    const cell=tol*2,grid=new Map(),key=p=>Math.floor(p[0]/cell)+','+Math.floor(p[1]/cell)+','+Math.floor(p[2]/cell);
    if(!only)for(const p of parts)for(const q of world.get(p.id)){const k=key(q);if(!grid.has(k))grid.set(k,[]);grid.get(k).push([q,p.id])}
    if(ti===0&&!only)for(const p of parts)for(const q of world.get(p.id)){
      const [x,y,z]=[0,1,2].map(k=>Math.floor(q[k]/cell));
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(const [r,id] of grid.get((x+dx)+','+(y+dy)+','+(z+dz))||[])if(id!==p.id&&len(sub(q,r))<tol*1.6){touch.get(p.id).add(id);touch.get(id).add(p.id)}
    }
    for(const a of parts){
      const box=sub(a.mesh.hi,a.mesh.lo),inv=back(s.W.get(a.id)),v=vox.get(a.base);
      for(const b of parts){
        if(a===b||only&&!only(a,b)&&!only(b,a)||a.base===b.base&&a.ring||!apart(a,b))continue;
        const within=[];for(const q of world.get(b.id)){const l=M.point(inv,q);if(l[0]<a.mesh.lo[0]||l[1]<a.mesh.lo[1]||l[2]<a.mesh.lo[2]||l[0]>a.mesh.hi[0]||l[1]>a.mesh.hi[1]||l[2]>a.mesh.hi[2])continue;if(v.deep(l))within.push([l,q])}
        if(within.length<3)continue;
        // How deep: of the points inside, the one farthest from the surface. The worst moment of a pair is the one told.
        const walls=level(a,b);
        let depth=0,at=null,way=null;for(const [l,q] of within.length>32?within.filter((_,i)=>i%Math.ceil(within.length/32)===0):within){const [d,w]=nearest(a.mesh,l,depth,walls);if(d>depth){depth=d;at=q;way=w}}
        const k=b.id<a.id?b.id+'|'+a.id:a.id+'|'+b.id,known=through.get(k);if(!known||depth>known.depth)through.set(k,{b,a,t:times[ti],depth,at,way:M.dir(b.rest,M.dir(back(s.W.get(b.id)),M.dir(s.W.get(a.id),way))),home:M.point(b.rest,M.point(back(s.W.get(b.id)),at))});
      }
    }
  }
  const broken=new Set(parts.filter(p=>p.spilt).map(p=>p.base));
  if(only)return [...through.values()].map(({a,b,depth})=>({a,b,depth,over:Math.max(0,depth-slack(a,b))}));
  const digits=Math.max(1,Math.ceil(2.3-Math.log10(size))),near=v=>String(Number(v.toFixed(digits))+0),spot=v=>'['+v.map(near).join(',')+']';
  for(const {b,a,t,depth,at,way,home} of [...through.values()].sort((x,y)=>y.depth-x.depth)){
    // Of a part that could not be cut out, that alone is told: what runs through it now says nothing.
    if(depth<=slack(a,b)||broken.has(a.base)||broken.has(b.base))continue;
    const coil=[a,b].find(x=>x.make==='coil'&&!x.stretch),other=coil===a?b:a;
    const what=coil?' (a spring that is pressed is shortened by code: give '+coil.id+' "stretch":"'+other.id+'" and set its length to reach '+other.id+')':(b.make==='gear'&&a.make==='gear')?' (teeth collide: check tooth counts, centre distance and which gear drives which)':' (move one away, or where one passes through the other give it a bore or a hole; a piston is a hollow cup)';
    // Told in numbers that can be used: where in the whole, which point of the part as it was written, how deep and which way out.
    facts.push(b.id+' and '+a.id+' pass through each other'+(t?' at '+fmt(t)+' s':' at rest')+': '+near(depth)+' mm deep at '+spot(at)+(t&&len(sub(home,at))>size*.002?', where the point '+spot(home)+' of '+b.id+' as you wrote it has come':'')+'; out of it by the shortest way: '+b.id+' moved by '+spot(mul(way,1.1))+' as you wrote it'+what);
  }
  // Floating: parts that touch nothing and hang on nothing.
  const linked=new Map(parts.map(p=>[p.id,new Set(touch.get(p.id))]));
  for(const a of parts)for(const b of parts)if(a!==b&&related(a,b)){linked.get(a.id).add(b.id);linked.get(b.id).add(a.id)}
  for(const a of parts)if(a.ring)for(const b of parts)if(b!==a&&b.base===a.base)linked.get(a.id).add(b.id);
  const big=parts.reduce((x,p)=>p.mesh.total>x.mesh.total?p:x,parts[0]),seen=new Set([big.id]),todo=[big.id];
  while(todo.length){for(const n of linked.get(todo.pop()))if(!seen.has(n)){seen.add(n);todo.push(n)}}
  const loose=parts.filter(p=>!seen.has(p.id)&&!p.copy);
  for(const p of loose.slice(0,6)){
    // The nearest other surface, to say how far it is.
    let best=Infinity,who='';const mine=pts.get(p.base).map(q=>M.point(p.rest,q));
    for(const o of parts){if(o===p||!seen.has(o.id))continue;for(const q of pts.get(o.base).filter((_,i)=>i%4===0)){const w=M.point(o.rest,q);for(const r of mine.filter((_,i)=>i%4===0)){const d=len(sub(r,w));if(d<best){best=d;who=o.id}}}}
    facts.push(p.id+' floats: it touches nothing it could hang on'+(who?' ('+who+' is '+fmt(best)+' away)':'')+'; move it to touch, or set "on"');
  }
  return [...new Set(facts)];
}
// An escape wheel moves by code, half a tooth at each snap of the lever, so where its teeth stand when the lever rests is
// one free angle that nobody can guess from a drawing. The wheel is turned to where it clears the pallets best, in the text
// itself: the page needs no new word for it.
function settle(text){
  const lines=String(text).split('\n'),cache=new Map();let model=build(text,{cache});
  for(const wheel of model.parts.filter(p=>p.rel==='escape'&&!p.copy)){
    const n=lines.findIndex(l=>{try{return JSON.parse(l).id===wheel.id}catch{return false}});if(n<0)continue;
    const raw=JSON.parse(lines[n]),turned=k=>JSON.stringify({...raw,turn:Math.round(((raw.turn||0)+k/16*360/wheel.geo.teeth)*100)/100});
    const cost=m=>{let c=0;for(const x of check(m,a=>a.id===wheel.id))c+=x.over+x.depth*1e-3;return c};
    let best=0,least=cost(model);
    for(let k=1;k<16&&least>0;k++){const c=cost(build(lines.with(n,turned(k)).join('\n'),{cache}));if(c<least*.98){least=c;best=k}}
    if(best){lines[n]=turned(best);model=build(lines.join('\n'),{cache})}
  }
  return lines.join('\n');
}
// Contact darkness: how much of the space above each vertex is taken by nearby
// surfaces, of the same part or of others, in the assembled rest pose.
function occlusion(model,total=26000){
  const parts=model.parts,area=parts.reduce((s,p)=>s+p.mesh.total,0)||1,r=Math.max(model.size||0,1e-6)*.045,grid=new Map(),cell=r;
  const id=(x,y,z)=>(x+1024)+(y+1024)*2048+(z+1024)*4194304,key=(x,y,z)=>id(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
  let count=0;
  for(const [i,p] of parts.entries()){const n=Math.max(8,Math.round(total*p.mesh.total/area));for(const q of sample(p.mesh,n,i+11)){const w=M.point(p.rest,q),k=key(...w);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(w);count++}}
  const density=count/area,expect=density*Math.PI*r*r*.5,out=new Map();
  for(const p of parts){
    if(out.has(p.base))continue;
    const V=p.mesh.vertices,n=V.length/6,ao=new Float32Array(n);
    for(let v=0;v<n;v++){
      const R=p.rest,x=V[v*6],y=V[v*6+1],z=V[v*6+2],a=V[v*6+3],b=V[v*6+4],c=V[v*6+5];
      const n0=R[0]*a+R[4]*b+R[8]*c,n1=R[1]*a+R[5]*b+R[9]*c,n2=R[2]*a+R[6]*b+R[10]*c;
      const o0=R[0]*x+R[4]*y+R[8]*z+R[12]+n0*r*.15,o1=R[1]*x+R[5]*y+R[9]*z+R[13]+n1*r*.15,o2=R[2]*x+R[6]*y+R[10]*z+R[14]+n2*r*.15;
      const cx=Math.floor(o0/cell),cy=Math.floor(o1/cell),cz=Math.floor(o2/cell);let sum=0;
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(const q of grid.get(id(cx+dx,cy+dy,cz+dz))||[]){
        const d0=q[0]-o0,d1=q[1]-o1,d2=q[2]-o2,l=Math.sqrt(d0*d0+d1*d1+d2*d2);if(l>r||l<1e-9)continue;const k=(d0*n0+d1*n1+d2*n2)/l;if(k>.15)sum+=k*(1-l/r);
      }
      ao[v]=1-Math.min(.8,sum/expect*.9);
    }
    out.set(p.base,ao);
  }
  return out;
}
// Points on all surfaces, for the crowd to condense into: x, y, z, part, then normal.
function points(model,count=16384){
  const out=new Float32Array(count*8),parts=model.parts,weight=p=>Math.sqrt(p.mesh.total),total=parts.reduce((s,p)=>s+weight(p),0)||1;
  let k=0;
  parts.forEach((p,i)=>{
    const n=i===parts.length-1?count-k:Math.round(count*weight(p)/total);
    for(const q of sample(p.mesh,Math.max(0,Math.min(n,count-k)),i+1)){
      const T=p.mesh.tri,P=p.mesh.pos,t=q[3],a=[P[T[t*3]*3],P[T[t*3]*3+1],P[T[t*3]*3+2]],b=[P[T[t*3+1]*3],P[T[t*3+1]*3+1],P[T[t*3+1]*3+2]],c=[P[T[t*3+2]*3],P[T[t*3+2]*3+1],P[T[t*3+2]*3+2]],nn=unit(cross(sub(b,a),sub(c,a)));
      out.set([q[0],q[1],q[2],i,nn[0],nn[1],nn[2],0],k*8);k++;
    }
  });
  return out;
}
return {read,reader,build,complete,assemble,occlusion,kinematics,check,settle,points,grains,closed,finish,triangulate,toothline,sample,probe,frameOf,M,MATERIALS,KINDS,LIMIT,snap,travel,
  solids:{lathe:latheSolid,gear:gearSolid,box:boxSolid,ball:ballSolid,coil:coilSolid,link:linkSolid,tube,slab,solid}};
});
// In a worker, meshes are built off the page's own thread. Each mesh is sent
// once; later answers only name it.
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)(()=>{
  const K=self.MechanismKit,cache=new Map(),sent=new Set();
  self.onmessage=({data})=>{
    if(data.forget){cache.clear();sent.clear();return}
    const t=performance.now(),model=K.assemble(K.read(data.text),{cache}),fresh=new Map(),buffers=[];
    for(const p of model.parts){const m=p.mesh;if(!sent.has(m.key)){sent.add(m.key);fresh.set(m.key,m)}}
    // Contact darkness belongs to the assembly, so it is sent every time.
    let ao=new Map();try{const sizes=model.parts.flatMap(p=>[p.mesh.lo,p.mesh.hi].map(c=>K.M.point(p.rest,c)));const lo=[0,1,2].map(k=>Math.min(...sizes.map(c=>c[k]))),hi=[0,1,2].map(k=>Math.max(...sizes.map(c=>c[k])));model.size=Math.max(...hi.map((v,k)=>v-lo[k]));ao=K.occlusion(model)}catch{}
    const parts=model.parts.map(p=>({...p,mesh:{key:p.mesh.key},ao:ao.get(p.base)}));
    self.postMessage({id:data.id,model:{...model,parts,byId:null},meshes:[...fresh.values()],ms:performance.now()-t});
  };
})();
