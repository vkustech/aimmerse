'use strict';
// A network of lines of a real city, drawn over the real map it lies on (atlas.js puts every point of it in its true
// place on the land): each line a thin thread in its own colour, each station a small hollow ring on it, and an
// interchange one larger ring round the stations it joins, or a thin link where they stand apart. It is crisp line
// work on a canvas of its own just over the land; the names are real words of the page, and they never lie on each
// other, on a station or on the sentence. Going closer brings more names and stronger lines; pointing at a station
// names it and lights its lines, pointing at a line lights it along its whole length and names its two ends.
function makeTransit(host,stage,{onStation=()=>{}}={}){
  const canvas=document.createElement('canvas');canvas.id='scheme';canvas.setAttribute('aria-hidden','true');
  document.getElementById('stage').after(canvas);
  const pen=canvas.getContext('2d'),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  let data=null,alpha=0,last=performance.now(),hover=null,held=null,seen=null,look={at:-1e9},cleared=true;
  const labels=new Map();
  // The colours of the page, read now and then: links and interchanges are in its ink, and paper changes the tones.
  const rgb=v=>{const m=String(v).match(/[\d.]+/g);return m?m.slice(0,3).map(Number):null};
  function theme(t){
    if(t-look.at<300)return look;
    const c=getComputedStyle(document.documentElement);
    return look={at:t,ground:rgb(c.getPropertyValue('--ground'))||[7,9,12],ink:rgb(c.getPropertyValue('--ink'))||[244,242,236],paper:document.documentElement.dataset.theme==='light'};
  }
  const lum=([r,g,b])=>(.2126*r+.7152*g+.0722*b)/255;
  // A line keeps its own colour; only one too dark to be seen on the dark ground is lifted, and one too pale for
  // paper is deepened, just as far as reading needs.
  function toneOf(hex,paper){
    let c=hex.slice(1).match(/../g).map(h=>parseInt(h,16));const l=lum(c);
    if(!paper&&l<.3){const k=(.3-l)/(1-l);c=c.map(v=>v+(255-v)*k)}
    if(paper&&l>.5){const k=.5/l;c=c.map(v=>v*k)}
    return c.map(Math.round);
  }
  const css=(c,a=1)=>'rgba('+c[0]+','+c[1]+','+c[2]+','+a.toFixed(3)+')';
  // What each station and line is, worked out once for a network.
  function know(t){
    const lines=t.lines,stations=t.stations,of=stations.map(()=>[]);
    lines.forEach((l,i)=>{for(const r of l.runs)for(const s of r)if(!of[s].includes(i))of[s].push(i)});
    const ends=lines.map(l=>[...new Set(l.runs.flatMap(r=>[r[0],r.at(-1)]))]),hubs=new Map();
    stations.forEach((s,i)=>{if(s[3]){if(!hubs.has(s[3]))hubs.set(s[3],[]);hubs.get(s[3]).push(i)}});
    const stressed=lines.some(l=>l.stress),said=new Set(t.names||[]);
    // The order in which names are given while there is room: those the sentence names, interchanges (the largest
    // first), the ends of the lines it is about, the ends of the other lines, then every other station.
    const rank=stations.map((s,i)=>said.has(i)?0:s[3]?1+1/Math.max(2,of[i].length+1):of[i].some(l=>lines[l].stress)&&ends.some((e,l)=>lines[l].stress&&e.includes(i))?2:ends.some(e=>e.includes(i))?4:5);
    // Two stations far apart on the network tell how many pixels a kilometre takes now.
    let far=[0,0,0];stations.forEach((s,i)=>{const d=Math.hypot(s[1]-stations[0][1],(s[2]-stations[0][2])*Math.cos(s[1]*Math.PI/180));if(d>far[2])far=[0,i,d]});
    return {t,of,ends,hubs:[...hubs.values()],stressed,said,rank,far:[far[0],far[1],far[2]*111.2],tones:null,paper:null};
  }
  function label(i){
    let l=labels.get(i);if(l)return l;
    const node=document.createElement('span');node.className='tag stop'+(data.said.has(i)?' said':'');node.textContent=data.t.stations[i][0];host.append(node);
    l={node,w:node.offsetWidth,h:node.offsetHeight,side:null,on:false};labels.set(i,l);return l;
  }
  function forget(){for(const l of labels.values())l.node.remove();labels.clear();hover=held=null;seen=null}
  function size(){
    const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    pen.setTransform(dpr,0,0,dpr,0,0);
  }
  // Every frame: where everything is on the screen now, and the drawing of it.
  function frame(step){
    const t=performance.now(),dt=Math.min(.1,(t-last)/1000);last=t;
    const atlas=stage.thing?.atlas,own=step?.map?.transit,geo=atlas?.transit;
    const fits=!!(own&&geo&&geo.lines.length===own.lines.length&&geo.stations.length===own.stations.length*4);
    if(fits&&data?.t!==own){forget();data=know(own)}
    // It comes when the map has arrived and goes with it; while the same map is taken closer it stays.
    const want=fits&&(!stage.busy||alpha>.5)?1:0;
    alpha+=(want-alpha)*Math.min(1,dt*(want?2.6:7));
    if(alpha<.01&&!want){if(!cleared){pen.clearRect(0,0,canvas.width,canvas.height);cleared=true;for(const l of labels.values())if(l.on){l.on=false;l.node.classList.remove('on')}}seen=null;return}
    if(!fits)return;
    cleared=false;size();
    const W=innerWidth,H=innerHeight,P=stage.projector(),k=theme(t);
    if(data.paper!==k.paper){data.paper=k.paper;data.tones=own.lines.map(l=>toneOf(l.color,k.paper))}
    const put=arr=>{const out=new Float32Array(arr.length/4*3);for(let i=0;i<arr.length;i+=4){const s=P([arr[i],arr[i+1],arr[i+2]]),j=i/4*3;if(s&&arr[i+3]>.35){out[j]=s[0];out[j+1]=s[1];out[j+2]=arr[i+3]}}return out};
    const st=put(geo.stations),lines=geo.lines.map(l=>l.parts.map(put)),n=own.stations.length;
    const a=data.far,pa=[st[a[0]*3],st[a[0]*3+1]],pb=[st[a[1]*3],st[a[1]*3+1]],perKm=st[a[0]*3+2]&&st[a[1]*3+2]&&a[2]>.5?Math.hypot(pa[0]-pb[0],pa[1]-pb[1])/a[2]:seen?.perKm||12;
    seen={st,lines,perKm};
    // Thin at the scale of a whole city, stronger closer in; never a band.
    const width=clamp(.75+perKm*.05,1.15,2.8),ring=clamp(1.5+perKm*.05,2.1,4.6);
    const point=hover||held,litLine=point?.line??null,litBy=point?.station!=null?data.of[point.station]:[];
    const lit=l=>l===litLine||litBy.includes(l),any=litLine!=null||litBy.length>0;
    const strength=l=>any?(lit(l)?1:.24):data.stressed?(own.lines[l].stress?1:.42):.9;
    pen.clearRect(0,0,W,H);pen.lineCap='round';pen.lineJoin='round';
    const trace=line=>{pen.beginPath();for(const p of line){let open=false;for(let j=0;j<p.length;j+=3){if(!p[j+2]){open=false;continue}open?pen.lineTo(p[j],p[j+1]):pen.moveTo(p[j],p[j+1]);open=true}}};
    const order=own.lines.map((_,i)=>i).sort((x,y)=>strength(x)-strength(y));
    for(const l of order){const s=strength(l);trace(lines[l]);pen.strokeStyle=css(data.tones[l],s*alpha);pen.lineWidth=width*(lit(l)?1.6:own.lines[l].stress&&!any?1.35:1);pen.stroke()}
    // Stations: hollow rings in the colour of their line, quiet with it; an interchange is drawn as one below.
    // A ring is truly hollow: the lines under it are cut away inside, and the land shows through.
    const ink=k.ink,hole=(x,y,r)=>{pen.globalCompositeOperation='destination-out';pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);pen.fillStyle='#000';pen.fill();pen.globalCompositeOperation='source-over';pen.beginPath();pen.arc(x,y,r,0,Math.PI*2)};
    for(let i=0;i<n;i++){
      if(!st[i*3+2]||own.stations[i][3])continue;const l=data.of[i][0];if(l===undefined)continue;
      const s=Math.max(...data.of[i].map(strength));
      hole(st[i*3],st[i*3+1],ring);pen.strokeStyle=css(data.tones[l],s*alpha);pen.lineWidth=Math.max(1,width*.8);pen.stroke();
    }
    for(const hub of data.hubs){
      const on=hub.filter(i=>st[i*3+2]);if(!on.length)continue;
      const xs=on.map(i=>st[i*3]),ys=on.map(i=>st[i*3+1]),cx=xs.reduce((p,v)=>p+v,0)/on.length,cy=ys.reduce((p,v)=>p+v,0)/on.length;
      const spread=Math.max(...on.map(i=>Math.hypot(st[i*3]-cx,st[i*3+1]-cy))),s=Math.max(...on.flatMap(i=>data.of[i].map(strength)));
      pen.strokeStyle=css(ink,Math.min(1,s+.15)*alpha);pen.lineWidth=Math.max(1.1,width*.85);
      if(spread<ring*2.6){hole(cx,cy,spread+ring*1.35);pen.stroke();continue}
      // Stations of one interchange that stand apart are joined by a thin link, each in its own ring.
      pen.beginPath();on.forEach((i,j)=>{if(!j)return;let b=on[0],d=1e9;for(const q of on.slice(0,j)){const e=Math.hypot(st[q*3]-st[i*3],st[q*3+1]-st[i*3+1]);if(e<d){d=e;b=q}}pen.moveTo(st[b*3],st[b*3+1]);pen.lineTo(st[i*3],st[i*3+1])});pen.stroke();
      for(const i of on){hole(st[i*3],st[i*3+1],ring*1.15);pen.stroke()}
    }
    if(point?.station!=null&&st[point.station*3+2]){pen.beginPath();pen.arc(st[point.station*3],st[point.station*3+1],ring*2.1,0,Math.PI*2);pen.strokeStyle=css(ink,alpha);pen.lineWidth=1.3;pen.stroke()}
    name(st,ring,point,litLine,W,H);
  }
  // Names, most wanted first, each where it is free: right of its ring, left, above, below. A name keeps its side
  // while that stays free, so names do not hop about while the map moves.
  function name(st,ring,point,litLine,W,H){
    const n=data.t.stations.length,phone=Math.min(W,H)<560,most=phone?14:44,taken=[],placed=[];
    const leaf=host.querySelector('.leaf:not(.gone)')?.getBoundingClientRect();if(leaf?.width)taken.push({l:leaf.left-10,r:leaf.right+10,t:leaf.top-8,b:leaf.bottom+8});
    for(const sel of ['body>footer','#more','#basket:not([hidden])','.tip.on']){const b=document.querySelector(sel)?.getBoundingClientRect();if(b?.width)taken.push({l:b.left-6,r:b.right+6,t:b.top-6,b:b.bottom+6})}
    const rings=[];for(let i=0;i<n;i++)if(st[i*3+2])rings.push({i,l:st[i*3]-ring-1,r:st[i*3]+ring+1,t:st[i*3+1]-ring-1,b:st[i*3+1]+ring+1});
    const hits=(x,list)=>list.some(o=>x.l<o.r&&x.r>o.l&&x.t<o.b&&x.b>o.t);
    // Who asks first: the station pointed at, the ends of the line pointed at, then the order of know().
    const first=[...(point?.station!=null?[point.station]:[]),...(litLine!=null?data.ends[litLine]:[])];
    const cx=W/2,cy=H/2,rest=[];for(let i=0;i<n;i++)if(st[i*3+2]&&!first.includes(i))rest.push(i);
    // A name on the screen keeps its place before a newcomer of the same rank asks: names do not blink as the map floats.
    const shownNow=i=>labels.get(i)?.on?0:1;
    rest.sort((x,y)=>Math.floor(data.rank[x])-Math.floor(data.rank[y])||shownNow(x)-shownNow(y)||data.rank[x]-data.rank[y]||Math.hypot(st[x*3]-cx,st[x*3+1]-cy)-Math.hypot(st[y*3]-cx,st[y*3+1]-cy));
    const want=[...first.filter(i=>st[i*3+2]),...rest],on=new Set();
    // A name is read as belonging to the ring it stands nearest to. So it is placed only where that is its own; and close
    // to an interchange that found no room for its name, no lesser station is named, or it would pass for that one's.
    const off=(b,j)=>Math.hypot(Math.max(b.l-st[j*3],0,st[j*3]-b.r),Math.max(b.t-st[j*3+1],0,st[j*3+1]-b.b)),hubOf=new Map(data.hubs.flatMap(h=>h.map(i=>[i,h])));
    const own=(b,i)=>{const d=off(b,i);return !rings.some(o=>o.i!==i&&hubOf.get(o.i)!==(hubOf.get(i)||0)&&data.t.stations[o.i][0]!==data.t.stations[i][0]&&off(b,o.i)<d+(on.has(o.i)?0:3))};
    const shadowed=(b,i)=>!hubOf.has(i)&&data.hubs.some(h=>!h.some(j=>on.has(j))&&h.some(j=>st[j*3+2]&&off(b,j)<ring+26));
    for(const i of want){
      if(placed.length>=most&&!first.includes(i))break;
      const l=label(i),x=st[i*3],y=st[i*3+1],g=ring+4,w=l.w,h=l.h;
      const sides={right:[x+g,y-h/2],left:[x-g-w,y-h/2],above:[x-w/2,y-g-h+2],below:[x-w/2,y+g-2],upright:[x+g*.7,y-g*.7-h],downright:[x+g*.7,y+g*.7],upleft:[x-g*.7-w,y-g*.7-h],downleft:[x-g*.7-w,y+g*.7]};
      const box=([bx,by])=>({l:bx-2,r:bx+w+2,t:by,b:by+h});
      // A name the sentence or the hand asks for may lie over other rings (never over names or the sentence); the rest keep them clear.
      const wanted=first.includes(i)||data.said.has(i),free=s=>{const [bx,by]=sides[s],b=box(sides[s]);return bx>=8&&by>=8&&bx+w<=W-8&&by+h<=H-8&&!hits(b,taken)&&!hits(b,placed)&&(first.includes(i)||own(b,i)&&!shadowed(b,i))&&(wanted||!hits(b,rings.filter(o=>o.i!==i)))};
      const side=[l.side,'right','left','above','below','upright','downright','upleft','downleft'].find(s=>s&&free(s));
      if(!side)continue;
      l.side=side;placed.push(box(sides[side]));on.add(i);
      l.node.style.transform='translate('+sides[side][0].toFixed(1)+'px,'+sides[side][1].toFixed(1)+'px)';
      l.node.classList.toggle('lit',first.includes(i));
    }
    for(const [i,l] of labels){const v=on.has(i);if(v!==l.on){l.on=v;l.node.classList.toggle('on',v)}}
  }
  // What is under a point of the screen: a station (the nearest within reach) or else a line.
  function under(x,y,touch){
    if(!seen||alpha<.5)return null;
    const {st,lines}=seen,reach=touch?20:11;let best=null,d=reach;
    for(let i=0;i<st.length/3;i++)if(st[i*3+2]){const e=Math.hypot(st[i*3]-x,st[i*3+1]-y);if(e<d){d=e;best={station:i}}}
    if(best)return best;
    d=touch?14:6;
    lines.forEach((parts,l)=>{for(const p of parts)for(let j=3;j<p.length;j+=3){if(!p[j+2]||!p[j-1])continue;const ax=p[j-3],ay=p[j-2],bx=p[j],by=p[j+1],dx=bx-ax,dy=by-ay,u=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1),e=Math.hypot(ax+dx*u-x,ay+dy*u-y);if(e<d){d=e;best={line:l}}}});
    return best;
  }
  return {
    frame,
    get shown(){return alpha>.5&&!!data},
    // The pointer over the map: a station or a line under it lights up. Answers whether there is one.
    point(x,y){const u=under(x,y,false);hover=u;return !!u},
    leave(){hover=null},
    // A press: on a station it is named, its lines light and the flow is asked about it; on a line the line lights
    // along its whole length with its two ends named (a second press lets it go). Elsewhere it is not for the scheme.
    press(x,y,touch){
      const u=under(x,y,touch);if(!u){held=null;return false}
      if(u.line!=null){held=held?.line===u.line?null:u;return true}
      held=u;const s=data.t.stations[u.station],lines=data.of[u.station].map(l=>data.t.lines[l]);
      onStation(s[0],lines.map(l=>[l.ref,l.name].filter(Boolean).join(' ')),data.t.place);
      return true;
    },
    // What is lit now, for checks: the station or line pointed at, and the names on the screen.
    get state(){return {hover,held,names:[...labels].filter(([,l])=>l.on).map(([i])=>data.t.stations[i][0])}},
    // Where each station on the screen is now: [name, x, y].
    spots(){const st=seen?.st;return st&&data?data.t.stations.map((s,i)=>st[i*3+2]?[s[0],st[i*3],st[i*3+1]]:null).filter(Boolean):[]}
  };
}
