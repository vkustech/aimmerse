// Bodies on orbits. A model writes what is true: the radius of every body, its distance from its host and its period.
// True scales cannot be drawn (Neptune is thirty times farther than the Earth, the Sun a hundred Earths wide), so this
// file compresses them. One rule for each of the three, each keeping the order:
//   sizes      (r / largest)^p, p chosen so that the smallest named body is a sixth of the largest;
//   periods    the same with a power, so that the slowest goes round eight times slower than the fastest;
//   distances  the root of the true distance, moved outwards wherever two orbits would leave their bodies no room.
// Every orbit lies in one plane, seen from above on its north side: the near half stands lower, and all goes round
// against the clock, as planets do. An orbit is then an ellipse on the screen, as wide against its height as the
// stage is; the room between two orbits is counted where they come nearest to each other there.
const TILT=Math.PI-Math.asin(2/3),SIN=2/3,GAP=.16,ROOM=1.25,HALF=[1.2,.8],TURN=Math.PI*2;
// How far the eye is, as on the page (FOCUS in stage.js). The far half looks smaller and its orbits closer: ROOM, by which
// every body counts larger than it is drawn, makes up for that.
const FAR=2.7;
const CENTRE='centre'; // the point two stars circle, where no body stands
const mean=v=>v.reduce((s,x)=>s+x,0)/v.length;
// Words of an atom: its shells are a scheme and obey no law of planets.
const atomic=/\b(atom\w*|electrons?|nucle\w*|protons?|neutrons?|shells?|ions?|isotopes?|bohr)\b/i;
// Where a body stands on a long path round its host: Kepler's equation, solved by a few steps of Newton's.
function longPath(a,e,w){
  let E=w;for(let i=0;i<30;i++)E-=(E-e*Math.sin(E)-w)/(1-e*Math.cos(E));
  return [a*(Math.cos(E)-e),a*Math.sqrt(1-e*e)*Math.sin(E)];
}
// bodies: [{id,label,r,color,orbit:{around,r,period,phase,e}} or {..., at}], checked one by one before. Gives the same
// bodies as they are drawn, with the frame they fill, or throws with the reason that the model is told.
function arrange(bodies,loop,asked=''){
  const find=id=>bodies.find(b=>b.id===id),kids=id=>bodies.filter(b=>b.orbit?.around===id),name=b=>b.label||b.id,scheme=atomic.test(asked);
  for(const b of bodies)for(let at=b,n=0;at?.orbit;at=find(at.orbit.around))if(n++>3)throw Error(name(b)+' goes round something that goes round it, or more than three hosts deep');
  const roots=bodies.filter(b=>!b.orbit),empty=!find(CENTRE)&&kids(CENTRE).length>0,still=empty?roots:roots.filter(b=>!kids(b.id).length);
  if(still.length)throw Error(name(still[0])+' has no orbit while others do: give it one with its host, true distance and period'+(scheme?'; a nucleus is one body':''));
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
      if(ring&&!o.e&&!with0.e&&(id===CENTRE&&empty?same(o.period,with0.period):o.r<with0.r*1.04||!b.label&&same(o.period,with0.period)))ring.push(b);else out.push([b]);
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
    for(const g of list){const [b]=g,e=bent(b),w=wide(g);if(e)height.set(b.id,Math.max((own+w+GAP*1.5)/(1-e)*SIN,...[...height].filter(([id])=>find(id).orbit.around===h&&find(id).orbit.r<b.orbit.r).map(([,y])=>y+w+GAP)))}
    reach.set(h,Math.max(edge,...kids(h).map(b=>height.get(b.id)+reach.get(b.id))));
  }
  const root=empty?CENTRE:roots[0].id;lay(root,true);
  // The frame holds the whole of every orbit, also of one that goes only a part of its way during the story.
  let left=0,right=0,up=0;const o0=drawn.get(root)||0;left=right=up=o0;
  for(const b of kids(root)){const y=height.get(b.id),w=reach.get(b.id),e=bent(b);left=Math.max(left,y/SIN*(1+e)+w/SIN);right=Math.max(right,y/SIN*(1-e)+w/SIN);up=Math.max(up,y*Math.sqrt(1-e*e)+w)}
  const scale=Math.min(HALF[0]*2/(left+right),HALF[1]/up);
  const out=bodies.map(b=>{
    const {orbit:o,at,...rest}=b,r=drawn.get(b.id);
    if(!o)return {...rest,r,at:[[0,0,0,0]]};
    const period=took(o.period),way={around:o.around,r:height.get(b.id)/SIN,period,tilt:TILT,phase:phase.get(b.id)??o.phase};
    if(!o.e||o.around!==root)return {...rest,r,orbit:way};
    // A long path is told as moments close to each other: the page glides between them. It begins where it was given,
    // or at its far end.
    const n=Math.round(loop*16),keys=Array.from({length:n+1},(_,i)=>{const t=loop*i/n,[x,z]=longPath(way.r,bent(b),(o.phase||Math.PI)+t/period*TURN);return [t,x,z*Math.sin(TILT),z*Math.cos(TILT)].map(v=>+v.toFixed(4))});
    return {...rest,r,at:keys,path:{around:o.around}};
  });
  // The near half looks larger than the far one: the whole moves up by as much, and stands in the middle again.
  return {bodies:out,scale,centre:[(right-left)/2,up*up*scale*Math.cos(TILT)/SIN/FAR,0]};
}
export {arrange,atomic,CENTRE};
