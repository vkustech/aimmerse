'use strict';
// The thin rule under the input is the axis of exchange. Below it hangs what
// really moved in the last twelve seconds: data received, and models writing.
function makeLine(canvas,doing,ahead,words,aloud){
  const ctx=canvas.getContext('2d'),span=12000,slots=152,slot=span/slots;
  let bars=[],roles=new Map(),link=true,held=false,reserve=[],shown='',since=-1e4;
  function mark(kind,bytes){
    const at=Math.floor(performance.now()/slot),last=bars.at(-1);
    if(last?.at===at)last[kind]=(last[kind]||0)+bytes;else bars.push({at,[kind]:bytes});
    if(bars.length>slots+4)bars.shift();
  }
  // An outage of the picture sources is told once, for twelve seconds, and never laid at the model's door.
  let outage=0;
  function pulse({role,phase,bytes}){
    if(role==='pictures'){if(phase!=='retry')outage=0;else outage||=performance.now();return}
    if(bytes)mark('mind',bytes);
    if(phase==='idle')roles.delete(role);else roles.set(role,{phase,at:performance.now()});
  }
  // Its colours follow the page's own, which change with the theme.
  let ink='#f4f2ec',warm='#e9c98f',read=0;
  function paint(now){
    if(now-read>500){read=now;const css=getComputedStyle(canvas);ink=css.getPropertyValue('--ink').trim()||ink;warm=css.getPropertyValue('--accent').trim()||warm}
    const d=Math.min(devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    ctx.clearRect(0,0,w,h);
    const pitch=w/slots,t=now/slot;
    for(const b of bars){
      const x=w-(t-b.at)*pitch;if(x<-pitch)continue;
      const size=v=>Math.min(h-3*d,Math.log2(1+v)*.95*d);
      ctx.globalAlpha=.25+.65*Math.min(1,x/w+.2);
      if(b.data){ctx.fillStyle=ink;ctx.fillRect(x,d,Math.max(1,pitch*.55),size(b.data))}
      if(b.mind){ctx.fillStyle=warm;ctx.fillRect(x,d,Math.max(1,pitch*.55),size(b.mind))}
    }
    ctx.globalAlpha=1;
    for(const [k,r] of roles)if(now-r.at>25000)roles.delete(k);
    const order=['noted','web','source','hand','mind','eye','shape'],busy=order.find(k=>roles.has(k));
    // Work starts and stops many times a second. Words and colour must not.
    const trouble=!link||!!busy&&roles.get(busy).phase==='retry';
    const text=!link?words.lost:held?words.held:outage&&now-outage<12000?words.unpictured:trouble?words.retry:busy?words[busy]:words.flow;
    if(text!==shown&&(now-since>1200||!link||held)){
      doing.textContent=shown=text;since=now;
      doing.parentElement.toggleAttribute('data-trouble',trouble&&text!==words.unpictured);
      // Spoken aloud only when it is news to act on; the work of the flow goes on in silence.
      const news=!link||held||trouble||text===words.unpictured?text:'';if(aloud&&aloud.textContent!==news)aloud.textContent=news;
    }
    const n=reserve.filter(Boolean).length,label=reserve.length?words.ahead(n,reserve.length-n):'';
    if(ahead.textContent!==label)ahead.textContent=label;
  }
  return {mark,pulse,paint,link(v){link=v;if(!v)roles.clear()},hold(v){held=v},speak(v){words=v;shown='';since=-1e4},reserve(v){reserve=v}};
}
