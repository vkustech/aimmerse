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
  const count=J.steps.length,asks=[];{let q='';for(const s of J.steps){if(s.question)q=s.question;asks.push(q)}}
  let at=-1,aim=null,question=null,bar=null,marks=[],drawn=-1;
  const place=i=>{
    at=i;drawn=-1;J.at(0);
    marks.forEach((m,k)=>{m.classList.toggle('was',k<i);m.classList.toggle('now',k===i)});
    if(bar){bar.ariaValueNow=String(i+1);bar.ariaValueText=(i+1)+' / '+count+(J.steps[i]?.focus?': '+J.steps[i].focus:'')}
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
    if(s.language&&J.speak)J.speak(s.language);
    const i=J.steps.findIndex(x=>x.id===s.id%round);
    if(i<0){if(s.question)J.asked(s.question);return}
    aim=null;
    if(s.question&&!s.sought||asks[i]!==question)J.asked(question=asks[i],!!s.sought);
    place(i);
  };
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
        const s=J.steps[i];tip.textContent=s.focus||s.say||'';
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
  try{localStorage.language=J.language}catch{}
  document.documentElement.classList.add('journey');
  addEventListener('DOMContentLoaded',()=>{
    const line=document.getElementById('line');
    if(line){line.readOnly=true;line.tabIndex=-1;line.placeholder='';line.addEventListener('focus',()=>line.blur())}
    const form=document.getElementById('form');if(form&&count)timeline(form,line);
    const made=document.createElement('p');made.className='made';
    const link=document.createElement('a');link.href='https://www.npmjs.com/package/aimmerse';link.target='_blank';link.rel='noreferrer';link.textContent='aimmerse';
    made.append(J.title?J.title+' · ':'',link);document.querySelector('footer')?.prepend(made);
  });
})();
