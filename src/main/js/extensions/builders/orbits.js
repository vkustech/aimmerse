// Bodies on orbits. A model writes what is true: the radius of every body, its distance from its host and its period.
// True scales cannot be drawn (Neptune is thirty times farther than the Earth, the Sun a hundred Earths wide), so this
// file compresses them. One rule for each of the three, each keeping the order:
//   sizes      (r / largest)^p, p chosen so that the smallest named body is a sixth of the largest;
//   periods    the same with a power, so that the slowest goes round eight times slower than the fastest;
//   distances  the root of the true distance, moved outwards wherever two orbits would leave their bodies no room.
// Every orbit lies in one plane, seen from above on its north side: the near half stands lower, and all goes round
// against the clock, as planets do, unless a tilt is told (below). An orbit is then an ellipse on the screen, as wide against its height as the
// stage is; the room between two orbits is counted where they come nearest to each other there.
const TILT=Math.PI-Math.asin(2/3),SIN=2/3,GAP=.16,ROOM=1.32,HALF=[1.2,.8],TURN=Math.PI*2;
// Where an orbit is tilted, the angle is the thought, and from above it would hardly show. The eye then comes down, nearly
// into the reference plane, and stands where the most tilted orbit crosses it: the angle on the screen is the true one.
const RAD=Math.PI/180,low=tip=>(8+.45*Math.min(tip,Math.PI-tip)/RAD)*RAD;
// There, and round an ellipse that differs little from a circle, the shape of the orbit is the thought: no body may cover it.
const SMALL=.6;
// How far the eye is, as on the page (FOCUS in stage.js). The far half looks smaller and its orbits closer: ROOM, by which
// every body counts larger than it is drawn, makes up for that.
const FAR=2.7;
const CENTRE='centre'; // the point two stars circle, where no body stands
const mean=v=>v.reduce((s,x)=>s+x,0)/v.length;
// Words of an atom: its shells are a scheme and obey no law of planets.
const atomic=/\b(atom\w*|electrons?|nucle\w*|protons?|neutrons?|shells?|ions?|isotopes?|bohr)\b/i;
// From the host to a body on its orbit, as the page counts it too (onWay in stage.js). w is the angle gone round from
// where the orbit crosses the reference plane; on an ellipse (e) it is the eccentric anomaly, counted from the point
// nearest to the host, which lies `turn` past that crossing. `tip` is the inclination to the reference plane, `node`
// the direction in that plane where the orbit rises through it, and `tilt` how the reference plane itself leans on the
// stage: all in radians.
function onWay(o,w){
  let x=Math.cos(w)*o.r,z=Math.sin(w)*o.r,y=0;
  if(o.e){const c=Math.cos(o.turn||0),s=Math.sin(o.turn||0),p=x-o.e*o.r,q=z*Math.sqrt(1-o.e*o.e);x=p*c-q*s;z=p*s+q*c}
  if(o.tip){y=z*Math.sin(o.tip);z*=Math.cos(o.tip)}
  if(o.node){const c=Math.cos(o.node),s=Math.sin(o.node);[x,z]=[x*c-z*s,x*s+z*c]}
  return [x,z*Math.sin(o.tilt)-y*Math.cos(o.tilt),z*Math.cos(o.tilt)+y*Math.sin(o.tilt)];
}
// Where it is after so many seconds. On an ellipse by Kepler's equation: fast near the host, slow far from it.
function goneRound(o,t){
  const w=o.phase+t/o.period*TURN;if(!o.e)return w;
  let E=w+o.e*Math.sin(w);for(let i=0;i<8;i++)E-=(E-o.e*Math.sin(E)-w)/(1-o.e*Math.cos(E));return E;
}
// bodies: [{id,label,r,color,orbit:{around,r,period,phase,e}} or {..., at}], checked one by one before. Gives the same
// bodies as they are drawn, with the frame they fill, or throws with the reason that the model is told.
function arrange(bodies,loop,asked=''){
  const find=id=>bodies.find(b=>b.id===id),kids=id=>bodies.filter(b=>b.orbit?.around===id),name=b=>b.label||b.id,scheme=atomic.test(asked);
  for(const b of bodies)for(let at=b,n=0;at?.orbit;at=find(at.orbit.around))if(n++>3)throw Error(name(b)+' goes round something that goes round it, or more than three hosts deep');
  const roots=bodies.filter(b=>!b.orbit),empty=!find(CENTRE)&&kids(CENTRE).length>0,still=empty?roots:roots.filter(b=>!kids(b.id).length);
  if(still.length)throw Error(name(still[0])+' has no orbit while others do: give it one with its host, true distance and period'+(scheme?'; a nucleus is one body':', or leave it out. Points, marks and paths at rest cannot stand among orbits; a line between two bodies is a link'));
  if(roots.length>1)throw Error(roots.map(name).join(' and ')+' both stand still: one of them goes round the other, or both go round "'+CENTRE+'"');
  if(!empty&&roots[0].at.length>1)throw Error(name(roots[0])+' is the host of all and stands still at [0,0,0]');
  if(empty&&kids(CENTRE).length<2)throw Error('Only one body goes round the empty centre');
  // The bodies that share a host, as its rings from the inside out: those at one distance (within a twenty-fifth) share a
  // ring, and so do the nameless ones of a belt that all take one time; two that circle the empty centre in one time move together.
  const same=(p,q)=>Math.abs(p/q-1)<.02;
  const ringsOf=id=>{
    const out=[];
    for(const b of kids(id).sort((a,c)=>a.orbit.r-c.orbit.r)){
      const ring=out.at(-1),o=b.orbit,with0=ring?.[0].orbit;
      if(ring&&o.e&&with0.e&&same(o.r,with0.r)&&same(o.e,with0.e))ring.push(b);
      else if(ring&&!o.e&&!with0.e&&(id===CENTRE&&empty?same(o.period,with0.period):o.r<with0.r*1.04||!b.label&&same(o.period,with0.period)))ring.push(b);else out.push([b]);
    }
    return out;
  };
  const hosts=[...(empty?[CENTRE]:[]),...bodies.filter(b=>kids(b.id).length).map(b=>b.id)],rings=new Map(hosts.map(h=>[h,ringsOf(h)]));
  // What is farther out takes longer. Round one host the square of the period goes with the cube of the distance: numbers
  // far from that are not those of nature, whatever their order is.
  for(const h of hosts){
    const list=rings.get(h);
    for(let i=1;i<list.length;i++){
      const [a]=list[i-1],[b]=list[i];
      if(b.orbit.period<=a.orbit.period)throw Error(name(b)+' is farther out than '+name(a)+' and must take longer to go round: give both their true distance and period');
      if(scheme||h===CENTRE)continue;
      const due=a.orbit.period*(b.orbit.r/a.orbit.r)**1.5,off=b.orbit.period/due;
      if(off>1.5||off<1/1.5)throw Error('At its distance '+name(b)+' would go round in about '+due.toPrecision(3)+', not '+b.orbit.period+', if '+name(a)+' takes '+a.orbit.period+': give the true distances and periods');
    }
  }
  // A crowd (five or more on one ring, at most one of them named) is dust beside the bodies that are named.
  const dust=new Set(hosts.flatMap(h=>rings.get(h)).filter(g=>g.length>4&&g.filter(b=>b.label).length<2).flat());
  // The shells of an atom are no planes. Dust shares the plane of the first of it.
  if(scheme)for(const b of bodies)if(b.orbit){delete b.orbit.tip;delete b.orbit.node}
  for(const g of hosts.flatMap(h=>rings.get(h)))if(dust.has(g[0]))for(const b of g){b.orbit.tip=g[0].orbit.tip;b.orbit.node=g[0].orbit.node}
  const tipped=bodies.filter(b=>b.orbit?.tip).sort((a,b)=>b.orbit.tip-a.orbit.tip)[0],most=tipped?.orbit.tip;
  // Names. Of many alike only one carries it: electrons, or the small bodies of a ring or a belt.
  const small=(b,all)=>all.filter(c=>c.label&&c!==b).every(c=>c.r>=b.r),had=new Set();
  for(const b of bodies){
    if(b.label){if(had.has(b.label))b.label='';had.add(b.label);continue}
    const all=b.orbit?kids(b.orbit.around):[],like=bodies.some(c=>c.label&&c.r===b.r&&c.orbit?.around===b.orbit?.around);
    if(!like&&!dust.has(b)&&!(all.filter(c=>!c.label).length>3&&small(b,all)))throw Error('Body '+b.id+' has no name. Every body carries its name; only of many alike the others are ""');
  }
  const large=Math.max(...bodies.map(b=>b.r)),solid=bodies.filter(b=>!dust.has(b)).map(b=>b.r),least=Math.min(...solid),power=Math.min(1,Math.log(6)/Math.log(Math.max(1.0001,large/least)));
  const size=b=>b.r>=least?(b.r/large)**power:.45*(least/large)**power;
  const drawn=new Map(bodies.map(b=>[b.id,size(b)]));
  // Periods: one alone goes round once in the story and closes it; else the fastest takes half of it.
  const times=bodies.filter(b=>b.orbit).map(b=>b.orbit.period),quick=Math.min(...times),slow=Math.max(...times),ease=Math.min(1,Math.log(8)/Math.log(Math.max(1.0001,slow/quick))),first=slow/quick<1.02?loop:loop/2;
  const took=p=>first*(p/quick)**ease;
  // A comet's path is so long that its Sun would be a dot: it is drawn no longer than this.
  const bent=b=>Math.min(.75,b.orbit.e||0);
  // From the inside out. `reach` of a body is itself with all that circles it. Heights are counted on the screen: an
  // orbit of height b is b/SIN wide, and two of them are nearest above and below the host.
  const reach=new Map(),height=new Map(),phase=new Map();
  // Two orbits of one size in different planes cross: their bodies start so that they never meet there.
  function parted(g,b,room){
    const at=(p,w)=>onWay({...p.orbit,r:b,tilt:0},w-(p.orbit.node||0)),done=[];
    for(const p of g){
      const from=phase.get(p.id)??p.orbit.phase,free=w=>done.every(([q,v])=>{for(let i=0;i<60;i++)if(Math.hypot(...at(p,w+i*TURN/60).map((x,k)=>x-at(q,v+i*TURN/60)[k]))<room)return false;return true});
      let w=from;for(let i=0;i<48&&!free(w);i++)w=from+(i+1)*TURN/48;
      phase.set(p.id,w);done.push([p,w]);
    }
  }
  function lay(h,top){
    for(const b of kids(h))lay(b.id,false);
    const own=(drawn.get(h)||0)*ROOM,list=rings.get(h)||[];if(!list.length)return reach.set(h,own);
    const wide=g=>Math.max(...g.map(b=>reach.get(b.id)));
    // Two at the empty centre keep the ratio of their distances and stand opposite each other.
    let edge=own,far=0,inner=own;const near=new Map();
    for(const g of list){
      const w=wide(g),e=bent(g[0]);
      if(h===CENTRE&&g.length>1){
        const w0=g[0].orbit.phase;g.forEach((b,i)=>phase.set(b.id,w0+i*TURN/g.length));
        let k=0;for(const a of g)for(const b of g)if(a!==b){const d=Math.hypot(a.orbit.r*Math.cos(phase.get(a.id))-b.orbit.r*Math.cos(phase.get(b.id)),a.orbit.r*Math.sin(phase.get(a.id))-b.orbit.r*Math.sin(phase.get(b.id)));k=Math.max(k,(reach.get(a.id)+reach.get(b.id)+.8)/d)}
        for(const b of g)height.set(b.id,b.orbit.r*k);
        inner=edge=Math.max(...g.map(b=>height.get(b.id)+reach.get(b.id)));continue;
      }
      if(e)continue;
      // Bodies of one ring stand apart: as they were given, if that leaves them room, else evenly in the same order.
      let b=edge+w+GAP;
      if(g.length>1){
        const turn=x=>(x%TURN+TURN)%TURN,order=[...g].sort((p,q)=>turn(p.orbit.phase)-turn(q.orbit.phase)),room=2*w+GAP/2;
        b=Math.max(b,room/2/Math.sin(Math.PI/g.length));
        const free=order.every((p,i)=>2*b*Math.sin(Math.min(Math.PI,turn((order[(i+1)%g.length].orbit.phase-p.orbit.phase)))/2)>=room);
        if(!free)order.forEach((p,i)=>phase.set(p.id,order[0].orbit.phase+i*TURN/g.length));
      }
      if(g.length>1&&!dust.has(g[0])&&g.some(p=>p.orbit.tip))parted(g,b,2*w);
      near.set(g,b);edge=b+w;far=Math.max(far,mean(g.map(p=>p.orbit.r)));
    }
    // The room that is left goes where the true distances are wide.
    const outer=Math.max(edge*1.1,top?3*own:0);edge=inner;
    for(const [g,b] of near){
      const w=wide(g),y=Math.max(b,edge+w+GAP,(outer-w)*Math.sqrt(mean(g.map(p=>p.orbit.r))/far));
      for(const p of g)height.set(p.id,y);edge=y+w;
    }
    // A comet passes its host with room, and its path is wider than the orbits it is wider than in truth. It crosses
    // them, as comets do.
    // An ellipse that is nearly a circle goes round all of them, with its nearest point too.
    for(const g of list){
      const [b]=g,e=bent(b),w=wide(g);if(!e)continue;
      const y=Math.max((own+w+GAP*1.5)/(1-e)*SIN,...[...height].filter(([id])=>find(id).orbit.around===h&&find(id).orbit.r<b.orbit.r).map(([id,y])=>e<.3?(y+reach.get(id)+w+GAP)/(1-e):y+w+GAP));
      g.forEach(p=>{height.set(p.id,y);if(g.length>1)phase.set(p.id,p.orbit.phase)});
      // Those that share it are set apart evenly in time if they would meet as they were given.
      if(g.length>1){
        const at=(p,t)=>onWay({r:y/SIN,e,tilt:0},goneRound({phase:phase.get(p.id),period:1,e},t)),meet=g.some((p,i)=>g.slice(0,i).some(q=>{for(let t=0;t<1;t+=.02)if(Math.hypot(...at(p,t).map((v,k)=>v-at(q,t)[k]))<2*w+GAP/2)return true;return false}));
        if(meet)[...g].sort((p,q)=>p.orbit.phase-q.orbit.phase).forEach((p,i)=>phase.set(p.id,g[0].orbit.phase+i*TURN/g.length));
      }
    }
    reach.set(h,Math.max(edge,...kids(h).map(b=>height.get(b.id)+reach.get(b.id))));
  }
  const root=empty?CENTRE:roots[0].id;lay(root,true);
  // The frame holds the whole of every orbit, also of one that goes only a part of its way during the story.
  const lean=tipped?Math.PI-low(most):TILT,rise=Math.sin(lean),across=-Math.cos(lean);
  let left=0,right=0,up=0;const o0=drawn.get(root)||0;left=right=up=o0;
  for(const b of kids(root)){
    const y=height.get(b.id),w=reach.get(b.id),e=bent(b);left=Math.max(left,y/SIN*(1+e)+w/SIN);right=Math.max(right,y/SIN*(1-e)+w/SIN);
    up=Math.max(up,tipped?y/SIN*(1+e)*Math.hypot(rise,Math.sin(b.orbit.tip||0)*across)+w/SIN:y*Math.sqrt(1-e*e)+w);
  }
  const scale=Math.min(HALF[0]*2/(left+right),HALF[1]/up);
  // The whole is turned about the axis of its plane until the crossing of the most tilted orbit points at the eye, and a
  // little past it, by more the steeper the orbit is: a steep one would else be seen from its edge.
  const past=tipped?Math.min(most,Math.PI-most)/Math.PI*70*RAD*(most>Math.PI/2?-1:1):0,round=tipped?-Math.PI/2+past-tipped.orbit.node:0;
  const out=bodies.map(b=>{
    const {orbit:o,at,...rest}=b,r=drawn.get(b.id)*(tipped||kids(root).some(k=>k.orbit.e<.5)?SMALL:1);
    if(!o)return {...rest,r,at:[[0,0,0,0]]};
    const way={around:o.around,r:height.get(b.id)/SIN,period:took(o.period),tilt:lean,phase:phase.get(b.id)??o.phase};
    if(o.tip){way.tip=o.tip;way.node=o.node+round}
    // A long path begins where it was given, or at its far end; its nearest point lies to the right.
    if(o.e&&o.around===root){way.e=bent(b);way.phase=phase.get(b.id)??(o.phase||Math.PI);if(o.tip)way.turn=Math.PI/2}
    else way.phase+=round-(way.node||0);
    return {...rest,r,orbit:way};
  });
  // The near half looks larger than the far one: the whole moves up by as much, and stands in the middle again.
  const wide=(left+right)/2,deep=tipped?wide*wide*rise*across:up*up*across/SIN;
  return {bodies:out,scale,centre:[(right-left)/2,-deep*scale/FAR,0],...(tipped?{tilt:{of:tipped.id,text:degrees(most/RAD)}}:{})};
}
// An angle as it is told: 17°, 5°, but 1.3°.
const degrees=v=>(v>=10||Math.abs(v-Math.round(v))<.16?Math.round(v):+v.toFixed(1))+'\u00b0';
export {arrange,atomic,CENTRE,onWay,goneRound};
