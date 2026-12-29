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
// A thing that has no picture of its own (a service, a room, a document, a
// tariff) stands as a token: a coin of fine threads in a colour of its own, with
// the first letters of its name. Drawn here, the same every time for the same name.
function token(name){
  const S=420,c=new OffscreenCanvas(S,S),x=c.getContext('2d'),mid=S/2;
  let seed=2166136261;for(const ch of String(name)){seed^=ch.codePointAt(0);seed=Math.imul(seed,16777619)>>>0}
  const next=()=>{seed^=seed<<13;seed>>>=0;seed^=seed>>>17;seed^=seed<<5;seed>>>=0;return seed/4294967296};
  const hue=Math.round(next()*360),ink=(l,a)=>'hsla('+hue+',46%,'+l+'%,'+a+')';
  // Its body: a quiet disc, so that the light of the hand has something to fall on.
  const body=x.createRadialGradient(mid,mid*.86,S*.04,mid,mid,S*.4);body.addColorStop(0,ink(74,.5));body.addColorStop(1,ink(46,.22));
  x.fillStyle=body;x.beginPath();x.arc(mid,mid,S*.4,0,Math.PI*2);x.fill();
  // Threads round it, each open somewhere: nothing here is a closed stamp.
  x.lineCap='round';
  for(let i=0;i<7;i++){
    const r=S*(.285+i*.028),from=next()*Math.PI*2,gap=.25+next()*.9;
    x.strokeStyle=ink(84-i*3,.95-i*.1);x.lineWidth=i===3?3.4:2;
    x.beginPath();x.arc(mid,mid,r,from,from+Math.PI*2-gap);x.stroke();
  }
  const words=String(name).replace(/[^\p{L}\p{N}\s]/gu,' ').trim().split(/\s+/).filter(Boolean),letters=((words[0]?.[0]||'')+(words.length>1?words[1][0]:'')).toUpperCase();
  x.fillStyle='rgba(250,248,242,.96)';x.textAlign='center';x.textBaseline='middle';x.font='600 '+Math.round(S*(letters.length>1?.26:.32))+'px system-ui,-apple-system,"Segoe UI",sans-serif';
  x.fillText(letters,mid,mid+S*.012);
  return {canvas:c,x:0,y:0,w:S,h:S};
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
  // `board`: a place of things without pictures, each with a line about itself under its name.
  const place=kind==='place'||kind==='board',heap=kind==='heap';
  // (A heap on a tall screen stands above the sheet that lists it: up to four things in one row, so none hangs into the list.)
  const tall=innerHeight>innerWidth*1.05,n=pictures.length,g=place&&grid();
  const cols=place?g.cols:n===1?1:heap?(tall&&n<=4?n:Math.ceil(Math.sqrt(n*(tall?1.6:1)))):tall?2:n,rows=place?g.rows:Math.ceil(n/cols),label=place?(kind==='board'?128:98)/g.cell[1]:0;
  const cell=place?g.cell.map(v=>v*Math.min(2,devicePixelRatio||1)):heap&&n>1?[560,520]:tall?[520,560]:n===1?[1000,720]:[Math.max(360,1800/n),640],W=cell[0]*cols,H=cell[1]*rows;
  const c=new OffscreenCanvas(W,H),x=c.getContext('2d'),spots=[];
  x.imageSmoothingQuality='high';
  pictures.forEach(({image,mask},i)=>{
    const part=pictures[i].part||(mask?cutWith(image,mask):soften(image)),row=(i/cols)|0,inRow=place?cols:Math.min(cols,n-row*cols);
    const left=(W-inRow*cell[0])/2+(i%cols)*cell[0];
    // Things are about equally present, whether they are tall or wide.
    const room=cell[1]*(place?.96-label:n===1||heap?.94:tall?.62:.76),k=Math.min(cell[0]*.9/part.w,room/part.h,Math.sqrt(cell[0]*room*.62/(part.w*part.h))),w=part.w*k,h=part.h*k;
    const cx=left+cell[0]/2,foot=row*cell[1]+cell[1]*(place?.985-label:n===1||heap?.97:tall?.66:.80);
    // A thing made small goes soft: it is made crisp at the size it is shown, where the eye meets it.
    const sw=Math.max(1,Math.round(w)),sh=Math.max(1,Math.round(h));
    if(image&&!self.FLOW_PLAIN&&sw*sh<9e5){
      const small=new OffscreenCanvas(sw,sh),sx=small.getContext('2d',{willReadFrequently:true});sx.imageSmoothingQuality='high';sx.drawImage(part.canvas,part.x,part.y,part.w,part.h,0,0,sw,sh);
      const frame=sx.getImageData(0,0,sw,sh);crisp(frame.data,sw,sh,.55);sx.putImageData(frame,0,0);x.drawImage(small,Math.round(cx-w/2),Math.round(foot-h));
    }else x.drawImage(part.canvas,part.x,part.y,part.w,part.h,cx-w/2,foot-h,w,h);
    spots.push([cx/W,foot/H,w/W,h/H]);
  });
  return {canvas:c,spots,cell:[cell[0]/W,cell[1]/H]};
}
// The darkroom. A picture from the web is rarely as good as it could be: grey
// where it should be black, a colour cast from the lamp it was taken under, soft
// from being made small. Before a picture is shown it is measured and put right,
// within narrow limits: it must stay the same picture, only printed well. A work
// of art keeps its own colours and light; it only gets back a little of its edge.
// gradeOf measures (on about sixty thousand points of what is not see-through).
function gradeOf(d,w,h,{work=false,white=null}={}){
  const n=w*h,step=Math.max(1,Math.round(Math.sqrt(n/60000))),body=new Uint32Array(256),all=new Uint32Array(256);
  let count=0,pale=0,wr=0,wg=0,wb=0;
  for(let r=0;r<h;r+=step)for(let q=0;q<w;q+=step){
    const i=(r*w+q)*4;if(d[i+3]<200)continue;
    const R=d[i],G=d[i+1],B=d[i+2],y=(R*77+G*150+B*29)>>8;count++;all[y]++;
    // The white ground of a shop's picture: it tells what white is, and is not part of the thing.
    if(Math.min(R,G,B)>232&&Math.max(R,G,B)-Math.min(R,G,B)<16){pale++;wr+=R;wg+=G;wb+=B}else body[y]++;
  }
  if(count<400)return null;
  const shop=pale>count*.3||!!white,hist=shop&&count-pale>200?body:all,total=shop&&count-pale>200?count-pale:count;
  const at=share=>{let sum=0;for(let v=0;v<256;v++){sum+=hist[v];if(sum>=total*share)return v}return 255};
  const strength=work?.35:.85,lo=at(.006),hi=at(.998);
  // Never more than a quarter of contrast is added: fog stays fog, a dark thing stays dark.
  // The top is set by the very brightest points, so that pale stone and cloud keep their detail.
  const black=Math.min(lo,24)*strength,top=shop?255:255-(255-Math.max(hi,228))*strength;
  const gain=[1,1,1];let gamma=1,vivid=0;
  if(!work){
    const ref=white||(pale>count*.3?[wr/pale,wg/pale,wb/pale]:null);
    if(ref){const grey=(ref[0]+ref[1]+ref[2])/3;ref.forEach((v,k)=>{gain[k]=Math.min(1.07,Math.max(.93,grey/Math.max(1,v)))})}
    else{
      // Elsewhere the brightest things are taken for white only if they are nearly white already.
      const from=at(.97);let r=0,g=0,b=0,m=0;
      for(let q=0;q<n;q+=step*step){const i=q*4,y=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;if(d[i+3]>200&&y>=from&&Math.max(d[i],d[i+1],d[i+2])<252){r+=d[i];g+=d[i+1];b+=d[i+2];m++}}
      if(m>40){const grey=(r+g+b)/3,cast=Math.max(Math.abs(r-grey),Math.abs(g-grey),Math.abs(b-grey))/grey;if(cast<.1)[r,g,b].forEach((v,k)=>{gain[k]=Math.min(1.05,Math.max(.95,1+(grey/Math.max(1,v)-1)*.6))})}
    }
    // The middle of the picture is brought towards the middle of the light, by half.
    const mid=Math.min(.97,Math.max(.03,(at(.5)-black)/Math.max(1,top-black)));
    gamma=1+(Math.min(1.18,Math.max(.85,Math.log(shop?.5:.46)/Math.log(mid)))-1)*(shop?.35:.5);
    vivid=.07;
  }
  return {black,top,gamma,gain,vivid,crisp:work?.3:w*h>6e5?.42:.34};
}
// tone prints a picture by its measure, in place.
function tone(d,g){
  if(!g)return;
  const span=Math.max(1,g.top-g.black),table=g.gain.map(k=>{const t=new Uint8ClampedArray(256);for(let v=0;v<256;v++)t[v]=255*Math.pow(Math.min(1,Math.max(0,(v*k-g.black)/span)),g.gamma);return t}),v=g.vivid;
  for(let i=0;i<d.length;i+=4){
    if(!d[i+3])continue;
    let R=table[0][d[i]],G=table[1][d[i+1]],B=table[2][d[i+2]];
    if(v){const hi=Math.max(R,G,B),lo=Math.min(R,G,B),y=(R*77+G*150+B*29)>>8,k=1+v*(1-(hi-lo)/Math.max(1,hi));R=y+(R-y)*k;G=y+(G-y)*k;B=y+(B-y)*k}
    d[i]=R;d[i+1]=G;d[i+2]=B;
  }
}
// crisp gives back the edge that making a picture smaller takes away. Noise and
// the rim of a cut-out are left alone, and no edge is pushed past black or white.
function crisp(d,w,h,amount){
  if(!(amount>0)||w<8||h<8)return;
  const n=w*h,y=new Uint8Array(n),across=new Uint16Array(n);
  for(let i=0;i<n;i++)y[i]=(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8;
  for(let r=0;r<h;r++)for(let q=0,i=r*w;q<w;q++,i++)across[i]=y[q?i-1:i]+2*y[i]+y[q<w-1?i+1:i];
  for(let r=0;r<h;r++)for(let q=0,i=r*w;q<w;q++,i++){
    if(d[i*4+3]<250)continue;
    const soft=(across[r?i-w:i]+2*across[i]+across[r<h-1?i+w:i])/16,edge=y[i]-soft;
    if(Math.abs(edge)<3)continue;
    const add=Math.max(-22,Math.min(22,edge*amount*1.6));
    d[i*4]+=add;d[i*4+1]+=add;d[i*4+2]+=add;
  }
}
// The whole of it for one picture: measured (or by a measure taken before, so a
// closer copy of the same picture is printed the same way), printed, made crisp.
function developed(image,{work=false,grade=null,white=null}={}){
  const c=new OffscreenCanvas(image.width,image.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0);
  const frame=x.getImageData(0,0,c.width,c.height),g=grade||gradeOf(frame.data,c.width,c.height,{work,white});
  if(g){tone(frame.data,g);crisp(frame.data,c.width,c.height,g.crisp);x.putImageData(frame,0,0)}
  return {canvas:c,grade:g};
}
// What white is in a shop's picture, read from its ground before the thing is cut out of it.
function whiteOf(image){
  const w=64,h=Math.max(8,Math.round(64*image.height/image.width)),c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data;let n=0,r=0,g=0,b=0;
  for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&Math.min(d[i],d[i+1],d[i+2])>232&&Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])<16){n++;r+=d[i];g+=d[i+1];b+=d[i+2]}
  return n>w*h*.25?[r/n,g/n,b/n]:null;
}
// As a worker, it cuts things out away from the page's thread, one at a time,
// so that a shop full of goods never stops the river.
if(typeof window==='undefined'&&typeof importScripts==='function')onmessage=({data:{id,image,mask,develop,plain}})=>{
  // The same worker is a darkroom for whole photographs.
  if(develop){
    try{const p=developed(image,develop),bitmap=p.canvas.transferToImageBitmap();postMessage({id,bitmap,grade:p.grade},[bitmap])}
    catch{postMessage({id,bitmap:null})}
    image.close(); // (what a worker is given is its own copy: left to be collected, megabytes of each picture would stand here for minutes)
    return;
  }
  try{
    const p=mask?cutWith(image,mask):soften(image);
    // A thing is printed after it is cut out: its measure is taken from the thing alone, its white from the ground it stood on.
    if(!plain){const x=p.canvas.getContext('2d',{willReadFrequently:true}),frame=x.getImageData(p.x,p.y,p.w,p.h),g=gradeOf(frame.data,p.w,p.h,{white:whiteOf(image)});if(g){tone(frame.data,g);x.putImageData(frame,p.x,p.y)}}
    const bitmap=p.canvas.transferToImageBitmap();postMessage({id,part:{canvas:bitmap,x:p.x,y:p.y,w:p.w,h:p.h}},[bitmap]);
  }catch{postMessage({id,part:null})}
  image.close();mask?.close();
};
