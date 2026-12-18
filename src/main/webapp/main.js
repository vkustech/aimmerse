'use strict';
// The conductor. It decides only when: what comes next is already chosen and
// made. Nothing here waits for a model while something is on the screen.
(()=>{
  const $=id=>document.getElementById(id),input=$('line'),form=$('form'),send=$('send');
  // Every word of the page, in each language it speaks (tongues.js).
  const tongues=self.flowTongues;
  let tongue,words,number,line,cast;
  // The page speaks the language of the last line.
  function speak(to){
    if(to===tongue)return;
    tongue=to;words=tongues[to];document.documentElement.lang=to;
    input.ariaLabel=words.say;send.ariaLabel=words.send;
    number=new Intl.NumberFormat(to,{maximumFractionDigits:2});line?.speak(words);cast?.redraw();
    try{localStorage.tongue=to}catch{}
  }
  let before;try{before=localStorage.tongue}catch{}
  speak(Object.hasOwn(tongues,before||'')?before:/^ru/i.test(navigator.language)?'ru':'en');
  const stage=makeStage($('stage'),window.SHAPE_HELPERS);
  if(!stage){$('air').textContent='WebGL 2 is needed to show the flow.';return}
  line=makeLine($('traffic'),$('doing'),$('ahead'),words);
  const post=(path,body)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

  // What the viewer has gathered stays with them through the whole flow, and
  // every change is told to the models.
  const act=(kind,more={})=>post('act',{kind,id:now?.step?.id,...more}).then(r=>r.ok?r.json():Promise.reject(Error(r.status)));
  function gathering(){
    const corner=$('basket');let held=[];
    try{held=JSON.parse(localStorage.basket||'[]').filter(i=>i.id&&i.name)}catch{}
    const changed=(kind,t)=>{
      try{localStorage.basket=JSON.stringify(held)}catch{}
      draw();cast?.marks();
      act(kind,{thing:t.id,basket:held}).catch(()=>{});
    };
    function draw(){
      corner.hidden=!held.length||!!now?.step?.card?.basket;document.body.classList.toggle('carrying',!corner.hidden);
      const priced=held.filter(i=>i.price!==undefined),text=words.basket+': '+held.reduce((s,i)=>s+i.count,0)+(priced.length?' · '+money(priced.reduce((s,i)=>s+i.price*i.count,0),priced[0].currency):'');
      if(corner.textContent!==text)corner.textContent=text;
    }
    const find=t=>held.find(i=>i.id===t.id);
    const take=t=>{const same=find(t);if(same)same.count++;else held.push({id:t.id,name:t.name,price:t.price,currency:t.currency,href:t.href,picture:t.picture,count:1});changed('took',t)};
    take.less=t=>{const same=find(t);if(!same)return;if(!--same.count)held=held.filter(i=>i!==same);changed('removed',t)};
    // Emptying can be taken back until something else is gathered.
    take.clear=()=>{take.last=held;held=[];changed('removed',{id:'everything'})};
    take.undo=()=>{held=take.last||[];take.last=null;changed('took',{id:'everything back'})};
    take.count=t=>find(t)?.count||0;take.draw=draw;
    Object.defineProperty(take,'items',{get:()=>held});
    corner.onclick=e=>{e.stopPropagation();jump(act('basket',{basket:held}))};
    return take;
  }
  const money=(v,currency)=>new Intl.NumberFormat(tongue,{style:'currency',currency,currencyDisplay:'narrowSymbol',maximumFractionDigits:v%1?2:0}).format(v);
  // The viewer goes somewhere by hand: forget what was waiting, go at once.
  function jump(done){
    queue=[];if(coming){stage.drop(coming.thing);coming=null}
    impatient=true;paused=false;stage.hurry();
    done.then(r=>{if(r?.ok===false)impatient=false},()=>{impatient=false});
  }
  const openThing=(step,t)=>jump(act('open',{id:step.id,thing:t.id}));
  // Close what was opened and return to where it was opened from, be it a place
  // or a thought, with everything as it was left.
  const back=()=>{
    if(now?.step?.chart?.path.length){openPart(now.step,now.step.chart.path.slice(0,-1));return true}
    if(!now?.step?.card)return false;
    const i=past.findLastIndex(s=>!s.card);
    if(i<0){impatient=true;return true}
    const from=past[i];past.length=i;
    act('back',{id:from.id}).catch(()=>{});
    queue=queue.filter(s=>!s.again);queue.unshift({...from,again:true});impatient=true;
    return true;
  };
  back.to=()=>past.findLast(s=>!s.card)?.focus||'';
  // A button that a model has made. Its words are shown as the viewer's own.
  const press=(step,i)=>{
    const action=step.card.actions[i];if(!action)return;
    queue=[];spoken={text:action.label};stage.hurry();log.said={at:performance.now(),text:action.label};
    act('press',{id:step.id,index:i}).catch(()=>line.link(false));
  };
  press.open=openThing;
  async function order(step){
    if(step.order?.busy)return;
    step.order={busy:true};
    try{const {link}=await act('order',{id:step.id,basket:taking.items});if(!link)throw Error();step.order={link}}
    catch{step.order={failed:true}}
  }
  // Another view of a place. The same crowd becomes the new things at once.
  async function view(step){
    const at={...step.at},mine=step.turn=(step.turn||0)+1;
    try{
      const res=await post('browse',{id:step.id,...at});
      if(!res.ok)throw Error(res.status);
      const {things}=await res.json();
      if(step.turn!==mine)return;
      const next={...step,things,image:null,loading:null};
      await gather(next);
      if(step.turn!==mine||!next.image)return;
      Object.assign(step,{things:next.things,spots:next.spots,image:next.image,cell:next.cell,view:(step.view||0)+1,fresh:true});
    }catch{line.mark('data',1)}
  }
  const melt=makeMelt();
  const steps=new Map(),past=[];let queue=[],now=null,coming=null,impatient=false,spoken=null,typedAt=null,era=0;
  const log=window.flowLog={steps:[],gaps:[],said:null,state:()=>({now:now?.step?.id,explored:!!now?.explored,impatient,coming:coming?.step?.id,walk:now?.step?.walk&&{at:now.step.walk.at,over:now.step.walk.over,back:!!now.step.walk.back,ready:now.step.walk.ready===undefined?"?":!!now.step.walk.ready},queue:queue.map(s=>({id:s.id,detail:!!s.detail,image:!!s.image,settled:settled(s),visible:visible(s),again:!!s.again}))})};
  // A short trail of what the server did to the queue, for whoever looks into the page.
  const trail=(...e)=>{(log.trail??=[]).push(e);if(log.trail.length>60)log.trail.shift()};
  const held=()=>holding&&!holding.dragging&&performance.now()-holding.at>320||paused;
  let holding=null,paused=false;
  const taking=gathering();
  cast=makeWords($('air'),stage,{format:v=>number.format(v),onDoor:()=>{impatient=true},onOffer:(step,i)=>{act('offer',{index:i,id:step.id}).catch(()=>{});impatient=true},money,
    onThing:openThing,onTake:taking,onView:view,onForm:(step,f)=>{step.shown={...step.shown,form:f};redraw(step);act('turned').catch(()=>{})},onUp:(step,n)=>openPart(step,step.chart.path.slice(0,n)),onOpen:(step,v)=>{if(step.mechanism){if(!!step.bare===!v)return;step.bare=!v;step.fresh=true}else{stage.open(v);wear()}step.linger=stage.rest+2;act('turned').catch(()=>{})},edited:step=>C.edited(C.imageFor(C.worn(look,step),{paper:face.paper})),sheet:step=>makeSheet(step,{say:words,money,number:v=>number.format(v),basket:taking,press,back,order}),say:new Proxy({},{get:(_,k)=>words[k]})});

  async function fetchPicture(id){
    const res=await fetch('photo/'+id);
    if(!res.ok)throw Error(res.status);
    const blob=await res.blob();line.mark('data',blob.size);
    return createImageBitmap(blob);
  }
  // A logo is shown as a sign: on a light plate of its own, with room around it,
  // so that dark lettering never sinks into the dark stage.
  function plate(image){
    const pad=Math.round(Math.max(image.width,image.height)*.16),w=image.width+pad*2,h=Math.max(image.height+pad*2,Math.round(w/2.2)),c=new OffscreenCanvas(w,h),x=c.getContext('2d');
    x.fillStyle='#f3f1ec';x.beginPath();x.roundRect(0,0,w,h,Math.round(pad*.6));x.fill();x.drawImage(image,pad,(h-image.height)/2);image.close?.();
    return createImageBitmap(c);
  }
  // The subject's outline, if there is one. The picture does not wait for it long.
  const outline=(id,part,most=2500)=>Promise.race([fetchPicture(id+'/mask'+(part?'?part='+part.map(v=>v.toFixed(3)).join(','):'')).catch(()=>null),new Promise(r=>setTimeout(r,most,null))]);
  // A mask that shreds its subject (branches, grass, lace) does not step forward:
  // its edge is long for what it encloses. The picture then stays whole.
  function shredded(mask){
    if(!mask)return false;
    const w=160,h=Math.max(8,Math.round(w*mask.height/mask.width)),c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});
    x.drawImage(mask,0,0,w,h);const d=x.getImageData(0,0,w,h).data,on=i=>d[i*4]>128;let area=0,edge=0;
    for(let y=1;y<h-1;y++)for(let q=1;q<w-1;q++){const i=y*w+q;if(!on(i))continue;area++;if(!on(i-1)||!on(i+1)||!on(i-w)||!on(i+w))edge++}
    return area>0&&edge*edge/(4*Math.PI*area)>14;
  }
  // In a painting one figure is wanted, not all that is painted: its own outline
  // is cut within its area. What has none steps out as a soft medallion.
  // An outline that fills its whole box is no outline: the box itself would step out.
  function boxy(mask,[a,b,c,d]){
    const x=new OffscreenCanvas(48,48).getContext('2d',{willReadFrequently:true});x.drawImage(mask,0,0,48,48);const p=x.getImageData(0,0,48,48).data;let on=0,all=0;
    for(let r=Math.floor(b*48);r<Math.ceil((b+d)*48);r++)for(let q=Math.floor(a*48);q<Math.ceil((a+c)*48);q++){all++;if(p[(r*48+q)*4]>128)on++}
    return all>0&&on/all>.8;
  }
  const figure=async(id,part,w,h)=>await outline(id,part,6000).then(m=>m&&!boxy(m,part)?m:null)||(()=>{const c=new OffscreenCanvas(360,Math.round(360*h/w)),x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);
    x.translate((part[0]+part[2]/2)*c.width,(part[1]+part[3]/2)*c.height);x.scale(part[2]/2*c.width,part[3]/2*c.height);const g=x.createRadialGradient(0,0,.72,0,0,1);g.addColorStop(0,'#fff');g.addColorStop(1,'#000');x.fillStyle=g;x.beginPath();x.arc(0,0,1,0,7);x.fill();return c.transferToImageBitmap()})();
  // Goods are cut out on another thread; without it, here.
  let knife=null;const knives=new Map();
  try{knife=new Worker('things.js');knife.onmessage=({data:{id,part}})=>{knives.get(id)?.(part);knives.delete(id)};knife.onerror=()=>{for(const done of knives.values())done(null);knives.clear();knife=null}}catch{}
  const cutOff=(image,mask)=>knife?new Promise(done=>{const id=++cutOff.last;knives.set(id,done);setTimeout(()=>{if(knives.delete(id))done(null)},8000);knife.postMessage({id,image,mask})}):Promise.resolve(null);
  cutOff.last=0;
  async function gather(step){
    if(step.image||step.loading)return;
    step.loading='things';
    if(step.place)step.things=step.things.slice(0,grid().size);if(step.card?.basket){step.heap=true;step.things=step.things.filter(t=>t.picture)}
    const got=await Promise.allSettled(step.things.map(async t=>{const [image,mask]=await Promise.all([fetchPicture(t.picture),outline(t.picture)]);return {image,mask}}));
    step.things=step.things.filter((t,i)=>got[i].status==='fulfilled');
    if(step.things.length){
      const ready=got.filter(g=>g.status==='fulfilled').map(g=>g.value);
      await Promise.all(ready.map(async v=>{v.part=await cutOff(v.image,v.mask)}));
      const {canvas,spots,cell}=arrange(ready,step.place?'place':step.heap?'heap':'');
      step.spots=spots;step.cell=cell[0];step.image={id:'things',bitmap:canvas,cut:true};
    }else delete step.things;
    step.loading=null;
  }
  // The Earth for a step. If the map cannot be had, the step goes on without it.
  function chart(step){
    if(step.atlas||step.charting)return;
    step.charting=atlas.build(step.map,{seen:n=>line.mark('data',n),language:tongue}).then(a=>{step.atlas=a},()=>{step.map=null;step.lost=true}).finally(()=>{step.charting=null});
  }
  // Layers are cut on another thread. Without them a picture simply stays whole.
  const cutter=new Worker('scene.js'),cuts=new Map();
  cutter.onmessage=({data:{id,made}})=>{cuts.get(id)?.(made||null);cuts.delete(id)};cutter.onerror=()=>{for(const done of cuts.values())done(null);cuts.clear()};
  // `area`: the outline was cut within the part's box only; where the box cut it, it melts.
  const layered=(image,mask,photo,area=false)=>new Promise(done=>{const id=++layered.last;cuts.set(id,done);setTimeout(()=>{cuts.delete(id);done(null)},6000);cutter.postMessage({id,image,mask,part:photo.part,small:!!photo.work,grounded:!photo.plain&&!photo.work,area})});layered.last=0;
  // The strokes of a picture are measured on another thread, and join it when ready.
  const measurer=new Worker('lines.js'),measures=new Map();let measured=0;
  measurer.onmessage=({data:{id,made}})=>{measures.get(id)?.(made||null);measures.delete(id)};
  const flowRound=(scene,ratio,kind)=>new Promise(done=>{const id=++measured;measures.set(id,done);measurer.postMessage({id,rim:scene.rim,part:scene.part,ratio,kind})});
  const strokesOf=(image,kind,soft)=>new Promise(done=>{const id=++measured;measures.set(id,done);measurer.postMessage({id,image,kind,soft})});
  const riverOf=s=>{const w=C.worn(look,s),r=w.river;if(w.manner==='blocks')return 'grid';return r&&r!=='auto'?r:s.river||'silk'};
  // A detail is cut from the larger copy, and its outline from the outline of the whole.
  async function detail(photo){
    const [c0,c1,cw,ch]=photo.crop,[big,mask]=await Promise.all([fetchPicture(photo.id+'/large').catch(()=>fetchPicture(photo.id)),outline(photo.id)]);
    const cut=(image,smooth)=>{const x=Math.round(c0*image.width),y=Math.round(c1*image.height),w=Math.max(8,Math.round(cw*image.width)),h=Math.max(8,Math.round(ch*image.height));
      return createImageBitmap(image,x,y,Math.min(w,image.width-x),Math.min(h,image.height-y),smooth?{resizeQuality:'high'}:{})};
    log.detail={w:big.width,h:big.height,crop:photo.crop};const out=await Promise.all([cut(big,true),mask&&cut(mask)]);big.close?.();mask?.close?.();
    // A mask that covers almost all of the detail has no subject within it.
    return out;
  }
  async function picture(step){
    if(step.map)return chart(step);
    if(step.things){if(step.things.length)return gather(step);return}
    const photo=step.photo;
    if(!photo||step.image?.id===photo.id||step.loading===photo.id)return;
    const form=step.form||step.build||step.shape||step.model||step.fig;
    step.loading=photo.id;
    try{
      const [bitmap,mask]=photo.logo?[await fetchPicture(photo.id).then(plate),null]:photo.crop?await detail(photo):await Promise.all([fetchPicture(photo.id),(photo.work&&photo.part?outline(photo.id,photo.part,6000).then(m=>m&&!boxy(m,photo.part)?m:null).then(m=>m||outline(photo.id)):outline(photo.id))]);
      const scene=photo.part!==false&&(mask||photo.work&&photo.part)&&!form&&!shredded(mask)?await layered(bitmap,mask,photo).catch(()=>null):null;
      if(step.photo?.id===photo.id){const own=step.image={id:photo.id,bitmap,mask,scene,around9:C.surround(pixels(bitmap,mask,scene),step.world?.air),frame:photo.work&&!photo.logo?frameOf(bitmap,riverOf(step)):undefined};if(!form)strokesOf(bitmap,riverOf(step),!photo.work).then(l=>{own.lines=l});if(scene?.rim?.length>40)flowRound(scene,bitmap.width/bitmap.height,riverOf(step)).then(l=>{own.around=l})}
    }catch(error){if(photo.crop)console.warn('detail',error?.message);if(step.photo?.id===photo.id)step.photo=null}
    finally{if(step.loading===photo.id)step.loading=null}
  }
  // A painting is framed by thin threads of the river in its present style,
  // tinted by the painting's own edge.
  function frameOf(image,kind){
    const N=Lines.N,straight=kind==='lattice'||kind==='grid',S=kind==='rings'?7:5,ratio=image.width/image.height,data=new Float32Array((N+1)*S*4);
    const amp={silk:.006,waves:.016,vortex:.011,storm:.019,rings:0,lattice:0,grid:0}[kind]??.007,often=kind==='waves'?9:kind==='storm'?13:6;
    const x=new OffscreenCanvas(16,16).getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,16,16);const d=x.getImageData(0,0,16,16).data,c=[0,0,0];let n=0;
    for(let i=0;i<256;i++){const q=i%16,r=i>>4;if(q&&q<15&&r&&r<15)continue;for(let j=0;j<3;j++)c[j]+=((d[i*4+j]/255)**2.2);n++}
    const l=(.2126*c[0]+.7152*c[1]+.0722*c[2])/n||.001,tone=c.map(v=>Math.min(1.1,v/n*Math.min(6,Math.max(1,.32/l))));
    for(let s=0;s<S;s++){
      const off=.012+s*.010,w=ratio/2+off,h=.5+off,per=4*(w+h),ph=s*1.7+.4;
      for(let k=0;k<N;k++){
        const g=(k/(N-1)*per+s*per*.17)%per;let px,py,nx,ny;
        if(g<2*w){px=-w+g;py=-h;nx=0;ny=-1}else if(g<2*w+2*h){px=w;py=-h+g-2*w;nx=1;ny=0}else if(g<4*w+2*h){px=w-(g-2*w-2*h);py=h;nx=0;ny=1}else{px=-w;py=h-(g-4*w-2*h);nx=-1;ny=0}
        const wave=amp*(Math.sin(g*often+ph)+(kind==='storm'?.6*Math.sin(g*23+ph*3):0));
        data.set([px+nx*wave,py+ny*wave,.032+off,1],(s*(N+1)+k)*4);
      }
      data.set([...tone.map(v=>v*(.8+.1*s)),s/S],(s*(N+1)+N)*4);
    }
    return {data,n:S,points:N,straight:true,frame:true,ratio};
  }
  // What the picture has around its subject, read off its own pixels.
  function pixels(image,mask,scene){
    const back=scene?.back;
    if(back?.data)return (u,v)=>{const i=(Math.min(back.height-1,v*back.height|0)*back.width+Math.min(back.width-1,u*back.width|0))*4,d=back.data;return [d[i],d[i+1],d[i+2]]};
    const c=new OffscreenCanvas(48,36),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,48,36);const p=x.getImageData(0,0,48,36).data;let m=null;
    if(mask){x.drawImage(mask,0,0,48,36);m=x.getImageData(0,0,48,36).data}
    return (u,v)=>{const i=(Math.min(35,v*36|0)*48+Math.min(47,u*48|0))*4;return m&&m[i]>110?null:[p[i],p[i+1],p[i+2]]};
  }
  const built=s=>s.fig&&s.fig.kind!=='share'||s.mechanism;
  const settled=s=>s.things?!!s.image&&s.image.id==='things':(s.photo===null||s.image&&s.image.id===s.photo?.id||built(s)&&s.from==='hand')&&(!s.form||s.shape)&&(!s.build||s.model)&&(!s.mech||s.mechanism)&&(!s.map||s.atlas)&&(s.done||built(s)&&s.from==='hand');
  // ---- numbers. The layout belongs to the step; another form or part is a new one.
  const amounts=(f,unit=f.unit)=>v=>{
    if(unit==='bytes'){const i=Math.min(4,Math.max(0,Math.floor(Math.log(Math.max(1,v))/Math.log(1024))));return number.format(Number((v/1024**i).toPrecision(3)))+' '+words.bytes[i]}
    const t=Math.abs(v)>=1e5?new Intl.NumberFormat(tongue,{notation:'compact',maximumSignificantDigits:3}).format(v):number.format(v);return unit==='%'?t+' %':t;
  };
  function chartOf(s){
    if(!s.fig||s.fig.kind==='share')return;
    const key=[s.shown?.form,(s.shown?.path||[]).map(n=>n.n).join('/'),Math.round(innerWidth/40),Math.round(innerHeight/40),tongue].join('|');
    if(s.chart?.key!==key){const show=amounts(s.fig);s.fig.show=(v,u)=>u===undefined?show(v):amounts(s.fig,u)(v);s.chart=Object.assign(Figures.layout(s.fig,{form:s.fig.form,...s.shown,...stage.frame(),own:s.color,say:words,show:s.fig.show}),{key})}
    return s.chart;
  }
  function redraw(step){step.fresh=true;step.view=(step.view||0)+1;keep(step);cast.tip()}
  // Whoever is looking at the numbers is not hurried on.
  function keep(step,more=9){if(now?.step===step)step.linger=Math.max(step.linger||0,stage.rest+more-(reading({...step,linger:0})/1000))}
  function openPart(step,path){step.shown={...step.shown,path};redraw(step);const names=path.map(n=>n.n).join('/');act('part',{thing:names}).catch(()=>{})}
  function point(x,y,press){
    const s=now?.step,c=s?.chart;if(!c||stage.busy||c.form==='table')return false;
    const t=stage.touch(x,y);if(!t)return false;
    stage.light(t.index);
    if(t.item){
      keep(s);const k=t.item,unit=s.fig.unit&&!['bytes','%'].includes(s.fig.unit)?' '+s.fig.unit:'';
      cast.tip(x,y,k.rows?[[k.name,''],...k.rows.map(([n,v])=>[v,n])]:[[s.fig.show(k.value)+unit,k.name],...(k.share&&k.share<.9995?[[number.format(Math.round(k.share*1000)/10)+' %',k.dot?'':words.whole]]:[])]);
      if(press){if(k.opens)openPart(s,k.path);else if(k.path||k.name){const names=(k.path||[{n:k.name}]).map(n=>n.n).join('/');cast.ring(x,y);act('part',{thing:names,index:1}).catch(()=>{})}}
      return true;
    }
    if(t.column){
      keep(s);const q=t.column,top=stage.onShape([q.at,c.frame[3],0]),low=stage.onShape([q.at,c.frame[1],0]),unit=s.fig.unit&&s.fig.unit!=='%'&&s.fig.unit!=='bytes'?' '+s.fig.unit:'';
      cast.tip(x,y,[[String(q.x),''],...q.rows.map(r=>[s.fig.show(r.value)+unit,c.columns[0].rows.length>1||q.rows.length>1?r.name:'',r.color])],null,top&&low&&[top[0],top[1],low[1]-top[1]]);return true;
    }
    cast.tip();if(press&&c.path.length){openPart(s,c.path.slice(0,-1));return true}
    return false;
  }
  // ---- a walk through one picture. The part in front goes back into it, the
  // next one steps out with a sentence of its own; after the last the river goes on.
  const overlap=(a,b)=>{const w=Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]),h=Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]);return w>0&&h>0?w*h/(a[2]*a[3]+b[2]*b[3]-w*h):0};
  function walk(s,t){
    const tour=s.photo.tour,w=s.walk??={at:0,since:0,first:{say:s.say,scene:s.image?.scene,around:s.image?.around,part:s.photo.part}};
    // Whoever hurries on, or wants the picture as it was, is not held.
    // A picture without a layer of its own is simply seen whole first. Stops may still be added.
    const layers=!!s.image?.scene;
    if(impatient||!s.image||layers&&stage.opened===false&&!w.back)w.over=Infinity;
    if(w.over>=tour.length)return false;
    w.over=0;
    if(paused||stage.busy)return true;
    w.since||=t;
    if(w.at<tour.length&&!w.asked){
      w.asked=t;const photo={...s.photo,part:tour[w.at].part},{bitmap}=s.image;
      figure(photo.id,photo.part,bitmap.width,bitmap.height).then(mask=>shredded(mask)?null:layered(bitmap,mask,photo,true)).catch(()=>null).then(async scene=>{
        if(!scene||s.image.scene&&overlap(scene.part,s.image.scene.part)>.7){w.ready=false;return}
        const around=scene.rim?.length>40?await Promise.race([flowRound(scene,bitmap.width/bitmap.height,riverOf(s)),new Promise(r=>setTimeout(r,1500))]).catch(()=>null):null;
        w.ready={scene,around};
      });
    }
    if(!w.back){
      if(t-w.since<3800+s.say.length*58)return true;
      // After the last part, if nothing new is ready, the picture is seen whole
      // again with its first sentence: the walk closes instead of standing still.
      if(w.at>=tour.length){
        const n=queue[0],ready=n&&settled(n)&&(visible(n)||n.card);
        if(w.home||ready||!w.at){w.over=tour.length;return false}
        w.homing=true;w.ready={scene:w.first.scene,around:w.first.around};
      }
      if(w.ready===undefined&&t-w.asked<9000)return true;
      if(!w.ready){w.at++;w.asked=0;w.ready=undefined;return w.at<tour.length||(w.over=tour.length,false)}
      if(layers)stage.open(false);cast.leave();w.back=layers?t:t-1700;return true;
    }
    if(t-w.back<2300)return true;
    if(!w.next){
      const stop=w.homing?{say:w.first.say,part:w.first.part}:tour[w.at];s.image={...s.image,scene:w.ready.scene,around:w.ready.around||undefined};
      s.say=stop.say;s.photo={...s.photo,part:stop.part,marks:[]};w.next=thing(s);
    }
    if(stage.go(w.next,{stay:true,speed:1.5})){
      now.thing=w.next;now.better=null;w.next=null;w.back=0;w.asked=0;w.ready=undefined;w.since=0;if(w.homing){w.home=true;w.homing=false}else w.at++;w.moved=performance.now();
      setTimeout(()=>{if(now?.step===s)cast.speak(s)},700);
    }
    return true;
  }
  const visible=s=>!!(s.image||s.shape||s.fig||s.model||s.mechanism||s.atlas);
  // A story in time is watched to its end.
  const reading=s=>(s.brief?2600:s.atlas?11000:s.fig&&s.fig.kind!=='share'?11000:s.mechanism?Math.min(22,(s.mechanism.loop||12)+2)*1000:s.model?Math.min(18,s.model.loop+1.6)*1000:Math.min(s.list?16:10,2.3+s.say.length*.047+(s.fig?1.8:0)+(s.shape?1:0)+(s.list?2.4+s.list.rows.length*1.1:0)+(s.image?.scene?2.6:0)+(s.things?.length>1?1.6:0))*1000)/C.worn(look,s).pace+(s.linger||0)*1000;
  const sizes={small:.76,near:1,wide:1.2};
  // A picture grows only where the sentence stands beside it, never under it.
  const sized=s=>{const k=sizes[s.frame?.picture]||1,side=(look.mine?.includes('textPlace')?null:s.frame?.text)||C.worn(look,s).textPlace;return k>1&&side!=='left'&&side!=='right'?1:k};
  const thing=s=>stage.make({size:sized(s),frame:s.image?.frame,place:!!s.place,card:!!s.card,image:s.image?.bitmap,mask:s.image?.mask,scene:s.image?.scene,work:!!s.photo?.work,plain:!!s.photo?.plain,cut:s.image?.cut,core:s.photo?.core,shape:s.shape,model:s.model,mechanism:s.bare?undefined:s.mechanism,want:s.bare?false:undefined,chart:chartOf(s),atlas:s.atlas,lines:s.image?.lines,around:s.image?.around,flow:riverOf(s),river:s.river,fig:s.fig,color:s.color});
  const same=(s,t)=>t.shape===s.shape&&t.model===s.model&&t.mechanism===(s.bare?undefined:s.mechanism)&&t.atlas===s.atlas&&t.image===s.image?.bitmap&&(s.fig?.kind==='share'||!s.fig?t.fig===s.fig:t.chart===chartOf(s));

  function enter(s,m){
    if(now?.step)past.push(now.step);if(past.length>12)past.shift();
    const t=performance.now();
    if(log.last)log.gaps.push(Math.round(t-log.last));log.last=t;
    now={step:s,thing:m,at:t};coming=null;impatient=false;
    queue=queue.filter(q=>q!==s);
    log.steps.push({id:s.id,focus:s.focus,say:s.say,at:Math.round(t),kind:m.kind,photo:!!s.image,by:s.from,frame:s.frame,move:s.move});
    if(log.said&&!log.said.answered){log.said.answered=Math.round(t-log.said.at)}
    // The sentence leaving goes from where it stood, before the new scene is dressed.
    if(cast.step!==s)cast.leave();
    wear();
    stage.setDoor(s.photo?.door);now.placed=!!s.photo?.door||!s.photo;
    if(cast.step!==s){setTimeout(()=>{if(now?.step===s&&cast.step!==s)cast.speak(s)},s.card||s.again?500:1250)}
    taking.draw();
    if(!s.again)post('air',{id:s.id}).catch(()=>{});
  }
  // ---- the look. The viewer's wish is strongest, then the step's own look,
  // then the brand of its source, then the picture.
  let look={theme:'dark',accent:null,ground:null,hue:0,saturation:1,font:'sans',textSize:1,textPlace:'left',density:1,glow:1,pace:1,river:'auto',photos:'often',status:true,mine:[]};
  const root=document.documentElement,tinted=document.querySelector('meta[name=theme-color]'),C=window.LOOK_COLOURS;
  const choose=k=>C.worn(look,now?.step)[k];
  // Presets keep the two familiar grounds exactly; any other ground computes its own.
  const presets={dark:{ground:'#07090c',paper:0,ink:'#f4f2ec',dim:'rgba(244,242,236,.66)',rule:'rgba(244,242,236,.34)',trouble:'#ffc48c'},
    light:{ground:'#f3f1ec',paper:1,ink:'#1b1d20',dim:'#575b61',rule:'rgba(27,29,32,.3)',trouble:'#9a4300'}};
  let face=presets.dark;
  function wear(){
    const w=C.worn(look,now?.step),mine=look.mine||[],frame=now?.step?.frame||{},place=!mine.includes('textPlace')&&frame.text||w.textPlace;
    // The picture's own surroundings come first; the named place has the light and the weather.
    // A studio backdrop is no place: once the figure has stepped out, the named world surrounds it.
    const own=!now?.step?.image?.cut&&!w.ground&&!w.brand&&w.theme==='dark'&&!(now?.step?.photo?.plain&&now?.step?.image?.scene&&stage.opened!==false)?now?.step?.image?.around9:null,named=now?.step?.world,world=own?{...named,air:own.air,field:own.field}:named;
    face=w.ground?C.surface(w.ground):presets[w.theme];
    if(world&&!w.ground&&w.theme==='dark'&&!w.brand){const a=C.unhex(world.air),l=C.luminance(a)||.001;face={...face,ground:C.tohex(a.map(v=>Math.min(1,v*.011/l)))}}
    const css={'--ground':face.ground,'--halo':face.ground,'--ink':face.ink,'--glint':face.ink,'--dim':face.dim,'--rule':face.rule,'--trouble':face.trouble,
      '--scale':Math.round(w.textSize*(mine.includes('textSize')?1:frame.size||1)*100)/100,'--weight':w.weight,'--tracking':w.tracking+'em','--radius':w.radius+'px','--line':w.line+'px'};
    for(const [k,v] of Object.entries(css))if(root.style.getPropertyValue(k)!==String(v))root.style.setProperty(k,v);
    melt.set(w.melt,w.manner,w.mannerAmount);
    Object.assign(root.dataset,{theme:face.paper>.5?'light':'dark',font:w.font,place,status:w.status?'on':'off'});tinted.content=face.ground;
    stage.look({paper:face.paper,ground:face.ground,ink:face.ink,glow:w.glow,density:w.density,pace:w.pace,river:w.river==='auto'?null:w.river,side:place==='left'?1:place==='right'?-1:0,top:place==='top',image:C.imageFor(w,{paper:face.paper}),imageMine:look.mine.includes('image'),world:w.ground&&face.paper>.5?null:world,melt:w.melt,depth:w.depth,weave:w.weave,follow:w.follow,
      dress:(({hue,saturation,accent,second,light,ground,brand,brandGround,brandWeight,air})=>({air,hue,saturation,accent,second,light,ground,brand,brandGround,brandWeight}))({...w,air:world?.air})});
    accent();
  }
  // The accent of the page: a chosen colour exactly, or the picture's own, made
  // only as light or as dark as reading on this ground needs.
  function accent(){
    const light=face.paper>.5,chosen=choose('accent'),m=now?.thing,ground=C.unhex(face.ground);
    let rgb;
    if(chosen)rgb=C.unhex(chosen);
    // A brand merged with the pictures: its exact hue, made legible by lightness alone.
    else if(C.worn(look,now?.step).brand&&m?.worn)rgb=m.worn[1];
    else{
      const c=m?.worn?.[1]||m?.tones?.[1];if(!c)return;
      const l=C.luminance(c)||.001;rgb=light?c.map(v=>v*.1/l):c.map(v=>(Math.min(1,v*.62/l*.75+.14))**.4545).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    }
    const hex=C.tohex(C.legible(rgb,ground));
    if(hex===accent.last)return;
    accent.last=hex;root.style.setProperty('--accent',hex);
    // Small text in the accent: measured against the ground and against bright
    // threads passing behind it, with room to spare.
    const busy=C.unhex(face.ground).map((v,i)=>v+(Math.min(1,rgb[i]*1.5+.08)-v)*(face.paper>.5?.15:.22));
    root.style.setProperty('--accent-text',C.tohex(C.legible(C.legible(rgb,busy,4.5),ground,face.paper>.5?6:7)));
    // Words on an accent button take whichever of ground and ink reads better on it.
    const a=C.unhex(hex);root.style.setProperty('--onaccent',C.contrast(a,ground)>C.contrast(a,C.unhex(face.ink[0]==='#'?face.ink:'#f4f2ec'))?face.ground:face.ink);
  }
  function conduct(t){
    if(now?.step?.image?.lines&&now.thing?.kind==='photo'){stage.grow(now.thing,now.step.image.lines);if(now.step.image.around)stage.grow(now.thing,now.step.image.around,'around')}
    for(const s of queue.slice(0,5))picture(s);
    if(now?.step)picture(now.step);
    line.reserve(queue.map(s=>!!settled(s)));
    if(stage.busy||held()||stage.gripped&&!impatient&&!spoken)return;
    const rest=stage.rest*1000;
    // The viewer's words go first, at once.
    if(spoken){
      spoken.thing??=stage.make({words:spoken.text});
      if(stage.go(spoken.thing,{speed:1.75})){now={words:true,at:t};cast.leave();spoken=null}
      return;
    }
    // The first sentence of an answer has been read over the viewer's words. If
    // its picture is still being made, go on to the first thing that is ready.
    if(now?.words&&cast.step&&cast.step===queue[0]&&!visible(queue[0])&&t-now.spoke>reading(queue[0])-900+(queue[0].work||queue[0].close?7000:0)){
      const ready=queue.findIndex(s=>settled(s)&&visible(s));
      if(ready>0)queue.unshift(...queue.splice(ready,1));
    }
    const next=queue[0];
    // The answer is spoken the moment it exists; its picture follows.
    // A sentence about a painting means nothing before the painting is there.
    if(now?.words&&next&&rest>250&&cast.step!==next&&!(next.work&&!visible(next))){
      cast.speak(next);now.spoke=t;
      if(log.said&&!log.said.spoken)log.said.spoken=Math.round(t-log.said.at);
    }
    if(now?.step){
      if(!now.placed&&now.step.photo?.door){stage.setDoor(now.step.photo.door);now.placed=true}
      cast.annotate(now.step);
      if(next&&rest>1800)cast.door(next);
    }
    // New things in a place, as soon as they are here.
    if(now?.step?.fresh&&rest>250){
      now.better??=thing(now.step);
      if(stage.go(now.better,{stay:true,speed:now.step.atlas?1.25:1.7,absorb:!!now.step.atlas})){now.thing=now.better;now.better=null;now.step.fresh=false}
      return;
    }
    // Something about the present step arrived late: it grows into it in place.
    if(now?.step&&visible(now.step)&&!same(now.step,now.thing)&&rest>700&&(now.step.card||rest<reading(now.step)-900&&!now.grown)){
      now.better??=thing(now.step);
      if(stage.go(now.better,{stay:true})){now.thing=now.better;now.grown=true;now.better=null}
      return;
    }
    if(now?.step?.photo?.tour&&walk(now.step,t))return;
    if(!next)return;
    // Two scenes in a row never show the same picture: what was built goes on
    // without it, a sentence that has nothing else is left out. A closer look at
    // a part of it is another view, not a repeat.
    if(next.photo&&now?.step&&now.step.id!==next.id&&!next.again&&!next.card&&!next.things&&!next.detail&&now.step.photo?.id===next.photo.id&&String(now.step.photo.crop)===String(next.photo.crop)){
      if(built(next)||next.shape||next.model||next.atlas||next.map){next.photo=null;next.image=null}
      else{queue.shift();return}
    }
    const due=now?.step?reading(now.step):now?.words?500:0,late=rest-due;
    // A sentence without a picture is no scene. One that will never have any is
    // left out; one that is still being made lets a finished one go first.
    if(settled(next)&&!visible(next)&&!next.card){trail('shift',next.id,next.photo===null);queue.shift();return}
    if(!visible(next)&&!next.card&&late>(now?.words?3000:2600)){const i=queue.findIndex(s=>settled(s)&&(visible(s)||s.card));if(i>0){queue.unshift(...queue.splice(i,1));return}}
    // Words, or the last picture, stay until there is something to become.
    const ready=settled(next)&&(visible(next)||next.card)||visible(next)&&late>(now?.words?0:2600)||late>45000&&!!next.list;
    if(!ready)return;
    if((late>-3600||impatient)&&(!coming||coming.step!==next||!same(next,coming.thing))){
      if(coming)stage.drop(coming.thing);
      coming={step:next,thing:thing(next)};
    }
    if(!coming)return;
    const compiled=stage.prepare(coming.thing);stage.hint(coming.thing);
    // A place stays for as long as the viewer wants it. The river goes on.
    if((late>0&&!now?.step?.place&&!now?.step?.card&&!now?.explored||impatient&&rest>(next.from==='viewer'||next.again?120:500))&&compiled&&stage.go(coming.thing,{speed:next.detail?1.5:next.from==='viewer'||next.again?1.9:now?.words?1.35:1,move:next.detail?'dive':next.again?'travel':next.move}))enter(next,coming.thing);
  }
  let shown=0,lastFrame=0;
  // Depth: the sentence floats in front of the picture, so it moves a little
  // against the hand and the turning view, as anything nearer would.
  const still=matchMedia('(prefers-reduced-motion: reduce)');let hand=[0,0],float=[0,0];
  addEventListener('pointermove',e=>{hand=[e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1]},{passive:true});
  function parallax(dt){
    const [yaw,pitch]=stage.orbit,want=[-(hand[0]*7+yaw*22),-(hand[1]*4-pitch*14)],k=Math.min(1,dt*3);
    float=float.map((v,i)=>v+(want[i]-v)*k);
    const air=$('air').style,x=float[0].toFixed(1)+'px',y=float[1].toFixed(1)+'px';
    if(air.getPropertyValue('--px')!==x)air.setProperty('--px',x);if(air.getPropertyValue('--py')!==y)air.setProperty('--py',y);
  }
  function frame(t){
    if(!still.matches)parallax(Math.min(.1,(t-(lastFrame||t))/1000));
    if(lastFrame&&t-lastFrame>34&&!document.hidden)(log.slow??=[]).push([Math.round(t),Math.round(t-lastFrame),stage.busy?'moving':'resting']);
    lastFrame=t;
    stage.slow(held()?.1:typedAt!==null&&input.value?.5:1);
    line.hold(!!held());
    melt.step(t,Math.min(.1,(t-(frame.was||t))/1000));frame.was=t;
    stage.shadeText(cast.box());
    stage.draw(t);cast.follow();conduct(t);
    if(t-shown>50){shown=t;line.paint(t)}
    if(t-(accent.at||0)>250){accent.at=t;accent()}
    if(t-(frame.spots||0)>120){frame.spots=t;stage.shadeSpots(cast.spots())}
    requestAnimationFrame(frame);
  }

  // ---- the connection
  let live,hidden,build;
  function join(){
    if(live)return;
    live=new EventSource('live?lang='+encodeURIComponent(tongue));
    const on=(name,fn)=>live.addEventListener(name,e=>{line.mark('data',e.data.length);fn(JSON.parse(e.data))});
    live.onopen=()=>line.link(true);
    live.onerror=()=>line.link(false);
    on('hello',s=>{
      // A newer version of the page: take it. The channel itself goes on.
      if(build&&build!==s.build)return location.reload();
      build=s.build;era=s.era;if(s.look){look=s.look;wear()}
      for(const step of s.steps)if(!steps.has(step.id)){steps.set(step.id,step);if(step.id>(now?.step?.id??s.air))queue.push(step)}
    });
    on('step',s=>{steps.set(s.id,s);queue.push(s)});
    on('patch',({id,patch})=>{
      const s=steps.get(id);if(!s)return;
      Object.assign(s,patch);
      if(patch.offers&&now?.step?.id===id){if(now.step!==s)now.step.offers=s.offers;cast.offer(now.step);keep(now.step,12)}
      if(patch.photo===null&&!s.things)s.image=null;
      if(patch.things){s.image=s.spots=s.loading=null}
      // A detail's sentence comes after its picture: it is spoken when it arrives.
      if(patch.say&&now?.step?.id===id&&now.step.detail){if(now.step!==s)Object.assign(now.step,{say:s.say,focus:s.focus});now.step.linger=(performance.now()-now.at)/1000;cast.leave();setTimeout(()=>{if(now?.step?.id===id)cast.speak(now.step)},450)}
      if((patch.look||patch.brand)&&now?.step?.id===id){if(now.step!==s)Object.assign(now.step,{look:s.look,brand:s.brand});wear()}
    });
    on('drop',({id})=>{trail('drop',id);queue=queue.filter(s=>s.id!==id);steps.delete(id)});
    on('turn',e=>{trail('turn',e.after,queue.map(s=>s.id).join());era=e.era;for(const s of queue)if(s.id>e.after)steps.delete(s.id);queue=queue.filter(s=>s.id<=e.after&&!s.again);if(coming){stage.drop(coming.thing);coming=null}});
    on('pulse',line.pulse);
    on('look',l=>{look=l;wear()});
    // The line was only a wish about the screen: the step it interrupted returns.
    on('again',({id})=>{const s=steps.get(id);if(!s)return;queue=queue.filter(q=>!q.again);queue.unshift({...s,again:true});impatient=true});
  }
  function leave(){live?.close();live=null}
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(hidden);
    if(document.hidden)hidden=setTimeout(leave,5000);else join();
  });

  // ---- the line
  function fit(){input.style.height='auto';input.style.height=input.scrollHeight+'px';send.hidden=!input.value.trim()}
  input.addEventListener('input',()=>{
    // "Here" means what was on the screen when the sentence began.
    if(input.value&&typedAt===null)typedAt=now?.step?.id??null;
    if(!input.value)typedAt=null;
    fit();
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const text=input.value.trim();if(!text)return;
    speak(/\p{Script=Cyrillic}/u.test(text)?'ru':'en');
    // An address is long and says little. Its name is enough to show.
    spoken={text:text.replace(/https?:\/\/([^\s/]+)\S*/g,'$1').slice(0,220)};stage.hurry();paused=false;
    log.said={at:performance.now(),text};
    queue=[];
    post('say',{input:text,at:typedAt??now?.step?.id}).then(r=>{if(!r.ok)throw Error(r.status)}).catch(()=>{input.value=text;fit();line.link(false)});
    line.mark('data',text.length*2);
    input.value='';typedAt=null;fit();
  });
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}if(e.key==='Escape'&&!(!input.value&&back()))input.blur()});

  // ---- the hand: move to look around, hold to stay, tap to go there
  const glass=$('stage');
  // Things stand above their names: the nearest one whose body covers the point.
  // `reach` 1 is the thing itself; whoever zooms in between two means the nearer.
  function thingAt([x,y],reach=1.12){
    const s=now?.step;if(!s?.things||!s.spots)return null;
    let best=null,least=reach;
    s.spots.forEach(([sx,sy,w,h],i)=>{const dx=Math.abs(x-sx)/(w/2),dy=Math.abs(y-(sy-h/2))/(h/2),d=Math.max(dx,dy);if(d<least){least=d;best=s.things[i]}});
    return best;
  }
  addEventListener('pointermove',e=>{
    stage.point(e.clientX/innerWidth,e.clientY/innerHeight);
    if(e.target===glass&&point(e.clientX,e.clientY)){glass.style.cursor=stage.touch(e.clientX,e.clientY)?.item?'pointer':'crosshair';return}
    if(e.target!==glass&&now?.step?.chart){stage.light(-1);cast.tip()}
    if(e.target===glass){const at=now?.step?.things&&!stage.busy&&stage.pick(e.clientX,e.clientY);glass.style.cursor=at&&thingAt(at)?'pointer':''}
  });
  // ---- moving by hand. Zooming is travelling: far enough in, and the viewer
  // passes into what is there; far enough out, and they are back where they were.
  let passed=0,turned=0;
  const working=()=>!now?.step||stage.busy||performance.now()-passed<1600;
  // The region of the picture around a point that a zoom to the end would show;
  // `k` shrinks the window for a view not yet that close.
  function seenAt(x,y,at,k=1){
    const a=stage.pick(x-innerWidth*.17*k,y-innerHeight*.21*k,true),b=stage.pick(x+innerWidth*.17*k,y+innerHeight*.21*k,true);if(!a||!b)return null;
    const w=Math.min(1,Math.abs(b[0]-a[0])),h=Math.min(1,Math.abs(b[1]-a[1]));return [Math.min(Math.max(at[0]-w/2,0),1-w),Math.min(Math.max(at[1]-h/2,0),1-h),w,h];
  }
  function zoomBy(amount,x,y){
    if(working())return;
    const z=stage.reach(amount,x,y);
    // Whoever starts zooming into a picture may want it closer: its larger copy is fetched ahead.
    const p=now.step.photo;if(z>.35&&p&&!p.logo&&p.id!==zoomBy.ahead){zoomBy.ahead=p.id;fetch('photo/'+p.id+'/large').catch(()=>{})}
    // Halfway in, what is coming closer is described ahead, so its words come with it.
    if(z>.55&&amount>0&&p&&!p.logo&&!now.step.card&&!now.step.place){const at=stage.pick(x,y),key=now.step.id+':'+(at||[]).map(v=>Math.round(v*6)).join();
      if(at&&key!==zoomBy.told){zoomBy.told=key;const c=seenAt(x,y,at,Math.exp(z-1));if(c)post('look',{id:now.step.id,point:at,ahead:true,crop:c}).catch(()=>{})}}
    if(now.step.atlas&&(z>.3||z<-.2))ahead(z>0?1:-1,x,y);
    if(amount>0&&z>1.0)goInto(x,y);
    else if(amount<0&&z<-.55)goOut();
  }
  // A map has no bottom and no edge: further in is a closer map, further out a
  // wider one, from the whole globe to a street and back.
  function mapAt(dir,x,y){
    const s=now.step,{o,d}=stage.ray(x,y),hit=dir>0&&s.atlas.hit(o,d),span=Math.min(17000,Math.max(.9,s.map.span*(dir>0?1/2.9:2.9)));
    return {...s.map,at:hit||s.map.at,span};
  }
  function ahead(dir,x,y){
    const s=now.step;if(s.ahead?.dir===dir&&performance.now()-s.ahead.at<2500)return;
    const map=mapAt(dir,x,y);if(Math.abs(map.span-s.map.span)<.01)return;
    s.ahead={dir,at:performance.now(),map,ready:atlas.build(map,{seen:n=>line.mark('data',n),language:tongue})};s.ahead.ready.catch(()=>{});
  }
  async function moveMap(dir,x,y){
    const s=now.step;ahead(dir,x,y);
    if(s.ahead?.dir!==dir){if(dir<0&&past.length){const p=past.pop();queue.unshift({...p,again:true});impatient=true}return}
    const {map,ready}=s.ahead;passed=performance.now()+6000;now.explored=true;
    try{
      const a=await ready;if(now?.step!==s)return;
      Object.assign(s,{map,atlas:a,fresh:true,view:(s.view||0)+1,ahead:null});
      act('map',{index:[...map.at,map.span],thing:a.names[0]?.label}).catch(()=>{});
    }catch{s.ahead=null}
    passed=performance.now()-900;
  }
  function goInto(x,y){
    if(now.step.atlas){cast.ring(x,y);moveMap(1,x,y);return}
    if(now.step.chart){const t=stage.touch(x,y);if(t?.item?.opens){passed=performance.now();stage.letGo();openPart(now.step,t.item.path);return}if(now.step.chart.path.length)return}
    const s=now.step,at=stage.pick(x,y),touched=at&&thingAt(at,2.4);
    if(s.place&&!touched)return; // far from everything there is nothing to enter
    passed=performance.now();cast.ring(x,y);stage.enterAt(x,y);
    if(touched&&(s.place||s.card?.basket||!s.card)){openThing(s,touched);return}
    if(s.card){queue=[];act('into',{id:s.id}).catch(()=>{});impatient=true;return}
    // Whoever looks closely is not carried away meanwhile: the river waits for the detail.
    // What the viewer sees around the point is what they want closer: that region,
    // sharp, at once. The sentence about it follows.
    const seen=at&&s.photo&&!s.photo.logo&&seenAt(x,y,at);
    if(at&&s.photo){const here=now;here.explored=true;passed=performance.now()+22000;const free=setTimeout(()=>{if(now===here)impatient=true},22000),done=()=>{clearTimeout(free);passed=performance.now()};
      post('look',{id:s.id,point:at,into:true,...(seen?{crop:seen}:{})}).then(r=>r.json()).then(r=>{done();if(!r.name||r.detail)impatient=true}).catch(()=>{done();impatient=true})}
    else{
      // A machine or a model: the part nearest to the fingers is what they want closer.
      const near=(list,at)=>list.map(([name,p])=>p&&name?[name,Math.hypot(p[0]-x,p[1]-y)]:null).filter(Boolean).sort((a,b)=>a[1]-b[1])[0]?.[0];
      const part=s.mechanism?near(stage.mechLabels().map(l=>[l.text,l.anchor])):s.model?near(s.model.bodies.map((b,i)=>[b.label,stage.onBody(i)])):null;
      const here=now;here.explored=true;passed=performance.now()+20000;
      const free=setTimeout(()=>{if(now===here)impatient=true},20000),done=()=>{clearTimeout(free);passed=performance.now()};
      act('into',{id:s.id,...(part?{what:part}:{}),point:[x/innerWidth,y/innerHeight]}).then(r=>{done();impatient=true}).catch(()=>{done();impatient=true});
    }
  }
  function goOut(){
    if(now.step.atlas){moveMap(-1,innerWidth/2,innerHeight/2);return}
    passed=performance.now();
    if(now.step.chart?.path.length){stage.letGo();back();return}
    if(now.step.card){back();return}
    if(!past.length)return;
    const s=past.pop();act('back',{id:s.id}).catch(()=>{});
    queue=queue.filter(q=>!q.again);queue.unshift({...s,again:true});impatient=true;
  }
  const overText=e=>e.target.closest?.('.sheet,textarea');
  addEventListener('wheel',e=>{
    // A pinch on a trackpad arrives as a wheel with Ctrl. The page itself never zooms.
    if(e.ctrlKey)e.preventDefault();
    if(!e.ctrlKey&&overText(e))return;
    const unit=e.deltaMode===1?16:1;
    if(Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.4&&!e.ctrlKey){if(!working()){stage.swing(-e.deltaX*unit*.0028,0);sides()}return}
    zoomBy(-e.deltaY*unit*(e.ctrlKey?.0105:.0019),e.clientX,e.clientY);
  },{passive:false});
  // Seeing a thing from another side is also something the viewer does.
  function sides(){clearTimeout(turned);turned=setTimeout(()=>{if(now?.step)act('turned').catch(()=>{})},1400)}
  const fingers=new Map();let pair=null;
  const spread=()=>{const [a,b]=[...fingers.values()];return {far:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
  glass.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    // A drag turns the view; it must not select the words lying over it.
    e.preventDefault();
    try{glass.setPointerCapture(e.pointerId)}catch{}
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size===2){pair=spread();holding=null}
    else if(fingers.size===1)holding={at:performance.now(),x:e.clientX,y:e.clientY};
  });
  glass.addEventListener('pointermove',e=>{
    const f=fingers.get(e.pointerId);if(!f)return;
    const dx=e.clientX-f.x,dy=e.clientY-f.y;f.x=e.clientX;f.y=e.clientY;
    if(fingers.size===2&&pair){
      const next=spread();
      zoomBy(Math.log(next.far/pair.far)*1.25,next.x,next.y);
      if(!working())stage.swing((next.x-pair.x)*.006,(next.y-pair.y)*.006);
      pair=next;return;
    }
    const h=holding;
    if(h&&!h.dragging&&Math.hypot(e.clientX-h.x,e.clientY-h.y)>9)h.dragging=true;
    if(h?.dragging&&!working()){stage.swing(dx*.0058,dy*.0058);sides()}
  });
  const lift=e=>{fingers.delete(e.pointerId);if(fingers.size<2)pair=null};
  addEventListener('pointerup',e=>{
    lift(e);
    const h=holding;holding=null;
    if(!h||h.dragging||performance.now()-h.at>320)return;
    if(now?.step?.chart&&point(e.clientX,e.clientY,true))return;
    const at=stage.pick(e.clientX,e.clientY);
    cast.ring(e.clientX,e.clientY);
    const touched=at&&thingAt(at);
    // Also while the view still moves: a press on a thing means that thing.
    if(touched){if(!now.step.card||now.step.card.basket)openThing(now.step,touched);return}
    if(now?.step?.atlas&&!stage.busy){if(performance.now()-passed>0){cast.ring(e.clientX,e.clientY);moveMap(1,e.clientX,e.clientY)}return}
    if(now?.step?.card&&!stage.busy){back();return}
    // A press on the picture asks about it; it waits a moment, for a double-click means something else.
    if(at&&now?.step&&!stage.busy){const id=now.step.id;clearTimeout(looking);looking=setTimeout(()=>post('look',{id,point:at}).catch(()=>{}),300)}
    else if(!now?.step?.place)impatient=true;
  });
  // A double-click says "this interests me": the word or number under it with
  // the words around it, or the point on the picture. The model gets a pointer
  // and decides what to make of it.
  let looking=0;
  addEventListener('dblclick',e=>{
    if(e.target.closest('input,textarea,button,a,form,#line'))return;
    const picked=String(getSelection()||'').replace(/\s+/g,' ').trim().slice(0,80);
    const host=e.target.closest('tr,li,p,dd,dt,h1,h2,h3,.tag,.mark,.leaf')||e.target;
    const around=picked?String(host.textContent||'').replace(/\s+/g,' ').trim().slice(0,400):'';
    const where=e.target.closest('.sheet')?'card':e.target.closest('.leaf')?'caption':e.target.closest('.tag,.mark')?'label':'';
    let point;
    if(!picked){if(e.target!==glass||!now?.step?.photo)return;point=stage.pick(e.clientX,e.clientY);if(!point)return;clearTimeout(looking)}
    cast.ring(e.clientX,e.clientY);
    line.pulse({role:'noted',phase:'on'});setTimeout(()=>line.pulse({role:'noted',phase:'idle'}),2800);
    act('marked',{what:picked,around,where,point}).catch(()=>{});
  });
  // ---- trouble. What does not seem to work for the viewer is told to the
  // writers, who may set it right on the fly: a press that changes nothing,
  // presses repeated in anger, an error on the page, a flow that stands still.
  // One short line each; the same trouble is told once in a while, not again and again.
  const told=new Map();
  function trouble(kind,detail){
    const sign=kind+'|'+(detail.what||'')+'|'+(detail.where||''),t=performance.now();
    if(t-(told.get(sign)??-1e9)<30000)return;told.set(sign,t);
    post('trouble',{kind,id:now?.step?.id,...detail}).catch(()=>{});
  }
  const labelOf=el=>(el.getAttribute?.('aria-label')||el.textContent||'').replace(/\s+/g,' ').trim().slice(0,60);
  const placeOf=()=>now?.step?(now.step.card?'card':now.step.place?'place':'step')+' "'+(now.step.focus||'')+'"':'';
  // Everything a press on a control may change, in one line.
  const state=()=>[now?.step?.id,document.querySelector('.sheet:not(.gone) h2')?.textContent,!!document.querySelector('.board.on'),$('basket')?.textContent,stage.opened,!!spoken,document.documentElement.dataset.theme,
    // what a place shows and which of its tabs, sorts or forms is chosen
    [...document.querySelectorAll('[aria-pressed=true]')].map(b=>b.textContent).join(','),[...document.querySelectorAll('.thing .name')].slice(0,8).map(n=>n.textContent).join(',')].join('|');
  addEventListener('click',e=>{
    const control=e.target.closest?.('button,a,[role=button]');if(!control||control.closest('form'))return;
    // A button a model carries out waits for its answer; the others act at once.
    const slow=!!control.closest('.actions,.offers'),before=state(),step=now?.step,what=labelOf(control);
    setTimeout(()=>{if(state()===before&&now?.step===step&&!document.hidden)trouble('dead press',{what,where:placeOf(),detail:'nothing changed on the screen within '+(slow?25:3)+' s'})},slow?25000:3000);
  },true);
  // Clicks, not touches: a pinch or a drag is no press, and a double-click is a wish of its own.
  const presses=[];
  addEventListener('click',e=>{
    const t=performance.now();presses.push({t,x:e.clientX,y:e.clientY});while(presses.length&&t-presses[0].t>1500)presses.shift();
    if(presses.filter(p=>Math.hypot(p.x-e.clientX,p.y-e.clientY)<40).length>=4){presses.length=0;
      const el=document.elementFromPoint(e.clientX,e.clientY),what=el&&el!==glass?labelOf(el.closest('button,a,.tag,.mark,.w')||el):'the picture';
      trouble('repeated presses',{what,where:placeOf(),detail:'four or more clicks on one spot within a second and a half'});
    }
  },true);
  addEventListener('error',e=>trouble('page error',{what:String(e.message||'error').slice(0,160),where:String(e.filename||'').split('/').pop()+':'+(e.lineno||0)}));
  addEventListener('unhandledrejection',e=>trouble('page error',{what:String(e.reason?.message||e.reason||'rejected').slice(0,160),where:'promise'}));
  // A flow that should move but stands still while the viewer is here.
  let touched=performance.now();for(const name of ['pointerdown','keydown','wheel'])addEventListener(name,()=>{touched=performance.now()},{passive:true,capture:true});
  setInterval(()=>{
    if(document.hidden||paused||!now?.step||now.step.place||now.step.card||!live)return;
    // A walk through a picture is moving too: each part shown counts as new.
    const t=performance.now(),still=t-Math.max(now.at,now.step.walk?.moved||0);
    if(still>Math.max(35000,reading(now.step)+25000)&&t-touched<120000)trouble('standing still',{what:now.step.focus||'',where:placeOf(),detail:'no new step for '+Math.round(still/1000)+' s, '+queue.length+' waiting'});
  },5000);
  addEventListener('pointercancel',e=>{lift(e);holding=null});
  for(const name of ['gesturestart','gesturechange'])addEventListener(name,e=>e.preventDefault());
  addEventListener('keydown',e=>{
    if(e.target===input){return}
    if(e.key===' '){e.preventDefault();paused=!paused}
    else if(e.key==='ArrowRight')impatient=true;
    else if(e.key==='Escape')back();
    else if(e.key==='ArrowLeft'&&past.length){const s=past.pop();queue.unshift({...s,again:true});impatient=true}
    else if(e.key.length===1&&!e.metaKey&&!e.ctrlKey&&!e.altKey)input.focus();
  });
  window.flowStage=stage;
  taking.draw();if(taking.items.length)act('hello',{basket:taking.items}).catch(()=>{});
  join();requestAnimationFrame(frame);
})();
