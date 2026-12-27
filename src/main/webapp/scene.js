'use strict';
// Splits a picture into layers, off the main thread: the thing in focus, with
// its own volume, and everything behind it with the gap closed. Heights live in
// the alpha of the front layer: 0 is not the thing, .15..1 is how far it swells.
onmessage=({data:{id,image,mask,part,small,area}})=>{
  try{const made=split(image,mask,part,small,area);postMessage({id,made},made?[made.front.data.buffer,made.back.data.buffer]:[])}
  catch(error){postMessage({id,failed:String(error.message)})}
  image.close();mask?.close(); // (its own copies)
};
function split(image,mask,part,small,area){
  const k=small?Math.min(2,Math.max(1,1240/image.width)):Math.min(1,1500/image.width),W=Math.round(image.width*k),H=Math.round(image.height*k);
  const canvas=(w,h)=>{const c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';return x};
  const x=canvas(W,H);x.drawImage(image,0,0,W,H);const front=x.getImageData(0,0,W,H),p=front.data;
  if(k>1.5){
    // A small reproduction is enlarged only as far as its outline needs, and its edges get back a little of what
    // the enlarging took: no more, or every edge would ring and the painting would no longer be itself.
    x.filter='blur('+(k*.6).toFixed(1)+'px)';x.drawImage(image,0,0,W,H);x.filter='none';const s=x.getImageData(0,0,W,H).data;
    for(let i=0;i<p.length;i+=4)for(let j=0;j<3;j++)p[i+j]=Math.max(0,Math.min(255,p[i+j]+(p[i+j]-s[i+j])*.3));
  }
  // The outline on a small copy: which of its pieces does the sentence speak of?
  const w=260,h=Math.max(8,Math.round(w*H/W)),n=w*h,y=canvas(w,h);if(mask)y.drawImage(mask,0,0,w,h);else{y.drawImage(image,0,0,w,h);const own=guess(y.getImageData(0,0,w,h),part);if(!own)return null;y.putImageData(own,0,0)}
  const m=y.getImageData(0,0,w,h).data,label=new Int32Array(n),pieces=[];
  for(let i=0;i<n;i++)if(!label[i]&&m[i*4]>110){
    const piece={id:pieces.length+1,size:0,inside:0},stack=[i];label[i]=piece.id;pieces.push(piece);
    while(stack.length){
      const at=stack.pop(),q=at%w,r=at/w|0;piece.size++;
      if(part&&q/w>=part[0]&&q/w<=part[0]+part[2]&&r/h>=part[1]&&r/h<=part[1]+part[3])piece.inside++;
      for(const t of [q?at-1:-1,q<w-1?at+1:-1,at-w,at+w])if(t>=0&&t<n&&!label[t]&&m[t*4]>110){label[t]=piece.id;stack.push(t)}
    }
  }
  const total=pieces.reduce((s,q)=>s+q.size,0);if(total<n*.012)return null;
  // One piece, the largest (of those the sentence points at, if it points): a scrap of the picture that hangs together
  // with nothing is never part of the thing.
  const of=part?pieces.filter(q=>q.inside>q.size*.45&&q.size>n*.004):[],kept=(of.length?of:pieces.filter(q=>q.size>Math.max(n*.006,total*.12))).sort((a,b)=>b.size-a.size).slice(0,1);
  if(!kept.length)return null;
  // An outline that fills its own box is no outline: the thing was not told from what surrounds it, and lifting a
  // rectangle out of a picture would only tear it. Then the picture stays whole.
  {let q0=w,q1=0,r0=h,r1=0,area=0;const ids=new Set(kept.map(q=>q.id));for(let i=0;i<n;i++)if(ids.has(label[i])){const q=i%w,r=i/w|0;q0=Math.min(q0,q);q1=Math.max(q1,q);r0=Math.min(r0,r);r1=Math.max(r1,r);area++}
    if(area>(q1-q0+1)*(r1-r0+1)*.84)return null}
  const on=new Set(kept.map(q=>q.id)),deep=new Float32Array(n);let x0=w,x1=0,y0=h,y1=0,most=0;
  // Distance to the outline, in two sweeps. Thick parts swell more than thin ones.
  for(let i=0;i<n;i++)if(on.has(label[i])){deep[i]=1e4;const q=i%w,r=i/w|0;x0=Math.min(x0,q);x1=Math.max(x1,q);y0=Math.min(y0,r);y1=Math.max(y1,r)}
  const near=(i,t,d)=>{if(t>=0&&t<n&&deep[t]+d<deep[i])deep[i]=deep[t]+d};
  for(let i=0;i<n;i++){const q=i%w;if(q)near(i,i-1,1);near(i,i-w,1);if(q)near(i,i-w-1,1.41);if(q<w-1)near(i,i-w+1,1.41)}
  for(let i=n-1;i>=0;i--){const q=i%w;if(q<w-1)near(i,i+1,1);near(i,i+w,1);if(q<w-1)near(i,i+w+1,1.41);if(q)near(i,i+w-1,1.41)}
  for(const v of deep)if(v<1e3)most=Math.max(most,v);
  const tall=new Float32Array(n),soft=new Float32Array(n);
  for(let i=0;i<n;i++)if(deep[i]){const u=Math.min(1,deep[i]/most);tall[i]=Math.sqrt(u*(2-u))}
  for(let pass=0;pass<3;pass++){for(let i=0;i<n;i++){const q=i%w;soft[i]=(tall[i]*2+tall[q?i-1:i]+tall[q<w-1?i+1:i]+tall[i>=w?i-w:i]+tall[i<n-w?i+w:i])/6}tall.set(soft)}
  // Where the thing was, the surroundings close: colours flow in from its edge.
  const wide=new Uint8Array(n);for(let i=0;i<n;i++)if(deep[i]){const q=i%w,r=i/w|0;for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)if(q+b>=0&&q+b<w&&r+a>=0&&r+a<h)wide[(r+a)*w+q+b]=1}
  y.globalCompositeOperation='copy';y.drawImage(image,0,0,w,h);const c=y.getImageData(0,0,w,h).data;
  const levels=[{w,h,d:new Float32Array(n*4)}];
  for(let i=0;i<n;i++)if(!wide[i]){for(let j=0;j<3;j++)levels[0].d[i*4+j]=c[i*4+j];levels[0].d[i*4+3]=1}
  while(levels.at(-1).w>1||levels.at(-1).h>1){
    const a=levels.at(-1),bw=Math.max(1,a.w+1>>1),bh=Math.max(1,a.h+1>>1),d=new Float32Array(bw*bh*4);
    for(let r=0;r<a.h;r++)for(let q=0;q<a.w;q++){const i=(r*a.w+q)*4,t=((r>>1)*bw+(q>>1))*4;for(let j=0;j<4;j++)d[t+j]+=a.d[i+j]}
    for(let i=0;i<d.length;i+=4)if(d[i+3]>1){const s=1/d[i+3];for(let j=0;j<4;j++)d[i+j]*=s}
    levels.push({w:bw,h:bh,d});
  }
  for(let l=levels.length-2;l>=0;l--){
    const a=levels[l],b=levels[l+1];
    for(let r=0;r<a.h;r++)for(let q=0;q<a.w;q++){
      const i=(r*a.w+q)*4,lack=1-a.d[i+3];if(lack<=0)continue;
      const u=Math.max(0,Math.min(b.w-1,q/2-.25)),v=Math.max(0,Math.min(b.h-1,r/2-.25)),q0=u|0,r0=v|0,q1=Math.min(b.w-1,q0+1),r1=Math.min(b.h-1,r0+1),fu=u-q0,fv=v-r0;
      for(let j=0;j<4;j++)a.d[i+j]+=lack*((b.d[(r0*b.w+q0)*4+j]*(1-fu)+b.d[(r0*b.w+q1)*4+j]*fu)*(1-fv)+(b.d[(r1*b.w+q0)*4+j]*(1-fu)+b.d[(r1*b.w+q1)*4+j]*fu)*fv);
    }
  }
  const back=new ImageData(W,H),o=back.data;
  const outline=mask||new OffscreenCanvas(w,h);if(!mask)outline.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m),w,h),0,0);
  x.globalCompositeOperation='copy';x.drawImage(outline,0,0,W,H);const full=x.getImageData(0,0,W,H).data;
  // The same on the outline itself, at full size: only what hangs together with the piece. Scraps close to it would slip
  // through the small grid.
  const whole=new Uint8Array(W*H);{const stack=[];for(let r=0;r<H;r+=3)for(let q=0;q<W;q+=3){const i=r*W+q;if(!whole[i]&&full[i*4]>200&&on.has(label[Math.min(h-1,r*h/H|0)*w+Math.min(w-1,q*w/W|0)])){whole[i]=1;stack.push(i)}
      while(stack.length){const i=stack.pop(),q=i%W;for(const j of [q?i-1:-1,q<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<W*H&&!whole[j]&&full[j*4]>96){whole[j]=1;if(full[j*4]>112)stack.push(j)}}}}
  const at=(list,u,v,s=1,j=0)=>{const q0=u|0,r0=v|0,q1=Math.min(w-1,q0+1),r1=Math.min(h-1,r0+1),a=u-q0,b=v-r0;
    return (list[(r0*w+q0)*s+j]*(1-a)+list[(r0*w+q1)*s+j]*a)*(1-b)+(list[(r1*w+q0)*s+j]*(1-a)+list[(r1*w+q1)*s+j]*a)*b};
  const own=new Float32Array(n),shade=new Float32Array(n);for(let i=0;i<n;i++)own[i]=deep[i]?1:0;
  // The small grid only says which piece it is; the outline itself is drawn by
  // the full mask. So the grid reaches well past it, with a soft end.
  for(let pass=0;pass<3;pass++){for(let i=0;i<n;i++){const q=i%w;soft[i]=Math.max(own[i],q?own[i-1]:0,q<w-1?own[i+1]:0,i>=w?own[i-w]:0,i<n-w?own[i+w]:0)}own.set(soft)}
  for(let pass=0;pass<2;pass++){for(let i=0;i<n;i++){const q=i%w;soft[i]=(own[i]+own[q?i-1:i]+own[q<w-1?i+1:i]+own[i>=w?i-w:i]+own[i<n-w?i+w:i])/5}own.set(soft)}
  // Any side of the thing that the frame has cut melts into what is behind; the rest of it keeps its own outline.
  const bx=x0/w,by=y0/h,bw=(x1-x0+1)/w,bh=(y1-y0+1)/h,ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  const rooted=(u,v)=>{let f=1;if((small||area)&&part){const [a,b,c,d]=part,x=c*.14,y=d*.14;f*=ease((u-a+c*.25)/x)*ease((a+c*1.25-u)/x)*ease((v-b+d*.25)/y)*ease((b+d*1.25-v)/y)}if(bx<.012)f*=ease(u/.07);if(bx+bw>.988)f*=ease((1-u)/.07);if(by<.012)f*=ease(v/.07);if(by+bh>.988)f*=ease((1-v)/.10);return f};
  for(let i=0;i<n;i++)shade[i]=wide[i];
  for(let pass=0;pass<5;pass++){for(let i=0;i<n;i++){const q=i%w;soft[i]=(shade[i]+shade[q?i-1:i]+shade[q<w-1?i+1:i]+shade[i>=w?i-w:i]+shade[i<n-w?i+w:i])/5}shade.set(soft)}
  for(let r=0;r<H;r++)for(let q=0;q<W;q++){
    const i=(r*W+q)*4,u=Math.max(0,Math.min(w-1,(q+.5)/W*w-.5)),v=Math.max(0,Math.min(h-1,(r+.5)/H*h-.5)),gap=Math.min(1,at(shade,u,v)*1.25);
    for(let j=0;j<3;j++)o[i+j]=gap>.004?p[i+j]*(1-gap)+at(levels[0].d,u,v,4,j)*gap:p[i+j];
    o[i+3]=255*at(shade,u,v);
    const a=!whole[i>>2]?0:ease((full[i]-96)/142)*Math.min(1,at(own,u,v)*1.2)*rooted((q+.5)/W,(r+.5)/H);
    p[i+3]=a>0?255*a*(.15+.85*at(tall,u,v)):0;
  }
  // The outline in even steps round the thing: where it ends, which way is out,
  // and what colour it has there. Curves will flow round it.
  const rim=[],slots=260,best=new Array(slots),cx=(x0+x1)/2,cy=(y0+y1)/2;
  for(let i=0;i<n;i++)if(deep[i]){const q=i%w,r=i/w|0;if(q&&q<w-1&&r&&r<h-1&&deep[i-1]&&deep[i+1]&&deep[i-w]&&deep[i+w])continue;const s=Math.floor((Math.atan2(r-cy,q-cx)/Math.PI+1)/2*slots)%slots,d=Math.hypot(q-cx,r-cy);if(!best[s]||d>best[s].d)best[s]={q,r,d,i}}
  for(const b of best){
    if(!b)continue;let nx=0,ny=0;for(let a=-5;a<=5;a++)for(let e=-5;e<=5;e++){const q=b.q+a,r=b.r+e;if(q<0||r<0||q>=w||r>=h||!deep[r*w+q]){nx+=a;ny+=e}}
    const l=Math.hypot(nx,ny)||1;rim.push([(b.q+.5)/w,(b.r+.5)/h,nx/l,ny/l,c[b.i*4],c[b.i*4+1],c[b.i*4+2]]);
  }
  const pad=.012;
  return {rim,front,back,thick:most/h,part:[Math.max(0,x0/w-pad),Math.max(0,y0/h-pad),Math.min(1,(x1+1)/w+pad)-Math.max(0,x0/w-pad),Math.min(1,(y1+1)/h+pad)-Math.max(0,y0/h-pad)]};
}
// Without an outline from the system, the thing inside the box is told from what
// surrounds it by colour: both sides learn four colours each, a few times over.
function guess(frame,[bx,by,bw,bh]){
  const {width:w,height:h,data:d}=frame,n=w*h,x0=Math.floor(bx*w),x1=Math.ceil((bx+bw)*w),y0=Math.floor(by*h),y1=Math.ceil((by+bh)*h),px=Math.max(4,bw*w*.35),py=Math.max(4,bh*h*.2);
  const inside=i=>{const q=i%w,r=i/w|0;return q>=x0&&q<x1&&r>=y0&&r<y1},around=i=>{const q=i%w,r=i/w|0;return !inside(i)&&q>=x0-px&&q<x1+px&&r>=y0-py&&r<y1+py};
  const on=new Uint8Array(n),inn=[],out=[];
  for(let i=0;i<n;i++)if(inside(i)){inn.push(i);const u=((i%w)-x0)/(x1-x0)-.5,v=((i/w|0)-y0)/(y1-y0)-.5;on[i]=u*u+v*v<.2?1:0}else if(around(i))out.push(i);
  if(inn.length<40||out.length<40)return null;
  const gap=(i,c)=>(d[i*4]-c[0])**2*.3+(d[i*4+1]-c[1])**2*.55+(d[i*4+2]-c[2])**2*.25;
  const learn=list=>{
    let c=[0,1,2,3].map(k=>{const i=list[Math.floor((k+.5)/4*list.length)];return [d[i*4],d[i*4+1],d[i*4+2],1]});
    for(let t=0;t<6;t++){
      const s=c.map(()=>[0,0,0,0]);
      for(const i of list){let b=0,e=1e9;c.forEach((v,k)=>{const g=gap(i,v);if(g<e){e=g;b=k}});for(let j=0;j<3;j++)s[b][j]+=d[i*4+j];s[b][3]++}
      c=s.map((v,k)=>v[3]?[v[0]/v[3],v[1]/v[3],v[2]/v[3],v[3]/list.length]:[...c[k].slice(0,3),0]);
    }
    return c.filter(v=>v[3]>.04);
  };
  const least=(i,c)=>Math.min(...c.map(v=>gap(i,v)-v[3]*260));
  for(let t=0;t<5;t++){
    const own=inn.filter(i=>on[i]),rest=inn.filter(i=>!on[i]);
    if(own.length<inn.length*.08)return null;
    const a=learn(own),b=learn([...out,...rest]);
    for(const i of inn)on[i]=least(i,a)<least(i,b)?1:0;
    // Neighbours agree: single grains and holes disappear.
    for(let k=0;k<3;k++){const was=on.slice();for(const i of inn){let s=0;for(const o of [-w-1,-w,-w+1,-1,0,1,w-1,w,w+1])s+=was[i+o]||0;on[i]=s>4?1:0}}
  }
  const share=inn.filter(i=>on[i]).length/inn.length;
  if(share<.15||share>.93)return null;
  const o=new ImageData(w,h);
  for(let i=0;i<n;i++)o.data.set([on[i]*255,on[i]*255,on[i]*255,255],i*4);
  return o;
}
