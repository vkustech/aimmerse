'use strict';
// The river grows out of what is shown. Curves begin inside a picture, go the way
// its own strokes go, cross its edge and turn little by little into the pattern
// of the river. Out of a figure they leave where its marks end. One definition
// for the page and for the worker that measures pictures.
const Lines=(()=>{
  const N=112;
  const rnd=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v)};
  const soft=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return (rnd(i,j)*(1-a)+rnd(i+1,j)*a)*(1-b)+(rnd(i,j+1)*(1-a)+rnd(i+1,j+1)*a)*b};
  const unit=(x,y)=>{const l=Math.hypot(x,y)||1;return [x/l,y/l]};
  // Which way the river goes at a place. The middle of the picture is 0,0 and
  // its height is 1; y points down.
  function pattern(kind,x,y,lean=1){
    const [ox,oy]=unit(x,y);
    if(kind==='vortex')return unit(-oy*lean+ox*.42,ox*lean+oy*.42);
    if(kind==='rings')return unit(-oy*lean+ox*.12,ox*lean+oy*.12);
    if(kind==='waves')return unit(Math.sign(x||1),.95*Math.cos(x*5.2+Math.sin(y*2.1)*1.2)*Math.sign(x||1));
    if(kind==='lattice'){const a=Math.atan2(oy,ox)+(soft(x*2.6+9,y*2.6)-.5)*2.4,q=Math.round(a/(Math.PI/4))*(Math.PI/4);return [Math.cos(q),Math.sin(q)]}
    if(kind==='storm'){const a=Math.atan2(oy,ox)+(soft(x*2.2,y*2.2+4)-.5)*5.5;return [Math.cos(a),Math.sin(a)]}
    const a=Math.atan2(oy,ox)+(soft(x*1.1+3,y*1.1)-.5)*1.7;return unit(Math.cos(a)-.34*oy*lean,Math.sin(a)+.34*ox*lean);
  }
  // starts: {x,y,dx,dy,c}. field says how the picture itself runs, and how surely.
  function trace(starts,{hx,hy,field,kind,lean=1,step=.017,along=false}){
    const n=starts.length,out=new Float32Array((N+1)*n*4);
    const square=kind==='grid',hard=square||kind==='lattice',quarter=square?Math.PI/2:Math.PI/4;
    starts.forEach((s,i)=>{
      let x=s.x,y=s.y,[dx,dy]=unit(s.dx,s.dy);
      if(hard){
        // Straight ways with corners. Five neighbours keep together, like tracks.
        const band=Math.floor(i/5),row=i*(N+1)*4;let a=Math.round(Math.atan2(dy,dx)/quarter)*quarter,left=.10+.22*rnd(band,1)+(i%5)*.012,turn=0,went=0;
        for(let k=0;k<N;k++){
          const far=along?went:Math.hypot(Math.max(0,Math.abs(x)-hx),Math.max(0,Math.abs(y)-hy));out.set([x,y,far,1],row+k*4);
          const l=step*(1+far*.9);left-=l;went+=l;
          if(left<=0&&far>.05){const out0=Math.atan2(y,x);let best=a,least=9;for(const t of [-1,1]){const b=a+t*quarter*(square?1:rnd(band,turn+5)<.35?2:1),off=Math.abs(Math.atan2(Math.sin(b-out0),Math.cos(b-out0)))+rnd(band*3+t,turn)*1.5;if(off<least&&Math.abs(Math.atan2(Math.sin(b-out0),Math.cos(b-out0)))<1.9){least=off;best=b}}a=best;turn++;left=.12+.34*rnd(band,turn+20)}
          x+=Math.cos(a)*l;y+=Math.sin(a)*l;
        }
        out.set([...s.c,i/n],row+N*4);return;
      }const row=i*(N+1)*4,reach=.92+.16*soft(i*.13,3);let gone=0;
      for(let k=0;k<N;k++){
        const far=along?gone:Math.hypot(Math.max(0,Math.abs(x)-hx),Math.max(0,Math.abs(y)-hy));
        out.set([x,y,far,1],row+k*4);
        const own=field?.(x,y),away=Math.min(1,far/.55),w=away*away*(3-2*away);let tx=0,ty=0;
        if(own){const g=own[0]*dx+own[1]*dy<0?-1:1,p=own[2]*(1-w);tx+=own[0]*g*p;ty+=own[1]*g*p}
        const [px,py]=pattern(kind,x,y,lean);tx+=px*w*.9;ty+=py*w*.9;
        // Its own way is kept until something stronger turns it; the turn is never sharp.
        const bend=kind==='lattice'&&w>.35?.5:.17;[dx,dy]=unit(dx+tx*bend,dy+ty*bend);
        const l=step*reach*(1+far*.9);x+=dx*l;y+=dy*l;gone+=l;
      }
      out.set([...s.c,i/n],row+N*4);
    });
    return {data:out,n,points:N,straight:hard};
  }
  const lively=c=>{const l=.2126*c[0]+.7152*c[1]+.0722*c[2];return l<.05?[.62,.62,.62]:c.map(v=>Math.min(1.1,v*Math.min(6,Math.max(1,.30/l))))};
  // The strokes of a picture: at each place the direction along which it changes least.
  function strokes(pixels,w,h){
    const n=w*h,g=new Float32Array(n),lin=v=>(v/255)**2.2;for(let i=0;i<n;i++)g[i]=.3*pixels[i*4]+.55*pixels[i*4+1]+.15*pixels[i*4+2];
    const blur=(f,times)=>{const t=new Float32Array(n);for(let q=0;q<times;q++){for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)s+=f[Math.min(h-1,Math.max(0,y+a))*w+Math.min(w-1,Math.max(0,x+b))];t[y*w+x]=s/9}f.set(t)}return f};
    blur(g,1);const xx=new Float32Array(n),yy=new Float32Array(n),xy=new Float32Array(n);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const at=(a,b)=>g[Math.min(h-1,Math.max(0,b))*w+Math.min(w-1,Math.max(0,a))],dx=at(x+1,y)-at(x-1,y),dy=at(x,y+1)-at(x,y-1),i=y*w+x;xx[i]=dx*dx;yy[i]=dy*dy;xy[i]=dx*dy}
    for(const f of [xx,yy,xy])blur(f,3);
    let sum=0;for(let i=0;i<n;i++)sum+=xx[i]+yy[i];const mean=sum/n||1;
    const read=(u,v)=>{const x=Math.min(w-1,Math.max(0,Math.round(u*w-.5))),y=Math.min(h-1,Math.max(0,Math.round(v*h-.5))),i=y*w+x,s=xx[i]+yy[i],d=Math.hypot(xx[i]-yy[i],2*xy[i]),a=.5*Math.atan2(2*xy[i],xx[i]-yy[i])+Math.PI/2;
      return [Math.cos(a),Math.sin(a),(s?d/s:0)*Math.min(1,.25+s/mean)]};
    const colour=(u,v)=>{const i=(Math.min(h-1,Math.max(0,Math.round(v*h-.5)))*w+Math.min(w-1,Math.max(0,Math.round(u*w-.5))))*4;return [lin(pixels[i]),lin(pixels[i+1]),lin(pixels[i+2])]};
    return {read,colour};
  }
  // Evenly along the border, so that neighbours run side by side as sheets of
  // silk: each asks the strokes near it which way they leave, and follows the
  // others a little. Strong strokes give bright curves, vague ones faint.
  function fromPixels(pixels,w,h,kind='silk',inset=0,most=300){
    // A photograph dissolves towards its border, so its curves begin before it.
    const ratio=w/h,hx=ratio/2-inset,hy=.5-inset,{read,colour}=strokes(pixels,w,h),uv=(x,y)=>[x/ratio+.5,y+.5],wide=hx*2,tall=hy*2,round=2*(wide+tall),ring=[];
    const field=(x,y)=>{const [u,v]=uv(x,y);return read(Math.min(.97,Math.max(.03,u)),Math.min(.97,Math.max(.03,v)))};
    for(let i=0;i<most;i++){
      let a=(i+.5)/most*round,x,y,nx=0,ny=0;
      if(a<wide){x=a-hx;y=-hy;ny=-1}else if((a-=wide)<tall){x=hx;y=a-hy;nx=1}else if((a-=tall)<wide){x=hx-a;y=hy;ny=1}else{a-=wide;x=-hx;y=hy-a;nx=-1}
      let sx=0,sy=0,sure=0;const col=[0,0,0];
      for(let d=1;d<=5;d++){const qx=x-nx*d*.024,qy=y-ny*d*.024,f=field(qx,qy),o=f[0]*nx+f[1]*ny,g=o<0?-1:1;sx+=f[0]*g*f[2];sy+=f[1]*g*f[2];sure+=f[2]/5;const c=colour(...uv(qx,qy));for(let k=0;k<3;k++)col[k]+=c[k]/5}
      ring.push({x,y,nx,ny,sx,sy,sure,col});
    }
    const starts=ring.map((r,i)=>{
      let sx=0,sy=0;for(let k=-7;k<=7;k++){const q=ring[(i+k+most)%most],v=Math.exp(-k*k/18);sx+=q.sx*v;sy+=q.sy*v}
      // Every curve really leaves: part of its way is always straight out.
      const [a,b]=unit(sx,sy),[dx,dy]=unit(a+r.nx*.42,b+r.ny*.42),v=.35+.75*Math.min(1,r.sure*1.4);
      return {x:r.x-dx*.035,y:r.y-dy*.035,dx,dy,c:lively(r.col).map(q=>q*v)};
    });
    // All of them turn the way most of them already lean.
    const lean=starts.reduce((q,o)=>q+o.x*o.dy-o.y*o.dx,0)<0?-1:1;
    return {...trace(starts,{hx,hy,field,kind,lean}),ratio};
  }
  // Round a thing that has stepped forward: the curves leave its outline at a
  // slant, all to the same side, so that they sweep past it before they go.
  function fromRim(rim,part,ratio,kind='silk'){
    const [px,py,pw,ph]=part,lin=v=>(v/255)**2.2,n=rim.length,hard=kind==='grid'||kind==='lattice',at=rim.map(r=>({x:(r[0]-px-pw/2)*ratio/ph,y:(r[1]-py-ph/2)/ph,nx:r[2],ny:r[3],c:r.slice(4).map(lin)}));
    const starts=at.map((p,i)=>{
      let nx=0,ny=0,c=[0,0,0],sum=0;for(let k=-5;k<=5;k++){const q=at[(i+k+n)%n],v=Math.exp(-k*k/9);nx+=q.nx*v;ny+=q.ny*v;for(let j=0;j<3;j++)c[j]+=q.c[j]*v;sum+=v}
      const [a,b]=unit(nx,ny),s=hard?0:.95;return {x:p.x,y:p.y,dx:a-b*s,dy:b+a*s,c:lively(c.map(v=>v/sum))};
    });
    return {...trace(starts,{hx:0,hy:0,kind,lean:1,along:true,step:.0155}),around:true};
  }
  // Out of a figure: where a bar ends, along a curve, around a circle, off the edge.
  function fromChart(c,kind='silk'){
    const R=0,A=1,D=2,L=3,B=4,hx=c.w/2,hy=c.h/2,starts=[],add=(x,y,dx,dy,col,n=1,sx=0,sy=0)=>{for(let i=0;i<n;i++){const t=n>1?i/(n-1)-.5:0;starts.push({x:x+sx*t,y:-(y+sy*t),dx,dy:-dy,c:lively(col)})}};
    const last=new Map();
    for(const m of c.marks){
      const p=m.p;if(m.quiet||!m.item&&m.t!==B)continue;
      if(m.t===R){
        if(c.form==='bars')add(p[0]+p[2],p[1],1,0,m.c,4,0,p[3]*1.5);
        else if(c.form==='flow'){if(p[0]>hx*.35)add(p[0]+p[2],p[1],1,0,m.c,Math.max(2,Math.round(p[3]*26)),0,p[3]*1.8);else if(p[0]<-hx*.35)add(p[0]-p[2],p[1],-1,0,m.c,Math.max(2,Math.round(p[3]*26)),0,p[3]*1.8)}
        else{
          // Tiles let go only where the whole ends.
          const e=c.px*7,cx=Math.max(1,Math.round(p[2]*16)),cy=Math.max(1,Math.round(p[3]*16));
          if(p[0]-p[2]<-hx+e)add(-hx,p[1],-1,0,m.c,cy,0,p[3]*1.7);if(p[0]+p[2]>hx-e)add(hx,p[1],1,0,m.c,cy,0,p[3]*1.7);
          if(p[1]+p[3]>hy-e)add(p[0],hy,0,1,m.c,cx,p[2]*1.7,0);
        }
      }else if(m.t===A){const far=c.form==='radial'?p[1]:p[1],n=Math.max(1,Math.round((p[3]-p[2])*p[1]*9));if(c.form==='radial'){add(p[1]*Math.sin(p[3]),p[1]*Math.cos(p[3]),Math.cos(p[3]),-Math.sin(p[3]),m.c,1);add((p[0]+p[1])/2*Math.sin(p[3]),(p[0]+p[1])/2*Math.cos(p[3]),Math.cos(p[3]),-Math.sin(p[3]),m.c,1)}
        else for(let i=0;i<n;i++){const a=p[2]+(p[3]-p[2])*(i+.5)/n;add(far*Math.sin(a),far*Math.cos(a),Math.sin(a)*.45+Math.cos(a),Math.cos(a)*.45-Math.sin(a),m.c)}}
      else if(m.t===D&&c.form!=='scatter'){const a0=Math.atan2(p[1],p[0]),n=Math.max(2,Math.round(p[2]*14));if(Math.hypot(p[0]/hx,p[1]/hy)+p[2]/hy>.55)for(let i=0;i<n;i++){const a=a0+(i/(n-1||1)-.5)*2;add(p[0]+p[2]*Math.cos(a),p[1]+p[2]*Math.sin(a),Math.cos(a)-Math.sin(a)*.7,Math.sin(a)+Math.cos(a)*.7,m.c)}}
      else if(m.t===L&&m.item?.series!==undefined){const s=last.get(m.item.series)||{first:m};s.end=m;last.set(m.item.series,s)}
    }
    for(const {first,end} of last.values()){const p=end.p,q=first.p,[a,b]=unit(p[2]-p[0],p[3]-p[1]),[e,f]=unit(q[0]-q[2],q[1]-q[3]);add(p[2],p[3],a,b,end.c,7,0,c.px*16);add(q[0],q[1],e,f,first.c,7,0,c.px*16)}
    if(!starts.length)return null;
    // Figures are measured in the stage's units; the tracer thinks in heights.
    const k=c.h,list=starts.slice(0,260).map(s=>({...s,x:s.x/k,y:s.y/k}));
    return {...trace(list,{hx:hx/k,hy:hy/k,kind,step:.015}),scale:k};
  }
  return {N,pattern,strokes,fromPixels,fromRim,fromChart,trace};
})();
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.onmessage=({data:{id,image,kind,soft,rim,part,ratio}})=>{
  try{
    if(rim){const made=Lines.fromRim(rim,part,ratio,kind);postMessage({id,made},[made.data.buffer]);return}
    const w=image.width>=image.height?132:Math.max(40,Math.round(132*image.width/image.height)),h=Math.max(40,Math.round(w*image.height/image.width)),x=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
    x.imageSmoothingQuality='high';x.drawImage(image,0,0,w,h);const made=Lines.fromPixels(x.getImageData(0,0,w,h).data,w,h,kind,soft?.13:0);
    postMessage({id,made},[made.data.buffer]);
  }catch(error){postMessage({id,failed:String(error.message)})}
};
