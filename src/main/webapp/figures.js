'use strict';
// Numbers as shapes. Everything here is plain geometry in the units of the
// stage: a figure, a form and a frame go in, marks and their names come out.
// The stage fills the marks with matter, the page sets the names as real text.
const Figures=(()=>{
  const TAU=Math.PI*2,RECT=0,ARC=1,DISC=2,LINE=3,BAND=4;
  // Eight hues in a fixed order that stays apart for colour-blind eyes too; what
  // comes after them is grey. A colour belongs to a name, whatever form it takes.
  const hues=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef','#eb6263'],grey='#8f8d86';
  const rgb=h=>h.slice(1).match(/../g).map(v=>(parseInt(v,16)/255)**2.2);
  const shade=(c,k)=>c.map(v=>k>1?v+(1-v)*(k-1):v*k);
  const tree=f=>f.kind!=='lines'&&f.kind!=='scatter'&&f.kind!=='flow';
  const deep=f=>f.items.some(i=>i.c?.length);
  function forms(f){
    // An amount under nought has a length to the other side of it, and no area.
    if(tree(f)&&(f.items||[]).concat(...(f.frames||[]).map(m=>m.items||[])).some(i=>i.v<0))return ['bars','table'];
    if(f.kind==='lines')return ['lines','table'];
    if(f.kind==='scatter')return ['scatter','table'];
    if(f.kind==='flow')return ['flow','table'];
    const n=f.items.length,all=deep(f)?['treemap','rings','bubbles','bars']:n<=7?['bars','radial','rings','bubbles','treemap']:['bars','treemap','bubbles','rings'];
    return [...all,'table'];
  }
  // The part of the whole that is open now.
  function inside(f,path=[]){
    const node=path.at(-1);
    return node?.c?{list:node.c,node,path}:{list:f.items,node:null,path:[]};
  }
  const total=list=>list.reduce((s,i)=>s+i.v,0);
  // What does not fit is gathered, and can itself be opened. A figure that plays keeps its names in one order, none
  // gathered and none left out at zero: a mark that came and went would jump.
  function most(list,n,rest,still){
    if(still)return list;
    const s=[...list].sort((a,b)=>b.v-a.v).filter(i=>i.v>0||list.some(q=>q.v<0));
    if(s.length<=n+1)return s;
    const tail=s.slice(n);return [...s.slice(0,n),{n:rest+' ('+tail.length+')',v:total(tail),c:tail,rest:true}];
  }
  function painter(f,path){
    const list=path[0]?.rest?path[0].c:f.items||[],order=tree(f)?(f.frames?list:[...list].sort((a,b)=>b.v-a.v)).map(i=>i.n):[],in1=path[0]?.rest?path[1]:path[0];
    const own=n=>{const i=order.indexOf(n);return rgb(i>=0&&i<hues.length?hues[i]:grey)};
    // Inside one part everything keeps its hue; larger is lighter.
    return (name,rank=0,of=1)=>in1?shade(own(in1.n),1.10-.62*(of>1?rank/(of-1):0)):own(name);
  }
  // Squarified: rows are added while they bring the tiles closer to squares. A part at zero keeps a hair of room.
  function tiles(list,x,y,w,h){
    const out=[],sum=total(list);if(!sum||w<=0||h<=0)return out;
    const k=w*h/sum;let rest=list.map(i=>({i,a:Math.max(i.v,sum*1e-4)*k}));
    while(rest.length){
      const side=Math.min(w,h),worst=r=>{const s=r.reduce((q,c)=>q+c.a,0);return Math.max(...r.map(c=>Math.max(side*side*c.a/(s*s),s*s/(side*side*c.a))))};
      let row=[rest[0]],n=1;while(n<rest.length&&worst([...row,rest[n]])<=worst(row)){row.push(rest[n]);n++}
      const s=row.reduce((q,c)=>q+c.a,0),t=s/side;let at=0;
      for(const c of row){const l=c.a/t;out.push(w>=h?{i:c.i,x,y:y+at,w:t,h:l}:{i:c.i,x:x+at,y,w:l,h:t});at+=l}
      if(w>=h){x+=t;w-=t}else{y+=t;h-=t}
      rest=rest.slice(n);
    }
    return out;
  }
  // Circles side by side: each goes to the free place nearest to the middle.
  function packed(list,wide){
    const placed=[];
    for(const i of list){
      const r=Math.sqrt(i.v);let best=null,least=Infinity;
      if(!placed.length)best=[0,0];
      else if(placed.length===1)best=[placed[0].r+r,0];
      else for(let a=0;a<placed.length;a++)for(let b=a+1;b<placed.length;b++){
        const p=placed[a],q=placed[b],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy),R=p.r+r,S=q.r+r;if(d>R+S||d<1e-9)continue;
        const t=(R*R-S*S+d*d)/(2*d),u=R*R-t*t;if(u<0)continue;const hh=Math.sqrt(u);
        for(const s of [1,-1]){const x=p.x+dx/d*t-s*dy/d*hh,y=p.y+dy/d*t+s*dx/d*hh;
          if(placed.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+r-1e-6*(o.r+r)))continue;
          const far=Math.hypot(x/wide,y);if(far<least){least=far;best=[x,y]}}
      }
      if(best)placed.push({i,x:best[0],y:best[1],r});
    }
    return placed;
  }
  // A figure that plays, at a place p between its moments (0 .. the last): every value between its two neighbours.
  // ease: the values glide out of one moment and settle into the next, as when it plays by itself.
  function at(f,p,ease){
    const fr=f.frames,i=Math.min(fr.length-2,Math.max(0,Math.floor(p))),u0=Math.min(1,Math.max(0,p-i)),u=ease?u0*u0*(3-2*u0):u0,a=fr[i],b=fr[i+1],mix=(x,y)=>x+(y-x)*u;
    if(f.kind==='scatter')return {...f,points:a.points.map((q,k)=>{const r=b.points[k];return {n:q.n,x:mix(q.x,r.x),y:mix(q.y,r.y),...(q.size||r.size?{size:mix(q.size||0,r.size||0)}:{})}})};
    return {...f,items:a.items.map((q,k)=>({n:q.n,v:mix(q.v,b.items[k].v)}))};
  }
  // What a playing figure reaches at any of its moments: its scale stays the same throughout, so a change is seen as one.
  function peak(f){
    if(!f.frames)return null;
    if(f.kind==='scatter'){const all=f.frames.flatMap(m=>m.points);return {xs:all.map(p=>p.x),ys:all.map(p=>p.y),size:Math.max(0,...all.map(p=>p.size||0))}}
    const values=f.frames.flatMap(m=>m.items.map(i=>i.v));return {high:Math.max(...values)||1,sum:Math.max(...f.frames.map(m=>total(m.items)))||1,values};
  }
  const nice=(span,n)=>{const p=10**Math.floor(Math.log10(span/n)),e=span/n/p;return (e<1.5?1:e<3.5?2:e<7.5?5:10)*p};
  let pen;
  const wide=(text,size,weight=500)=>{pen??=new OffscreenCanvas(8,8).getContext('2d');pen.font=weight+' '+size+'px '+getComputedStyle(document.body).fontFamily;return pen.measureText(text).width};

  // Names along an axis, in their order, each with the room it takes (lo..hi): the first and the last stay, one between
  // them only where it is clear of its neighbours. The two ends are given first: on the page, where the figure may stand
  // smaller than it was laid out while its names keep their size, they take their places and the others (free) give way.
  function apart(list,gap){
    const ends=list.length>1?[list[0],list.at(-1)]:list;for(const t of ends)t.end=true;if(list.length<3)return ends;
    const last=ends[1],out=[list[0]];for(const t of list.slice(1,-1))if(t.lo>=out.at(-1).hi+gap&&t.hi<=last.lo-gap)out.push(t);
    return [...ends,...out.slice(1)];
  }
  // px: how many units one page pixel takes.
  function layout(f,{form,path=[],w,h,px,say,show,own:lead}){
    // What the numbers are of stands over the figure, once, and has its line there; in a ring it stands in the middle.
    const unit=f.unit&&f.unit!=='%'&&f.unit!=='bytes'&&f.kind!=='scatter'?String(f.unit):'',full=h,line=unit?20*px:0;
    let over=0;const marks=[],texts=[],all=forms(f),top=peak(f),still=!!top;form=all.includes(form)?form:all[0];
    const open=inside(f,path),paint=painter(f,open.path),
      // One measure needs one colour: the subject's own for the largest, the same
      // hue held back for the rest. Many colours would promise a meaning they lack.
      ink=(()=>{if(!/^#[0-9a-f]{6}$/i.test(lead||''))return;const c=rgb(lead),top=Math.max(...c,.01);return c.map(v=>.06+v/top*.82)})(),measure=(i,at,list,high)=>ink&&!open.path.length?ink.map(v=>v*(first(i,at,high)?1:.60)+(first(i,at,high)?0:.05)):paint(i.n,at,list.length),first=(i,at,high)=>still?at===0:i.v>=high*.999,whole=tree(f)?total(open.list):0,gap=2.4*px;
    const share=v=>whole?v/whole:0;
    function mark(t,p,c,item,{alpha=1,quiet=false,weight}={}){marks.push({t,p:[...p,0,0,0,0,0,0].slice(0,6),c,alpha,quiet,item,weight});return marks.length-1}
    const item=(i,extra={})=>({name:i.n,value:i.v,share:share(i.v),path:[...open.path,...(extra.under||[]),i],opens:!!i.c?.length,node:i,...extra});
    const text=(s,x,y,o={})=>texts.push({text:s,x,y,ax:o.ax??-.5,ay:o.ay??-.5,size:o.size||15,weight:o.weight||500,dim:!!o.dim,mark:o.mark,sub:o.sub,free:!!o.free,alt:o.alt,room:o.room});
    // A name goes into its mark only if all of it fits there.
    function label(i,k,cx,cy,rw,rh,{corner}={}){
      const W=rw/px-12,H=rh/px-8,big=Math.max(13,Math.min(30,Math.sqrt(Math.max(0,W*H))*.15)),value=show(i.v);
      for(const s of [big,(big+13)/2,13]){
        if(wide(i.n,s,600)>W||H<s*1.15)continue;
        const two=H>s*1.2+s*.8+4&&wide(value,s*.78)<W;
        corner?text(i.n,cx-rw/2+6*px,cy+rh/2-5*px,{size:s,weight:600,mark:k,sub:two?value:'',ax:0,ay:0}):text(i.n,cx,cy,{size:s,weight:600,mark:k,sub:two?value:''});
        return true;
      }
      return false;
    }
    // The figure is laid out in what is left of its room and then moved down under that line, all of it alike.
    const titled=c=>{
      if(!line||middle||form==='table'||!marks.length)return c;const d=line/2,down=(p,...at)=>{for(const i of at)p[i]-=d};
      for(const m of marks)m.t===LINE||m.t===BAND?down(m.p,1,3):down(m.p,1);for(const t of texts)t.y-=d;
      if(c.columns)for(const q of c.columns)for(const r of q.rows)r.y-=d;if(c.frame)down(c.frame,1,3);
      let size=14;while(size>11&&wide(unit,size)>w/px)size--;let t=unit;while(t.length>6&&wide(t,size)>w/px)t=t.slice(0,-2).trimEnd()+'…';
      // Over its axis where there is one, else over the left edge of the marks.
      const left=c.frame?c.frame[0]:form==='bars'?Math.min(...marks.map(m=>m.p[0]-m.p[2])):-w/2,width=wide(t,size)*px;const x=Math.min(left,w/2-width),y=form==='bars'?Math.min(full/2-line*.45,Math.max(...marks.map(m=>m.p[1]+m.p[3]))+15*px):full/2-line*.45;
      // Over the names too, where they stand over their bars: always (over), or when the sentence takes their column (alt).
      texts.push({text:t,x,y:y+over,ax:0,ay:-.5,size,weight:500,dim:true,free:false,unit:true,...(form==='bars'&&!over?{alt:{x,y:y+38*px,ax:0,ay:-.5}}:{})});
      return {...c,h:full};
    };
    const middle=form==='rings'||form==='radial';if(unit&&!middle&&form!=='table')h-=line;
    if(form==='treemap'){
      const list=most(open.list,open.path.length?18:9,say.rest,still),grown=still?Math.sqrt(total(list)/top.sum):1;
      for(const g of tiles(list,-w*grown/2,-h*grown/2,w*grown,h*grown)){
        const at=list.indexOf(g.i),c=g.i.rest&&!open.path.length?rgb(grey):paint(g.i.n,at,list.length),X=g.x+gap/2,Y=-(g.y+gap/2),gw=g.w-gap,gh=g.h-gap,head=21*px;
        const room=g.i.c?.length>1&&gw>74*px&&gh>64*px&&!g.i.rest;
        if(!room){const k=mark(RECT,[X+gw/2,Y-gh/2,gw/2,gh/2],c,item(g.i));label(g.i,k,X+gw/2,Y-gh/2,gw,gh,{corner:true});continue}
        // A part with parts of its own: its name on top, its largest parts below.
        const own=mark(RECT,[X+gw/2,Y-gh/2,gw/2,gh/2],c,item(g.i),{alpha:.34,weight:.25});
        const full=g.i.n+'  '+show(g.i.v),s=14;if(wide(g.i.n,s,600)<gw/px-12)text(wide(full,s,600)<gw/px-12?full:g.i.n,X+6*px,Y-4*px,{size:s,weight:600,mark:own,ax:0,ay:0});
        const kids=most(g.i.c,Math.max(3,Math.min(14,Math.round(gw*gh/(px*px)/5200))),say.rest);
        for(const q of tiles(kids,X+2*px,-Y+head,gw-4*px,gh-head-2*px)){
          const r=kids.indexOf(q.i),k=mark(RECT,[q.x+q.w/2,-(q.y+q.h/2),q.w/2-gap/2,q.h/2-gap/2],shade(c,1.15-.5*(kids.length>1?r/(kids.length-1):0)),item(q.i,{under:[g.i]}));
          if(q.w>3*gap&&q.h>3*gap)label(q.i,k,q.x+q.w/2,-(q.y+q.h/2),q.w-gap,q.h-gap,{corner:true});
        }
      }
    }
    if(form==='rings'){
      const list=most(open.list,8,say.rest,still),two=list.some(i=>i.c?.length>1&&!i.rest),side=Math.min(150*px,w*.24),R=Math.min(h/2-6*px,w/2-side),r0=R*(two?.36:.58),r1=two?R*.68:R,names=[];let a=0;
      for(const [at,i] of list.entries()){
        const d=share(i.v)*TAU,c=i.rest&&!open.path.length?rgb(grey):paint(i.n,at,list.length),cut=q=>Math.min(d*.3,gap/q),k=mark(ARC,[r0,r1-gap/2,a+cut(r1)/2,a+d-cut(r1)/2],c,item(i));
        const mid=a+d/2,pc=Math.round(share(i.v)*100);
        if(pc>=4&&d*(r0+r1)/2>34*px)text(say.percent(pc),(r0+r1)/2*Math.sin(mid),(r0+r1)/2*Math.cos(mid),{size:14,weight:600,mark:k});
        if(share(i.v)>.018)names.push({i,k,mid});
        if(two&&i.c?.length>1&&!i.rest){let b=a;const kids=most(i.c,8,say.rest);for(const [n,q] of kids.entries()){const e=q.v/i.v*d;if(e*R>2.5*px)mark(ARC,[r1+gap/2,R,b+cut(R)/2,b+e-cut(R)/2],shade(c,1.1-.5*(kids.length>1?n/(kids.length-1):0)),item(q,{under:[i]}));b+=e}}
        a+=d;
      }
      // Names stand outside, on their own side, and make room for each other.
      for(const s of [1,-1]){
        const own=names.filter(n=>(Math.sin(n.mid)>=0?1:-1)===s).map(n=>({...n,y:Math.cos(n.mid)*(R+16*px)})).sort((p,q)=>q.y-p.y),step=20*px;
        for(let j=1;j<own.length;j++)own[j].y=Math.min(own[j].y,own[j-1].y-step);
        const low=own.length?own.at(-1).y+h/2-8*px:0;if(low<0)own.forEach(n=>{n.y-=low});
        for(const n of own){const room=w/2-R*Math.abs(Math.sin(n.mid))-14*px;let t=n.i.n;while(t.length>3&&wide(t,14)>room/px)t=t.slice(0,-2).trimEnd()+'…';text(t,s*(Math.max(R*Math.abs(Math.sin(n.mid)),Math.sqrt(Math.max(0,R*R-n.y*n.y)))+12*px),n.y,{size:14,mark:n.k,ax:s>0?0:-1})}
      }
      let size=Math.min(30,r0/px*.42);while(size>11&&wide(show(whole),size,600)*px>r0*1.55)size--;
      text(show(whole),0,0,{size,weight:600,sub:[open.node?open.node.n:say.whole,unit].filter(Boolean).join(say.comma||', ')});
    }
    if(form==='bubbles'){
      const list=most(open.list,open.path.length?22:14,say.rest,still),ps=packed(list,w/h),x0=Math.min(...ps.map(p=>p.x-p.r)),x1=Math.max(...ps.map(p=>p.x+p.r)),y0=Math.min(...ps.map(p=>p.y-p.r)),y1=Math.max(...ps.map(p=>p.y+p.r)),k=Math.min(w/(x1-x0),h/(y1-y0))*.985*(still?Math.sqrt(total(list)/top.sum):1);
      for(const p of ps){const at=list.indexOf(p.i),x=(p.x-(x0+x1)/2)*k,y=(p.y-(y0+y1)/2)*k,r=Math.max(0,p.r*k-gap/2),m=mark(DISC,[x,y,r],p.i.rest&&!open.path.length?rgb(grey):paint(p.i.n,at,list.length),item(p.i));label(p.i,m,x,y,r*1.56,r*1.1)}
    }
    if(form==='bars'||form==='radial'){
      const n=form==='radial'?7:Math.max(3,Math.min(12,Math.floor(h/(30*px)))),list=still||f.ordered&&open.list.length<=n+1?open.list:most(open.list,n,say.rest),high=f.unit==='%'&&!open.path.length?Math.max(100*(list.every(i=>i.v<=100)&&total(list)<=101?0:1),...list.map(i=>i.v),still?top.high:0):still?top.high:Math.max(...list.map(i=>i.v));
      if(form==='bars'){
        const step=Math.min(h/list.length,84*px),s=Math.min(21,Math.max(13,step/px*.34)),names=Math.max(...list.map(i=>wide(i.n,s)))*px+14*px,cut=names>w*.40,left=cut?0:names,right=Math.max(...(still?top.values:list.map(i=>i.v)).map(v=>wide(show(v),s,600)))*px+12*px,long=w-left-right,thick=cut?Math.min(step*.42,30*px):Math.min(step*.5,36*px),y0=(list.length-1)/2*step-(cut?s*.65*px:0),least=Math.min(0,...(still?top.values:list.map(q=>q.v))),reach=Math.max(high,0)-least||1,zero=-w/2+left+long*-least/reach;
        for(const [at,i] of list.entries()){
          const y=y0-at*step,l=Math.max(still||i.v===0?0:1.5*px,long*Math.abs(i.v)/reach),x=i.v<0?zero-l:zero,k=mark(RECT,[x+l/2,y,Math.max(l/2,px*.5),thick/2,1],i.rest&&!open.path.length?rgb(grey):measure(i,at,list,Math.max(...list.map(q=>q.v))),item(i));
          // Names too long for a column beside the bars would be cut short there: they stand over their bars instead, whole,
          // as wide as the figure (room: its right edge; the page sets them all in the size at which the longest fits, words.js).
          if(cut){over=s*1.3*px+4*px;text(i.n,Math.min(x,zero),y+thick/2+3*px,{size:s,mark:k,ax:0,ay:-1,room:w/2});text(show(i.v),x+l+8*px,y,{size:s,weight:600,mark:k,ax:0});continue}
          let t=i.n;while(t.length>3&&wide(t,s)*px>left-12*px)t=t.slice(0,-2).trimEnd()+'…';
          // Where the sentence would cover a name, the names stand over their own bars, each from its bar's start (alt, words.js).
          text(t,-w/2+left-9*px,y,{size:s,mark:k,ax:-1,alt:{x:Math.min(x,zero),y:y+thick/2+3*px,ax:0,ay:-1}});text(show(i.v),x+l+8*px,y,{size:s,weight:600,mark:k,ax:0});
        }
      }else{
        const R=Math.min(h/2,w/2)-4*px,step=Math.min((R*.80)/list.length,40*px),thick=step*.56;
        for(const [at,i] of list.entries()){
          const r=R-at*step,d=i.v/high*TAU*.75,k=mark(ARC,[r-thick,r,0,Math.max(d,.02)],measure(i,at,list,Math.max(...list.map(q=>q.v))),item(i));
          text(i.n+'  '+show(i.v),-8*px,r-thick/2,{size:Math.min(15,Math.max(13,step/px*.42)),mark:k,ax:-1});
        }
      }
    }
    if(unit&&form==='radial')text(unit,8*px,Math.min(h/2,w/2)-4*px-Math.min(h/2,w/2)*.98,{size:14,dim:true,ax:-.5});
    if(form==='lines'){
      const xs=f.series.flatMap(s=>s.points.map(p=>p[0])),ys=f.series.flatMap(s=>s.points.map(p=>p[1])),a=Math.min(...xs),b=Math.max(...xs),top=Math.max(...ys),bottom=Math.min(...ys),from=bottom>=0&&bottom<top*.62?0:bottom;
      const ends=f.series.length>1?Math.min(w*.26,Math.max(...f.series.map(s=>wide(s.name,14,600)))*px+14*px):8*px,st=nice((top-from)||1,4),lo=Math.floor(from/st)*st,hi=Math.ceil(top/st)*st,left=Math.max(wide(show(hi),13),wide(show(lo),13))*px+12*px,x0=-w/2+left,x1=w/2-ends,yy0=-h/2+24*px,yy1=h/2-10*px;
      const X=v=>x0+(v-a)/((b-a)||1)*(x1-x0),Y=v=>yy0+(v-lo)/((hi-lo)||1)*(yy1-yy0);
      const steps=[];for(let v=lo;v<=hi+st*.01;v+=st){mark(LINE,[x0,Y(v),x1,Y(v),.5*px],rgb('#8a8880'),null,{alpha:.42,quiet:true,weight:.02});steps.push({v,lo:Y(v)-7.5*px,hi:Y(v)+7.5*px})}
      for(const {v,end} of apart(steps,2*px))text(show(v),x0-8*px,Y(v),{size:13,dim:true,ax:-1,free:!end});
      const ticks=[...new Set([a,...Array.from({length:3},(_,i)=>{const t=a+(b-a)*(i+1)/4;return xs.reduce((p,q)=>Math.abs(q-t)<Math.abs(p-t)?q:p)}),b])];
      const named=ticks.sort((p,q)=>p-q).map(t=>{const s=String(f.years===false?show(t):t),W=wide(s,13)*px;return {t,s,W,ax:a===b?-.5:t===a?0:t===b?-1:-.5}});
      // Where even the first and the last have no room side by side, each stands under its own end, half outside.
      if(named.length>1&&named[0].W+named.at(-1).W+8*px>x1-x0)for(const q of named)q.ax=-.5;
      for(const q of named){q.lo=X(q.t)+q.ax*q.W;q.hi=q.lo+q.W}
      for(const q of apart(named,8*px))text(q.s,X(q.t),yy0-8*px,{size:13,dim:true,ay:0,ax:q.ax,free:!q.end});
      const tags=[];
      for(const [n,s] of f.series.entries()){
        const c=rgb(hues[n]||grey);
        for(let i=1;i<s.points.length;i++){
          const p=s.points[i-1],q=s.points[i],it={series:n};
          // The area under a line says how much there is only when it stands on nought.
          if(f.series.length===1&&lo===0)mark(BAND,[X(p[0]),(Y(p[1])+yy0)/2,X(q[0]),(Y(q[1])+yy0)/2,Y(p[1])-yy0,Y(q[1])-yy0],c,null,{alpha:.26,quiet:true,weight:.5});
          mark(LINE,[X(p[0]),Y(p[1]),X(q[0]),Y(q[1]),1.4*px],c,it,{weight:3});
        }
        const e=s.points.at(-1);tags.push({s,y:Y(e[1]),n});
      }
      if(f.series.length>1){tags.sort((p,q)=>q.y-p.y);for(let i=1;i<tags.length;i++)tags[i].y=Math.min(tags[i].y,tags[i-1].y-18*px);for(const t of tags)text(t.s.name,x1+9*px,t.y,{size:14,weight:600,ax:0,key:t.n})&&0}
      const columns=[...new Set(xs)].sort((p,q)=>p-q).map(x=>({x,at:X(x),rows:f.series.map((s,n)=>({n,name:s.name,p:s.points.find(p=>p[0]===x)})).filter(r=>r.p).map(r=>({name:r.name,value:r.p[1],y:Y(r.p[1]),color:hues[r.n]||grey}))}));
      return titled({form,all,marks,texts,columns,frame:[x0,yy0,x1,yy1],path:[],w,h,px});
    }
    if(form==='scatter'){
      const xs=still?top.xs:f.points.map(p=>p.x),ys=still?top.ys:f.points.map(p=>p.y),pad=(l,r)=>[l-(r-l)*.06,r+(r-l)*.06],[a,b]=pad(Math.min(...xs),Math.max(...xs)),[c,d]=pad(Math.min(...ys),Math.max(...ys)),left=64*px,x0=-w/2+left,y0=-h/2+50*px,x1=w/2-10*px,y1=h/2-24*px,X=v=>x0+(v-a)/((b-a)||1)*(x1-x0),Y=v=>y0+(v-c)/((d-c)||1)*(y1-y0),big=still?top.size:Math.max(...f.points.map(p=>p.size||0));
      for(const [s,e,at,vertical] of [[a,b,X,false],[c,d,Y,true]]){const st=nice((e-s)||1,4),steps=[];for(let v=Math.ceil(s/st)*st+0;v<=e;v=Math.round((v+st)/st)*st+0){const t=show(v,''),W=vertical?15*px:wide(t,13)*px;steps.push({v,t,lo:at(v)-W/2,hi:at(v)+W/2});if(vertical)mark(LINE,[x0,at(v),x1,at(v),.5*px],rgb('#8a8880'),null,{alpha:.36,quiet:true,weight:.02})}
        for(const {v,t,end} of apart(steps,vertical?2*px:8*px))vertical?text(t,x0-8*px,at(v),{size:13,dim:true,ax:-1,free:!end}):text(t,at(v),y0-8*px,{size:13,dim:true,ay:0,free:!end})}
      text(f.y,x0,y1+20*px,{size:14,ax:0,dim:true});text(f.x,x1,-h/2+9*px,{size:14,ax:-1,dim:true});
      for(const p of [...f.points].sort((q,r)=>(r.size||0)-(q.size||0))){const r=(big?5+15*Math.sqrt((p.size||0)/big):6)*px,k=mark(DISC,[X(p.x),Y(p.y),r],rgb(hues[0]),{name:p.n,dot:true,rows:[[f.x,show(p.x,'')],[f.y,show(p.y,'')],...(p.size?[[f.sizeName||'',show(p.size,'')]]:[])]},{weight:2});text(p.n,X(p.x)+r+6*px,Y(p.y),{size:13,ax:0,mark:k,free:true})}
    }
    if(form==='flow'){
      const names=[...new Set(f.links.flatMap(l=>[l.from,l.to]))],level=new Map(names.map(n=>[n,0]));
      for(let i=0;i<names.length;i++)for(const l of f.links)if(level.get(l.to)<=level.get(l.from)&&level.get(l.from)+1<names.length)level.set(l.to,level.get(l.from)+1);
      const last=Math.max(...level.values())||1,sumOf=(n,k)=>f.links.filter(l=>l[k]===n).reduce((s,l)=>s+l.v,0),nodes=new Map(names.map(n=>[n,{n,v:Math.max(sumOf(n,'from'),sumOf(n,'to')),l:level.get(n),i:0,o:0}])),cols=Array.from({length:last+1},(_,i)=>[...nodes.values()].filter(n=>n.l===i));
      const space=20*px,k=Math.min(...cols.filter(c=>c.length).map(c=>(h-space*(c.length-1))/c.reduce((s,n)=>s+n.v,0))),thick=11*px,side=Math.min(w*.2,130*px);
      cols.forEach((c,i)=>{c.sort((p,q)=>q.v-p.v);let y=(c.reduce((s,n)=>s+n.v*k,0)+space*(c.length-1))/2;for(const n of c){n.x=-w/2+(i===0?side:0)+(w-side*2-thick)*(i/last)+(i===0?0:side);n.top=y;y-=n.v*k+space}});
      const order=[...nodes.values()].sort((p,q)=>p.l-q.l||q.v-p.v);
      for(const [i,n] of order.entries()){n.c=rgb(hues[i]||grey);const m=mark(RECT,[n.x+thick/2,n.top-n.v*k/2,thick/2,Math.max(n.v*k/2,px)],n.c,{name:n.n,value:n.v,share:0,dot:true,node:n});n.mark=m;
        const edge=n.l===0?-1:n.l===last?1:0;text(n.n,n.x+(edge<0?-8*px:thick+8*px),n.top-n.v*k/2,{size:14,weight:600,ax:edge<0?-1:0,mark:m,sub:n.v*k>30*px||edge?show(n.v):''})}
      for(const l of [...f.links].sort((p,q)=>q.v-p.v)){const p=nodes.get(l.from),q=nodes.get(l.to),t=l.v*k,y0=p.top-p.o-t/2,y1=q.top-q.i-t/2;p.o+=t;q.i+=t;mark(BAND,[p.x+thick+px,y0,q.x-px,y1,t,t],p.c,{name:l.from+' → '+l.to,value:l.v,share:l.v/(p.v||1),dot:true},{alpha:.46})}
    }
    return titled({form,all,marks,texts,path:open.path,node:open.node,w,h,px});
  }
  // Which mark lies under a point; small marks are easier to catch than they look.
  function hit(c,x,y){
    const near=c.px*6;let best=-1,least=Infinity;
    c.marks.forEach((m,i)=>{
      if(!m.item||m.item.series!==undefined)return;const p=m.p;let d;
      if(m.t===RECT){const ax=Math.abs(x-p[0])-p[2],ay=Math.abs(y-p[1])-p[3];d=Math.max(ax,ay)+(m.alpha<.9?c.px*.5:0)}
      else if(m.t===ARC){const r=Math.hypot(x,y),a=(Math.atan2(x,y)+TAU)%TAU;d=Math.max(p[0]-r,r-p[1],a<p[2]?(p[2]-a)*r:a>p[3]?(a-p[3])*r:-1)}
      else if(m.t===DISC)d=Math.hypot(x-p[0],y-p[1])-Math.max(p[2],m.item.dot?c.px*12:0);
      else if(m.t===BAND){if(x<p[0]||x>p[2])return;const u=(x-p[0])/(p[2]-p[0]),s=u*u*(3-2*u);d=Math.abs(y-(p[1]+(p[3]-p[1])*s))-(p[4]+(p[5]-p[4])*s)/2}
      else return;
      // The innermost of nested marks wins.
      if(d<near){const v=d<=0?-1/(m.t===RECT?p[2]*p[3]:1):d;if(v<least){least=v;best=i}}
    });
    return best;
  }
  const column=(c,x,y)=>!c.columns||x<c.frame[0]-c.px*20||x>c.frame[2]+c.px*20||y<c.frame[1]-c.px*20||y>c.frame[3]+c.px*20?null:c.columns.reduce((p,q)=>Math.abs(q.at-x)<Math.abs(p.at-x)?q:p);
  // Every number, readable without pointing at anything.
  function rows(f,path=[]){
    if(f.kind==='lines'){const xs=[...new Set(f.series.flatMap(s=>s.points.map(p=>p[0])))].sort((a,b)=>a-b);return {head:['',...f.series.map(s=>s.name)],rows:xs.map(x=>[String(x),...f.series.map(s=>s.points.find(p=>p[0]===x)?.[1])])}}
    if(f.kind==='scatter')return {head:['',f.x,f.y],rows:f.points.map(p=>[p.n,p.x,p.y])};
    if(f.kind==='flow')return {head:['',''],rows:f.links.map(l=>[l.from+' → '+l.to,l.v])};
    const {list}=inside(f,path),sum=total(list);return {head:['','','%'],rows:[...list].sort((a,b)=>b.v-a.v).map(i=>[i.n,i.v,sum?Math.round(i.v/sum*1000)/10:0]),share:true};
  }
  return {layout,at,peak,hit,column,forms,inside,rows,tiles,packed,hues,types:{RECT,ARC,DISC,LINE,BAND}};
})();
if(typeof module!=='undefined')module.exports=Figures;
