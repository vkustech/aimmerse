'use strict';
// A thread with a bead: the one control the scene lends the viewer for a value. A thin rule in the scene's own rule
// colour, the part before the bead in its accent, a bead of light that the hand or the arrow keys move. Stops, if it has
// them, hang from the rule only while it is pointed at or held; the name of what is under the bead stands above it in
// plain text, as on the timeline of a saved journey. Nothing here knows what the value means: the scene says that.
// stops: names, the value is a place among them (0 .. n-1); or min, max, step: a number. smooth: the bead lies between
// stops while it is held. fixed: it shows its value and takes none. onMove(v) as it moves, onSet(v) once it is let go
// (or 700 ms after the last key).
function makeThread({stops=null,min=0,max=1,step=0,at,say=v=>String(v),label='',smooth=false,fixed=false,onMove=()=>{},onSet=()=>{}}){
  const n=stops?.length||0,lo=stops?0:min,hi=stops?n-1:max,span=(hi-lo)||1;
  const node=document.createElement('div'),seen=document.createElement('b'),bead=document.createElement('span'),name=document.createElement('span');
  node.className='thread'+(fixed?' fixed':'');bead.className='bead';name.className='name';name.ariaHidden='true';
  node.setAttribute('role','slider');node.ariaLabel=label;node.ariaValueMin=String(lo);node.ariaValueMax=String(hi);
  if(fixed)node.ariaDisabled='true';else node.tabIndex=0;
  const marks=stops?stops.map((_,i)=>{const m=document.createElement('i');m.style.left=(i/span*100)+'%';return m}):[];
  node.append(seen,...marks,bead,name);
  // A value as the control holds it: inside its range, on a stop or a step unless it may lie between them.
  const snap=(v,loose)=>{v=Math.min(hi,Math.max(lo,v));if(loose)return v;if(stops)return Math.round(v);return step>0?Math.min(hi,lo+Math.round((v-lo)/step)*step):v};
  let value=snap(Number.isFinite(at)?at:lo,smooth),gliding=0,told=null,shown='';
  function draw(){
    const f=(value-lo)/span;node.style.setProperty('--at',f.toFixed(4));
    const text=say(value);if(text!==shown){shown=text;name.textContent=text;node.ariaValueText=text}
    node.ariaValueNow=String(Math.round(value*1000)/1000);
    marks.forEach((m,i)=>{m.classList.toggle('was',i<value-.01);m.classList.toggle('now',Math.abs(i-value)<.5)});
    // The name stays over the bead, and inside the thread's own width.
    const w=node.clientWidth,t=name.offsetWidth;if(w)name.style.left=Math.max(0,Math.min(w-t,f*w-t/2)).toFixed(1)+'px';
  }
  const move=(v,loose=smooth)=>{v=snap(v,loose);if(v===value)return;value=v;draw();onMove(value)};
  // The bead glides to a value instead of jumping: a stop after a release, a sweep on arrival.
  function glide(to,ms=260,then){
    cancelAnimationFrame(gliding);const from=value,t0=performance.now();to=snap(to,true);
    const tick=t=>{const u=Math.min(1,(t-t0)/ms),e=u*u*(3-2*u);move(from+(to-from)*e,true);if(u<1)gliding=requestAnimationFrame(tick);else{gliding=0;then?.()}};
    gliding=requestAnimationFrame(tick);
  }
  const settle=()=>{const to=snap(value,false);if(to!==value)glide(to,220,()=>onSet(value));else onSet(value)};
  if(!fixed){
    const where=e=>{const r=node.getBoundingClientRect();return lo+Math.min(1,Math.max(0,(e.clientX-r.left)/(r.width||1)))*span};
    let held=null;
    node.addEventListener('pointerdown',e=>{
      if(e.button)return;e.preventDefault();e.stopPropagation();cancelAnimationFrame(gliding);held=e.pointerId;
      try{node.setPointerCapture(e.pointerId)}catch{}node.classList.add('held');move(where(e));
    });
    node.addEventListener('pointermove',e=>{if(held===e.pointerId)move(where(e))});
    const free=e=>{if(held!==e.pointerId)return;held=null;node.classList.remove('held');if(e.type==='pointerup')settle()};
    node.addEventListener('pointerup',free);node.addEventListener('pointercancel',free);
    // A press on the thread is no press on the picture behind it, and no double-click on the words.
    for(const k of ['click','dblclick'])node.addEventListener(k,e=>e.stopPropagation());
    node.addEventListener('keydown',e=>{
      const by=stops?1:step>0?step:span/20,page=Math.max(by,span/10);
      const to={ArrowRight:value+by,ArrowUp:value+by,ArrowLeft:value-by,ArrowDown:value-by,PageUp:value+page,PageDown:value-page,Home:lo,End:hi}[e.key];
      if(to===undefined)return;
      e.preventDefault();e.stopPropagation();cancelAnimationFrame(gliding);move(snap(to,false),false);
      clearTimeout(told);told=setTimeout(()=>onSet(value),700);
    });
  }
  requestAnimationFrame(draw);draw();
  return {node,glide,
    // Moved by the scene itself (a figure playing its frames): the bead follows, nobody is told.
    set(v){cancelAnimationFrame(gliding);v=snap(v,true);if(v!==value){value=v;draw()}},
    get value(){return value},get held(){return node.classList.contains('held')||!!gliding},draw};
}
if(typeof module!=='undefined')module.exports=makeThread;
