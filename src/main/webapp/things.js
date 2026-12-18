'use strict';
// Sets several real things side by side in one picture without a background.
// Clear film (a bag, a wrap) shows the studio behind it, not itself. It is found
// on a small copy: from the outside inwards, through all that looks like the
// backdrop. What the film does not reach stays solid, however white it is.
function filmOf(image,mask){
  const w=160,h=Math.max(8,Math.round(w*image.height/image.width)),n=w*h,c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});
  x.imageSmoothingQuality='high';x.drawImage(image,0,0,w,h);const p=x.getImageData(0,0,w,h).data;
  x.drawImage(mask,0,0,w,h);const m=x.getImageData(0,0,w,h).data;
  // The backdrop: for each channel a plane through what lies well outside.
  let far=[];
  for(let y=1;y<h-1;y++)for(let q=1;q<w-1;q++){const i=y*w+q;if(m[i*4]<6&&m[i*4+12<n*4?i*4+12:i*4]<6&&m[Math.max(0,i*4-12)]<6)far.push(i)}
  if(far.length<n*.06)return null;
  const planes=[0,1,2].map(k=>{
    let use=far,f=[1,0,0];
    for(let round=0;round<4;round++){
      let s=[0,0,0,0,0,0,0,0,0];
      for(const i of use){const u=(i%w)/w-.5,v=((i/w)|0)/h-.5,z=p[i*4+k]/255;s[0]++;s[1]+=u;s[2]+=v;s[3]+=u*u;s[4]+=u*v;s[5]+=v*v;s[6]+=z;s[7]+=u*z;s[8]+=v*z}
      const [A,B,C,D,E,F,X,Y,Z]=s,det=A*(D*F-E*E)-B*(B*F-C*E)+C*(B*E-C*D);if(Math.abs(det)<1e-9)break;
      f=[(X*(D*F-E*E)-B*(Y*F-Z*E)+C*(Y*E-Z*D))/det,(A*(Y*F-Z*E)-X*(B*F-C*E)+C*(B*Z-C*Y))/det,(A*(D*Z-E*Y)-B*(B*Z-C*Y)+X*(B*E-C*D))/det];
      // Shadows on the backdrop are not the backdrop.
      use=far.filter(i=>p[i*4+k]/255>f[0]+f[1]*((i%w)/w-.5)+f[2]*(((i/w)|0)/h-.5)-.012);
      if(use.length<far.length*.2)break;
    }
    return f;
  });
  const at=(k,u,v)=>planes[k][0]+planes[k][1]*u+planes[k][2]*v;
  if(Math.min(at(0,0,0),at(1,0,0),at(2,0,0))<.72)return null;
  const like=new Uint8Array(n),reached=new Uint8Array(n),queue=[];let body=0,film=0;
  for(let i=0;i<n;i++){
    const u=(i%w)/w-.5,v=((i/w)|0)/h-.5;let lo=9,hi=0;
    for(let k=0;k<3;k++){const r=p[i*4+k]/255/at(k,u,v);lo=Math.min(lo,r);hi=Math.max(hi,r)}
    like[i]=lo>.86&&hi-lo<.045;
    if(m[i*4]<100){reached[i]=1;queue.push(i)}else body++;
  }
  while(queue.length){const i=queue.pop(),q=i%w;for(const j of [q?i-1:-1,q<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&!reached[j]&&like[j]){reached[j]=1;film++;queue.push(j)}}
  // White things on white are things. Film never makes up most of what is sold.
  if(film<body*.03||film>body*.62)return null;
  // Film wraps a thing from its edge. Where it reaches deep inside the outline,
  // it is the white thing itself (milk, a white bottle), and nothing is see-through.
  const depth=new Uint16Array(n).fill(65535),ring=[];
  for(let i=0;i<n;i++)if(m[i*4]<100){depth[i]=0;ring.push(i)}
  for(let k=0;k<ring.length;k++){const i=ring[k],q=i%w;for(const j of [q?i-1:-1,q<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<n&&depth[j]===65535){depth[j]=depth[i]+1;ring.push(j)}}
  let deep=0,soaked=0;
  for(let i=0;i<n;i++)if(depth[i]>5&&depth[i]<65535){deep++;if(reached[i])soaked++}
  if(soaked>deep*.04)return null;
  const out=x.createImageData(w,h);
  for(let i=0;i<n;i++)out.data.set([255,reached[i]?0:255,255,255],i*4);
  x.putImageData(out,0,0);
  return {map:c,back:(u,v)=>Math.min(at(0,u,v),at(1,u,v),at(2,u,v)),share:film/body};
}
function cutWith(image,mask){
  const c=new OffscreenCanvas(image.width,image.height),x=c.getContext('2d',{willReadFrequently:true}),w=c.width,h=c.height,film=filmOf(image,mask);
  x.drawImage(mask,0,0,w,h);
  if(film){x.globalCompositeOperation='multiply';x.imageSmoothingQuality='high';x.filter='blur('+(w/260).toFixed(1)+'px)';x.drawImage(film.map,0,0,w,h);x.filter='none';x.globalCompositeOperation='source-over'}
  const frame=x.getImageData(0,0,w,h),d=frame.data;let x0=w,x1=0,y0=h,y1=0,p;
  if(film){x.globalCompositeOperation='copy';x.drawImage(image,0,0);p=x.getImageData(0,0,w,h).data;x.globalCompositeOperation='source-over'}
  for(let i=0;i<d.length;i+=4){
    // The outline is a likelihood. Pale things on pale ground deserve trust.
    let a=Math.min(1,Math.max(0,(d[i]-58)/84));
    const at=(i>>2)%w,row=(i>>2)/w|0;
    if(a>.24){if(at<x0)x0=at;if(at>x1)x1=at;if(row<y0)y0=row;if(row>y1)y1=row}
    if(film&&a>0){
      // Of film only its glints and creases are seen, and a breath of itself.
      const f=1-Math.min(1,d[i+1]/Math.max(1,d[i]));
      if(f>.01){const b=film.back(at/w-.5,row/h-.5),lo=Math.min(p[i],p[i+1],p[i+2])/255,glint=Math.max(0,(lo-b-.012)/(1-b)),crease=Math.max(0,(b-lo-.03)*1.6);
        a*=1-f+f*Math.min(.85,.07+glint*.8+crease)}
    }
    d[i+3]=255*a;
  }
  if(x1<=x0)return soften(image);
  // What the outline encloses belongs to the thing: holes inside it are filled.
  const open=new Uint8Array(w*h),todo=[],solid=i=>d[i*4+3]>60;
  for(let q=0;q<w;q++)for(const i of [q,(h-1)*w+q])if(!solid(i)&&!open[i]){open[i]=1;todo.push(i)}
  for(let r=0;r<h;r++)for(const i of [r*w,r*w+w-1])if(!solid(i)&&!open[i]){open[i]=1;todo.push(i)}
  while(todo.length){const i=todo.pop(),q=i%w;for(const j of [q?i-1:-1,q<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&!open[j]&&!solid(j)){open[j]=1;todo.push(j)}}
  if(!film)for(let i=0;i<w*h;i++)if(!open[i]&&!solid(i))d[i*4+3]=255;
  x.putImageData(frame,0,0);x.globalCompositeOperation='source-in';x.drawImage(image,0,0);
  return {canvas:c,x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
// Without a mask the picture keeps its own light, but no hard corners.
function soften(image){
  const c=new OffscreenCanvas(image.width,image.height),x=c.getContext('2d'),r=Math.min(c.width,c.height);
  x.filter='blur('+Math.round(r*.035)+'px)';x.fillStyle='#fff';x.beginPath();x.roundRect(r*.09,r*.09,c.width-r*.18,c.height-r*.18,r*.12);x.fill();
  x.filter='none';x.globalCompositeOperation='source-in';x.drawImage(image,0,0);
  return {canvas:c,x:0,y:0,w:c.width,h:c.height};
}
// In a place the grid stays put from one view to the next, so that only the
// things change. Its cells are measured in page pixels: a name in two lines and
// a price always fit below a thing.
function grid(){
  const high=innerHeight*(innerHeight>innerWidth?.865:.885)-222,wide=innerWidth*.93;
  const rows=Math.max(1,Math.min(3,Math.floor(high/205))),cols=Math.max(2,Math.min(4,Math.round(wide/Math.max(170,Math.min(300,high/rows*1.15)))));
  return {rows,cols,size:rows*cols,cell:[wide/cols,high/rows]};
}
function arrange(pictures,kind){
  const place=kind==='place',heap=kind==='heap';
  const tall=innerHeight>innerWidth*1.05,n=pictures.length,g=place&&grid();
  const cols=place?g.cols:n===1?1:heap?Math.ceil(Math.sqrt(n*(tall?1.6:1))):tall?2:n,rows=place?g.rows:Math.ceil(n/cols),label=place?98/g.cell[1]:0;
  const cell=place?g.cell.map(v=>v*Math.min(2,devicePixelRatio||1)):heap&&n>1?[560,520]:tall?[520,560]:n===1?[1000,720]:[Math.max(360,1800/n),640],W=cell[0]*cols,H=cell[1]*rows;
  const c=new OffscreenCanvas(W,H),x=c.getContext('2d'),spots=[];
  x.imageSmoothingQuality='high';
  pictures.forEach(({image,mask},i)=>{
    const part=pictures[i].part||(mask?cutWith(image,mask):soften(image)),row=(i/cols)|0,inRow=place?cols:Math.min(cols,n-row*cols);
    const left=(W-inRow*cell[0])/2+(i%cols)*cell[0];
    // Things are about equally present, whether they are tall or wide.
    const room=cell[1]*(place?.96-label:n===1||heap?.94:tall?.62:.76),k=Math.min(cell[0]*.9/part.w,room/part.h,Math.sqrt(cell[0]*room*.62/(part.w*part.h))),w=part.w*k,h=part.h*k;
    const cx=left+cell[0]/2,foot=row*cell[1]+cell[1]*(place?.985-label:n===1||heap?.97:tall?.66:.80);
    x.drawImage(part.canvas,part.x,part.y,part.w,part.h,cx-w/2,foot-h,w,h);
    spots.push([cx/W,foot/H,w/W,h/H]);
  });
  return {canvas:c,spots,cell:[cell[0]/W,cell[1]/H]};
}
// As a worker, it cuts things out away from the page's thread, one at a time,
// so that a shop full of goods never stops the river.
if(typeof window==='undefined'&&typeof importScripts==='function')onmessage=({data:{id,image,mask}})=>{
  try{const p=mask?cutWith(image,mask):soften(image),bitmap=p.canvas.transferToImageBitmap();postMessage({id,part:{canvas:bitmap,x:p.x,y:p.y,w:p.w,h:p.h}},[bitmap])}
  catch{postMessage({id,part:null})}
};
