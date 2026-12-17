'use strict';
// Letters, buttons and rules take on the hand of whoever is being spoken about.
// Soft matter sags and drips, each line from its own lower edge, and stays
// readable because its upper half holds still. Other hands swirl, shatter, dot,
// carve or brush. How strongly is always eased and always leaves words legible.
function makeMelt(){
  const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');svg.setAttribute('width',0);svg.setAttribute('height',0);svg.style.position='absolute';document.body.append(svg);
  const kept=new Map(),what='.leaf:not(.gone),#basket:not([hidden]),.board button,.mark.on b,.tag.on,#doing,#ahead,#form,#traffic';let goal=0,now=0,serial=0,looked=0,kind='melt',next='melt';
  const set=(n,o)=>{for(const [k,v] of Object.entries(o))n.setAttribute(k,v);return n},make=(name,o)=>set(document.createElementNS(NS,name),o);
  const drip=(x,s)=>Math.pow(.5+.5*Math.sin(x*4.3+s+Math.sin(x*1.6+s*2.1)*2.2),3)*.8+Math.pow(.5+.5*Math.sin(x*10.7+s*3.7),6)*.35;
  function linesOf(e){
    if(!e.classList.contains('leaf'))return [[0,e.offsetHeight]];
    const rows=new Map(),top=e.getBoundingClientRect().top;
    for(const n of e.querySelectorAll('.w,h2,.price,.says,.beat,.source,.sides,dl,.actions')){const y=n.classList.contains('w')?n.offsetTop:n.getBoundingClientRect().top-top+e.scrollTop;rows.set(Math.round(y),[y,y+n.offsetHeight])}
    return [...rows.values()];
  }
  function shape(e,k){
    const W=e.offsetWidth,H=e.offsetHeight,em=parseFloat(getComputedStyle(e).fontSize)||16,ruled=e.id==='form'||e.id==='traffic',low=ruled?34:em*.95;
    const lines=linesOf(e),sign=[kind,W,H,em,...lines.flat().map(Math.round)].join();
    if(k.sign===sign||!W||!H)return;
    if(kind!=='melt'){k.sign=sign;other(e,k,W,H,em,ruled);return}
    k.sign=sign;const s=.5,w=Math.max(2,Math.round(W*s)),h=Math.max(2,Math.round((H+low)*s)),c=document.createElement('canvas');c.width=w;c.height=h;
    const x=c.getContext('2d'),d=x.createImageData(w,h),reach=ruled?66:em*1.9;
    for(let i=0;i<d.data.length;i+=4)d.data.set([128,128,128,255],i);
    for(let q=0;q<w;q++){
      const u=q/s/em;
      // A rule hangs between its two ends like a cloth on a line.
      if(ruled){const t=q/w,fall=Math.sin(Math.PI*t)*(15+9*Math.sin(t*7.3+1.1)*Math.sin(t*3.1)+9*Math.pow(.5+.5*Math.sin(t*23+2),4));for(let r=0;r<h;r++)d.data[(r*w+q)*4+1]=Math.round(128-255*Math.min(32,fall)/reach);continue}
      for(const [i,[top,foot]] of lines.entries()){
        // The line itself hangs a little, and its feet run down in drops.
        const slack=em*.15*(.5+.5*Math.sin(u*.85+k.seed+i*1.9)),hold=top+(foot-top)*.46,long=em*.60*drip(u,k.seed+i*2.3),end=foot-em*.1;
        for(let r=Math.max(0,Math.floor((top+em*.08)*s));r<Math.min(h,Math.ceil((end+long+slack)*s));r++){
          const y=r/s,own=y-slack,v=(own-hold)/(end+long-hold),from=own<hold?own:hold+(end-hold)*v;
          d.data[(r*w+q)*4+1]=Math.max(0,Math.round(128-255*(y-from)/reach));
        }
      }
    }
    x.putImageData(d,0,0);
    set(k.image,{width:W,height:H+low,href:c.toDataURL()});set(k.filter,{width:W,height:H+low});k.reach=reach;
  }
  const rnd=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v)},smooth=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return (rnd(i,j)*(1-a)+rnd(i+1,j)*a)*(1-b)+(rnd(i,j+1)*(1-a)+rnd(i+1,j+1)*a)*b};
  function other(e,k,W,H,em,ruled){
    const box=e.getBoundingClientRect(),small=e.classList.contains('leaf')?[...e.querySelectorAll('.source,.sides,.way,.beat')].map(n=>{const b=n.getBoundingClientRect(),f=parseFloat(getComputedStyle(n).fontSize)||14;return [b.top-box.top-3,b.bottom-box.top+3,f/em*.42]}):[],calm=y=>{for(const [a,b,v] of small)if(y>=a&&y<=b)return v;return 1};
    const pad=Math.ceil(em*.3),cut=kind==='dots'||kind==='carved',s=cut?Math.min(2,devicePixelRatio||1):.5,w=Math.max(2,Math.round(W*s)),h=Math.max(2,Math.round((H+pad)*s)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
    if(cut){
      // A pattern of what is printed: points beside points, or lines left standing.
      x.fillStyle=x.strokeStyle='#fff';x.scale(s,s);
      if(kind==='dots'){const p=Math.max(3.4,em*.150),r=p*.56;x.rotate(.32);for(let a=-H*.5;a<W+H*.5;a+=p)for(let b=-W*.5;b<H+pad+W*.1;b+=p){x.beginPath();x.arc(a,b,r*(.82+.36*rnd(a,b)),0,7);x.fill()}}
      else{const p=Math.max(3.6,em*.165);x.lineWidth=p*.66;for(let y=-p;y<H+pad+p;y+=p){x.beginPath();for(let q=0;q<=W+8;q+=8)x.lineTo(q,y+Math.sin(q/em*1.1+y*.05)*em*.05+(rnd(q>>4,y)-.5)*p*.16);x.stroke()}}
      x.setTransform(s,0,0,s,0,0);for(const [a,b] of small)x.fillRect(0,a,W,b-a);
      k.reach=1;
    }else{
      const d=x.createImageData(w,h),cells=[];
      if(kind==='facet'){const size=em*.95;for(let a=-1;a<=W/size+1;a++)for(let b=-1;b<=(H+pad)/size+1;b++)cells.push([(a+rnd(a,b+k.seed))*size,(b+rnd(b+9,a))*size,rnd(a*3,b+k.seed)*2-1,rnd(b*5,a+k.seed)*2-1])}
      for(let r=0;r<h;r++){const still=calm(r/s);for(let q=0;q<w;q++){
        const X=q/s/em,Y=r/s/em;let u=0,v=0;
        if(kind==='swirl'){const t=Math.sin(X*1.7+k.seed)+Math.sin(Y*2.6+X*.6);u=Math.sin(Y*5.2+t*1.4);v=Math.cos(X*3.4+t*1.6)*.9}
        else if(kind==='brush'){u=(smooth(X*9+k.seed,Y*3)-.5)*1.5+(smooth(X*26,Y*22)-.5)*1.1;v=(smooth(X*3,Y*9+k.seed)-.5)*1.2+(smooth(X*22,Y*26)-.5)*1.1}
        else if(kind==='facet'){let least=1e9,best;for(const f of cells){const g=(q/s-f[0])**2+(r/s-f[1])**2;if(g<least){least=g;best=f}}u=best[2];v=best[3]}
        // At its borders nothing is pulled in from outside.
        const i=(r*w+q)*4,edge=Math.min(1,q/s/(em*.2),(W-q/s)/(em*.2))*still;d.data.set([128+127*Math.max(-1,Math.min(1,u*edge)),128+127*Math.max(-1,Math.min(1,v*still)),128,255],i);
      }}
      x.putImageData(d,0,0);k.reach=em*(ruled?.5:{swirl:.24,facet:.31,brush:.24}[kind]);
    }
    set(k.image,{width:W,height:H+pad,href:c.toDataURL()});set(k.filter,{width:W,height:H+pad});k.cut=cut;
    if(cut){k.mix??=make('feComposite',{in:'SourceGraphic',in2:'m',operator:'arithmetic',k1:0,k2:1,k3:0,k4:0});k.move.remove();k.filter.append(k.mix)}
  }
  function watch(){
    const found=new Set([...document.querySelectorAll(what)].slice(0,22));
    for(const [e,k] of kept)if(!found.has(e)||now<.004&&!goal){e.style.filter='';k.filter.remove();kept.delete(e)}
    if(now<.004&&!goal)return;
    for(const e of found){
      let k=kept.get(e);
      if(!k){
        const id='melt'+ ++serial;k={seed:serial*1.7,filter:make('filter',{id,x:0,y:0,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'})};
        k.image=make('feImage',{x:0,y:0,preserveAspectRatio:'none',result:'m'});k.move=make('feDisplacementMap',{in:'SourceGraphic',in2:'m',xChannelSelector:'R',yChannelSelector:'G',scale:0});
        k.filter.append(k.image,k.move);svg.append(k.filter);kept.set(e,k);shape(e,k);e.style.filter='url(#'+id+')';k.at=performance.now();
      }else shape(e,k);
    }
  }
  return {set(v,manner='none',amount=0){
      const other=!v&&manner!=='none';next=other&&manner!=='blocks'?manner:'melt';goal=v||(other&&manner!=='blocks'?amount:0);
      document.documentElement.style.setProperty('--soft',v||0);document.documentElement.dataset.manner=v?'melt':manner;
    },get kind(){return kind},
    // Matter softens slowly and never quite comes to rest.
    step(t,raw){
      // One hand lets go before another takes over.
      if(next!==kind){now=Math.max(0,now-raw*.9);if(now<=.004){now=0;for(const [e,k] of kept){e.style.filter='';k.filter.remove()}kept.clear();kind=next}}
      else now+=(goal-now)*Math.min(1,raw*.8);
      if(t-looked>350&&(goal||now>.002)){looked=t;if(!goal&&now<.004)now=0;watch()}
      for(const k of kept.values())if(k.cut){const v=Math.min(.72,now*(kind==='carved'?1.05:1.35))*Math.min(1,(t-k.at)/2200);k.mix.setAttribute('k1',v.toFixed(3));k.mix.setAttribute('k2',(1-v).toFixed(3))}
      else if(k.reach)k.move.setAttribute('scale',(k.reach*now*Math.min(1,(t-k.at)/3500)*(.88+.12*Math.sin(t*.0007+k.seed))).toFixed(2));
    }};
}
