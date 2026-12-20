'use strict';
// A saved journey plays here by itself (see journey.js on the server, which
// writes this page). Everything the page would ask its server for is in
// FLOW_JOURNEY: this file answers those questions from it, feeds the scenes in
// the order they were seen, and starts the page's workers from the page itself.
// Nothing is ever asked of the network. When the last scene has been read, the
// journey begins again.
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
    const path=String(url),photo=/^photo\/([\w-]+)(\/mask|\/large)?(?:\?part=([\d.,]+))?$/.exec(path);
    if(photo){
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
  let typing=0;
  J.asked=text=>{
    const line=document.getElementById('line');if(!line||!text)return;
    const mine=++typing,pace=Math.min(38,1600/text.length/1.3);let n=0;
    line.classList.remove('typed');
    const next=()=>{
      if(mine!==typing)return;
      line.value=text.slice(0,++n);line.style.height='auto';line.style.height=line.scrollHeight+'px';
      if(n<text.length)setTimeout(next,pace*(.7+Math.random()*.6));else line.classList.add('typed');
    };
    next();
  };
  // A scene on air in a journey: in the language it was seen in, then with its question.
  J.aired=s=>{if(s.tongue&&J.speak)J.speak(s.tongue);if(s.question)J.asked(s.question)};
  try{localStorage.tongue=J.language}catch{}
  document.documentElement.classList.add('journey');
  addEventListener('DOMContentLoaded',()=>{
    const line=document.getElementById('line');
    if(line){line.readOnly=true;line.tabIndex=-1;line.placeholder='';line.addEventListener('focus',()=>line.blur())}
    const made=document.createElement('p');made.className='made';
    const link=document.createElement('a');link.href='https://www.npmjs.com/package/aimmerse';link.target='_blank';link.rel='noreferrer';link.textContent='aimmerse';
    made.append(J.title+' · ',link,' · npx aimmerse');document.querySelector('footer')?.prepend(made);
  });
})();
