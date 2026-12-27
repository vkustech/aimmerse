'use strict';
// Turns a piece of the Earth into places for vertices to go. From far away it
// is a globe, closer a landscape in relief, closest a city with its houses. The
// work runs in a thread of its own, so the river never waits for it.
const atlas=(()=>{
  const COLS=320,ROWS=300,TOTAL=COLS*ROWS,TILT=.42,HALF=[1.22,.86],GLOBE=.86,FAR=6500;
  const rad=Math.PI/180,mercX=(lon,z)=>(lon+180)/360*2**z,mercY=(lat,z)=>(1-Math.asinh(Math.tan(lat*rad))/Math.PI)/2*2**z;
  const lonOf=(x,z)=>x/2**z*360-180,latOf=(y,z)=>Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))/rad;
  // ---- vector tiles: a small reader of their binary form
  function read(buffer){
    const bytes=new Uint8Array(buffer),view=new DataView(buffer),text=new TextDecoder();let at=0;
    const varint=()=>{let r=0,s=1,b;do{b=bytes[at++];r+=(b&127)*s;s*=128}while(b>127);return r};
    const each=(end,fn)=>{while(at<end){const tag=varint(),type=tag&7,field=tag>>3;if(type===2){const n=varint(),stop=at+n;fn(field,stop);at=stop}else if(type===0)fn(field,null,varint());else if(type===5){fn(field,null,view.getFloat32(at,true));at+=4}else if(type===1){fn(field,null,view.getFloat64(at,true));at+=8}else throw Error('Bad tile')}};
    const layers={};
    each(bytes.length,(f,stop)=>{
      if(f!==3)return;
      const layer={keys:[],values:[],features:[],extent:4096};let name='';
      each(stop,(g,end,v)=>{
        if(g===1)name=text.decode(bytes.subarray(at,end));
        else if(g===3)layer.keys.push(text.decode(bytes.subarray(at,end)));
        else if(g===4)each(end,(h,e,x)=>layer.values.push(h===1?text.decode(bytes.subarray(at,e)):h===7?!!x:h===6?(x%2?-(x+1)/2:x/2):x));
        else if(g===5)layer.extent=v;
        else if(g===2)layer.features.push([at,end]);
      });
      layers[name]={...layer,*[Symbol.iterator](){
        for(const [from,end] of layer.features){
          at=from;const tags={},lines=[];let kind=0;
          each(end,(h,e,v)=>{
            if(h===3)kind=v;
            else if(h===2){while(at<e){const k=varint(),x=varint();tags[layer.keys[k]]=layer.values[x]}}
            else if(h===4){
              let x=0,y=0,line;
              while(at<e){
                const c=varint(),op=c&7;let n=c>>3;
                if(op===7){line?.push(line[0]);continue}
                while(n--){const a=varint(),b=varint();x+=a%2?-(a+1)/2:a/2;y+=b%2?-(b+1)/2:b/2;if(op===1)lines.push(line=[[x/layer.extent,y/layer.extent]]);else line.push([x/layer.extent,y/layer.extent])}
              }
            }
          });
          yield {kind,tags,lines};
        }
      }};
    });
    return layers;
  }
  const get=async(kind,z,x,y,seen)=>{
    const n=2**z;if(y<0||y>=n)return null;
    const path=`tile/${kind}/${z}/${(x%n+n)%n}/${y}`,res=await fetch(path);
    if(!res.ok)throw Error('No map tile');
    const blob=await res.blob();seen?.(blob.size,path);
    return blob.size?blob:null;
  };
  // Heights in metres over a block of tiles, read back as numbers.
  async function relief(z,x0,y0,nx,ny,seen){
    const size=256,w=nx*size,h=ny*size,heights=new Float32Array(w*h),c=new OffscreenCanvas(size,size),x=c.getContext('2d',{willReadFrequently:true});
    const all=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)all.push([i,j]);
    const blobs=await Promise.all(all.map(([i,j])=>get('relief',z,x0+i,y0+j,seen).catch(()=>null)));
    if(!blobs.every(Boolean))throw Error('No relief');
    for(const [k,[i,j]] of all.entries()){
      if(!blobs[k])continue;
      const image=await createImageBitmap(blobs[k],{colorSpaceConversion:'none',premultiplyAlpha:'none'});
      x.drawImage(image,0,0);const d=x.getImageData(0,0,size,size).data;
      for(let r=0;r<size;r++)for(let q=0;q<size;q++){const p=(r*size+q)*4;heights[(j*size+r)*w+i*size+q]=d[p]*256+d[p+1]+d[p+2]/256-32768}
    }
    return (fx,fy)=>{
      const a=Math.min(w-1.001,Math.max(0,(fx-x0)*size-.5)),b=Math.min(h-1.001,Math.max(0,(fy-y0)*size-.5)),i=a|0,j=b|0,u=a-i,v=b-j,at=(q,r)=>heights[r*w+q];
      return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
    };
  }
  // What a vertex stands for. The shader paints each kind in its own way.
  const SEA=0,LAND=1,HILL=2,RIVER=3,ROAD=4,HOUSE=5,BORDER=6,ROUTE=7,ICE=8,GREEN=9;
  const kind=(k,light)=>k+Math.min(.98,Math.max(.02,light));
  async function globe({at,span,places,routes},seen){
    const z=2,height=await relief(z,0,0,4,4,seen),out=new Float32Array(TOTAL*4),[lat0,lon0]=at;
    const a=lat0*rad,vec=(lat,lon,r)=>{
      const p=lat*rad,l=(lon-lon0)*rad,x=Math.cos(p)*Math.sin(l),y=Math.sin(p),q=Math.cos(p)*Math.cos(l);
      return [x*r,(y*Math.cos(a)-q*Math.sin(a))*r,(y*Math.sin(a)+q*Math.cos(a))*r];
    };
    const grow=GLOBE*Math.min(1.45,Math.sqrt(15000/span));
    const lift=h=>grow*(1+Math.max(0,h)/6371000*26);
    let n=0;const arcs=routes.length?Math.min(9000,routes.length*4000):0;
    for(let i=0;n<TOTAL-arcs&&i<TOTAL*4;i++){
      const y=Math.max(-1,Math.min(1,1-2*((i*.6180339887498949)%1)+(Math.random()-.5)*.012)),lat=Math.asin(y)/rad,lon=((i*.7548776662466927)%1)*360-180+(Math.random()-.5)*.9;
      const h=Math.abs(lat)>84.9?(lat<0?2500:-3000):height(mercX(lon,z),mercY(lat,z)),sea=h<=0&&lat>-84;
      if(sea&&Math.random()>.17)continue;
      const cold=Math.abs(lat)>(lat<0?66:74)&&h>0;
      out.set([...vec(lat,lon,lift(h)),sea?kind(SEA,.25+.5*Math.max(0,1+h/6000)):cold?kind(ICE,.5):h>1400?kind(HILL,.35+h/9000):kind(LAND,.34+h/3200)],n++*4);
    }
    drawRoutes(routes,out,n,arcs,(lat,lon,u)=>vec(lat,lon,grow*(1.01+.16*Math.sin(Math.PI*u))));
    return {points:out,globe:true,at,span,places:places.map(p=>({...p,xyz:vec(...p.at,grow*1.02)})),names:[],credit:'Terrain Tiles',
      aim:{lat0,lon0,grow}};
  }
  // Along the great circle, with a light that runs from start to end.
  function drawRoutes(routes,out,from,room,where){
    if(!room)return from;
    const unit=([lat,lon])=>[Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)];
    const share=Math.floor(room/routes.length);let n=from;
    for(const route of routes){
      const legs=route.slice(1).map((b,i)=>{const p=unit(route[i]),q=unit(b);return {p,q,w:Math.acos(Math.min(1,p[0]*q[0]+p[1]*q[1]+p[2]*q[2]))||1e-9}}),total=legs.reduce((s,l)=>s+l.w,0);
      for(let k=0;k<share;k++){
        const u=k/share;let d=u*total,i=0;while(i<legs.length-1&&d>legs[i].w)d-=legs[i++].w;
        const {p,q,w}=legs[i],t=Math.min(1,d/w),s=Math.sin(w),m=p.map((v,j)=>(v*Math.sin((1-t)*w)+q[j]*Math.sin(t*w))/s),lat=Math.asin(Math.max(-1,Math.min(1,m[2])))/rad,lon=Math.atan2(m[1],m[0])/rad;
        const [x,y,z]=where(lat,lon,u),j=.004;
        out.set([x+(Math.random()-.5)*j,y+(Math.random()-.5)*j,z+(Math.random()-.5)*j,ROUTE+.01+.97*u],n++*4);
      }
    }
    return n;
  }
  const weights={motorway:3,trunk:2.6,primary:2.2,secondary:1.5,tertiary:1,rail:1,minor:.55,service:.2,path:.12};
  async function land({at,span,places,routes,transit,narrow,tall,relief:kept},seen,language){
    const [lat0,lon0]=at,circle=40075*Math.cos(lat0*rad);
    const z=Math.max(3,Math.min(14,Math.round(Math.log2(circle/(span/2.1))))),km=circle/2**z; // one tile in km
    // On an upright screen the sheet is upright too: a wide strip of land would lie across it like a cut-out.
    const steep=tall?1.55:HALF[1]/HALF[0];
    const cx=mercX(lon0,z),cy=mercY(lat0,z),hx=span/km/2,hy=hx*steep,k=HALF[0]/hx; // k: units per tile
    const x0=Math.floor(cx-hx),x1=Math.floor(cx+hx),y0=Math.floor(cy-hy),y1=Math.floor(cy+hy),nx=x1-x0+1,ny=y1-y0+1;
    const zr=Math.min(13,z),f=2**(zr-z),rx=Math.floor((cx-hx)*f),ry=Math.floor((cy-hy)*f);
    const cells=[];for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++)cells.push([i,j]);
    const [height,...vectors]=await Promise.all([relief(zr,rx,ry,Math.floor((cx+hx)*f)-rx+1,Math.floor((cy+hy)*f)-ry+1,seen).then(h=>(x,y)=>h(x*f,y*f)).catch(()=>()=>0),
      ...cells.map(([i,j])=>get('vector',z,i,j,seen).then(async b=>b&&[i,j,read(await b.arrayBuffer())]).catch(()=>null))]);
    if(!vectors.some(Boolean)&&height(cx,cy)===0)throw Error('No map');
    // One small painting tells what is where: blue water, green wood, red houses.
    const W=1100,H=Math.round(W*steep),c=new OffscreenCanvas(W,H),pen=c.getContext('2d',{willReadFrequently:true}),px=(x,y)=>[(x-cx+hx)/(2*hx)*W,(y-cy+hy)/(2*hy)*H];
    pen.fillStyle='#000';pen.fillRect(0,0,W,H);
    const fill=(i,j,lines,colour)=>{pen.beginPath();for(const l of lines)l.forEach((p,q)=>{const [a,b]=px(i+p[0],j+p[1]);q?pen.lineTo(a,b):pen.moveTo(a,b)});pen.fillStyle=colour;pen.fill('evenodd')};
    const strokes=[],names=[],houses=z>=13;
    // A national park is a line on paper, not a forest: only town parks are green,
    // and glaciers and rock inside a park keep their own colour.
    for(const [order,paint] of [['park',t=>t.class==='park'?'#003c00':null],['landcover',t=>t.class==='wood'||t.class==='grass'?'#003c00':t.class==='rock'?'#006400':t.class==='ice'?'#00ff00':null],['water',()=>'#0000ff'],['building',t=>houses?`rgb(${Math.min(255,20+(t.render_height||8))},0,0)`:null]])
      for(const v of vectors)if(v?.[2][order])for(const {kind:type,tags,lines} of v[2][order]){const colour=type===3&&paint(tags);if(colour)fill(v[0],v[1],lines,colour)}
    for(const v of vectors){
      if(!v)continue;const [i,j,layers]=v;
      // Names in the viewer's language where the tiles have it. What matters at this span goes first: countries and
      // capitals, then cities by their own rank, then towns; at a city's span its quarters too. Seas, lakes and great
      // rivers are named as water, for a scene about water is about them.
      const nameOf=t=>t['name:'+language]||(language==='en'?t['name:en']:'')||t['name:latin']||t.name;
      for(const {tags,lines} of layers.place||[]){
        const [p]=lines[0]||[],name=nameOf(tags);
        if(!p||!name||['continent','state','province'].includes(tags.class)&&z<12||['quarter','neighbourhood','hamlet','isolated_dwelling'].includes(tags.class)&&z<11)continue;
        const x=i+p[0],y=j+p[1];if(Math.abs(x-cx)<hx*.94&&Math.abs(y-cy)<hy*.92)names.push({label:String(name).slice(0,30),x,y,rank:(tags.rank||20)+({country:-8,city:0,town:6,village:12,suburb:9}[tags.class]??14)-(tags.capital===2?6:tags.capital===4?2:0),big:tags.class==='country'||tags.class==='city'||tags.capital===2});
      }
      for(const {tags,lines} of layers.water_name||[]){
        const [p]=lines[0]||[],name=nameOf(tags);if(!p||!name)continue;
        const x=i+p[0],y=j+p[1];if(Math.abs(x-cx)<hx*.9&&Math.abs(y-cy)<hy*.88)names.push({label:String(name).slice(0,30),x,y,rank:({ocean:-6,sea:2,bay:10,strait:10,lake:9}[tags.class]??16),water:true});
      }
    }
    const mask=pen.getImageData(0,0,W,H).data,look=(x,y)=>{const a=Math.min(W-1,Math.max(0,(x-cx+hx)/(2*hx)*W|0)),b=Math.min(H-1,Math.max(0,(y-cy+hy)/(2*hy)*H|0)),q=(b*W+a)*4;return [mask[q],mask[q+1],mask[q+2]]};
    // Relief is shown true at first and raised only as far as the eye needs, by
    // a round amount, so that what the page says is exactly what is drawn.
    let low=1e9,high=-1e9;
    for(let j=0;j<24;j++)for(let i=0;i<34;i++){const h=Math.max(0,height(cx+(i/33-.5)*2*hx,cy+(j/23-.5)*2*hy));low=Math.min(low,h);high=Math.max(high,h)}
    // Above the snow line it is white whatever the map has drawn there.
    // Relief is true to the place: raised at most three times, and only as far as a low land needs to show its shape
    // (a flat city stays nearly flat). The caption says the exact amount.
    // A map taken closer or further keeps the ground and the raise of the one it came from (relief), so the land
    // lies at the same height in both and the next map takes the place of the last without moving.
    if(kept&&Number.isFinite(kept.low)&&kept.raise>=1&&kept.raise<=3){low=kept.low;high=Math.max(high,low)}
    const snow=5600-75*Math.max(0,Math.abs(lat0)-25),perM=k/km/1000,want=kept?.raise>=1&&kept.raise<=3?kept.raise:Math.min(3,Math.max(1,.1/Math.max(1e-6,(high-low)*perM))),raise=want<1.05?1:Math.round(want*10)/10,up=h=>(Math.max(0,h)-low)*perM*raise,tower=perM*1.9;
    // The sheet leans back a little, so north to south stays nearly true to scale.
    const tilt=TILT,cos=Math.cos(tilt),sin=Math.sin(tilt),set=(x,y,h)=>{const e=(x-cx)*k,n=-(y-cy)*k;return [e,n*cos+h*sin,-n*sin+h*cos]};
    // The land is cut almost square and ends in a grain dissolve over the last sixth of its half: 1 inside, 0 at its end.
    const edge=(x,y)=>(1-(Math.abs((x-cx)/hx)**7+Math.abs((y-cy)/hy)**7)**(1/7))/.16;
    // What the thought is about is lit; the rest of the land stays quiet.
    // The map is centred on its subject: the middle is lit, the rest stays quiet.
    const reach=(hx*.36)**2,near=(x,y)=>Math.exp(-((x-cx)**2+((y-cy)*hx/hy)**2)/reach);
    const lit=(x,y,v)=>Math.min(.98,v*(.5+.85*near(x,y)));
    const wet=(x,y)=>look(x,y)[2]>128||z<9&&height(x,y)<-3;
    const out=new Float32Array(TOTAL*4),mass=strokes.reduce((s,v)=>s+v.mass,0),travel=routes.length?Math.min(7000,routes.length*3500):0;
    // Roads, rivers and borders are drawn as lines of their own (below); the scatter is the ground alone, so it stays quiet.
    const lines=0;let n=0;
    // Ground, water and houses on an even scatter.
    // The painted ground below carries the land; the grain over it is lighter than it used to be, and quicker to lay.
    const ground=Math.floor((TOTAL-travel)*.4);
    for(let i=0;n<ground&&i<ground*5;i++){
      const x=cx+(((i*.7548776662466927)%1)-.5)*2*hx,y=cy+(((i*.5698402909980532)%1)-.5)*2*hy,[r,g,b]=look(x,y),h=height(x,y),r1=Math.random();
      const sea=b>128||h<-3&&z<9,rim=Math.min(1,Math.max(0,edge(x,y)));
      // The grain thins out evenly towards the end of the sheet, as a picture's free corner does.
      if(Math.random()>rim*rim*(3-2*rim))continue;
      // Water is a calmer tone of the ground; its shore is a thin line of its own.
      if(sea&&r1>.6)continue;
      if(r&&!b){
        // A house is its roof and, at the edge of it, its walls.
        const tall=(r-20)*tower,e=.0035/k,wall=!look(x+e,y)[0]||!look(x-e,y)[0]||!look(x,y+e)[0]||!look(x,y-e)[0];
        out.set([...set(x,y,up(h)+(wall?tall*Math.random():tall)),kind(HOUSE,.28+Math.min(.65,(r-20)/130))],n++*4);continue;
      }
      if(houses&&r1>.62)continue; // streets need quiet ground
      const slope=Math.min(1,Math.abs(h-height(x+.012,y+.012))*perM*raise*60);
      out.set([...set(x,y,sea?up(0):up(h)),sea?kind(SEA,lit(x,y,.3+.4*Math.max(0,1+Math.min(0,h)/5000))):g>170||h>snow?kind(ICE,lit(x,y,.62+.3*Math.min(1,(h-low)/(high-low+1)))):g>80||h>low+(high-low)*.55&&high-low>500?kind(HILL,lit(x,y,.22+.4*slope+.32*(h-low)/(high-low+1))):g?kind(GREEN,lit(x,y,.35+.3*slope)):kind(LAND,lit(x,y,.26+.5*slope))],n++*4);
    }
    // Lines are whole: points at even steps along every one of them. Borders,
    // rivers and roads each have a share of their own, so no kind drowns another.
    const stop=n+lines,byType=new Map();
    for(const s of strokes){const l=Math.hypot(s.u,s.w)*(s.type===ROAD?s.weight:1);if(!l)continue;const t=byType.get(s.type)||{list:[],len:0};t.list.push(s);t.len+=l;byType.set(s.type,t)}
    const share={[BORDER]:.32,[RIVER]:.32,[ROAD]:.36},whole=[...byType.keys()].reduce((a,t)=>a+(share[t]||.2),0);
    for(const [type,t] of byType){
      const budget=Math.floor(lines*(share[type]||.2)/whole),gap=t.len/Math.max(1,budget);let left=Math.random()*gap;
      for(const s of t.list){
        const l=Math.hypot(s.u,s.w)*(type===ROAD?s.weight:1);let d=left;
        for(;d<l&&n<stop;d+=gap){
          const u=d/l,x=s.x+s.u*u,y=s.y+s.w*u;if(Math.random()>edge(x,y))continue;
          const j=(type===ROAD?.0012:type===BORDER?.0006:.0016)*s.weight/k,h=up(height(x,y))+(type===BORDER?.009:.006);
          out.set([...set(x+(Math.random()-.5)*j,y+(Math.random()-.5)*j,h),kind(type,lit(x,y,type===BORDER?.9:.4+.2*s.weight))],n++*4);
        }
        left=d-l;
      }
    }
    const put=(lat,lon,extra=0)=>{const x=mercX(lon,z),y=mercY(lat,z);return set(x,y,up(height(x,y))+extra)};
    // The ground itself, as one quiet surface lying on the relief: land a little lighter than the night around it and
    // shaded by its slopes as if lit from the north-west, water a calmer and deeper tone, snow and ice pale, woods
    // a touch greener. It ends where the sheet ends, fading over the same band as its grain.
    const GX=128,GY=Math.max(8,Math.round(GX*hy/hx)),grid=new Float32Array(GX*GY*4);
    for(let j=0;j<GY;j++)for(let i=0;i<GX;i++){const x=cx+(i/(GX-1)-.5)*2*hx,y=cy+(j/(GY-1)-.5)*2*hy;grid.set([...set(x,y,up(height(x,y))),Math.min(1,Math.max(0,edge(x,y)))],(j*GX+i)*4)}
    // Water, snow and ice, houses, woods, open land.
    const TONES=[.016,.034,.06, .16,.17,.19, .1,.085,.07, .045,.062,.045, .06,.06,.055];
    // Heights are read once on a lattice one pixel larger all round; the slopes come from the neighbours.
    const TW=352,TH=Math.round(TW*hy/hx),paint=new Uint8Array(TW*TH*4),d=2*hx/TW,lift=perM*raise/(k*d)*.5,LW=TW+2,hs=new Float32Array(LW*(TH+2));
    for(let j=0;j<TH+2;j++)for(let i=0;i<LW;i++)hs[j*LW+i]=height(cx+((i-.5)/TW-.5)*2*hx,cy+((j-.5)/TH-.5)*2*hy);
    for(let j=0;j<TH;j++)for(let i=0;i<TW;i++){
      const mq=(Math.min(H-1,(j+.5)/TH*H|0)*W+Math.min(W-1,(i+.5)/TW*W|0))*4,r=mask[mq],g=mask[mq+1],b=mask[mq+2],q=(j+1)*LW+i+1,h=hs[q],sea=b>128||h<-3&&z<9,x=cx+((i+.5)/TW-.5)*2*hx,y=cy+((j+.5)/TH-.5)*2*hy;
      const nx=(hs[q+1]-hs[q-1])*lift,ny=(hs[q+LW]-hs[q-LW])*lift,shade=Math.max(0,Math.min(1.6,.62+(-nx+ny)*.9/Math.sqrt(1+nx*nx+ny*ny))),e=Math.min(1,Math.max(0,edge(x,y))),a=e*e*(3-2*e);
      const o=(j*TW+i)*4,t=sea?0:g>170||h>snow?1:r&&!b?2:g?3:4,f=(t===0||t===2?1:t===1?.5+.5*shade:shade)*a*255;
      paint[o]=Math.min(255,TONES[t*3]*f);paint[o+1]=Math.min(255,TONES[t*3+1]*f);paint[o+2]=Math.min(255,TONES[t*3+2]*f);paint[o+3]=a*255;
    }
    // What makes a map readable is drawn as whole lines lying on the relief:
    // borders, shores, rivers and the main roads, each a thread of light.
    // Each kind of line has its tone and its width in page pixels: the hierarchy of a map. Water is calm, borders
    // clear, main roads readable and small ones faint; under a network of lines the roads step further back.
    // On a small screen many lines share few pixels: each is drawn a little quieter so that together they do not glare.
    const hush=narrow?.62:1,COAST=10,P=64,strips=[],polys=[],tones=Object.fromEntries(Object.entries({[BORDER]:[.78,.64,.69],[COAST]:transit?[.17,.25,.33]:[.26,.38,.5],[RIVER]:transit?[.17,.26,.38]:[.26,.4,.58],[ROAD]:transit?[.13,.1,.08]:[.34,.27,.2]}).map(([k,v])=>[k,v.map(c=>c*hush)]));
    const roads={motorway:1.25,trunk:1.05,primary:.8,secondary:.55,tertiary:.4};
    // Tiles carry a margin of their neighbours: every line is cut to its own tile, so that tiles meet edge to edge
    // with nothing drawn twice and no stray piece along a seam.
    const art=(a,b,a0,b0)=>a<=.0005&&a0<=.0005||a>=.9995&&a0>=.9995||b<=.0005&&b0<=.0005||b>=.9995&&b0>=.9995;
    function cut(line){
      const out=[];let cur=[];
      for(let q=1;q<line.length;q++){
        let [x0,y0]=line[q-1],[x1,y1]=line[q],t0=0,t1=1;const dx=x1-x0,dy=y1-y0;let ok=true;
        for(const [p,r] of [[-dx,x0],[dx,1-x0],[-dy,y0],[dy,1-y0]]){if(p===0){if(r<0){ok=false;break}continue}const t=r/p;if(p<0){if(t>t1){ok=false;break}if(t>t0)t0=t}else{if(t<t0){ok=false;break}if(t<t1)t1=t}}
        if(!ok){if(cur.length>1)out.push(cur);cur=[];continue}
        const a=[x0+dx*t0,y0+dy*t0],b=[x0+dx*t1,y0+dy*t1];
        if(!cur.length||t0>0){if(cur.length>1)out.push(cur);cur=[a]}
        cur.push(b);if(t1<1){if(cur.length>1)out.push(cur);cur=[]}
      }
      if(cur.length>1)out.push(cur);return out;
    }
    for(const v of vectors){
      if(!v)continue;const [i,j,layers]=v,at=l=>l.map(([a,b])=>[i+a,j+b]),add=(type,l,w)=>{for(const piece of cut(l))polys.push([type,at(piece),w])};
      for(const {tags,lines} of layers.boundary||[])if(tags.admin_level<=(z<7||narrow&&z<9?2:4)&&!tags.maritime)for(const l of lines)add(BORDER,l,tags.admin_level<=2?1.3:.75);
      for(const {kind:type,lines} of layers.water||[])if(type===3)for(const ring of lines)for(const piece of cut(ring)){let cur=[];piece.forEach(([a,b],q)=>{if(q&&art(a,b,...piece[q-1])){if(cur.length>1)polys.push([COAST,at(cur),.9]);cur=[]}cur.push([a,b])});if(cur.length>1)polys.push([COAST,at(cur),.9])}
      for(const {tags,lines} of layers.waterway||[])if(tags.class==='river'||z>=10&&tags.class==='canal')for(const l of lines)add(RIVER,l,tags.class==='river'?1.1:.6);
      // On a small screen the same span shows the roads of a span twice as wide: fewer and clearer.
      const zr=z-(narrow?2:0);
      for(const {tags,lines} of layers.transportation||[])if(tags.brunnel!=='tunnel'&&(tags.class==='motorway'||zr>=7&&tags.class==='trunk'||zr>=9&&tags.class==='primary'||zr>=11&&tags.class==='secondary'||zr>=13&&tags.class==='tertiary'))for(const l of lines)add(ROAD,l,roads[tags.class]*(transit?.8:1));
    }
    const step=hx*2/260,within=(x,y)=>Math.abs(x-cx)<hx&&Math.abs(y-cy)<hy;
    // Routes the step speaks about are lines in front of all others, and the only ones that move.
    for(const r of routes)polys.push([ROUTE,r.map(([lat,lon])=>[mercX(lon,z),mercY(lat,z)]),2.2]);
    const order={[ROUTE]:0,[BORDER]:1,[COAST]:2,[RIVER]:3,[ROAD]:4};
    for(const [type,pts,width] of polys.sort((a,b)=>order[a[0]]-order[b[0]]||b[2]-a[2])){
      let run=[];const flush=()=>{for(let s=0;s+1<run.length;s+=P-1){const piece=run.slice(s,s+P);if(piece.length>1)strips.push([type,piece,width])}run=[]};
      for(let q=1;q<pts.length;q++){
        const [x0,y0]=pts[q-1],[x1,y1]=pts[q],m=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/step));
        for(let t=q===1?0:1;t<=m;t++){const x=x0+(x1-x0)*t/m,y=y0+(y1-y0)*t/m;if(within(x,y))run.push([x,y]);else if(run.length)flush()}
      }
      flush();if(strips.length>2600)break;
    }
    const W2=P+1,chart=new Float32Array(W2*strips.length*4);
    // The last texel of a strip: its tone and its width in page pixels; a route's width is given plus ten, which tells it moves.
    strips.forEach(([type,piece,width],r)=>{
      // A hair above the ground, no more: a fixed lift in the sheet's units would grow with each step closer, and
      // what stands on it would slide as one map takes the place of the next. Lines are drawn without depth anyway.
      const lift=type===ROUTE?.004:.002;
      for(let q=0;q<P;q++){const [x,y]=piece[Math.min(q,piece.length-1)],v=set(x,y,up(height(x,y))+lift),o=(r*W2+q)*4;chart[o]=v[0];chart[o+1]=v[1];chart[o+2]=v[2];chart[o+3]=Math.min(1,Math.max(0,edge(x,y)))}
      chart.set([...(type===ROUTE?[1.25,1.02,.72]:tones[type]),type===ROUTE?10+width:width],(r*W2+P)*4);
    });
    n=drawRoutes(routes,out,n,travel,(lat,lon,u)=>put(lat,lon,.015+.10*Math.sin(Math.PI*u)));
    // A place the step names stays with the map a little past the sheet's end: the view seen a moment ago reached
    // there, and its name must not vanish as a closer map takes over.
    const inside=([lat,lon])=>Math.abs(mercX(lon,z)-cx)<hx*1.5&&Math.abs(mercY(lat,z)-cy)<hy*1.5;
    // Over a network the names are the stations': the towns' names would only stand in their way.
    names.sort((a,b)=>a.rank-b.rank);const said=new Set(places.map(p=>p.label.toLowerCase())),unique=transit?[]:names.filter(v=>!said.has(v.label.toLowerCase())&&said.add(v.label.toLowerCase())).slice(0,30);
    const lined=transit?network(transit,{z,hx,set,up,height,edge}):undefined;
    return {points:out,at,span,places:places.filter(p=>inside(p.at)).map(p=>({...p,xyz:put(...p.at,.003)})),names:unique.map(v=>({label:v.label,big:v.big,water:v.water,xyz:set(v.x,v.y,up(height(v.x,v.y))+.002)})),
      raise:raise>1?raise:0,relief:{low,raise},credit:'© OpenStreetMap contributors, OpenFreeMap; Terrain Tiles',lines:strips.length?{data:chart,n:strips.length,points:P}:undefined,
      ground:{grid,gx:GX,gy:GY,paint,w:TW,h:TH},transit:lined,aim:{cx,cy,hx,hy,k,z,tilt}};
  }
  // A network of lines as places on the land: every station where it stands, every line along its tracks where the map
  // has them, otherwise along a smooth curve through its stations in order (centripetal Catmull-Rom, which never loops
  // or overshoots between close stations). Each point carries how far inside the sheet it is (0 beyond its edge), so a
  // line fades where the land frays. The page draws these as crisp lines over the land (transit.js).
  function network(transit,{z,hx,set,up,height,edge}){
    const lay=(x,y,lift)=>[...set(x,y,up(height(x,y))+lift),Math.min(1,Math.max(0,edge(x,y)))],flat=([lat,lon])=>[mercX(lon,z),mercY(lat,z)];
    const at=transit.stations.map(([,lat,lon])=>flat([lat,lon])),stations=new Float32Array(at.length*4);at.forEach(([x,y],i)=>stations.set(lay(x,y,.003),i*4));
    const step=hx/90,curve=pts=>{
      if(pts.length<3)return pts;
      const out=[],P=i=>i<0?[2*pts[0][0]-pts[1][0],2*pts[0][1]-pts[1][1]]:i>=pts.length?[2*pts.at(-1)[0]-pts.at(-2)[0],2*pts.at(-1)[1]-pts.at(-2)[1]]:pts[i];
      const mix=(a,b,ta,tb,t)=>{const u=(t-ta)/(tb-ta||1e-9);return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]},gap=(a,b)=>Math.max(1e-9,Math.hypot(b[0]-a[0],b[1]-a[1])**.5);
      for(let i=0;i<pts.length-1;i++){
        const p0=P(i-1),p1=pts[i],p2=pts[i+1],p3=P(i+2),t1=gap(p0,p1),t2=t1+gap(p1,p2),t3=t2+gap(p2,p3),n=Math.max(1,Math.min(16,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/step)));
        for(let q=0;q<n;q++){const t=t1+(t2-t1)*q/n,a1=mix(p0,p1,0,t1,t),a2=mix(p1,p2,t1,t2,t),a3=mix(p2,p3,t2,t3,t),b1=mix(a1,a2,0,t2,t),b2=mix(a2,a3,t1,t3,t);out.push(mix(b1,b2,t1,t2,t))}
      }
      out.push(pts.at(-1));return out;
    };
    const along=pts=>{const out=new Float32Array(pts.length*4);pts.forEach(([x,y],i)=>out.set(lay(x,y,.002),i*4));return out};
    const lines=transit.lines.map(l=>({parts:(l.paths?.length?l.paths.map(p=>p.map(flat)):l.runs.map(r=>curve(r.map(i=>at[i])))).filter(p=>p.length>1).map(along)}));
    return {stations,lines};
  }
  // Where a globe looks when it first stands. The writer's own point is a guess about the scene (30°W for places in Brazil,
  // Tanzania and Sri Lanka); what the sentence names is known. So: the middle of the smallest circle round the places. From
  // where the eye is, a pin shows up to 80° from the middle of the disc; REACH leaves the rest for the sway of the view.
  // Places that no such circle holds: the one with most of them, and the smallest of those; the others wait behind.
  const REACH=72;
  function facing({at,span,places=[]}){
    if(span<FAR||!places.length)return at;
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=v=>{const n=Math.hypot(...v);return n>1e-6?v.map(x=>x/n):null},less=(a,b)=>a.map((x,i)=>x-b[i]);
    const all=places.map(({at:[lat,lon]})=>[Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)]),mids=[...all];
    // The smallest circle round points of a sphere stands on one of them, on two, or on three.
    all.forEach((a,i)=>all.slice(0,i).forEach((b,j)=>{
      mids.push(unit(a.map((x,k)=>x+b[k])));
      for(const c of all.slice(0,j)){const p=less(b,a),q=less(c,a),n=unit([p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]]);if(n)mids.push(dot(n,a)<0?n.map(x=>-x):n)}
    }));
    let best;
    for(const m of mids){if(!m)continue;
      const far=all.map(p=>Math.acos(Math.min(1,Math.max(-1,dot(p,m))))/rad).filter(d=>d<=REACH),wide=Math.max(0,...far);
      if(!best||far.length>best.n||far.length===best.n&&wide<best.wide-1e-6)best={n:far.length,wide,m};
    }
    return [Math.asin(Math.min(1,Math.max(-1,best.m[2])))/rad,Math.atan2(best.m[1],best.m[0])/rad];
  }
  // Which spot of the Earth a ray in local units meets.
  function hitOf({globe:round,aim}){
    if(round){
      const {lat0,lon0,grow}=aim,a=lat0*rad;
      return (o,d)=>{
        const b=o[0]*d[0]+o[1]*d[1]+o[2]*d[2],s=b*b-(o[0]**2+o[1]**2+o[2]**2-grow*grow);if(s<0)return null;
        const t=-b-Math.sqrt(s),[x,y,q]=[0,1,2].map(i=>(o[i]+d[i]*t)/grow),v=y*Math.cos(a)+q*Math.sin(a),w=q*Math.cos(a)-y*Math.sin(a);
        return [Math.asin(Math.max(-1,Math.min(1,v)))/rad,((lon0+Math.atan2(x,w)/rad+540)%360)-180];
      };
    }
    const {cx,cy,hx,hy,k,z,tilt=.70}=aim,cos=Math.cos(tilt),sin=Math.sin(tilt);
    return (o,d)=>{
      const m=d[1]*sin+d[2]*cos;if(Math.abs(m)<1e-4)return null;
      const t=-(o[1]*sin+o[2]*cos)/m;if(t<0)return null;
      const e=o[0]+d[0]*t,q=(o[1]+d[1]*t)*cos-(o[2]+d[2]*t)*sin,x=cx+e/k,y=cy-q/k;
      return Math.abs(x-cx)<hx&&Math.abs(y-cy)<hy?[latOf(y,z),((lonOf(x,z)+540)%360)-180]:null;
    };
  }
  const draw=(map,seen,language)=>(map.span>=FAR?globe:land)(map,seen,language);
  if(typeof document==='undefined'){
    onmessage=async({data:{id,map,language}})=>{
      // The tiles one map was built from go back with it: a saved journey carries exactly these.
      try{const tiles=new Set(),made=await draw(map,(bytes,path)=>{if(path)tiles.add(path);postMessage({id,bytes})},language);postMessage({id,made,tiles:[...tiles]},[made.points.buffer,...(made.lines?[made.lines.data.buffer]:[]),...(made.ground?[made.ground.grid.buffer,made.ground.paint.buffer]:[]),...(made.transit?[made.transit.stations.buffer,...made.transit.lines.flatMap(l=>l.parts.map(p=>p.buffer))]:[])])}
      catch(error){postMessage({id,failed:String(error.message||error)})}
    };
    return {};
  }
  const worker=new Worker('atlas.js'),waiting=new Map(),known=new Map();let serial=0;
  worker.onmessage=({data:{id,made,bytes,failed,tiles}})=>{
    const w=waiting.get(id);if(!w)return;
    if(bytes!==undefined){w.seen?.(bytes);return}
    waiting.delete(id);failed?w.reject(Error(failed)):w.resolve({...made,tiles,hit:hitOf(made)});
  };
  worker.onerror=()=>{for(const w of waiting.values())w.reject(Error('The atlas stopped'));waiting.clear()};
  return {facing,build(map,{seen,language='en'}={}){
    map={...map,narrow:Math.min(innerWidth,innerHeight)<560,tall:innerHeight>innerWidth*1.2};
    const t=map.transit,key=JSON.stringify([map.relief,map.narrow,map.tall,map.at.map(v=>v.toFixed(4)),map.span.toPrecision(3),map.places,map.routes,language,t&&[t.place,t.mode,t.lines.length,t.stations.length]]);
    if(!known.has(key)){
      const made=new Promise((resolve,reject)=>{const id=++serial;waiting.set(id,{resolve,reject,seen});worker.postMessage({id,map,language})});
      known.set(key,made);made.catch(()=>known.delete(key));
      if(known.size>14)known.delete(known.keys().next().value);
    }
    return known.get(key);
  }};
})();
