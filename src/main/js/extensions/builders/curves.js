// Paths drawn at rest. A model gives a few points of an orbit and links them; here they become one smooth thread, so
// that no path on the stage has corners. Two points alone are a straight line.
const STEPS=192,sub=(a,b)=>a.map((v,i)=>v-b[i]),long=v=>Math.hypot(...v);
const turn=(a,b,c)=>{const p=sub(b,a),q=sub(c,b);return Math.acos(Math.max(-1,Math.min(1,p.reduce((s,v,i)=>s+v*q[i],0)/(long(p)*long(q)||1))))};
// A ring whose points stand at even steps of an ellipse, as almost all do, is that ellipse: three points are enough for it.
function ellipse(p){
  const n=p.length,sum=f=>[0,1,2].map(i=>p.reduce((s,q,k)=>s+q[i]*f(k/n*Math.PI*2),0)/n),c=sum(()=>1),a=sum(Math.cos).map(v=>v*2),b=sum(Math.sin).map(v=>v*2);
  const at=w=>c.map((v,i)=>v+a[i]*Math.cos(w)+b[i]*Math.sin(w)),size=Math.max(long(a),long(b));
  return p.every((q,k)=>long(sub(q,at(k/n*Math.PI*2)))<size*.03)?at:null;
}
// A smooth line through all the points, STEPS+1 of them evenly along it. Its bends follow how far apart the points are,
// so that uneven ones make no loops.
function through(points,closed=false){
  const p=points.filter((q,i)=>!i||long(sub(q,points[i-1]))>1e-6);if(closed&&p.length>3&&long(sub(p[0],p.at(-1)))<1e-6)p.pop();
  if(p.length<3)return Array.from({length:STEPS+1},(_,i)=>p[0].map((v,k)=>v+((p[1]||p[0])[k]-v)*i/STEPS));
  const whole=closed&&ellipse(p);if(whole)return Array.from({length:STEPS+1},(_,i)=>whole(i/STEPS*Math.PI*2));
  const n=p.length,at=i=>closed?p[(i%n+n)%n]:i<0?p[0].map((v,k)=>2*v-p[1][k]):i>=n?p[n-1].map((v,k)=>2*v-p[n-2][k]):p[i],fine=[];
  for(let i=0;i<(closed?n:n-1);i++){
    const q=[at(i-1),at(i),at(i+1),at(i+2)],t=[0];for(let k=1;k<4;k++)t.push(t[k-1]+Math.max(1e-6,Math.sqrt(long(sub(q[k],q[k-1])))));
    const mixed=(a,b,ta,tb,u)=>a.map((v,k)=>(v*(tb-u)+b[k]*(u-ta))/(tb-ta));
    for(let j=0;j<32;j++){
      const u=t[1]+(t[2]-t[1])*j/32,a=[0,1,2].map(k=>mixed(q[k],q[k+1],t[k],t[k+1],u)),b=[0,1].map(k=>mixed(a[k],a[k+1],t[k],t[k+2],u));
      fine.push(mixed(b[0],b[1],t[1],t[2],u));
    }
  }
  fine.push(closed?fine[0]:p[n-1]);
  const far=[0];for(let i=1;i<fine.length;i++)far.push(far[i-1]+long(sub(fine[i],fine[i-1])));
  let k=1;return Array.from({length:STEPS+1},(_,i)=>{const d=far.at(-1)*i/STEPS;while(k<far.length-1&&far[k]<d)k++;const u=(d-far[k-1])/(far[k]-far[k-1]||1);return fine[k].map((v,j)=>fine[k-1][j]+(v-fine[k-1][j])*Math.min(1,u))});
}
// The runs of points that links join: pairs of ids in, [{ids,closed}] out. A run ends where more than two links meet,
// and where an open one turns sharply (the two sides of an angle are two lines).
function runs(pairs,at){
  const near=new Map(),used=new Set(),out=[],key=(a,b)=>a<b?a+'\n'+b:b+'\n'+a;
  for(const [a,b] of pairs)for(const [p,q] of [[a,b],[b,a]])near.set(p,(near.get(p)||new Set()).add(q));
  const walk=(from,to)=>{const ids=[from];for(;;){used.add(key(from,to));ids.push(to);if(near.get(to).size!==2||to===ids[0])return ids;const next=[...near.get(to)].find(q=>!used.has(key(to,q)));if(next===undefined)return ids;[from,to]=[to,next]}};
  for(const ends of [true,false])for(const [a,all] of near)if(!ends||all.size!==2)for(const b of all)if(!used.has(key(a,b))){
    const ids=walk(a,b);if(ids[0]===ids.at(-1)&&ids.length>3){out.push({ids:ids.slice(0,-1),closed:true});continue}
    // A ring whose last link was forgotten is a ring all the same.
    const p=ids.map(at),steps=p.slice(1).map((q,i)=>long(sub(q,p[i])));
    if(ids.length>5&&long(sub(p[0],p.at(-1)))<1.3*Math.max(...steps)){out.push({ids,closed:true});continue}
    let first=0;for(let i=1;i<ids.length;i++)if(i===ids.length-1||turn(p[i-1],p[i],p[i+1])>1.3){out.push({ids:ids.slice(first,i+1),closed:false});first=i}
  }
  return out;
}
export {through,runs};
