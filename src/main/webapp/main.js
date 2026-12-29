'use strict';
// The conductor. It decides only when: what comes next is already chosen and
// made. Nothing here waits for a model while something is on the screen.
(()=>{
  const $=id=>document.getElementById(id),input=$('line'),form=$('form'),send=$('send');
  // Every word of the page, in each language it speaks (languages.js).
  const languages=self.flowLanguages;
  let language,words,number,line,cast,setup;
  // Stay here: the scene on the screen is not replaced until the viewer says so, by
  // the same mark, the space bar or a new line. Everything in the scene goes on
  // working: turning, zooming, pressing, opening.
  let paused=false;
  function stay(to){
    paused=!!to;const mark=$('pause');if(!mark||!words)return;
    mark.ariaPressed=String(paused);mark.ariaLabel=mark.title=paused?words.play:words.pause;
  }
  // The page speaks the language chosen in the settings, or the first of the browser's that it knows.
  function speak(to){
    if(to===language)return;
    language=to;words=languages[to];document.documentElement.lang=to;
    input.ariaLabel=words.say;send.ariaLabel=words.send;stay?.(paused);setup?.speak();
    number=new Intl.NumberFormat(to,{maximumFractionDigits:2});line?.speak(words);cast?.redraw();noted();
  }
  // Two marks beside the corner turn the page at a press: how it moves (as it was made to, or kept still) and dark or
  // light. Each is named by what a press of it does. Where the system itself asks for less motion, the way back from full
  // motion is to that wish again, not to a choice of the viewer's own.
  function noted(){
    const moves=$('moves'),tone=$('tone');if(!moves||!tone||!words)return;const c=flowCalm;
    moves.ariaLabel=moves.title=c.matches?words.moving:words.calming;
    tone.ariaLabel=tone.title=document.documentElement.dataset.theme==='light'?words.dark:words.light;
  }
  $('moves').onclick=()=>{const c=flowCalm;c.choose(c.matches?'full':c.asked&&!c.shown?null:'calm')};
  $('tone').onclick=()=>post('setup',{theme:document.documentElement.dataset.theme==='light'?'dark':'light'}).catch(()=>{});
  flowCalm.addEventListener('change',()=>{noted();setup?.speak?.()});
  // A saved journey switches the page's language the same way, scene by scene.
  if(self.FLOW_JOURNEY)self.FLOW_JOURNEY.speak=to=>{if(Object.hasOwn(languages,to))speak(to)};
  // Its timeline takes the viewer to another scene: what was waiting is forgotten, the scene asked for goes at once.
  if(self.FLOW_JOURNEY)self.FLOW_JOURNEY.clear=()=>{queue=[];if(coming){stage.drop(coming.thing);coming=null}impatient=true};
  speak([self.FLOW_JOURNEY?.language,...(navigator.languages||[])].map(l=>String(l||'').split('-')[0].toLowerCase()).find(l=>Object.hasOwn(languages,l))||'en');
  const stage=makeStage($('stage'),window.SHAPE_HELPERS);
  if(!stage){$('air').textContent=words.webgl;return}
  line=makeLine($('traffic'),$('doing'),$('ahead'),words,document.querySelector('#aloud p+p'));
  $('pause').onclick=e=>{e.stopPropagation();stay(!paused)};stay(false);
  // A mark pressed with the pointer does not keep the focus: otherwise the next key (space, an arrow)
  // would draw the keyboard's frame round it and leave it there. Reached with Tab, a mark keeps its frame.
  addEventListener('click',e=>{if(e.detail>0){const b=e.target.closest?.('button,a');if(b&&document.activeElement===b)b.blur()}},true);
  setup=makeSetup($('more'),$('setup'),{say:()=>words,language:()=>language,choose:speak,onShown:on=>{for(const n of [$('air'),$('basket'),document.querySelector('body>footer')])n.inert=on;wear()},tiles:()=>Object.fromEntries(charted)});setup.speak();
  const post=(path,body)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

  // What the viewer has gathered stays with them through the whole flow, and
  // every change is told to the models.
  const act=(kind,more={})=>post('act',{kind,id:now?.step?.id,...more}).then(r=>r.ok?r.json():Promise.reject(Error(r.status)));
  function gathering(){
    // (A saved journey shows the basket it was saved with, scene by scene, and keeps none of its own.)
    const corner=$('basket'),saved=self.FLOW_JOURNEY;let held=[];
    if(!saved)try{held=JSON.parse(localStorage.basket||'[]').filter(i=>i.id&&i.name)}catch{}
    const changed=(kind,t)=>{
      if(!saved)try{localStorage.basket=JSON.stringify(held)}catch{}
      // A link that was asked for the basket was for what it held then.
      if(now?.step?.order?.link)now.step.order=null;
      draw();cast?.marks();
      act(kind,{thing:t.id,basket:held}).catch(()=>{});
    };
    function draw(){
      corner.hidden=!held.length||!!now?.step?.card?.basket;document.body.classList.toggle('carrying',!corner.hidden);
      const priced=held.filter(i=>i.price!==undefined),text=words.labelled(words.basket,held.reduce((s,i)=>s+i.count,0))+(priced.length?' · '+money(priced.reduce((s,i)=>s+i.price*i.count,0),priced[0].currency)+(priced.every(i=>i.plain&&i.unit&&i.unit===priced[0].unit)?' / '+priced[0].unit:''):'');
      if(corner.textContent!==text)corner.textContent=text;
    }
    const find=t=>held.find(i=>i.id===t.id);
    // What is taken is seen going: a spark flies from the hand to the basket, which answers.
    let hand=null;addEventListener('pointerdown',e=>{hand=[e.clientX,e.clientY,performance.now()]},{capture:true,passive:true});
    function fly(){
      if(!hand||performance.now()-hand[2]>900||corner.hidden||flowCalm.matches)return;
      const to=corner.getBoundingClientRect(),dx=to.left+18-hand[0],dy=to.top+to.height/2-hand[1];if(Math.hypot(dx,dy)<60)return;
      const outer=document.createElement('i'),dot=document.createElement('i');outer.className='spark';outer.style.left=hand[0]+'px';outer.style.top=hand[1]+'px';outer.append(dot);document.body.append(outer);
      const ms=Math.min(900,420+Math.hypot(dx,dy)*.45),lift=Math.min(140,60+Math.abs(dx)*.12);
      outer.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],{duration:ms,easing:'cubic-bezier(.35,0,.5,1)',fill:'forwards'});
      dot.animate([{transform:'translateY(0) scale(1)',opacity:1},{transform:`translateY(${Math.min(dy/2,0)-lift}px) scale(1.25)`,opacity:1,offset:.45},{transform:`translateY(${dy}px) scale(.5)`,opacity:.9}],{duration:ms,easing:'cubic-bezier(.3,0,.6,1)',fill:'forwards'}).onfinish=()=>{
        outer.remove();corner.classList.remove('got');void corner.offsetWidth;corner.classList.add('got')};
    }
    const take=t=>{const same=find(t);if(same)same.count++;else held.push({id:t.id,name:t.name,price:t.price,currency:t.currency,href:t.href,picture:t.picture,...(t.plain?{plain:true}:{}),...(t.unit?{unit:t.unit}:{}),count:1});changed('took',t);fly()};
    take.less=t=>{const same=find(t);if(!same)return;if(!--same.count)held=held.filter(i=>i!==same);changed('removed',t)};
    // Emptying can be taken back until something else is gathered.
    take.clear=()=>{take.last=held;held=[];changed('removed',{id:'everything'})};
    take.undo=()=>{held=take.last||[];take.last=null;changed('took',{id:'everything back'})};
    take.count=t=>find(t)?.count||0;take.draw=draw;
    Object.defineProperty(take,'items',{get:()=>held});
    // For a saved journey: the basket as it stood (set), and one more of a thing, seen going from where it stands (shown).
    take.set=list=>{held=list.map(i=>({...i}));draw();cast?.marks()};
    take.shown=(t,from)=>{const same=find(t);if(same)same.count++;else held.push({...t,count:1});draw();cast?.marks();if(from){hand=[...from,performance.now()];fly()}};
    corner.onclick=e=>{e.stopPropagation();if(saved)saved.basket?.();else jump(act('basket',{basket:held}))};
    return take;
  }
  const money=(v,currency)=>new Intl.NumberFormat(language,{style:'currency',currency,currencyDisplay:'narrowSymbol',maximumFractionDigits:v%1?2:0}).format(v);
  // The viewer goes somewhere by hand: forget what was waiting, go at once.
  function jump(done){
    queue=[];if(coming){stage.drop(coming.thing);coming=null}
    impatient=true;stage.hurry();
    done.then(r=>{if(r?.ok===false)impatient=false},()=>{impatient=false});
  }
  // (A saved journey has no flow to open a thing in: the thing's own page at its source opens, if it has one.)
  const openThing=(step,t)=>{if(self.FLOW_JOURNEY){if(/^https:\/\//.test(t.href||''))window.open(t.href,'_blank','noopener,noreferrer');return}jump(act('open',{id:step.id,thing:t.id}))};
  // Close what was opened and return to where it was opened from, be it a place
  // or a thought, with everything as it was left.
  const back=()=>{
    if(now?.step?.chart?.path.length){openPart(now.step,now.step.chart.path.slice(0,-1));return true}
    if(!now?.step?.card)return false;
    // The basket of a saved journey is a scene of it, not something opened over one: there is nothing to close.
    if(now.step.card.still)return true;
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
    // A basket of a saved journey has the link that was given for it.
    if(step.card.link){setTimeout(()=>{step.order={link:step.card.link}},700);return}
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
  // The lines of a city over its map. A station pressed is a question for the flow, as a pressed part of a figure is.
  const scheme=window.makeTransit?makeTransit($('air'),stage,{onStation:(name,lines,place)=>{if(!self.FLOW_JOURNEY)act('station',{thing:name,around:lines.join('; '),where:place}).catch(()=>{})}}):null;
  window.flowScheme=scheme;
  const steps=new Map(),past=[];let queue=[],now=null,coming=null,impatient=false,spoken=null,typedAt=null,era=0;
  const log=window.flowLog={steps:[],gaps:[],said:null,film:()=>({on:reel&&{id:reel.id,video:reel.video,shown:!!reel.thing},ahead:wound&&{id:wound.id,video:wound.video},spoilt:[...spoilt]}),state:()=>({paused,cut:cutMode,depth:depthMode,relief:!!now?.thing?.depths,kept:steps.size,past:past.length,now:now?.step?.id,explored:!!now?.explored,impatient,coming:coming?.step?.id,walk:now?.step?.walk&&{at:now.step.walk.at,over:now.step.walk.over,back:!!now.step.walk.back,ready:now.step.walk.ready===undefined?"?":!!now.step.walk.ready},queue:queue.map(s=>({id:s.id,detail:!!s.detail,image:!!s.image,settled:settled(s),visible:visible(s),again:!!s.again}))})};
  // A short trail of what the server did to the queue, for whoever looks into the page.
  const trail=(...e)=>{(log.trail??=[]).push(e);if(log.trail.length>60)log.trail.shift()};
  const held=()=>holding&&!holding.dragging&&performance.now()-holding.at>320;
  let holding=null;
  const taking=gathering();if(self.FLOW_JOURNEY)self.FLOW_JOURNEY.take=taking;
  cast=makeWords($('air'),stage,{onPlace:(step,name,x,y)=>{if(self.FLOW_JOURNEY)return;cast.ring(x,y);keep(step,14);act('place',{id:step.id,thing:name}).catch(()=>{})},format:v=>number.format(v),onFrame:(step,v)=>{const f=step.fig;if(!f?.frames)return;f.pos=v;f.taken=f.played=true;keep(step)},onDial:(step,v)=>{keep(step,14);if(now)now.asked=era;act('set',{id:step.id,index:v}).catch(()=>{})},onDoor:()=>{impatient=true},onReel:step=>{step.reel='asked';films()},onOffer:(step,i)=>{act('offer',{index:i,id:step.id}).catch(()=>{});impatient=true},money,
    onThing:openThing,onTake:taking,onView:view,onForm:(step,f)=>{step.shown={...step.shown,form:f};redraw(step);act('turned').catch(()=>{})},onUp:(step,n)=>openPart(step,step.chart.path.slice(0,n)),onOpen:(step,v)=>{if(step.mechanism){if(!!step.bare===!v)return;step.bare=!v;step.fresh=true}else{stage.open(v);wear()}step.linger=stage.rest+2;act('turned').catch(()=>{})},edited:step=>C.edited(C.imageFor(C.worn(look,step),{paper:face.paper})),sheet:step=>makeSheet(step,{say:words,money,number:v=>number.format(v),basket:taking,press,back,order}),say:new Proxy({},{get:(_,k)=>words[k]})});

  async function fetchPicture(id){
    const res=await fetch('photo/'+id);
    if(!res.ok||res.status===204)throw Error(res.status);
    const blob=await res.blob();line.mark('data',blob.size);
    const image=await createImageBitmap(blob);if(!id.includes('/')&&/png|webp|avif|gif/.test(blob.type)&&seeThrough(image))clears.add(image);return image;
  }
  // A picture may bring its own outline: a logo, a mark, a thing with nothing behind it. It is drawn by that outline alone
  // and in its own colours: not printed, not lifted, not framed, without depth. One that would sink into the ground of the
  // stage (dark letters on the dark) lies on a light plate, and one beside something built lies on white.
  const clears=new WeakSet(),small=image=>{const c=new OffscreenCanvas(64,64),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,64,64);return x.getImageData(0,0,64,64).data};
  function seeThrough(image){const d=small(image);let n=0;for(let i=3;i<d.length;i+=4)if(d[i]<26)n++;return n>4096*.03}
  function legible(image){
    const d=small(image),lum=v=>C.luminance(v),ground=lum(C.unhex(face.ground))+.05;let all=0,lost=0;
    for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;const l=lum([d[i],d[i+1],d[i+2]].map(v=>(v/255)**2.2))+.05;all++;if(Math.max(l,ground)/Math.min(l,ground)<2)lost++}
    return lost<all*.3;
  }
  function onWhite(image){const c=new OffscreenCanvas(image.width,image.height),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(image,0,0);image.close?.();return createImageBitmap(c)}
  // The darkroom (things.js): a photograph is measured and printed well before it is shown.
  // The measure of a picture is kept, so that a closer copy of it is printed the same way.
  // `localStorage.flowPlain='1'` shows pictures as they came, to compare.
  let plain=false;try{plain=localStorage.flowPlain==='1'}catch{}
  self.FLOW_PLAIN=plain;
  let darkroom=null;const rooms=new Map(),grades=new Map();
  if(!plain)try{darkroom=new Worker('things.js');darkroom.onmessage=({data})=>{const done=rooms.get(data.id);rooms.delete(data.id);if(done)done(data);else data.bitmap?.close?.()};darkroom.onerror=()=>{for(const done of rooms.values())done(null);rooms.clear();darkroom=null}}catch{}
  const printed=(key,image,work)=>!darkroom?Promise.resolve(image):new Promise(done=>{
    const id=++printed.last,late=setTimeout(()=>{if(rooms.delete(id))done(image)},4000);
    rooms.set(id,r=>{clearTimeout(late);if(!r?.bitmap)return done(image);if(r.grade){grades.set(key,r.grade);if(grades.size>240)grades.delete(grades.keys().next().value)}image.close?.();done(r.bitmap)});
    darkroom.postMessage({id,image,develop:{work:!!work,grade:grades.get(key)||null}});
  });
  printed.last=0;
  // A logo is shown as a sign: on a light plate of its own, with room around it,
  // so that dark lettering never sinks into the dark stage.
  function plate(image){
    const pad=Math.round(Math.max(image.width,image.height)*.16),w=image.width+pad*2,h=Math.max(image.height+pad*2,Math.round(w/2.2)),c=new OffscreenCanvas(w,h),x=c.getContext('2d');
    x.fillStyle='#f3f1ec';x.beginPath();x.roundRect(0,0,w,h,Math.round(pad*.6));x.fill();x.drawImage(image,pad,(h-image.height)/2);image.close?.();
    return createImageBitmap(c);
  }
  // The computer lifts subjects off their backgrounds where it can ("native"). Where
  // it cannot, a small model does it in this page, on another thread ("model"): one
  // picture at a time, each outline kept for as long as the page lives.
  let cutMode='native',cutWork=null;const cutAsked=new Map(),cutKept=new Map();
  function liftHere(id,part){
    const key=id+(part?'|'+part.map(v=>v.toFixed(3)).join(','):'');
    if(!cutKept.has(key)){
      cutKept.set(key,fetchPicture(id).then(image=>new Promise(done=>{
        if(!cutWork){
          cutWork=new Worker('cut.js');
          cutWork.onmessage=({data})=>{if(data.failed)cutMode='none';cutAsked.get(data.id)?.(data.mask||null);cutAsked.delete(data.id)};
          cutWork.onerror=()=>{cutMode='none';for(const end of cutAsked.values())end(null);cutAsked.clear()};
        }
        const n=++liftHere.last;cutAsked.set(n,done);
        cutWork.postMessage({id:n,image,part:part||null,threads:self.crossOriginIsolated?Math.max(1,Math.min(4,(navigator.hardwareConcurrency||2)-1)):1},[image]);
      })).catch(()=>null));
      if(cutKept.size>120)cutKept.delete(cutKept.keys().next().value);
    }
    // Whoever asks gets a copy: the outline itself stays for the next one.
    return cutKept.get(key).then(mask=>mask?createImageBitmap(mask):null);
  }
  liftHere.last=0;
  // How far each part of a photograph is from the camera: a small grey picture, white where things are near. The
  // server has it if the picture was measured before; otherwise a model in this page measures it, on another thread,
  // and the server is given the result to keep. A picture never waits for its depth: it rises into it when it comes.
  let depthMode='none',depthWork=null;const depthAsked=new Map(),depthKept=new Map();
  function measureHere(id){
    return fetchPicture(id).then(image=>new Promise(done=>{
      if(!depthWork){
        depthWork=new Worker('depth.js');
        depthWork.onmessage=({data})=>{if(data.failed)depthMode='none';depthAsked.get(data.id)?.(data);depthAsked.delete(data.id)};
        depthWork.onerror=()=>{depthMode='none';for(const end of depthAsked.values())end({});depthAsked.clear()};
      }
      const n=++measureHere.last;depthAsked.set(n,({depth,png})=>{if(depth&&png)post('depth',{id,png}).catch(()=>{});done(depth||null)});
      depthWork.postMessage({id:n,image,threads:self.crossOriginIsolated?Math.max(1,Math.min(4,(navigator.hardwareConcurrency||2)-1)):1},[image]);
    })).catch(()=>null);
  }
  measureHere.last=0;
  function depthOf(id){
    if(!depthKept.has(id)){
      depthKept.set(id,fetch('photo/'+id+'/depth').then(r=>r.status===200?r.blob().then(b=>createImageBitmap(b)):null).catch(()=>null).then(have=>have||(depthMode==='model'?measureHere(id):null)));
      // Nothing measured, and nobody to measure it yet: it is asked again when the picture is next wanted.
      depthKept.get(id).then(d=>{if(!d)depthKept.delete(id)});
      if(depthKept.size>120)depthKept.delete(depthKept.keys().next().value);
    }
    return depthKept.get(id).then(d=>d?createImageBitmap(d):null);
  }
  // The subject's outline, if there is one. The picture does not wait for it long; a model in the page is given a little more time than the computer needs.
  const outline=(id,part,most=2500)=>cutMode==='none'?Promise.resolve(null):Promise.race([(cutMode==='model'?liftHere(id,part):fetchPicture(id+'/mask'+(part?'?part='+part.map(v=>v.toFixed(3)).join(','):''))).catch(()=>null),new Promise(r=>setTimeout(r,cutMode==='model'?most*2.6:most,null))]);
  // A mask that shreds its subject (branches, grass, lace) does not step forward:
  // its edge is long for what it encloses. The picture then stays whole.
  function shredded(mask,picture){
    if(!mask)return false;
    const w=160,h=Math.max(8,Math.round(w*mask.height/mask.width)),c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});
    x.drawImage(mask,0,0,w,h);const d=x.getImageData(0,0,w,h).data,on=i=>d[i*4]>128;let area=0,edge=0;
    for(let y=1;y<h-1;y++)for(let q=1;q<w-1;q++){const i=y*w+q;if(!on(i))continue;area++;if(!on(i-1)||!on(i+1)||!on(i-w)||!on(i+w))edge++}
    // Nor does one that the edges of the picture cut off above or at the sides: it is no thing, it is the picture.
    // One side cut over a quarter of its length is enough; the lower edge does not count, there people and things stand.
    let left=0,right=0,above=0;for(let y=0;y<h;y++){left+=on(y*w+1);right+=on(y*w+w-2)}for(let q=0;q<w;q++)above+=on(w+q);const cut=left+right+above,side=Math.max(left/h,right/h,above/w);
    // Nor one that falls into pieces (a movement of wheels, a heap of things): the largest piece must hold most of it.
    const seen=new Uint8Array(w*h);let largest=0,all=0;
    for(let s=0;s<w*h;s++){if(seen[s]||!on(s))continue;let n=0;const stack=[s];seen[s]=1;
      while(stack.length){const i=stack.pop(),q=i%w;n++;for(const j of [q>0?i-1:-1,q<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&!seen[j]&&on(j)){seen[j]=1;stack.push(j)}}
      largest=Math.max(largest,n);all+=n}
    return area>0&&(edge*edge/(4*Math.PI*area)>9||side>.18||cut/(2*h+w)>.09||largest<all*.8||torn(mask,picture));
  }
  // Nor one whose edge runs in and out all along (leaves before a body, a torn fur, spray): its length is measured once as
  // it is and once a little smoothed, on a copy where the thing is always the same size. A clean outline loses next to
  // nothing by that, a ragged one a twentieth and more.
  // But an outline with fine detail of its own is as long as a torn one: the feathers of a spread wing, the railing of a
  // lighthouse, the arms of a spacesuit. What tells the two apart is the picture. A true outline runs where the picture
  // changes; a tear wanders through what is all one colour. So up to an eighth longer it is taken, if nearly all of it
  // has a clear step of colour across it. Past that, and without the picture, the old measure decides.
  const torn=(mask,picture)=>{const r=ragged(mask);return r>1.13||r>1.035&&!(picture&&trueTo(picture,mask)>=.85)};
  // The share of the outline with a clear step of colour across it, three points to either side, on a small copy.
  function trueTo(picture,mask){
    const N=320,k=N/Math.max(picture.width,picture.height),w=Math.max(8,Math.round(picture.width*k)),h=Math.max(8,Math.round(picture.height*k));
    const seen=(image,soft)=>{const x=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});if(soft)x.filter='blur(1.5px)';x.drawImage(image,0,0,w,h);return x.getImageData(0,0,w,h).data};
    const p=seen(picture),m=seen(mask),s=seen(mask,true),on=(q,r)=>m[(r*w+q)*4]>128,slope=(q,r)=>s[(r*w+q)*4];let clear=0,all=0;
    for(let r=1;r<h-1;r++)for(let q=1;q<w-1;q++){
      if(!on(q,r)||on(q-1,r)&&on(q+1,r)&&on(q,r-1)&&on(q,r+1))continue;
      const gx=slope(q+1,r)-slope(q-1,r),gy=slope(q,r+1)-slope(q,r-1),n=Math.hypot(gx,gy);if(n<1)continue;
      const xo=Math.round(q-gx/n*3),yo=Math.round(r-gy/n*3),xi=Math.round(q+gx/n*3),yi=Math.round(r+gy/n*3);
      // A part too thin to have an inside three points in is not asked.
      if(xo<0||yo<0||xi<0||yi<0||xo>=w||xi>=w||yo>=h||yi>=h||on(xo,yo)||!on(xi,yi))continue;
      const a=(yo*w+xo)*4,b=(yi*w+xi)*4;all++;if(Math.max(Math.abs(p[a]-p[b]),Math.abs(p[a+1]-p[b+1]),Math.abs(p[a+2]-p[b+2]))>30)clear++;
    }
    return all>40?clear/all:0;
  }
  function ragged(mask){
    const a=new OffscreenCanvas(96,96).getContext('2d',{willReadFrequently:true});a.drawImage(mask,0,0,96,96);const m=a.getImageData(0,0,96,96).data;let x0=96,x1=-1,y0=96,y1=-1;
    for(let i=0;i<96*96;i++)if(m[i*4]>128){const q=i%96,r=i/96|0;x0=Math.min(x0,q);x1=Math.max(x1,q);y0=Math.min(y0,r);y1=Math.max(y1,r)}if(x1<0)return false;
    const X=(x0-1)/96*mask.width,Y=(y0-1)/96*mask.height,w=(x1-x0+3)/96*mask.width,h=(y1-y0+3)/96*mask.height,k=300/Math.max(w,h),N=340;
    const flat=()=>{const x=new OffscreenCanvas(N,N).getContext('2d',{willReadFrequently:true});x.fillStyle='#000';x.fillRect(0,0,N,N);x.imageSmoothingQuality='high';return x},x=flat();x.drawImage(mask,X,Y,w,h,20,20,w*k,h*k);
    // The largest piece alone: scraps beside it are dropped anyway (scene.js) and say nothing about its edge.
    const px=x.getImageData(0,0,N,N),d=px.data,seen=new Uint8Array(N*N);let best=[];
    for(let s=0;s<N*N;s++){if(seen[s]||d[s*4]<=128)continue;const all=[s];seen[s]=1;for(let n=0;n<all.length;n++){const i=all[n];for(const j of [i-1,i+1,i-N,i+N])if(!seen[j]&&d[j*4]>128){seen[j]=1;all.push(j)}}if(all.length>best.length)best=all}
    d.fill(0);for(const i of best)d[i*4]=255;for(let i=3;i<d.length;i+=4)d[i]=255;x.putImageData(px,0,0);
    const long=x=>{const d=x.getImageData(0,0,N,N).data,on=(q,r)=>d[(r*N+q)*4]>128;let s=0,t=0;for(let r=0;r<N-1;r++)for(let q=0;q<N-1;q++){const v=on(q,r),e=on(q+1,r),f=on(q,r+1);s+=(v!==e)+(v!==f);t+=(v!==on(q+1,r+1))+(e!==f)}return Math.PI/8*(s+t/Math.SQRT2)};
    const y=flat();y.filter='blur(2.5px)';y.drawImage(x.canvas,0,0);return long(x)/Math.max(1,long(y));
  }
  // In a painting one figure is wanted, not all that is painted: its own outline
  // is cut within its area. What has none is shown as a close view of that part.
  // An outline that fills its whole box is no outline: the box itself would step out.
  // Nor one that the box itself cuts: where two things hang together (two birds passing a fish) the outline within the box
  // of one ends in a straight line through the other, and what would step out is a thing sliced by a ruler. A side of the
  // box along which the outline lies for more than a seventh of its length says so; a twig or a beak crossing it does not.
  function severed(mask,[a,b,c,d]){
    const N=96,x=new OffscreenCanvas(N,N).getContext('2d',{willReadFrequently:true});x.drawImage(mask,0,0,N,N);const p=x.getImageData(0,0,N,N).data,on=(q,r)=>q>=0&&r>=0&&q<N&&r<N&&p[(r*N+q)*4]>128;
    const x0=Math.max(1,Math.round(a*N)+1),x1=Math.min(N-2,Math.round((a+c)*N)-2),y0=Math.max(1,Math.round(b*N)+1),y1=Math.min(N-2,Math.round((b+d)*N)-2);if(x1-x0<4||y1-y0<4)return false;
    let l=0,r=0,u=0,w=0;for(let y=y0;y<=y1;y++){l+=on(x0,y);r+=on(x1,y)}for(let q=x0;q<=x1;q++){u+=on(q,y0);w+=on(q,y1)}
    // (A side that is the picture's own edge is judged with the picture, in shredded.)
    const share=[a>.02?l/(y1-y0+1):0,a+c<.98?r/(y1-y0+1):0,b>.02?u/(x1-x0+1):0,b+d<.98?w/(x1-x0+1):0];
    return Math.max(...share)>1/7;
  }
  function boxy(mask,[a,b,c,d]){
    const x=new OffscreenCanvas(48,48).getContext('2d',{willReadFrequently:true});x.drawImage(mask,0,0,48,48);const p=x.getImageData(0,0,48,48).data;let on=0,all=0;
    for(let r=Math.floor(b*48);r<Math.ceil((b+d)*48);r++)for(let q=Math.floor(a*48);q<Math.ceil((a+c)*48);q++){all++;if(p[(r*48+q)*4]>128)on++}
    return all>0&&on/all>.8;
  }
  const figure=(id,part)=>outline(id,part,6000).then(m=>m&&!boxy(m,part)&&!severed(m,part)?m:null);
  // Goods are cut out on another thread; without it, here.
  let knife=null;const knives=new Map();
  try{knife=new Worker('things.js');knife.onmessage=({data:{id,part}})=>{knives.get(id)?.(part);knives.delete(id)};knife.onerror=()=>{for(const done of knives.values())done(null);knives.clear();knife=null}}catch{}
  const cutOff=(image,mask)=>knife?new Promise(done=>{const id=++cutOff.last;knives.set(id,done);setTimeout(()=>{if(knives.delete(id))done(null)},8000);knife.postMessage({id,image,mask,plain})}):Promise.resolve(null);
  cutOff.last=0;
  async function gather(step){
    if(step.image||step.loading)return;
    step.loading='things';
    if(step.place)step.things=step.things.slice(0,grid().size);if(step.card?.basket){step.heap=true;step.things=step.things.filter(t=>t.picture||t.plain)}
    // What has no picture of its own stands as a token drawn from its name.
    const got=await Promise.allSettled(step.things.map(async t=>{if(!t.picture)return {part:token(t.name)};const [image,mask]=await Promise.all([fetchPicture(t.picture),outline(t.picture)]);return {image,mask}}));
    step.things=step.things.filter((t,i)=>got[i].status==='fulfilled');
    if(step.things.length){
      const ready=got.filter(g=>g.status==='fulfilled').map(g=>g.value);
      await Promise.all(ready.map(async v=>{v.part??=await cutOff(v.image,v.mask)}));
      const {canvas,spots,cell}=arrange(ready,step.place?(step.things.every(t=>t.plain)?'board':'place'):step.heap?'heap':'');
      step.spots=spots;step.cell=cell[0];step.image={id:'things',bitmap:canvas,cut:true};
    }else delete step.things;
    step.loading=null;
  }
  // The Earth for a step. If the map cannot be had, the step goes on without it.
  // The tiles each map was built from are kept by step, for a journey to carry exactly those; a step the channel
  // drops lets them go, and no more than the last sixty maps are kept.
  const charted=new Map();
  function chart(step){
    if(step.atlas||step.charting)return;
    // A globe comes with the middle of its places towards the eye. From then on it is where the viewer takes it.
    if(!step.map.faced)step.map={...step.map,at:atlas.facing(step.map),faced:true};
    step.charting=atlas.build(step.map,{seen:n=>line.mark('data',n),language:language}).then(a=>{step.atlas=a;if(a.tiles?.length){charted.set(step.id,a.tiles);if(charted.size>60)charted.delete(charted.keys().next().value)}},()=>{step.map=null;step.lost=true}).finally(()=>{step.charting=null});
  }
  // Layers are cut on another thread. Without them a picture simply stays whole.
  const cutter=new Worker('scene.js'),cuts=new Map();
  cutter.onmessage=({data:{id,made}})=>{cuts.get(id)?.(made||null);cuts.delete(id)};cutter.onerror=()=>{for(const done of cuts.values())done(null);cuts.clear()};
  // `area`: the outline was cut within the part's box only; where the box cut it, it melts.
  const layered=(image,mask,photo,area=false)=>new Promise(done=>{const id=++layered.last;cuts.set(id,done);setTimeout(()=>{cuts.delete(id);done(null)},6000);cutter.postMessage({id,image,mask,part:photo.part,small:!!photo.work,area})});layered.last=0;
  // The strokes of a picture are measured on another thread, and join it when ready.
  const measurer=new Worker('lines.js'),measures=new Map();let measured=0;
  measurer.onmessage=({data:{id,made}})=>{measures.get(id)?.(made||null);measures.delete(id)};
  const flowRound=(scene,ratio,kind)=>new Promise(done=>{const id=++measured;measures.set(id,done);measurer.postMessage({id,rim:scene.rim,part:scene.part,ratio,kind})});
  const strokesOf=(image,kind,soft)=>new Promise(done=>{const id=++measured;measures.set(id,done);measurer.postMessage({id,image,kind,soft})});
  const riverOf=s=>{const w=C.worn(look,s),r=w.river;if(w.manner==='blocks')return 'grid';return r&&r!=='auto'?r:s.river||'silk'};
  // A detail is cut from the larger copy.
  // The part comes from the best copy the source has, by a route of its own; a saved journey, or a source that has no
  // better, cuts it from the picture at hand. It is cut first and developed after: an original may be tens of megapixels.
  async function detail(photo){
    const long=Math.min(8192,Math.ceil(Math.max(innerWidth,innerHeight)*devicePixelRatio));let at=photo.crop,big,real=null;
    try{
      if(self.FLOW_JOURNEY)throw Error('no server');
      const res=await fetch('photo/'+photo.id+'/close?part='+at.map(n=>Math.min(1,Math.max(0,n)).toFixed(4)).join(',')+'&long='+long);if(res.status!==200)throw Error(res.status);
      const blob=await res.blob(),lies=(res.headers.get('x-part')||'').split(',').map(Number);if(lies.length!==4||!lies.every(Number.isFinite))throw Error('no part');
      line.mark('data',blob.size);big=await createImageBitmap(blob);at=lies;real=+res.headers.get('x-long')||null;
    }catch{at=photo.crop;big=await fetchPicture(photo.id+'/large').catch(()=>fetchPicture(photo.id))}
    const {width:W,height:H}=big,x=Math.min(W-1,Math.max(0,Math.round(at[0]*W))),y=Math.min(H-1,Math.max(0,Math.round(at[1]*H))),w=Math.min(W-x,Math.max(1,Math.round(at[2]*W))),h=Math.min(H-y,Math.max(1,Math.round(at[3]*H)));
    const cut=x||y||w<W||h<H?await createImageBitmap(big,x,y,w,h):big;if(cut!==big)big.close?.();
    log.detail={w,h,crop:photo.crop,real};
    // A part takes the tone found for the whole picture, if that was seen; what is found for a part stays the part's own.
    // A close view is the picture itself, sharp and whole: nothing is lifted out of a part of a figure.
    return [await printed(grades.has(photo.id)?photo.id:photo.id+'/'+photo.crop.join(),cut,photo.work||photo.flat),null];
  }
  // The second picture of a curtain, once the first is here: it never holds the first back. Its depth rises when it comes.
  // Both are asked for at once, and the scene waits for both, six seconds at most: a comparison of one thing is none.
  function second(step){
    const v=step.versus?.photo;if(!v||step.image?.second?.id===v.id)return;
    if(step.twin?.id!==v.id){const twin=step.twin={id:v.id};setTimeout(()=>{twin.late=true},6000);
      fetchPicture(v.id).then(b=>printed(v.id,b,v.work||v.flat)).then(b=>{if(step.gone)b.close?.();else twin.bitmap=b},()=>{twin.late=twin.lost=true})}
    if(!step.twin.bitmap||!step.image||step.image.id!==step.photo?.id||step.loading2===v.id)return;
    step.loading2=v.id;
    Promise.resolve(step.twin.bitmap).then(bitmap=>{
      if(step.versus?.photo?.id!==v.id||!step.image)return;
      const img=step.image={...step.image,second:{id:v.id,bitmap},depth2:undefined};
      if(now?.step===step){step.fresh=true;step.linger=0;keep(step,9)}
      if(!v.work&&!v.flat)depthOf(v.id).then(d=>{if(d&&step.image===img)img.depth2=d;else d?.close?.()});
    }).catch(()=>{}).finally(()=>{if(step.loading2===v.id)step.loading2=null});
  }
  // A figure is drawn only if it can be read: every mark has a name and a number. One that has not is told to the writers.
  function readable(f){
    const num=Number.isFinite,named=n=>typeof n==='string'&&!!n.trim(),items=l=>Array.isArray(l)&&l.length>0&&l.every(i=>named(i.n??i[0])&&num(i.v??i[1])&&(!i.c?.length||items(i.c)));
    if(f.kind==='share'||f.kind==='line'||!f.kind)return true;
    if(f.kind==='lines')return f.series?.length>0&&f.series.every(s=>s.points?.length>0&&s.points.every(p=>num(p[0])&&num(p[1])))&&(f.series.length===1||f.series.every(s=>named(s.name)));
    if(f.kind==='scatter')return (f.points||f.frames?.flatMap(m=>m.points)||[]).every(p=>num(p.x)&&num(p.y))&&named(f.x)&&named(f.y);
    if(f.kind==='flow')return f.links?.length>0&&f.links.every(l=>named(l.from)&&named(l.to)&&num(l.v));
    return f.frames?f.frames.every(m=>items(m.items)):items(f.items);
  }
  async function picture(step){
    if(step.fig&&step.read!==step.fig){step.read=step.fig;if(!readable(step.fig)){step.fig=null;step.chart=null;trouble('figure',{id:step.id,what:step.focus||'',where:'step '+step.id,detail:'the figure was not drawn: a mark of it has no name or no number'})}}
    if(step.map)return chart(step);
    if(step.things){if(step.things.length)return gather(step);return}
    second(step);
    const photo=step.photo;
    if(!photo||step.image?.id===photo.id||step.loading===photo.id)return;
    // A work of art, a print, a diagram, any flat sheet stands whole: no part is lifted out of it and it has no relief.
    const sheet=photo.work||photo.flat,form=(yields(step)?null:step.form||step.shape)||step.build||step.solid||step.model||step.fig||step.mech||step.mechanism;
    step.loading=photo.id;
    try{
      const [bitmap,mask]=photo.logo?[await fetchPicture(photo.id).then(b=>clears.has(b)&&!form&&legible(b)?b:plate(b)),null]:photo.crop?await detail(photo):await Promise.all([fetchPicture(photo.id).then(b=>clears.has(b)?form||step.versus?onWhite(b):legible(b)?b:plate(b):photo.film?b:printed(photo.id,b,sheet)),step.versus||sheet||form?null:outline(photo.id)]).then(([b,m])=>[b,m&&shredded(m,b)?m.close?.():m]);
      if(step.gone){bitmap.close?.();mask?.close?.();return}
      if(clears.has(bitmap)){mask?.close?.();if(step.photo?.id===photo.id)step.image={id:photo.id,bitmap,cut:true,clear:true};else bitmap.close();return}
      // (A film's still is shown as it came: its frames are not printed either, and the colour would jump between them.)
      // A curtain scene is never lifted into layers: its two pictures stand in one pane.
      const scene=photo.part!==false&&!step.versus&&!sheet&&mask&&!form?await layered(bitmap,mask,photo).catch(()=>null):null;
      if(step.photo?.id===photo.id){const own=step.image={id:photo.id,sheet:!!sheet,bitmap,mask,scene,around9:C.surround(pixels(bitmap,mask,scene),step.world?.air),frame:step.open&&!(step.open.form||step.build||step.solid||step.shape&&!yields(step)||step.model||step.fig)&&!photo.logo&&!step.versus?step.open.frame:(sheet||plateFor(step)||(step.shape||step.form)&&yields(step))&&!photo.logo?frameOf(bitmap,riverOf(step),sheet||!plateFor(step)?0:({left:1,right:-1})[(look.mine?.includes('textPlace')?null:step.frame?.text)||C.worn(look,step).textPlace]||0):undefined};if(!form&&!own.frame)strokesOf(bitmap,riverOf(step),!photo.work).then(l=>{own.lines=l});if(!form&&!sheet&&!photo.logo&&!photo.crop)depthOf(photo.id).then(d=>{if(d&&step.image===own)own.depth=d;else d?.close?.()});if(scene?.rim?.length>40)flowRound(scene,bitmap.width/bitmap.height,riverOf(step)).then(l=>{own.around=l})}
    }catch(error){if(photo.crop)console.warn('detail',error?.message);if(step.photo?.id===photo.id)step.photo=null}
    finally{if(step.loading===photo.id)step.loading=null}
  }
  // A painting is framed by thin threads of the river in its present style,
  // tinted by the painting's own edge.
  // `tether`: +1 or -1 when the picture is a plate beside something built: two
  // threads then run from it towards that thing, and light travels along them.
  function frameOf(image,kind,tether=0){
    const N=Lines.N,straight=kind==='lattice'||kind==='grid',S=kind==='rings'?6:straight?8:10,T=tether?2:0,ratio=image.width/image.height,data=new Float32Array((N+1)*(S+T)*4);
    const amp={silk:.006,waves:.016,vortex:.011,storm:.019,rings:0,lattice:0,grid:0}[kind]??.007,often=kind==='waves'?9:kind==='storm'?13:6;
    const x=new OffscreenCanvas(16,16).getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,16,16);const d=x.getImageData(0,0,16,16).data,c=[0,0,0];let n=0;
    for(let i=0;i<256;i++){const q=i%16,r=i>>4;if(q&&q<15&&r&&r<15)continue;for(let j=0;j<3;j++)c[j]+=((d[i*4+j]/255)**2.2);n++}
    const l=(.2126*c[0]+.7152*c[1]+.0722*c[2])/n||.001,tone=c.map(v=>Math.min(1.1,v/n*Math.min(6,Math.max(1,.32/l))));
    // The frame is the river itself, and it is never a whole frame: the threads come out of the river, take the
    // picture by two opposite corners, lie along its edge there for a stretch, and go back into the river. The
    // other two corners are left free: there the picture comes apart into the scene (the stage is told which pair
    // is held). Taut where a thread holds, free and waving where it comes and goes.
    const rnd=(a,b)=>{const v=Math.sin(a*127.1+b*311.7+7.3)*43758.5453;return v-Math.floor(v)};
    const way=kind==='vortex'?()=>1:kind==='rings'?s=>s%2?1:-1:s=>rnd(s,1)<.5?1:-1,hold=rnd(Math.round(tone[0]*97)+3,Math.round(ratio*31))<.5?1:-1;
    for(let s=0;s<S;s++){
      const off=.010+(s%4)*.009,r=straight?0:.012+off*1.6,w=ratio/2+off,h=.5+off,sides=[2*(w-r),2*(h-r)],arc=Math.PI*r/2,per=2*(sides[0]+sides[1])+4*arc;
      // A point on the rounded outline, its direction and its outward side.
      const on=g=>{g=((g%per)+per)%per;const corners=[[w-r,-h+r],[w-r,h-r],[-w+r,h-r],[-w+r,-h+r]],dirs=[[1,0],[0,1],[-1,0],[0,-1]];
        for(let q=0;q<4;q++){const len=sides[q%2],d=dirs[q],n=[d[1],-d[0]],c=corners[q],c0=corners[(q+3)%4];
          if(g<len){const x=c0[0]+n[0]*r+d[0]*g,y=c0[1]+n[1]*r+d[1]*g;return [x,y,d[0],d[1],n[0],n[1]]}g-=len;
          if(g<arc||q===3){const a=r?Math.min(1,g/arc)*Math.PI/2:0,d1=dirs[(q+1)%4],nx=n[0]*Math.cos(a)+d[0]*Math.sin(a),ny=n[1]*Math.cos(a)+d[1]*Math.sin(a);return [c[0]+nx*r,c[1]+ny*r,d[0]*Math.cos(a)+d1[0]*Math.sin(a),d[1]*Math.cos(a)+d1[1]*Math.sin(a),nx,ny]}g-=arc;
        }};
      // Its corners along the outline: right top, right bottom, left bottom, left top.
      const corners=[sides[0]+arc/2,sides[0]+arc+sides[1]+arc/2,2*sides[0]+2*arc+sides[1]+arc/2,2*sides[0]+3*arc+2*sides[1]+arc/2],corner=corners[(hold>0?0:1)+2*(s%2)];
      const dir=way(s),run=per*(.13+.15*rnd(s,3)),g0=corner+per*(rnd(s,2)-.5)*.07-dir*run/2,far=1.15+.7*rnd(s,4),lean=.35+.75*rnd(s,5),IN=straight?26:32,OUT=IN,RUN=N-IN-OUT;
      const end=k=>{const [x,y,tx,ty,nx,ny]=on(g0+dir*run*k);return {x,y,tx:tx*dir,ty:ty*dir,nx,ny}};
      const A=end(0),B=end(1),put=(k,x,y,d)=>data.set([x,y,d,1],(s*(N+1)+k)*4);
      // A curve that leaves the river far out and comes to lie along the edge; and its mirror.
      const lead=(P,sign,u)=>{const e=u*u*(3-2*u),back=(1-u)*far,out=(straight?0:lean*far)*(1-e)*(1-u*.4);return [P.x-sign*P.tx*back+P.nx*out,P.y-sign*P.ty*back+P.ny*out,.032+off+Math.hypot(back,out)*.9]};
      for(let k=0;k<IN;k++)put(k,...lead(A,1,k/IN));
      for(let k=0;k<RUN;k++){const [x,y]=on(g0+dir*run*k/(RUN-1));put(IN+k,x,y,.032+off)}
      for(let k=0;k<OUT;k++)put(IN+RUN+k,...lead(B,-1,1-(k+1)/OUT));
      data.set([...tone.map(v=>v*(.78+.3*rnd(s,6))),s/S],(s*(N+1)+N)*4);
    }
    for(let s=0;s<T;s++){
      const x0=tether*(ratio/2+.03),y0=.18+s*.14,reach=2.05+s*.12,drop=.5-s*.16;
      for(let k=0;k<N;k++){const t=k/(N-1),e=t*t*(3-2*t);data.set([x0+tether*reach*t,y0+drop*e+.06*Math.sin(t*Math.PI)*(s?-1:1),.04+.3*Math.sin(t*Math.PI),1],((S+s)*(N+1)+k)*4)}
      data.set([...tone.map(v=>v*1.15),.3+s*.4],((S+s)*(N+1)+N)*4);
    }
    return {data,n:S+T,points:N,straight,frame:true,ratio,hold};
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
  // Complete as the server tells it: all it will bring is known, though the page may load its picture only when its turn comes.
  const complete=s=>!!s.alone||!!s.done&&!!(s.photo||s.shape||s.fig||s.list||s.code||s.model||s.mechanism||s.solidScene||s.solid||s.things||s.map||s.card)&&!(s.mech&&!s.mechanism)&&!(s.build&&!s.model);
  // (One that the server says stands on its sentence alone lacks nothing. A picture may still come, and grows in.)
  const settled=s=>s.alone&&!s.photo||(s.things?!!s.image&&s.image.id==='things':(s.photo===null||s.image&&s.image.id===s.photo?.id&&both(s)||built(s)&&s.from==='hand')&&(!s.form||s.shape||yields(s)&&!!s.image)&&(!s.build||s.model)&&(!s.solid||s.solidScene)&&(!s.mech||s.mechanism)&&(!s.map||s.atlas)&&(s.done||built(s)&&s.from==='hand'));
  // ---- numbers. The layout belongs to the step; another form or part is a new one.
  const amounts=(f,unit=f.unit)=>v=>{
    if(unit==='bytes'){const i=Math.min(4,Math.max(0,Math.floor(Math.log(Math.max(1,v))/Math.log(1024))));return number.format(Number((v/1024**i).toPrecision(3)))+' '+words.bytes[i]}
    const t=Math.abs(v)>=1e5?new Intl.NumberFormat(language,{notation:'compact',maximumSignificantDigits:3}).format(v):number.format(v);return unit==='%'?words.percent(t):t;
  };
  function chartOf(s){
    if(!s.fig||s.fig.kind==='share')return;
    const key=[s.shown?.form,(s.shown?.path||[]).map(n=>n.n).join('/'),Math.round(innerWidth/40)+':'+stage.frame().w.toFixed(2),Math.round(innerHeight/40),language].join('|');
    // A figure on the screen that is laid out anew (another size of window, another form) is built anew where it stands.
    if(s.chart?.key!==key){
      const show=amounts(s.fig),same=s.chart?.key.split('|').toSpliced(2,2).join()===key.split('|').toSpliced(2,2).join();s.fig.show=(v,u)=>u===undefined?show(v):amounts(s.fig,u)(v);
      const chart=Object.assign(laid(s),{key,sign:key});
      // Only the window is another: the same marks move to their new places at once, and their names (sign) stay who they are.
      if(s.chart&&now?.step===s){if(same&&now.thing?.chart===s.chart&&stage.remark(now.thing,chart)){chart.sign=s.chart.sign;s.chart=chart;cast.refigure(s)}else s.fresh=true}
      s.chart=chart;
    }
    return s.chart;
  }
  // A figure that plays is laid out at the moment it has reached (fig.pos, 0 at first).
  const laid=s=>{const f=s.fig;f.show??=(v,u)=>amounts(f,u??f.unit)(v);return Figures.layout(s.fig.frames?Figures.at(s.fig,s.fig.pos??0,!s.fig.taken):s.fig,{form:s.fig.form,...s.shown,...stage.frame(),own:s.color,say:words,show:s.fig.show})};
  // It plays through its moments once by itself when it has arrived, about 1.6 s each, and rests on the last; a pause
  // holds it. From then on the bead is the viewer's. Its marks move where they stand: nothing is built again.
  function play(s,t){
    const f=s.fig,dt=Math.min(.1,(t-(f.ticked??t))/1000);f.ticked=t;
    if(!f.played&&!paused&&!stage.busy&&stage.rest>1.2&&now.thing?.kind==='marks'){f.pos=Math.min(f.frames.length-1,(f.pos??0)+dt/1.6);if(f.pos>=f.frames.length-1)f.played=true}
    if(f.pos===f.drawn||!s.chart||now.thing?.kind!=='marks')return;
    f.drawn=f.pos;const c=Object.assign(laid(s),{key:s.chart.key,sign:s.chart.sign});
    if(stage.remark(now.thing,c)){s.chart=c;cast.refigure(s)}else{s.chart=null;s.fresh=true}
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
      cast.tip(x,y,k.rows?[[k.name,''],...k.rows.map(([n,v])=>[v,n])]:[[s.fig.show(k.value)+unit,k.name],...(k.share&&k.share<.9995?[[words.percent(number.format(Math.round(k.share*1000)/10)),k.dot?'':words.whole]]:[])]);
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
    const tour=s.photo.tour,w=s.walk??={at:0,since:0,first:{say:s.say,scene:s.image?.scene,around:s.image?.around,part:s.photo.part,bitmap:s.image?.bitmap,frame:s.image?.frame}};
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
      const whole=w.first.bitmap||bitmap;
      // A sheet is never cut: its parts are seen by going close.
      (photo.work||photo.flat?Promise.resolve(null):figure(photo.id,photo.part)).then(mask=>mask&&(!shredded(mask,whole)||mask.close?.())?layered(whole,mask,photo,true):null).catch(()=>null).then(async scene=>{
        // What has no outline of its own is not lifted as a blur: the view goes
        // close to that part of the picture instead, sharp and whole.
        if(!scene){
          const [a,b,c,d]=photo.part,m=.14,x=Math.max(0,a-c*m),y=Math.max(0,b-d*m),x1=Math.min(1,a+c*(1+m)),y1=Math.min(1,b+d*(1+m)),px=Math.round((x1-x)*whole.width),py=Math.round((y1-y)*whole.height);
          if(px<220||py<220||(x1-x)*(y1-y)>.7){w.ready=false;return}
          const close=await createImageBitmap(whole,Math.round(x*whole.width),Math.round(y*whole.height),px,py).catch(()=>null);
          w.ready=close?{close,frame:frameOf(close,riverOf(s)),box:[x,y,x1-x,y1-y]}:false;return;
        }
        if(s.image.scene&&overlap(scene.part,s.image.scene.part)>.7){w.ready=false;return}
        const around=scene.rim?.length>40?await Promise.race([flowRound(scene,bitmap.width/bitmap.height,riverOf(s)),new Promise(r=>setTimeout(r,1500))]).catch(()=>null):null;
        w.ready={scene,around};
      });
    }
    if(!w.back){
      if(t-w.since<3800+flowReading(s.say)*58)return true;
      // After the last part, if nothing new is ready, the picture is seen whole
      // again with its first sentence: the walk closes instead of standing still.
      if(w.at>=tour.length){
        const n=queue[0],ready=n&&settled(n)&&(visible(n)||n.card);
        if(w.home||ready||!w.at){w.over=tour.length;return false}
        w.homing=true;w.ready={scene:w.first.scene,around:w.first.around,home:true};
      }
      if(w.ready===undefined&&t-w.asked<9000)return true;
      if(!w.ready){w.at++;w.asked=0;w.ready=undefined;return w.at<tour.length||(w.over=tour.length,false)}
      if(layers)stage.open(false);cast.leave();w.back=layers?t:t-1700;return true;
    }
    if(t-w.back<2300)return true;
    if(!w.next){
      const stop=w.homing?{say:w.first.say,part:w.first.part}:tour[w.at],r=w.ready;w.was=!!s.image.close;
      s.image=r.close?{...s.image,bitmap:r.close,scene:null,around:undefined,frame:r.frame,close:true,closeBox:r.box}:{...s.image,bitmap:w.first.bitmap||s.image.bitmap,scene:r.scene,around:r.around||undefined,frame:w.first.frame,close:false,closeBox:null};
      s.say=stop.say;s.photo={...s.photo,part:stop.part,marks:[]};w.next=thing(s);
    }
    if(stage.go(w.next,{stay:true,speed:1.5,move:s.image.close?'dive':w.was?'pull':'travel'})){
      now.thing=w.next;now.better=null;w.next=null;w.back=0;w.asked=0;w.ready=undefined;w.since=0;if(w.homing){w.home=true;w.homing=false}else w.at++;w.moved=performance.now();
      setTimeout(()=>{if(now?.step===s)cast.speak(s)},700);
    }
    return true;
  }
  // (Of two things compared, both: see second.)
  const both=s=>!s.versus?.photo||!!s.image?.second||!!s.twin?.late;
  const visible=s=>!!(s.image&&both(s)||s.shape||s.fig||s.model||s.solidScene||s.mechanism||s.atlas);
  // A story in time is watched to its end.
  // A picture whose volume is being built stands until it comes, for up to 45 s.
  // So is a film, once it plays, for up to 14 s of it. One that waits for a press gives time to press.
  const reading=s=>Math.max(readingOf(s)+(s.reel?5000:0),s.reelFrom===undefined?0:(s.reelFrom+Math.min(14,s.photo?.film?.seconds||0)+.6)*1000);
  const readingOf=s=>s.solidOf==='picture'&&s.solid&&!s.solidScene&&!self.FLOW_JOURNEY?45000:(s.brief?2600:s.atlas?11000:s.fig&&s.fig.kind!=='share'?11000+(s.fig.frames?(s.fig.frames.length-1)*1600+3000:0):s.mechanism?Math.min(22,(s.mechanism.loop||12)+2)*1000:s.solidScene?Math.min(18,Math.max(11,4+flowReading(s.say)*.06))*1000:s.model?Math.min(18,s.model.loop+1.6)*1000:Math.min(s.list||s.code?16:10,2.3+flowReading(s.say)*.047+(s.fig?1.8:0)+(s.shape?1:0)+(s.list?2.4+s.list.rows.length*1.1:0)+(s.code?2.6+s.code.text.split('\n').length*.9:0)+(s.image?.scene?2.6+(s.photo?.near?2.4:0):0)+(curtained(s)?5:0)+(s.things?.length>1?1.6:0))*1000)/C.worn(look,s).pace+(s.linger||0)*1000+(s.offers?.length&&!s.card?6000:0)+(s.card?.still?5000+(s.card.link?10000:0):0); // a step that offers ways on gives time to take one
  const sizes={small:.76,near:1,wide:1.2};
  // A picture grows only where the sentence stands beside it, never under it.
  const sized=s=>{const k=sizes[s.frame?.picture]||1,side=(look.mine?.includes('textPlace')?null:s.frame?.text)||C.worn(look,s).textPlace;return k>1&&side!=='left'&&side!=='right'?1:k};
  // The real photograph stands as a plate beside a machine, and beside any built thing whose writer asked for it.
  // Beside whatever is built the picture stands small, sharp and whole; it is never a haze behind it.
  const plateFor=s=>!!s.photo&&!s.photo.lent&&!s.photo.logo&&!s.list&&(s.solidOf!=='picture'||!!s.solidScene?.picture)&&!!(!yields(s)&&(s.form||s.shape)||s.fig||s.build||s.model||s.mech||s.mechanism||s.solid||s.solidScene);
  // The first step of an answer is on air before it has anything to show: its sentence, and the frame of the river's
  // threads held open where the picture will stand. What comes then grows inside it; if nothing does, the frame goes
  // back into the river and the sentence stands on the river alone.
  const answers=s=>!self.FLOW_JOURNEY&&!!s.first&&!!s.say&&!s.card&&!s.place&&!s.things&&!s.detail&&!s.sought&&!s.again&&!visible(s);
  // The frame that is woven while a picture is still to come: threads that run round and round one rounded outline, in and
  // out of each other like a braid. The stage draws them as being woven for as long as it waits (stage.js, LOOP).
  function woven(ratio,color){
    const N=Lines.N,S=18,data=new Float32Array((N+1)*S*4),tone=[1,3,5].map(i=>(parseInt(color.slice(i,i+2),16)/255)**2.2),l=.2126*tone[0]+.7152*tone[1]+.0722*tone[2]||.001,r=.09,TAU=Math.PI*2;
    for(let s=0;s<S;s++){
      const w=ratio/2,h=.5,sides=[2*(w-r),2*(h-r)],arc=Math.PI*r/2,per=2*(sides[0]+sides[1])+4*arc;
      for(let k=0;k<N;k++){
        const t=Math.min(1,k/(N-2));let g=t*per,x=0,y=0,nx=0,ny=0;
        // Along the outline from its left top corner, clockwise: a side, the bend after it, and so on.
        for(const [cx,cy,a0,side] of [[w-r,-h+r,-Math.PI/2,0],[w-r,h-r,0,1],[-w+r,h-r,Math.PI/2,0],[-w+r,-h+r,Math.PI,1]]){
          const L=sides[side],dx=Math.cos(a0+Math.PI/2),dy=Math.sin(a0+Math.PI/2);nx=Math.cos(a0);ny=Math.sin(a0);
          if(g<=L){x=cx+nx*r-dx*(L-g);y=cy+ny*r-dy*(L-g);break}g-=L;
          if(g<=arc||a0===Math.PI){const a=a0+Math.min(1,g/arc)*Math.PI/2;nx=Math.cos(a);ny=Math.sin(a);x=cx+nx*r;y=cy+ny*r;break}g-=arc;
        }
        const off=.004+.017*(1+Math.sin(TAU*((s%2?5:7)*t+s/S*2.3)))*(.6+.4*Math.sin(TAU*(2*t+s*.31))),near=Math.min(...[.25+.03,.75+.03].map(c=>{const d=Math.abs(t-c+s*.004);return Math.min(d,1-d)}));
        data.set([x+nx*off,y+ny*off,.034+off,.05+.95*Math.exp(-((near/.085)**2))],(s*(N+1)+k)*4);
      }
      data.set([...tone.map(v=>Math.min(1.2,v/l*.34)),s/S],(s*(N+1)+N)*4);
    }
    return {data,n:S,points:N,straight:false,frame:true,loop:true,ratio};
  }
  function opened(s){
    if(settled(s))return stage.make({color:s.color,river:s.river});
    // It is as large, and stands where, the thing will most likely stand: a photograph's usual shape, until its own is known.
    const only=!!(s.form||s.shape||s.build||s.solid||s.mech)&&!s.see&&!s.photo&&!s.work,ratio=s.photo?.ratio>.2?s.photo.ratio:1.5;
    s.open??={form:s.formed,frame:woven(ratio,s.color||'#a9a59a')};
    return stage.make({open:only?'form':true,ratio,px:[4800,4800/ratio],frame:s.open.frame,work:!!s.work,size:Math.min(1,sized(s)),arrive:s.arrive,river:s.river,flow:riverOf(s),color:s.color});
  }
  // A photograph takes the front of a form that only stood in for it; on an upright screen, where there is no room for
  // both, of any form.
  const yields=s=>!!(s.shape||s.form)&&!!s.photo&&!s.photo.lent&&!s.photo.logo&&!s.things&&(s.formed===false||innerWidth<innerHeight*1.25);
  const shapeOf=s=>s.image&&yields(s)?undefined:s.shape;
  const thing=s=>stage.make({size:sized(s),frame:s.image?.frame,arrive:s.arrive,plate:plateFor(s),place:!!s.place,card:!!s.card,image:s.image?.bitmap,mask:s.versus?null:s.image?.mask,depth:s.image?.depth,scene:s.versus||s.solidScene?.picture?null:s.image?.scene,second:curtained(s)?s.image.second.bitmap:undefined,core2:s.versus?.photo?.core,apart:curtained(s)&&beside(s.versus),depth2:curtained(s)?s.image.depth2:undefined,work:!!(s.photo?.work||s.photo?.flat&&!s.photo.film),plain:!!s.photo?.plain,near:!!s.photo?.near,about:s.photo?.part||undefined,cut:s.image?.cut,clear:s.image?.clear,core:s.photo?.core,shape:shapeOf(s),model:s.model,solid:s.solidScene,pictureMarks:s.solidScene?.picture?s.photo?.marks?.map(m=>m.at):undefined,mechanism:s.bare?undefined:s.mechanism,want:s.bare?false:undefined,chart:chartOf(s),atlas:s.atlas,lines:s.image?.lines,around:s.image?.around,flow:riverOf(s),river:s.river,fig:s.fig,color:s.color});
  // A curtain stands only between a photograph and its second picture, both here, with nothing built in front.
  const curtained=s=>!!(s.versus&&s.image?.second&&s.image.second.id===s.versus.photo?.id&&!s.fig&&!s.shape&&!s.model&&!s.solidScene&&!s.mechanism);
  // Two things are compared side by side, each whole; one place at two times is laid one upon the other, to be drawn aside.
  const beside=v=>v.same!==undefined?!v.same:!v.labels?.every(l=>/\d{3,4}|^(then|now|before|after|today|earlier|later)$/i.test(l.trim()));
  const same=(s,t)=>(t.photo2?1:0)===(curtained(s)?1:0)&&t.shape===shapeOf(s)&&t.model===s.model&&t.solid===s.solidScene&&t.mechanism===(s.bare?undefined:s.mechanism)&&t.atlas===s.atlas&&t.image===s.image?.bitmap&&(s.fig?.kind==='share'||!s.fig?t.fig===s.fig:chartOf(s)===t.chart); // asked first: it may lay the figure out anew on the thing itself

  // The channel never stops, so nothing may pile up: a scene that can no longer
  // be returned to gives back its pictures and is let go.
  // A scene that is over gives back every decoded picture it held at once: left to be collected, they would stand in memory
  // for minutes, seven megabytes each and more. What is still on its way to it is closed when it comes (gone).
  function shut(s){
    const i=s.image,w=s.walk;s.gone=true;
    for(const b of [i?.bitmap,i?.mask,i?.depth,i?.depth2,i?.second?.bitmap,s.twin?.bitmap,w?.first?.bitmap,...[i?.scene,w?.first?.scene,w?.ready?.scene].flatMap(l=>l?Object.values(l):[])])try{b?.close?.()}catch{}
    s.image=s.atlas=s.walk=s.twin=null;
  }
  function forget(entering){
    const kept=new Set([entering.id,...past.map(s=>s.id),...queue.map(s=>s.id)]);if(coming)kept.add(coming.step.id);
    for(const [id,s] of steps){
      if(kept.has(id)||id>entering.id)continue;
      shut(s);steps.delete(id);
    }
    if(log.steps.length>600)log.steps.splice(0,log.steps.length-400);if(log.gaps.length>600)log.gaps.splice(0,200);if(log.slow?.length>600)log.slow.splice(0,200);
  }
  function enter(s,m){
    if(now?.step)past.push(now.step);if(past.length>(self.FLOW_JOURNEY?3:12))past.shift(); // (in a saved journey the timeline is the way back)
    forget(s);
    const t=performance.now();
    if(log.last)log.gaps.push(Math.round(t-log.last));log.last=t;
    now={step:s,thing:m,at:t};coming=null;impatient=false;
    queue=queue.filter(q=>q!==s);films();
    log.steps.push({id:s.id,focus:s.focus,say:s.say,at:Math.round(t),kind:m.kind,photo:!!s.image,by:s.from,frame:s.frame,move:s.move,arrive:s.arrive,key:s.key});
    if(log.said&&!log.said.answered){log.said.answered=Math.round(t-log.said.at)}
    // The sentence leaving goes from where it stood, before the new scene is dressed.
    if(cast.step!==s)cast.leave();
    wear();
    stage.setDoor(s.photo?.door);now.placed=!!s.photo?.door||!s.photo;now.open=!!m.open;
    if(cast.step!==s){setTimeout(()=>{if(now?.step===s&&cast.step!==s)cast.speak(s)},s.card||s.again?500:s.first?1100:1250)}
    taking.draw();
    // The basket of a saved journey asks for its link by itself, as its viewer did: first the things, then the code.
    if(s.card?.link&&!s.order)setTimeout(()=>{if(now?.step===s&&!s.order)order(s)},3600);
    if(!s.again)post('air',{id:s.id,language}).catch(()=>{});
    // In a saved journey the scene speaks the language it was seen in, and its question is typed into the line.
    if(!s.again)self.FLOW_JOURNEY?.aired?.(s);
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
  // The sky last given to the stage by a figure's moment; a scene dressed anew gives it again.
  let skyGiven=null;const calm={};
  function wear(){
    // A sentence spoken ahead of its scene is already dressed for it: its place and size do not change when the scene comes.
    const cur=now?.step||(now?.words&&cast?.step)||null;
    const w=C.worn(look,cur),mine=look.mine||[],frame=cur?.frame||{},place=!mine.includes('textPlace')&&frame.text||w.textPlace;
    // The picture's own surroundings come first; the named place has the light and the weather.
    // A studio backdrop is no place: once the figure has stepped out, the named world surrounds it.
    const own=!cur?.image?.cut&&!w.ground&&!w.brand&&w.theme==='dark'&&!(cur?.photo?.plain&&cur?.image?.scene&&stage.opened!==false)?cur?.image?.around9:null,named=cur?.world,world=own?{...named,air:own.air,field:own.field}:named;
    face=w.ground?C.surface(w.ground):presets[w.theme];
    if(world&&!w.ground&&w.theme==='dark'&&!w.brand){const a=C.unhex(world.air),l=C.luminance(a)||.001;face={...face,ground:C.tohex(a.map(v=>Math.min(1,v*.011/l)))}}
    const css={'--ground':face.ground,'--halo':face.ground,'--ink':face.ink,'--glint':face.ink,'--dim':face.dim,'--rule':face.rule,'--trouble':face.trouble,
      '--scale':Math.round(w.textSize*(mine.includes('textSize')?1:frame.size||1)*100)/100,'--weight':w.weight,'--tracking':w.tracking+'em','--radius':w.radius+'px','--line':w.line+'px'};
    for(const [k,v] of Object.entries(css))if(root.style.getPropertyValue(k)!==String(v))root.style.setProperty(k,v);
    melt.set(w.melt,w.manner,w.mannerAmount);
    Object.assign(root.dataset,{theme:face.paper>.5?'light':'dark',font:w.font,place,status:w.status?'on':'off'});tinted.content=face.ground;noted();
    stage.look({paper:face.paper,ground:face.ground,ink:face.ink,glow:w.glow,density:w.density,pace:w.pace,river:w.river==='auto'?null:w.river,side:place==='left'?1:place==='right'?-1:0,top:place==='top',image:C.imageFor(w,{paper:face.paper}),imageMine:look.mine.includes('image'),world:w.ground&&face.paper>.5?null:world,melt:w.melt,depth:w.depth,weave:w.weave,follow:w.follow,
      dress:(({hue,saturation,accent,second,light,ground,brand,brandGround,brandWeight,air})=>({air,hue,saturation,accent,second,light,ground,brand,brandGround,brandWeight}))({...w,air:world?.air})});
    skyGiven=null;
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
  // ---- films. A picture may have one: a few silent seconds of real footage, played in the picture's own frame. The still
  // stands first; the film is loaded for the scene on air, and ahead for the next one only, and one plays at a time. What
  // the viewer stops stops with it; a scene that leaves takes it away, and its decoder is given back at once. A film that
  // fails leaves its still, is not asked for again, and is told to the writers once.
  let reel=null,wound=null;const spoilt=new Set();
  const filmOf=s=>!self.FLOW_JOURNEY&&s?.photo?.film&&s.image?.id===s.photo.id&&!s.versus&&!plateFor(s)&&!spoilt.has(s.photo.id)?s.photo.id:null;
  function loaded(s,once=false){
    const v=document.createElement('video'),one={id:s.photo.id,step:s,video:v,once};
    v.muted=v.playsInline=true;v.loop=!once;v.preload='auto';v.disablePictureInPicture=true;
    // The archive takes the still of a film from its middle. There the film begins, so that the still melts into the same
    // picture, which then moves; it goes on to its end and round from the start. (Begun at its first frame, a film that
    // opens dark would put the picture out.) Whoever presses a mark is shown it from the start.
    if(once)v.addEventListener('playing',()=>{one.on=true});
    else{
      v.addEventListener('loadedmetadata',()=>{const long=Number.isFinite(v.duration)?v.duration:s.photo.film.seconds;if(long>0)v.currentTime=long/2});
      v.addEventListener('seeked',()=>{one.ready=true});
    }
    v.addEventListener('error',()=>spoil(one,'it could not be loaded or read (code '+(v.error?.code??0)+')'));
    // Asked for with less motion on the screen, it plays once and the still comes back, with its mark.
    v.addEventListener('ended',()=>{if(reel!==one)return;stage.halt(one.thing,true);freed(one);reel=null;one.step.reel='offered'});
    v.src='photo/'+one.id+'/film';return one;
  }
  // Pausing alone would keep the decoder and the connection.
  function freed(one){if(!one||one.gone)return;one.gone=true;one.video.pause();one.video.removeAttribute('src');one.video.load()}
  function spoil(one,why){
    if(one.gone)return;spoilt.add(one.id);freed(one);if(wound===one)wound=null;
    if(reel===one){stage.halt(one.thing,true);reel=null}one.step.reel=one.step.reelFrom=undefined; // nothing of it is left to be watched to its end
    trouble('film',{id:one.step.id,what:one.step.focus||'',where:'step '+one.step.id,detail:'the film of this picture did not play: '+why+'; its still stands'});
  }
  function films(){
    const s=now?.step,id=filmOf(s),calm=still.matches;
    // The scene has left with its last frame standing; or its film was taken back, and the still returns.
    if(reel&&(reel.step!==s||reel.id!==id||calm!==reel.once)){stage.halt(reel.thing,reel.step===s);freed(reel);reel.step.reel=reel.step.reelFrom=undefined;reel=null;if(s)s.reel=s.reelFrom=undefined}
    if(s&&(!id||!calm))s.reel=undefined;else if(id)s.reel??='offered';
    if(id&&!reel&&(!calm||s.reel==='asked')){reel=wound?.id===id&&!calm?wound:loaded(s,calm);reel.step=s;if(wound===reel)wound=null}
    const next=!calm&&s&&queue[0],ahead=next&&next!==s?filmOf(next):null;
    if(wound&&wound.id!==ahead){freed(wound);wound=null}
    if(ahead&&!wound&&reel?.id!==ahead)wound=loaded(next);
    if(!reel)return;
    const {video:v}=reel,one=reel,go=!paused&&!held()&&!document.hidden&&(reel.on||now.thing.kind==='photo'&&!stage.busy&&stage.rest>.8);
    // The frame of the still's moment stands until it has taken the still's place: only then does anything move.
    if(go&&reel.ready&&v.readyState>1)reel.on=true;
    if(go&&v.paused&&!v.ended&&v.readyState>1&&(reel.once||reel.on&&reel.thing?.reel?.share===1))v.play()?.catch?.(e=>{if(e?.name!=='AbortError')spoil(one,'the browser would not play it')}); // an AbortError is a pause that came first
    else if(!go&&!v.paused)v.pause();
    if(reel.on&&now.thing!==reel.thing&&stage.roll(now.thing,v,reel.thing?1:0)){if(!reel.thing)s.reelFrom=stage.rest;reel.thing=now.thing;s.reel&&='playing'}
  }
  function conduct(t){
    films();
    if(now?.step?.image?.depth&&now.thing?.kind==='photo')stage.relief(now.thing,now.step.image.depth);
    if(now?.step?.image?.depth2&&now.thing?.photo2)stage.relief(now.thing,now.step.image.depth2,false,true);
    if(now?.step?.fig?.frames)play(now.step,t);
    // A moment of a figure may have its weather: the sky follows the bead to the nearest moment, the stage eases it.
    {const f=now?.step?.fig,fr=f?.frames,own=fr?.some(m=>m.sky)&&fr[Math.round(Math.min(fr.length-1,Math.max(0,f.pos??0)))],sky=own?own.sky||now.step.world?.sky||calm:null;if(sky&&sky!==skyGiven){skyGiven=sky;stage.sky(sky)}}
    // The answer to a dial, if it comes as new steps rather than in place, goes on air as soon as it is ready.
    if(now?.asked!==undefined&&queue[0]&&queue[0].from==='hand'&&era>now.asked&&settled(queue[0])&&visible(queue[0])){now.asked=undefined;impatient=true}
    if(now?.step?.image?.lines&&now.thing?.kind==='photo'){stage.grow(now.thing,now.step.image.lines);if(now.step.image.around)stage.grow(now.thing,now.step.image.around,'around')}
    for(const s of queue.slice(0,5))picture(s);
    if(now?.step){picture(now.step);self.FLOW_JOURNEY?.at?.(stage.busy?0:stage.rest*1000/reading(now.step))}
    line.reserve(queue.map(s=>!!settled(s)||complete(s)));
    // The credit comes with its picture: as soon as that can be seen, not when the way is over.
    if(now?.step&&stage.busy&&stage.travel>.7&&stage.thing===now.thing)cast.annotate(now.step);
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
    if(now?.step){
      if(!now.placed&&now.step.photo?.door){stage.setDoor(now.step.photo.door);now.placed=true}
      cast.annotate(now.step);
      // Only what is ready is promised: a name that leads nowhere for a minute is worse than none.
      // (A saved journey names no next scene: its line is its timeline, and it goes on by itself.)
      if(next&&rest>1800&&!now.open&&!self.FLOW_JOURNEY&&settled(next)&&(visible(next)||next.card||next.alone))cast.door(next);
    }
    // New things in a place, as soon as they are here.
    // A closer map takes over only when the view has come to rest where it was built for, so nothing jumps.
    if(now?.step?.fresh&&rest>250&&(!now.step.atlas||stage.steady)){
      now.better??=thing(now.step);
      if(stage.go(now.better,{stay:true,speed:now.step.atlas?1.25:1.7,absorb:!!now.step.atlas})){now.thing=now.better;now.better=null;now.step.fresh=false}
      return;
    }
    // The frame is held open until the picture or the form is here, or it is known that none will come (three quarters of
    // a minute at most). Only then does the scene's reading time begin. The viewer may always go on.
    if(now?.open){
      const s=now.step;
      if(s.withdrawn&&next&&settled(next)&&visible(next))now.open=false;
      else if(visible(s)||settled(s)||s.alone||t-now.at>45000){
        if(rest<250)return;
        const none=!visible(s);if(none&&!now.better)trail('bare',s.id);
        // A form sculpted meanwhile, only so that the scene should not be empty, gives way to a picture that was first.
        if(!none&&s.image&&!s.shape&&s.form&&!s.open.form)s.form=null;
        if(now.better&&!none&&!same(s,now.better)){stage.drop(now.better);now.better=null}
        now.better??=none?stage.make({color:s.color,river:s.river}):thing(s);
        if(stage.go(now.better,{stay:true})){now.thing=now.better;now.better=null;now.open=false;now.bare=none;stage.setDoor(s.photo?.door);Object.assign(log.steps.at(-1),{kind:now.thing.kind,photo:!!s.image})}
        return;
      }
      if(!impatient)return;
    }
    // Something about the present step arrived late: it grows into it in place.
    if(now?.step&&visible(now.step)&&!same(now.step,now.thing)&&rest>700&&(now.step.card||now.late||rest<reading(now.step)-900&&!now.grown||now.step.solidScene&&now.thing.solid!==now.step.solidScene)){
      now.better??=thing(now.step);
      if(stage.go(now.better,{stay:true})){now.thing=now.better;now.grown=true;now.better=null;if(now.late){now.late=false;stage.setDoor(now.step.photo?.door);keep(now.step,8)}}
      return;
    }
    if(now?.step?.photo?.tour&&!now.step.versus&&walk(now.step,t))return;
    // In a saved journey nothing more is written: when all has been seen, it goes round again.
    if(!next){if(self.FLOW_JOURNEY&&now?.step&&rest>1500)self.FLOW_JOURNEY.more();return}
    // Two scenes in a row never show the same picture: what was built goes on
    // without it, a sentence that has nothing else is left out. A closer look at
    // a part of it is another view, not a repeat.
    if(next.photo&&now?.step&&now.step.id!==next.id&&!next.again&&!next.sought&&!next.card&&!next.things&&!next.detail&&now.step.photo?.id===next.photo.id&&String(now.step.photo.crop)===String(next.photo.crop)){
      if(built(next)||next.shape||next.model||next.solidScene||next.atlas||next.map){next.photo=null;next.image=null;next.shed=true}
      else{leaveOut(next);return}
    }
    const due=now?.step?reading(now.step):now?.words?250:0,late=rest-due;
    // A card or a place stays until the viewer leaves it. Only the repair of a control that did nothing on that very one
    // comes over it by itself, as they may be stuck there; the way back leads to it again.
    const mends=next.mends!==undefined&&next.mends===now?.step?.id&&!!(now.step.card||now.step.place)&&!paused&&!setup.shown;
    // A sentence without a picture is no scene. One that will never have any is
    // left out; one that is still being made lets a finished one go first.
    if(settled(next)&&!visible(next)&&!next.card&&!next.alone&&!answers(next)){trail('shift',next.id,next.photo===null);leaveOut(next);return}
    // Four seconds past its time, anything that has something to show goes first, its photograph still to come: it grows
    // where it stands. The steps of one answer keep their order for those four seconds. What was passed keeps its turn
    // and holds nobody up again; one passed five times will not come. A saved journey keeps the order it was saved in.
    if(!visible(next)&&!next.card&&!next.alone&&!next.sought&&!answers(next)&&!mends&&late>(next.passed?0:now?.words?3000:2600)){
      const long=next.passed||late>4000,i=queue.findIndex(s=>(visible(s)||s.card||s.alone)&&(settled(s)?long||!(s.from==='hand'&&next.from==='hand'):long&&!self.FLOW_JOURNEY));
      if(i>0){next.passed=(next.passed||0)+1;const [ready]=queue.splice(i,1);if(next.passed>5)leaveOut(next);queue.unshift(ready);ready.passing=true;return}
    }
    // Words, or the last picture, stay until there is something to become.
    const ready=settled(next)&&(visible(next)||next.card||next.alone)||visible(next)&&late>(now?.words||next.passing?0:1200)||late>45000&&!!next.list;
    if(!ready&&!answers(next))return;
    if((late>-5200||impatient||mends)&&(!coming||coming.step!==next||!same(next,coming.thing))){
      if(coming)stage.drop(coming.thing);
      coming={step:next,thing:ready?thing(next):opened(next)};
    }
    if(!coming)return;
    const compiled=stage.prepare(coming.thing);
    // A place stays for as long as the viewer wants it; in a saved journey, nobody is there to leave it, so it stays
    // a while longer than a sentence (at least 16 s) and goes. The river goes on.
    if((late>0&&!paused&&!setup.shown&&!(now?.step?.place&&(!self.FLOW_JOURNEY||rest<Math.max(16000,1.6*reading(now.step))))&&!(now?.step?.card&&!now.step.card.still)&&!now?.explored||(impatient||mends)&&rest>(next.from==='viewer'||next.again||next.sought?120:now?.words?250:500))&&compiled&&stage.go(coming.thing,{speed:next.detail?1.5:next.from==='viewer'||next.again||next.sought?1.9:now?.words?(next.first?1.9:1.35):1,move:next.detail?'dive':next.again?'travel':next.move}))enter(next,coming.thing);
  }
  let shown=0,lastFrame=0;
  // Depth: the sentence floats in front of the picture, so it moves a little
  // against the hand and the turning view, as anything nearer would.
  const still=flowCalm;let hand=[0,0],float=[0,0];
  addEventListener('pointermove',e=>{hand=[e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1];stage.torch(e.clientX,e.clientY)},{passive:true});
  function parallax(dt){
    const [yaw,pitch]=stage.orbit,want=[-(hand[0]*7+yaw*22),-(hand[1]*4-pitch*14)],k=Math.min(1,dt*3);
    float=float.map((v,i)=>v+(want[i]-v)*k);
    const air=$('air').style,x=float[0].toFixed(1)+'px',y=float[1].toFixed(1)+'px';
    if(air.getPropertyValue('--px')!==x)air.setProperty('--px',x);if(air.getPropertyValue('--py')!==y)air.setProperty('--py',y);
  }
  // A mistake in the drawing of one scene never stops the picture: the next frame is asked for before anything is drawn,
  // each part of a frame stands on its own, and the trouble is told once for each scene. If the conductor itself fails
  // twenty frames running, the scene on air is let go of, and after twenty more the one that was to come.
  const stumbled=new Set();let falls=0;
  function guarded(what,fn){
    try{return fn()}catch(error){
      const s=now?.step,sign=(s?.id??'')+'|'+what+'|'+error?.message;
      if(!stumbled.has(sign)){stumbled.add(sign);console.warn('frame',what,error);trouble('page error',{id:s?.id,what:String(error?.message||error).slice(0,160),where:what+', step '+(s?.id??'none')})}
      return guarded;
    }
  }
  function conducted(t){
    if(guarded('the order of scenes',()=>conduct(t))!==guarded){falls=0;return}
    if(++falls%20)return;
    if(now?.step)now={at:t};else if(queue[0]){if(coming){stage.drop(coming.thing);coming=null}leaveOut(queue[0])}
  }
  function frame(t){
    requestAnimationFrame(frame);
    if(!still.matches)parallax(Math.min(.1,(t-(lastFrame||t))/1000));
    if(lastFrame&&t-lastFrame>34&&!document.hidden)(log.slow??=[]).push([Math.round(t),Math.round(t-lastFrame),stage.busy?'moving':'resting']);
    lastFrame=t;
    stage.slow(held()?.1:setup.shown?.45:typedAt!==null&&input.value?.5:1);
    // The settings are written on a sheet that the stage lays over the whole scene, from the right.
    stage.sheet(setup.shown?-.3:1.42);
    line.hold(!!held()||paused);
    melt.step(t,Math.min(.1,(t-(frame.was||t))/1000));frame.was=t;
    stage.shadeText(cast.box());
    guarded('the stage',()=>stage.draw(t));guarded('the lines of a city',()=>scheme?.frame(now?.step));guarded('the words',()=>cast.follow());conducted(t);
    if(t-shown>50){shown=t;line.paint(t)}
    if(t-(accent.at||0)>250){accent.at=t;accent()}
    if(t-(frame.spots||0)>120){frame.spots=t;stage.shadeSpots(cast.spots());stage.keepClear(cast.kept())}
  }

  // A solid thing's program is compiled as soon as its scene arrives, so that it is ready when its step comes. One the
  // graphics card refuses goes back to its builder to be mended; meanwhile the step waits with its picture. In a saved
  // journey nobody can mend it: the step goes on with its picture alone.
  const compiling=new Set();
  function compileSolid(s){if(s?.solidScene)compiling.add(s)}
  setInterval(()=>{
    for(const s of compiling){
      const scene=s.solidScene,state=scene&&stage.solidState(scene);if(state===false)continue;
      compiling.delete(s);if(!scene||state===true)continue;
      console.warn('solid',s.focus,state.error);s.solidScene=null;
      if(self.FLOW_JOURNEY)s.solid=null;else post('solid',{id:s.id,error:state.error}).catch(()=>{});
    }
  },250);
  // ---- the connection
  let live,hidden,build,run,answering=false; // answering: the viewer has asked, and the first step of the answer is still to come
  function join(){
    if(live)return;
    live=new EventSource('live?lang='+encodeURIComponent(language));
    const on=(name,fn)=>live.addEventListener(name,e=>{line.mark('data',e.data.length);fn(JSON.parse(e.data))});
    live.onopen=()=>line.link(true);
    live.onerror=()=>line.link(false);
    on('hello',s=>{
      // A newer version of the page: take it. The channel itself goes on.
      if(build&&build!==s.build)return location.reload();
      // A server that was started again knows nothing of what is here and counts its scenes from one: whatever was held
      // belongs to the run before and is let go. (A saved journey names no run: it is always the same.)
      if(s.run){if(run&&run!==s.run)anew();run=s.run}
      build=s.build;era=s.era;if(Object.hasOwn(languages,s.language||''))speak(s.language);if(s.cut)cutMode=s.cut;if(s.depth)depthMode=s.depth;if(s.look){look=s.look;wear()}
      // While nobody listened the server went on: scenes the page knows take what is new of them, and those the server
      // has withdrawn meanwhile are withdrawn here too.
      const have=new Set(s.steps.map(x=>x.id));
      for(const q of [...queue])if(!q.again&&!q.things&&!have.has(q.id))withdraw(q.id);
      if(now?.open&&!have.has(now.step.id))withdraw(now.step.id);
      for(const step of s.steps){
        const known=steps.get(step.id);
        if(known){const fresh=Object.fromEntries(Object.entries(step).filter(([k,v])=>!mine(known,k,v)&&JSON.stringify(v)!==JSON.stringify(told(k,known[k]))));if(Object.keys(fresh).length)patched({id:step.id,patch:fresh})}
        else{if(step.insured)step.formed=false;steps.set(step.id,step);compileSolid(step);if(step.id>(now?.step?.id??s.air))lineUp(step)}
      }
    });
    // What the page itself has written into a scene is no news from the server: how far a figure has played, the part of a
    // picture a walk has come to, a photograph left off because the scene before showed the same one.
    const told=(k,v)=>k==='fig'&&v?(({pos,taken,played,ticked,drawn,show,...as})=>as)(v):v;
    const mine=(s,k,v)=>k==='photo'&&(s.shed||s.walk&&v?.id===s.photo?.id)||k==='say'&&!!s.walk;
    function anew(){
      trail('anew');for(const s of [...steps.values(),...past])shut(s);
      steps.clear();charted.clear();compiling.clear();queue=[];past.length=0;if(coming){stage.drop(coming.thing);coming=null}
      if(now?.step)now=null;answering=impatient=false;typedAt=null;cast.leave();
    }
    // A scene taken back by the server. One that stands with an open frame leaves for the next that is ready, and until
    // there is one its frame goes back into the river.
    function withdraw(id){
      trail('drop',id);queue=queue.filter(s=>s.id!==id);steps.delete(id);charted.delete(id);
      if(now?.open&&now.step.id===id){Object.assign(now.step,{photo:null,form:null,build:null,solid:null,mech:null,map:null,done:true,withdrawn:true});impatient=true}
    }
    // Scenes stand in the order of their numbers. One that sets right what did not work comes among those that wait already:
    // its number lies between theirs (channel.js, between), and the first of it goes before all of them, also before one that
    // was passed. A saved journey keeps the order it was saved in.
    // (Only a repair's first: the first scene of any other answer is marked first as well, for its pace, and has its place by
    // its number, behind the card or the basket the viewer opened just before it.)
    const lineUp=s=>{const i=self.FLOW_JOURNEY?-1:queue.findIndex(q=>!q.again&&(s.first&&s.mends!==undefined||q.id>s.id));queue.splice(i<0?queue.length:i,0,s)};
    on('step',s=>{if(answering&&s.from==='hand'){answering=false;s.first=true}
      s.formed=!s.insured&&!!(s.form||s.shape); // written with a form of its own, not given one only for want of a picture
      steps.set(s.id,s);lineUp(s);compileSolid(s)});
    const patched=({id,patch})=>{
      const s=steps.get(id);if(!s)return;
      Object.assign(s,patch);if(patch.fig)s.chart=null;if(patch.solidScene)compileSolid(s);
      if(patch.offers&&now?.step?.id===id){if(now.step!==s)now.step.offers=s.offers;cast.offer(now.step);keep(now.step,12)}
      if(patch.photo===null&&!s.things)s.image=null;
      // The photograph of a scene that stood on a form for want of one, or on its sentence alone, may take its place at any time.
      if(patch.photo&&(patch.form===null||patch.alone===null)&&now?.step===s)now.late=true;
      // A picture told to be a flat sheet only after it was cut or given depth stands whole again.
      if(patch.photo?.flat)for(const n of new Set([s,now?.step?.id===id?now.step:s])){
        const i=n.image;if(n!==s)n.photo=s.photo;if(!i?.bitmap||i.sheet||i.id!==s.photo.id)continue;
        n.image={...i,sheet:true,scene:null,mask:null,depth:undefined,lines:undefined,around:undefined,frame:i.frame||frameOf(i.bitmap,riverOf(n))};if(n===now?.step)n.fresh=true;
      }
      if(patch.things){s.image=s.spots=s.loading=null}
      // A detail's sentence comes after its picture: it is spoken when it arrives.
      // So does what a writer says about a picture the viewer brought, which is on the screen before any word about it.
      // A dial answered in place: the scene keeps its place and takes its new words and contents there.
      if(patch.recast&&now?.step?.id===id){const n=now.step;if(n!==s)for(const k of ['say','focus','key','fig','list','code','dial','recast'])n[k]=s[k];if(patch.fig){n.chart=null;n.fresh=true}now.asked=undefined;keep(n,12);cast.leave();setTimeout(()=>{if(now?.step===n)cast.speak(n)},450);return}
      if(patch.say&&now?.step?.id===id&&(now.step.detail||now.step.from==='viewer'&&now.step.photo?.own)){if(now.step!==s)Object.assign(now.step,{say:s.say,focus:s.focus});now.step.linger=(performance.now()-now.at)/1000;cast.leave();setTimeout(()=>{if(now?.step?.id===id)cast.speak(now.step)},450)}
      if((patch.look||patch.brand||patch.world)&&now?.step?.id===id){if(now.step!==s)Object.assign(now.step,{look:s.look,brand:s.brand,world:s.world});wear()}
    };
    on('patch',patched);
    on('drop',({id})=>withdraw(id));
    on('turn',e=>{answering=true;trail('turn',e.after,queue.map(s=>s.id).join());era=e.era;for(const s of queue)if(s.id>e.after)steps.delete(s.id);queue=queue.filter(s=>s.id<=e.after&&!s.again&&!s.passed);if(coming){stage.drop(coming.thing);coming=null}});
    on('pulse',line.pulse);
    on('cut',mode=>{cutMode=mode});on('depth',mode=>{depthMode=mode});
    on('look',l=>{look=l;wear()});
    // The line was only a wish about the screen: the step it interrupted returns.
    // What was there stands again: nobody waits for an answer's first step any more.
    on('again',({id})=>{answering=false;const s=steps.get(id);if(!s)return;queue=queue.filter(q=>!q.again);queue.unshift({...s,again:true});impatient=true});
  }
  function leave(){live?.close();live=null}
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(hidden);
    // A hidden page draws no frame, so nothing would stop its film: it is stopped here.
    if(document.hidden)reel?.video.pause();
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
    // An address is long and says little. Its name is enough to show.
    spoken={text:text.replace(/https?:\/\/([^\s/]+)\S*/g,'$1').slice(0,220)};stage.hurry();stay(false);
    log.said={at:performance.now(),text};
    // A line that did not go out changes nothing: what was waiting waits again, before whatever has come since.
    const waiting=queue;queue=[];
    post('say',{input:text,at:typedAt??now?.step?.id}).then(r=>{if(!r.ok)throw Error(r.status)}).catch(()=>{
      queue=[...waiting.filter(s=>(s.again||steps.has(s.id))&&!queue.includes(s)&&s.id>(now?.step?.id??0)),...queue];if(!input.value)input.value=text;fit();line.link(false)});
    line.mark('data',text.length*2);
    input.value='';typedAt=null;fit();
  });
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}if(e.key==='Escape'&&!(!input.value&&back()))input.blur()});

  // ---- a picture of the viewer's own, dropped anywhere or pasted. It is drawn again before it leaves, so that only its
  // pixels travel, never what the file carried besides (camera, place, dates, name): at most 2048 px on its longer
  // side. Where it is see-through the writers get it over white, and the page has it back as it is. The words in the line
  // go with it as what they ask about it.
  const imageOf=list=>[...(list||[])].map(i=>i instanceof File?i:i.kind==='file'?i.getAsFile():null).find(f=>f&&/^image\/(?!svg)/.test(f.type));
  async function bring(file){
    const said=input.value.trim(),at=typedAt??now?.step?.id;
    // Taken at once: what was waiting gives way, as for a line. Their words are not shown on their own: the scene with
    // their picture, a moment later, carries them.
    queue=[];if(coming){stage.drop(coming.thing);coming=null}impatient=true;stage.hurry();stay(false);
    log.said={at:performance.now(),text:said,picture:true};
    input.value='';typedAt=null;fit();
    try{
      const bitmap=await createImageBitmap(file),k=Math.min(1,2048/Math.max(bitmap.width,bitmap.height)),w=Math.max(1,Math.round(bitmap.width*k)),h=Math.max(1,Math.round(bitmap.height*k));
      const c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(bitmap,0,0,w,h);bitmap.close();
      const read=b=>new Promise((done,fail)=>{const r=new FileReader();r.onload=()=>done(String(r.result).split(',')[1]);r.onerror=fail;r.readAsDataURL(b)}),open=seeThrough(c)?await c.convertToBlob({type:'image/png'}):null,clear=open&&open.size<=3*2**20?await read(open):undefined;
      x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,w,h);
      let blob;for(const quality of [.9,.8,.7]){blob=await c.convertToBlob({type:'image/jpeg',quality});if(blob.size<=3*2**20)break}
      const image=await read(blob);
      const r=await post('picture',{image,clear,words:said,at});if(!r.ok)throw Error(r.status);
      line.mark('data',image.length+(clear?.length||0));
    }catch{if(!input.value){input.value=said;fit()}line.link(false)}
  }
  // While a picture is held over the page, the line lights up and says it may be let go.
  let inviting;
  const invite=on=>{clearTimeout(inviting);form.classList.toggle('inviting',on);input.placeholder=on?words.letGo:'';if(on)inviting=setTimeout(()=>invite(false),220)};
  if(!self.FLOW_JOURNEY){
    addEventListener('dragover',e=>{if(![...e.dataTransfer?.items||[]].some(i=>i.kind==='file'&&/^image\/(?!svg)/.test(i.type)))return;e.preventDefault();e.dataTransfer.dropEffect='copy';invite(true)});
    addEventListener('drop',e=>{const file=imageOf(e.dataTransfer?.files);if(!file)return;e.preventDefault();invite(false);bring(file)});
    // Pasted text stays text: a picture is taken only when the clipboard holds no words, or only the file's own name.
    addEventListener('paste',e=>{const d=e.clipboardData,file=imageOf(d?.items);if(!file)return;const typed=d.getData('text/plain').trim();if(typed&&typed!==file.name)return;e.preventDefault();bring(file)});
  }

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
    // Over the lines of a city: a station or a line under the pointer lights up, and the scene waits for the viewer.
    if(e.target===glass&&scheme?.shown){if(scheme.point(e.clientX,e.clientY)){glass.style.cursor='pointer';keep(now.step);return}glass.style.cursor=''}else scheme?.leave();
    if(e.target===glass&&point(e.clientX,e.clientY)){glass.style.cursor=stage.touch(e.clientX,e.clientY)?.item?'pointer':'crosshair';return}
    if(e.target!==glass&&now?.step?.chart){stage.light(-1);cast.tip()}
    if(e.target===glass){const s=now?.step,at=s?.things&&!stage.busy&&stage.pick(e.clientX,e.clientY),t=at&&thingAt(at),i=t?s.things.indexOf(t):-1,q=i>=0&&s.things.length>1&&s.spots?.[i];glass.style.cursor=t?'pointer':'';
      stage.glow(q?[q[0],q[1]-q[3]/2,q[2]/2,q[3]/2]:null)}
    else stage.glow(null);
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
  // A close view shows a part of its picture: points and regions on it are told
  // to the server as they lie on the whole.
  function inWhole(s,v){const B=s.image?.closeBox;if(!B||!v)return v;return v.length===2?[B[0]+v[0]*B[2],B[1]+v[1]*B[3]]:[B[0]+v[0]*B[2],B[1]+v[1]*B[3],v[2]*B[2],v[3]*B[3]]}
  function zoomBy(amount,x,y){
    if(working())return;
    // On a map the place under the fingers is read once, before the view starts
    // to move: a camera still on its way would point a little beside it.
    if(now.step.atlas){const g=zoomBy.grip,t=performance.now();
      if(!g||g.step!==now.step||t-g.at>700||Math.hypot(g.x-x,g.y-y)>14){const {o,d}=stage.ray(x,y);zoomBy.grip={step:now.step,x,y,hit:now.step.atlas.hit(o,d)}}
      zoomBy.grip.at=t}
    const z=stage.reach(amount,x,y);
    // Whoever starts zooming into a picture may want it closer: its larger copy is fetched ahead. A film has no closer view.
    const p=now.step.photo?.film?null:now.step.photo;if(z>.35&&p&&!p.logo&&p.id!==zoomBy.ahead){zoomBy.ahead=p.id;fetch('photo/'+p.id+'/large').catch(()=>{})}
    // Halfway in, what is coming closer is described ahead, so its words come with it.
    if(z>.55&&amount>0&&p&&!p.logo&&!now.step.card&&!now.step.place){const at=stage.pick(x,y),key=now.step.id+':'+(at||[]).map(v=>Math.round(v*6)).join();
      if(at&&key!==zoomBy.told){zoomBy.told=key;const c=seenAt(x,y,at,Math.exp(z-1));if(c)post('look',{id:now.step.id,point:inWhole(now.step,at),ahead:true,crop:inWhole(now.step,c)}).catch(()=>{})}}
    if(now.step.atlas&&(z>.3||z<-.2))ahead(z>0?1:-1,x,y);
    if(amount>0&&z>1.0)goInto(x,y);
    else if(amount<0&&z<-.55)goOut();
  }
  // A map has no bottom and no edge: further in is a closer map, further out a
  // wider one, from the whole globe to a street and back.
  function mapAt(dir,x,y){
    const s=now.step,{o,d}=stage.ray(x,y),held=zoomBy.grip?.step===s&&Math.hypot(zoomBy.grip.x-x,zoomBy.grip.y-y)<=14&&zoomBy.grip.hit,hit=dir>0&&(held||s.atlas.hit(o,d)),span=Math.min(17000,Math.max(.9,s.map.span*(dir>0?1/2.9:2.9)));
    return {...s.map,at:hit||s.map.at,span};
  }
  // The next map is exactly what the viewer sees now: centred on the land in the middle of the view, as wide as the
  // view has become. It then takes the place of this one at the same scale and position, and nothing jumps.
  // Each step is a whole level, about three times closer or further; what the view has not travelled of it yet the
  // camera glides on after the hand-over (stage.js, go with absorb), from exactly where it is.
  function mapSeen(dir){
    const s=now.step,c=stage.handoff;if(!c)return null;
    const {o,d}=stage.ray(c[0],c[1]),hit=s.atlas.hit(o,d),span=Math.min(17000,Math.max(.9,s.map.span*(dir>0?1/2.9:2.9)));
    return hit&&Math.abs(span/s.map.span-1)>.05?{...s.map,at:hit,span,relief:s.atlas.relief}:null;
  }
  function ahead(dir,x,y){
    const s=now.step;if(s.ahead?.dir===dir&&performance.now()-s.ahead.at<2500)return;
    const map=mapAt(dir,x,y);if(Math.abs(map.span-s.map.span)<.01)return;
    s.ahead={dir,at:performance.now(),map,ready:atlas.build(map,{seen:n=>line.mark('data',n),language:language})};s.ahead.ready.catch(()=>{});
  }
  async function moveMap(dir,x,y){
    const s=now.step;ahead(dir,x,y);
    if(s.ahead?.dir!==dir){if(dir<0&&past.length){const p=past.pop();queue.unshift({...p,again:true});impatient=true}return}
    // What is seen now is built exactly (its tiles are mostly here already); the map on screen stays until it is.
    const seen=mapSeen(dir);if(seen)s.ahead={...s.ahead,map:seen,ready:atlas.build(seen,{seen:n=>line.mark('data',n),language:language})};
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
    const s=now.step;let at=stage.pick(x,y);const touched=at&&thingAt(at,2.4);
    if(s.place&&!touched)return; // far from everything there is nothing to enter
    passed=performance.now();cast.ring(x,y);stage.enterAt(x,y);
    if(touched&&(s.place||s.card?.basket||!s.card)){openThing(s,touched);return}
    if(s.card){queue=[];act('into',{id:s.id}).catch(()=>{});impatient=true;return}
    // Whoever looks closely is not carried away meanwhile: the river waits for the detail.
    // What the viewer sees around the point is what they want closer: that region,
    // sharp, at once. The sentence about it follows.
    const seen=at&&s.photo&&!s.photo.logo&&inWhole(s,seenAt(x,y,at));if(at)at=inWhole(s,at);
    if(at&&s.photo){const here=now;here.explored=true;passed=performance.now()+22000;const free=setTimeout(()=>{if(now===here)impatient=true},22000),done=()=>{clearTimeout(free);passed=performance.now()};
      post('look',{id:s.id,point:at,into:true,...(seen?{crop:seen}:{})}).then(r=>r.json()).then(r=>{done();if(!r.name||r.detail)impatient=true}).catch(()=>{done();impatient=true})}
    else{
      // A machine or a model: the part nearest to the fingers is what they want closer.
      const near=(list,at)=>list.map(([name,p])=>p&&name?[name,Math.hypot(p[0]-x,p[1]-y)]:null).filter(Boolean).sort((a,b)=>a[1]-b[1])[0]?.[0];
      const part=s.mechanism?near(stage.mechLabels().map(l=>[l.text,l.anchor])):s.model?near(s.model.bodies.map((b,i)=>[b.label,stage.onBody(i)])):s.solidScene?near(s.solidScene.parts.map((p,i)=>[p[0],stage.solidPart(i)])):null;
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
    // A map is moved by the hand; anything else is turned.
    if(h?.dragging&&!working()){if(now?.step?.atlas&&!now.step.atlas.globe)stage.slide(dx,dy);else{stage.swing(dx*.0058,dy*.0058);sides()}}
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
    // On the lines of a city a press means the station or the line under it; anywhere else on a map it goes closer.
    if(now?.step?.atlas&&scheme?.shown&&scheme.press(e.clientX,e.clientY,e.pointerType==='touch')){keep(now.step,14);return}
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
    if(e.target.closest('input,textarea,button,a,form,#line,.thread'))return;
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
  // A scene the page gives up on is told to the server, which would otherwise count it as one still to come.
  function leaveOut(s){
    queue=queue.filter(q=>q!==s);if(s.left||self.FLOW_JOURNEY)return;s.left=true;
    trouble('left out',{id:s.id,what:s.focus||'',where:'step '+s.id,detail:s.photo?'the same picture twice running, or one passed too often':'nothing to show with it'});
  }
  const labelOf=el=>(el.getAttribute?.('aria-label')||el.textContent||'').replace(/\s+/g,' ').trim().slice(0,60);
  const placeOf=()=>now?.step?(now.step.card?'card':now.step.place?'place':'step')+' "'+(now.step.focus||'')+'"':'';
  // Everything a press on a control may change, in one line.
  const state=()=>[now?.step?.id,document.querySelector('.sheet:not(.gone) h2')?.textContent,!!document.querySelector('.board.on'),$('basket')?.textContent,stage.opened,now?.step?.reel,JSON.stringify(now?.step?.order),!!spoken,document.documentElement.dataset.theme,
    // what a place shows and which of its tabs, sorts or forms is chosen
    [...document.querySelectorAll('[aria-pressed=true]')].map(b=>b.textContent).join(','),[...document.querySelectorAll('.thing .name')].slice(0,8).map(n=>n.textContent).join(',')].join('|');
  // The screen is looked at for the whole time a press has, not only at its end: what changed and went back was an answer
  // too. Only the last press is watched: after another one nobody can tell which of the two the screen answers.
  let lastPress=0;
  addEventListener('click',e=>{
    // (A link opens elsewhere: nothing changes here.)
    const control=e.target.closest?.('button,[role=button]');if(!control||control.closest('form,#setup,#more,#turns'))return;
    // A button that a model or a shop carries out waits for its answer; the others act at once.
    const slow=!!control.closest('.actions,.offers,.order,.more'),before=state(),step=now?.step,what=labelOf(control),mine=++lastPress,end=performance.now()+(slow?25000:3000);
    const watch=()=>{
      if(mine!==lastPress||now?.step!==step||state()!==before)return;
      if(performance.now()<end)setTimeout(watch,100);
      else if(!document.hidden)trouble('dead press',{what,where:placeOf(),detail:'nothing changed on the screen within '+(slow?25:3)+' s'});
    };
    setTimeout(watch);
  },true);
  // Clicks, not touches: a pinch or a drag is no press, and a double-click is a wish of its own. Only presses in vain count:
  // whoever takes five of a thing one by one sees each of them.
  const presses=[];
  addEventListener('click',e=>{
    const t=performance.now();presses.push({t,x:e.clientX,y:e.clientY,as:state()});while(presses.length&&t-presses[0].t>1500)presses.shift();
    if(presses.filter(p=>p.as===presses.at(-1).as&&Math.hypot(p.x-e.clientX,p.y-e.clientY)<40).length>=4){presses.length=0;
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
    if(e.target===input||e.target.closest?.('#setup,.thread')){return}
    // Whoever goes by keys presses what they stand on; after a press of the mouse the space bar still means stay and go on.
    if((e.key===' '||e.key==='Enter')&&e.target.matches?.(':focus-visible')&&e.target.closest('button,a,[role=button]')){
      if(!e.target.closest('button,a')){e.preventDefault();e.target.click()}
      return;
    }
    if(e.key===' '){e.preventDefault();stay(!paused)}
    // In a saved journey the arrows go along its timeline, a scene at a time.
    else if(self.FLOW_JOURNEY?.step&&(e.key==='ArrowRight'||e.key==='ArrowLeft'))self.FLOW_JOURNEY.step(e.key==='ArrowRight'?1:-1);
    else if(e.key==='ArrowRight')impatient=true;
    else if(e.key==='Escape')back();
    else if(e.key==='ArrowLeft'&&past.length){const s=past.pop();queue.unshift({...s,again:true});impatient=true}
    else if(e.key.length===1&&!e.metaKey&&!e.ctrlKey&&!e.altKey)input.focus();
  });
  // ---- the screen, told coarsely to the writers: its shape, touch or pointer, how many words of a sentence and how
  // many names on a thing fit here, and whether less motion is asked. Measured on the page's own sentence; no size leaves it.
  const finger=matchMedia('(pointer: coarse)');let screenTimer;
  function tellScreen(){clearTimeout(screenTimer);screenTimer=setTimeout(()=>{
    const w=innerWidth,h=innerHeight,touch=finger.matches,probe=document.createElement('section');
    const shape=touch&&Math.min(w,h)<520?(h>=w?'phone-upright':'phone-side'):touch&&Math.min(w,h)<1100?'tablet':w>=1900||w/h>2.1&&h>=600?'wide':'desktop';
    probe.className='leaf';probe.style.cssText='visibility:hidden;pointer-events:none;transition:none';probe.textContent='the river of light carries one sentence about a thing '.repeat(5);
    $('air').append(probe);const c=getComputedStyle(probe),size=parseFloat(c.fontSize)||32,lh=parseFloat(c.lineHeight)>size*.8?parseFloat(c.lineHeight):size*1.12,lines=Math.max(1,Math.round(probe.getBoundingClientRect().height/lh));probe.remove();
    post('viewer',{shape,input:touch?'touch':'pointer',words:Math.min(22,Math.round(50/lines*Math.max(2,Math.min(3,Math.floor(h*.22/lh))))),names:Math.min(Math.max(3,Math.floor(w/150)),Math.floor(h/64),16),calm:still.matches}).catch(()=>{});
  },500)}
  if(!self.FLOW_JOURNEY){tellScreen();addEventListener('resize',tellScreen);still.addEventListener('change',tellScreen);finger.addEventListener('change',tellScreen)}
  window.flowStage=stage;
  taking.draw();if(taking.items.length)act('hello',{basket:taking.items}).catch(()=>{});
  join();requestAnimationFrame(frame);
})();
