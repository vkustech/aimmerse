'use strict';
// A saved journey plays here by itself (see journey.js on the server, which
// writes this page). Everything the page would ask its server for is in
// FLOW_JOURNEY: this file answers those questions from it, feeds the scenes in
// the order they were seen, and starts the page's workers from the page itself.
// Nothing is ever asked of the network. When the last scene has been read, the
// journey begins again. The line at the bottom is its timeline: it shows where
// the journey is and takes the viewer to any scene of it.
(()=>{
  const J=window.FLOW_JOURNEY;if(!J)return;
  const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
  const answer=(body,type,status=200)=>Promise.resolve(new Response(body,{status,headers:type?{'Content-Type':type}:{}}));
  const none=status=>Promise.resolve(new Response(null,{status}));
  // Map vectors travel packed (z): they are unpacked as they are read.
  const unpack=text=>new Blob([bytes(text)]).stream().pipeThrough(new DecompressionStream('gzip'));
  // ---- several languages. A journey may carry its words in more languages than the one it was seen in (words, see journey.js
  // on the server): for each of them only the strings that differ, laid here over the same scenes. The language is the one the
  // address names (#ru), or the first of the browser's that the journey speaks, or its own.
  const native={language:J.language,title:J.title,steps:J.steps},spoke={[J.language]:native},tongues=J.words?[J.language,...Object.keys(J.words)]:[];
  const laid=(v,o)=>!o?v:typeof o==='string'?o:Array.isArray(v)?v.map((x,i)=>laid(x,o[i])):{...v,...Object.fromEntries(Object.keys(o).map(k=>[k,laid(v[k],o[k])]))};
  const as=to=>spoke[to]??={language:to,title:J.words[to].title,steps:native.steps.map((s,i)=>({...laid(s,J.words[to].steps[i]),language:to}))};
  const named=()=>{const l=location.hash.slice(1).toLowerCase();return tongues.includes(l)?l:null};
  if(tongues.length)Object.assign(J,as(named()||(navigator.languages||[]).map(l=>String(l).split('-')[0].toLowerCase()).find(l=>tongues.includes(l))||J.language));
  // What the page asked for and the journey does not hold: nothing, if the journey was gathered whole. Tests read it.
  J.missed=[];const missed=path=>{if(J.missed.length<200&&!J.missed.includes(path))J.missed.push(path)};
  window.fetch=(url,options)=>{
    const path=String(url),photo=/^photo\/([\w-]+)(\/mask|\/large|\/depth)?(?:\?part=([\d.,]+))?$/.exec(path);
    if(photo){
      // The depth of a photograph, if the journey was saved with it; without it the picture stays as flat as it was.
      if(photo[2]==='/depth'){const d=J.depths?.[photo[1]];return d?answer(bytes(d),'image/png'):none(204)}
      if(photo[2]==='/mask'){const mask=J.masks[photo[1]+(photo[3]?'|'+photo[3]:'')];if(mask===undefined)missed(path);return mask?answer(bytes(mask),'image/png'):none(204)}
      const p=J.photos[photo[1]];if(!p)missed(path);return p?answer(bytes(p.data),p.type):none(404);
    }
    // A tile that is not in the journey (a map looked at closer than when it was seen) is simply not there: the map does without it.
    if(path.startsWith('tile/')){const t=J.tiles[path];return t?answer(t.z?unpack(t.data):bytes(t.data),t.type):none(404)}
    // Dark or light is the viewer's own wish and is kept by the page itself: every scene wears it from then on.
    if(path==='setup'&&options?.method==='POST'){let theme;try{theme=JSON.parse(options.body).theme}catch{}if(J.look&&(theme==='dark'||theme==='light')){const was=J.look,mine=(was.mine||[]).filter(k=>k!=='ground'&&k!=='theme');J.look={...was,...(was.mine?.includes('ground')?{ground:null}:{}),theme,mine:[...mine,'theme']};hearing?.emit('look',J.look)}}
    if(path==='setup')return answer(JSON.stringify({version:J.version,llm:'',models:{writer:'',eye:'',writers:[],eyes:[]},look:{theme:J.look?.theme==='light'?'light':'dark',textSize:J.look?.textSize||1},usage:null,cache:{pictures:{files:0,bytes:0},maps:{files:0,bytes:0},folder:''}}),'application/json');
    // What a live channel would be told (a press, a look, a line) has nobody to hear it here.
    if(options?.method==='POST'){
      if(path==='browse'){let id;try{id=JSON.parse(options.body).id}catch{}const s=J.steps.find(x=>x.id===id%round);return answer(JSON.stringify({things:s?.things||[]}),'application/json')}
      return answer('{}','application/json');
    }
    return none(404);
  };
  // The page's workers are started from the scripts written into the page; the one that draws maps takes its tiles along.
  const Real=window.Worker,source=name=>document.getElementById('js:'+name)?.textContent;
  const tiles=()=>'const TILES='+JSON.stringify(J.tiles)+';self.fetch=u=>{const t=TILES[String(u)];if(!t)return Promise.resolve(new Response(null,{status:404}));const b=Uint8Array.from(atob(t.data),c=>c.charCodeAt(0));return Promise.resolve(new Response(t.z?new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip")):b,{headers:{"Content-Type":t.type}}))};\n';
  window.Worker=function(url,options){
    const name=String(url),text=source(name);
    if(text===undefined||text===null)throw Error('No such worker in a journey: '+name);
    return new Real(URL.createObjectURL(new Blob([(name==='atlas.js'?tiles():'')+text],{type:'text/javascript'})),options);
  };
  // The scenes come as they would from a channel: all of one round at once, the page keeps their pace.
  const round=1e6;let turn=0,told=false,hearing=null;
  const send=()=>{for(const s of J.steps)hearing?.emit('step',{...s,id:s.id+turn*round});turn++};
  window.EventSource=class{
    constructor(){this.heard={};hearing=this;setTimeout(()=>{this.onopen?.();this.emit('hello',{steps:[],air:-1,era:0,look:J.look,build:'journey',cut:'native'});if(!told){told=true;send()}},0)}
    addEventListener(name,fn){(this.heard[name]??=[]).push(fn)}
    emit(name,data){const e={data:JSON.stringify(data)};for(const fn of this.heard[name]||[])fn(e)}
    close(){if(hearing===this)hearing=null}
  };
  // Asked by the page when nothing more is waiting: the journey goes round again.
  J.more=()=>{if(hearing&&J.steps.length)send()};
  // The viewer's question is typed into the line when its first answer comes on air, at the pace of a hand, and
  // stays there, dimmed, until the next one. The line only shows it: it takes no focus and nothing typed.
  // After a jump along the timeline the question is simply there.
  let typing=0;
  // A question of two or three lines makes the foot of the page taller. The page is told, so the credit under the
  // line stays inside the window and the sentence above moves up to make room.
  const room=()=>{
    const foot=document.querySelector('body>footer'),root=document.documentElement.style;if(!foot)return;
    root.removeProperty('--foot');const tall=foot.offsetHeight,usual=parseFloat(getComputedStyle(foot).minHeight)||0;
    if(tall>usual+1)root.setProperty('--foot',tall+'px');
  };
  J.asked=(text,atOnce)=>{
    const line=document.getElementById('line');if(!line)return;
    const mine=++typing,fit=()=>{line.style.height='auto';line.style.height=line.scrollHeight+'px';room()};
    if(!text||atOnce){line.value=text||'';fit();line.classList.toggle('typed',!!text);return}
    const pace=Math.min(38,1600/text.length/1.3);let n=0;
    line.classList.remove('typed');
    const next=()=>{
      if(mine!==typing)return;
      line.value=text.slice(0,++n);fit();
      if(n<text.length)setTimeout(next,pace*(.7+Math.random()*.6));else line.classList.add('typed');
    };
    next();
  };
  // ---- the timeline. The line with its rule is the journey laid out from left to right: one mark for each scene,
  // all alike. What has been seen is drawn over the rule. Pointing at the line names
  // the scene there; a press, or an arrow key, goes to it. The scenes from there on are sent again, as a new round.
  const count=J.steps.length,questions=()=>{let q='';return J.steps.map(s=>q=s.question||q)};
  let asks=questions(),at=-1,aim=null,question=null,bar=null,marks=[],drawn=-1;
  // What a scene is called on the timeline: its own name; the basket has none of its own and goes by the page's word for it.
  const called=s=>s.focus||(s.card?.basket&&self.flowLanguages?.[J.language]?.basket)||'';
  const place=i=>{
    at=i;drawn=-1;J.at(0);
    marks.forEach((m,k)=>{m.classList.toggle('was',k<i);m.classList.toggle('now',k===i)});
    if(bar){bar.ariaValueNow=String(i+1);bar.ariaValueText=(i+1)+' / '+count+(J.steps[i]&&called(J.steps[i])?': '+called(J.steps[i]):'')}
  };
  // How far the scene on air has been read, 0 to 1: the page tells it as it goes.
  J.at=part=>{
    if(!bar||at<0)return;
    const p=(at+Math.max(0,Math.min(1,part||0)))/count;
    if(Math.abs(p-drawn)>.0008){drawn=p;bar.style.setProperty('--seen',p.toFixed(4))}
  };
  J.seek=i=>{
    if(!hearing||!count||!Number.isFinite(i))return;
    aim=Math.max(0,Math.min(count-1,Math.round(i)));
    J.clear?.();
    const base=turn++*round;
    J.steps.slice(aim).forEach((s,k)=>hearing.emit('step',k?{...s,id:s.id+base}:{...s,id:s.id+base,sought:true}));
  };
  // One scene on or back; past the last one the journey begins again.
  J.step=by=>{const from=aim??at,to=from+by;J.seek(to>=count?0:Math.max(0,to))};
  Object.defineProperty(J,'now',{get:()=>at});
  // A scene on air in a journey: in the language it was seen in, with the question it answers, and its place on the timeline.
  J.aired=s=>{
    onair=s;
    if(s.language&&J.speak)J.speak(s.language);
    const i=J.steps.findIndex(x=>x.id===s.id%round);
    if(i<0){if(s.question)J.asked(s.question);return}
    aim=null;
    if(s.question&&!s.sought||asks[i]!==question)J.asked(question=asks[i],!!s.sought);
    place(i);gather(i);
  };
  // ---- the basket. A journey whose viewer gathered things shows them gathered again: a scene begins with what was held
  // before it, and what was taken while it stood goes into the basket one by one, each from where it stands on the shelf.
  // The basket itself stands as it was left. Nothing is taken or put back here: the link at its end is for exactly these.
  let gathering=0;
  const heldAt=i=>i<0?[]:J.steps[i].held||[];
  function gather(i){
    const take=J.take,mine=++gathering;if(!take)return;
    const before=new Map(heldAt(i-1).map(t=>[t.id,t.count])),after=heldAt(i);
    if(J.steps[i].card){take.set(after);return}
    take.set(after.filter(t=>before.has(t.id)).map(t=>({...t,count:Math.min(t.count,before.get(t.id))})));
    const more=after.flatMap(t=>Array(Math.max(0,t.count-(before.get(t.id)||0))).fill(t));
    more.forEach((t,k)=>setTimeout(()=>{
      if(mine!==gathering)return;
      const n=[...document.querySelectorAll('#air .tag.thing.on')].find(n=>n.dataset.thing===String(t.id))?.querySelector('.take'),r=n?.getBoundingClientRect();
      take.shown(t,r?.width?[r.left+r.width/2,r.top+r.height/2]:null);
    },2800+k*1100));
  }
  // The basket in the corner leads to the scene of the basket.
  J.basket=()=>{const i=J.steps.findIndex(s=>s.card?.basket);if(i>=0)J.seek(i)};
  const timeline=(form,line)=>{
    bar=document.createElement('div');bar.id='times';bar.tabIndex=0;bar.setAttribute('role','slider');
    bar.ariaLabel=J.title||'';bar.ariaValueMin='1';bar.ariaValueMax=String(count);
    bar.append(document.createElement('b'));
    marks=J.steps.map((s,i)=>{const m=document.createElement('i');m.style.left=(i/count*100)+'%';bar.append(m);return m});
    const tip=document.createElement('span');tip.className='point';tip.ariaHidden='true';form.append(tip);form.after(bar);
    const where=e=>{const r=bar.getBoundingClientRect();return Math.max(0,Math.min(count-1,Math.floor((e.clientX-r.left)/r.width*count)))};
    let pressed=false,over=-1;
    const point=i=>{
      if(i!==over){
        marks[over]?.classList.remove('aim');over=i;marks[i].classList.add('aim');
        tip.textContent=called(J.steps[i])||J.steps[i].say||'';
      }
      form.classList.add('pointing');
      const room=form.clientWidth-(document.getElementById('pause')?.offsetWidth||0)-tip.offsetWidth;
      tip.style.transform='translateX('+Math.max(0,Math.min(room,i/count*bar.clientWidth-4)).toFixed(1)+'px)';
    };
    const leave=()=>{marks[over]?.classList.remove('aim');over=-1;form.classList.remove('pointing')};
    const control=e=>e.target.closest?.('button,a');
    for(const el of [form,bar]){
      el.addEventListener('pointerdown',e=>{
        if(control(e)||e.button)return;
        pressed=true;form.classList.toggle('touching',e.pointerType!=='mouse');try{el.setPointerCapture(e.pointerId)}catch{}
        point(where(e));e.preventDefault();
      });
      el.addEventListener('pointermove',e=>{
        if(pressed)point(where(e));
        else if(e.pointerType==='mouse'){if(control(e))leave();else point(where(e))}
      });
      el.addEventListener('pointerup',e=>{
        if(!pressed)return;
        pressed=false;J.seek(where(e));
        if(e.pointerType!=='mouse')leave();
      });
      el.addEventListener('pointerleave',()=>{if(!pressed)leave()});
      el.addEventListener('pointercancel',()=>{pressed=false;leave()});
    }
    if(at>=0)place(at);
  };
  // ---- the switch. Another language is taken by the scene that stands: its things stay as they are, its words are written anew.
  let onair=null;
  // was and now: the same thing in two languages. What the page has made of a string itself (a stop of a walk) is left alone.
  const dressed=(live,was,now)=>{
    if(live)for(const k of Object.keys(now)){
      const a=was?.[k],b=now[k];
      if(typeof b==='string'){if(a!==b&&live[k]===a)live[k]=b}
      else if(b&&typeof b==='object'&&a!==b)dressed(live[k],a,b);
    }
  };
  // A machine was read from its program when it was built: the names of its parts are in what was built.
  const machine=(mech,text)=>{
    for(const l of text.split('\n')){let p;try{p=JSON.parse(l)}catch{continue}if(p.id&&p.label)for(const part of mech?.parts||[])if(part.id===p.id||part.base===p.id)part.label=p.label}
  };
  function standing(s,was,now){
    const walk=s.walk,stop=walk?(was.photo?.tour||[]).findIndex(t=>t.say===s.say):-1;
    dressed(s,was,now);s.language=now.language;
    if(walk){if(walk.first.say===was.say)walk.first.say=now.say;if(stop>=0)s.say=now.photo.tour[stop].say}
    if(now.mechanism)machine(window.flowStage?.thing?.mech,now.mechanism.text);
    // The names of a map come from its tiles, which carry them in many languages.
    if(s.atlas){
      for(const p of s.atlas.places){const i=(was.map.places||[]).findIndex(q=>q.label===p.label);if(i>=0)p.label=now.map.places[i].label}
      const map=s.atlas;atlas.build(s.map,{seen(){},language:now.language}).then(a=>{if(s.atlas!==map||J.language!==now.language)return;map.names=a.names;const leaf=[...document.querySelectorAll('#air .leaf')].at(-1);if(leaf)leaf.sign=null},()=>{});
    }
  }
  function translate(to){
    if(!tongues.includes(to)||to===J.language)return;
    const was=J.steps;Object.assign(J,as(to));asks=questions();J.speak?.(to);
    // What is held is named in the new language too.
    if(J.take){const names=new Map(J.steps.flatMap(s=>(s.held||[]).map(t=>[t.id,t.name])));for(const t of J.take.items)if(names.has(t.id))t.name=names.get(t.id);J.take.draw()}
    if(hearing)for(let r=Math.max(0,turn-2);r<turn;r++)J.steps.forEach((s,i)=>{
      const id=s.id+r*round,on=onair?.id===id;
      if(on)standing(onair,was[i],s);
      // A scene that waits takes the new words whole; a map of it is drawn again, for its names.
      const patch=on?{recast:(onair.recast||0)+1}:Object.fromEntries(Object.entries(s).filter(([k,v])=>v!==was[i][k]).concat(s.map?[['map',s.map],['atlas',null],['charting',null]]:[]));
      hearing.emit('patch',{id,patch});
    });
    if(at>=0){J.asked(question=asks[at],true);place(at)}
    if(bar)bar.ariaLabel=J.title||'';document.title=J.title;credit();
    if(location.hash!=='#'+to)location.replace('#'+to);
  }
  // It stands where the live page has its three dots: the two letters of the language that is spoken. Pressed, it unfolds from
  // there into one thin line of such codes, two short ones on a phone; nothing is laid over the scene. A press on a code
  // speaks that language at once and folds the line; so do Escape, a press elsewhere and a few seconds without one.
  function choice(){
    const names=self.flowLanguages,mark=document.getElementById('more'),word=document.createElement('button'),list=document.createElement('nav'),style=document.createElement('style');
    style.textContent=`
.journey #more.tongue,#tongues button{width:44px;height:44px;padding:0;border:0;background:none;font:500 13px/1 var(--text);letter-spacing:.06em;color:var(--ink);cursor:pointer;text-shadow:0 0 1px var(--halo),0 0 3px var(--halo),0 0 6px var(--halo),0 0 14px var(--halo)}
.journey #more.tongue{display:block;top:max(calc(1.4vh - 4px),env(safe-area-inset-top));right:calc(var(--edge) + var(--inset) - 14px);opacity:.75;transition:opacity .3s}.journey #more.tongue:hover{opacity:1}.journey #more.tongue[aria-expanded=true]{visibility:hidden}
#tongues{position:fixed;z-index:7;top:max(calc(1.4vh - 4px),env(safe-area-inset-top));right:calc(var(--edge) + var(--inset) - 14px);display:grid;grid-template-columns:repeat(${tongues.length},40px);justify-items:center;visibility:hidden;pointer-events:none;transition:visibility 0s .3s}
#tongues button{width:40px;opacity:0;transform:translateX(calc(var(--i)*-5px + 60px));transition:opacity .25s,transform .4s cubic-bezier(.16,.8,.3,1)}
#tongues.on{visibility:visible;transition-delay:0s}#tongues.on button{opacity:.62;transform:none;pointer-events:auto}#tongues.on button:is(:hover,:focus-visible){opacity:1}
#tongues.on button[aria-current]{opacity:1;font-weight:700;background:linear-gradient(var(--accent),var(--accent)) 50% calc(100% - 11px)/20px 1.5px no-repeat}
.journey #more.tongue:focus-visible,#tongues button:focus-visible{outline:none;border-radius:0;box-shadow:none;background:linear-gradient(var(--accent),var(--accent)) 50% calc(100% - 11px)/20px 1.5px no-repeat!important}
@media (max-width:700px){#tongues{right:calc(var(--inset) + 6px);width:min(calc(100vw - 2*var(--inset) - 12px),${Math.min(7,tongues.length)*52}px);grid-template-columns:repeat(${Math.min(7,tongues.length)},1fr)}#tongues button{width:100%}}
html[data-motion=calm] #tongues button{transform:none;transition:opacity .2s}`;
    document.head.append(style);
    word.id='more';word.type='button';word.className='tongue';word.setAttribute('aria-controls','tongues');list.id='tongues';mark.replaceWith(word,list);
    // The languages of this browser come first, the others in one order everywhere.
    self.flowChoice(tongues).forEach((l,i)=>{
      const b=document.createElement('button');b.type='button';b.lang=l;b.textContent=l.toUpperCase();b.ariaLabel=b.title=names[l].name;b.style.setProperty('--i',i);b.onclick=()=>{close();translate(l)};list.append(b)});
    let open=false,timer=0,keyed=false;
    // Left alone it folds by itself, but not from under the keys.
    const wait=()=>{clearTimeout(timer);if(!keyed)timer=setTimeout(close,6000)};
    const show=()=>{open=true;list.classList.add('on');word.ariaExpanded='true';(list.querySelector('[aria-current]')||list.firstChild).focus({preventScroll:true});wait()};
    const close=()=>{if(!open)return;open=false;clearTimeout(timer);const inside=list.contains(document.activeElement);list.classList.remove('on');word.ariaExpanded='false';if(inside)word.focus({preventScroll:true})};
    choice.drawn=()=>{
      const say=names[J.language];word.textContent=J.language.toUpperCase();word.ariaLabel=say.labelled(say.language,say.name);word.title=say.name;list.ariaLabel=say.language;
      for(const b of list.children)if(b.lang===J.language)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
    };
    word.ariaExpanded='false';word.onclick=e=>{e.stopPropagation();keyed=!e.detail;open?close():show()};choice.drawn();
    for(const name of ['pointerdown','click','dblclick','wheel'])list.addEventListener(name,e=>e.stopPropagation());list.addEventListener('pointermove',()=>open&&wait());
    addEventListener('pointerdown',e=>{if(open&&!list.contains(e.target)&&!word.contains(e.target))close()},true);
    addEventListener('resize',close);addEventListener('hashchange',()=>{const l=named();if(l)translate(l)});
    addEventListener('keydown',e=>{
      if(!open)return;keyed=true;wait();
      const all=[...list.children],i=all.indexOf(document.activeElement),to={ArrowDown:i+1,ArrowRight:i+1,ArrowUp:i-1,ArrowLeft:i-1,Home:0,End:all.length-1}[e.key];
      if(to!==undefined){e.preventDefault();e.stopPropagation();all[(to+all.length)%all.length].focus({preventScroll:true})}
      else if(e.key==='Escape'){e.stopPropagation();close()}
      else if(e.key==='Tab')close();
    },true);
  }
  // A way onward that a journey kept is an address: the page writes it as a press for the flow, here it is a link.
  const onward=()=>{
    for(const b of document.querySelectorAll('#air .offers button')){
      const o=onair?.offers?.find(o=>o.label===b.textContent);if(!o?.href)continue;
      const a=document.createElement('a');a.href=o.href;a.target='_blank';a.rel='noreferrer';a.textContent=o.label;b.replaceWith(a);
    }
  };
  let credit=()=>{};
  document.documentElement.classList.add('journey');
  // A credit takes as many lines as it needs, so it never lies on the ways onward or on the line under it. On a phone most
  // take two: that room is kept from the first, and nothing moves when the credit comes.
  const own=document.createElement('style');own.textContent=`
.offers a{font:inherit;color:var(--accent-text,var(--accent));text-decoration:none;padding:10px 0;margin:-6px 0;min-height:44px;box-sizing:border-box}.offers a::before{content:'→ '}.offers a:hover{text-decoration:underline;text-underline-offset:6px}
.journey .leaf:not(.sheet)>.source{height:auto;min-height:1.45em}@media (max-width:700px){.journey .leaf:not(.sheet)>.source{min-height:2.9em}}`;document.head.append(own);
  addEventListener('DOMContentLoaded',()=>{
    if(tongues.length&&self.flowLanguages)choice();
    const air=document.getElementById('air');if(air)new MutationObserver(onward).observe(air,{childList:true,subtree:true});
    const line=document.getElementById('line');
    if(line){line.readOnly=true;line.tabIndex=-1;line.placeholder='';line.addEventListener('focus',()=>line.blur())}
    const form=document.getElementById('form');if(form&&count)timeline(form,line);
    const made=document.createElement('p');made.className='made';
    const link=document.createElement('a');link.href='https://www.npmjs.com/package/aimmerse';link.target='_blank';link.rel='noreferrer';link.textContent='aimmerse';
    credit=()=>{made.replaceChildren(J.title&&J.title!==link.textContent?J.title+' · ':'',link);choice.drawn?.()};credit();document.querySelector('footer')?.prepend(made);
  });
})();
