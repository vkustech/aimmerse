// The page's conductor (webapp/main.js) alone, in a vm: a clock moved by hand, a stage that only counts seconds, a
// connection the test speaks through. No browser, no graphics. Only when and in what order scenes go on air is real.
import fs from 'node:fs';
import vm from 'node:vm';
import {coloursSource} from '../../main/js/core/look.js';
const dir=new URL('../../main/webapp/',import.meta.url);
const dummy=(known={})=>{const f=function(){},store={...known};return new Proxy(f,{get:(t,k)=>k in store?store[k]:k===Symbol.toPrimitive?()=>'':k===Symbol.iterator?function*(){}:k==='then'?undefined:(store[k]=dummy()),set:(t,k,v)=>{store[k]=v;return true},apply:()=>dummy(),construct:()=>dummy(),has:()=>true})};
// `calm`: the viewer has asked for less motion; films then wait for a press.
export async function page({photos={},calm=true}={}){
  let T=1000,frames=[],timers=[],n=0,source=null,cast=null;const posts=[],aired=[],heard={};
  const flush=async()=>{for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r))};
  const ctx=()=>({fillRect(){},drawImage(){},getImageData:(a,b,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),beginPath(){},roundRect(){},fill(){}});
  let gone=T;const stage=new Proxy({get rest(){return (T-gone)/1000},get busy(){return T-gone<600},gripped:false,opened:null,orbit:[0,0],hurry(){},make:o=>({...o,kind:o.open?'open':o.image?'photo':o.shape?'shape':'river'}),prepare:()=>true,drop(){},frame:()=>({}),
    go(thing,o={}){if(T-gone<600)return false;gone=T;stage.thing=thing;return true},thing:{},pick:()=>[.5,.5]},{get:(t,k)=>k in t?t[k]:()=>undefined});
  const doc={hidden:false,getElementById:id=>els[id]??=dummy({value:'',scrollHeight:20}),querySelector:()=>dummy(),createElement:()=>dummy(),documentElement:dummy({dataset:{},style:dummy({getPropertyValue:()=>''})}),body:dummy(),addEventListener:(k,f)=>(heard['doc:'+k]??=[]).push(f),querySelectorAll:()=>[]},els={};
  for(const id of ['line','form'])els[id]=dummy({value:'',scrollHeight:20,style:{},addEventListener:(k,f)=>(heard[id+':'+k]??=[]).push(f),classList:{toggle(){}}});
  const reserveSeen=[];
  const g={console,Math,Map,Set,Promise,Intl,JSON,Object,Array,Number,String,Error,Proxy,Infinity,NaN,Float32Array,Uint8Array,Uint8ClampedArray,WeakMap,isFinite,encodeURIComponent,
    document:doc,performance:{now:()=>T},localStorage:{flowPlain:'1'},navigator:{language:'en'},location:{reload(){}},innerWidth:1600,innerHeight:900,
    matchMedia:()=>({matches:calm,addEventListener(){}}),flowCalm:{get matches(){return calm},get asked(){return calm},chosen:null,choose(){},addEventListener(){}},addEventListener:(k,f)=>(heard[k]??=[]).push(f),getSelection:()=>'',getComputedStyle:()=>({fontSize:'30',lineHeight:'36'}),File:class{},FileReader:class{},
    requestAnimationFrame:f=>frames.push(f),setTimeout:(f,ms=0,...a)=>{timers.push({id:++n,at:T+ms,f,a});return n},clearTimeout:id=>{timers=timers.filter(t=>t.id!==id)},setInterval:(f,ms)=>{const again=()=>{f();timers.push({id:++n,at:T+ms,f:again,a:[]})};timers.push({id:++n,at:T+ms,f:again,a:[]});return n},
    Worker:class{postMessage(){}},OffscreenCanvas:class{constructor(w,h){this.width=w;this.height=h}getContext(){return ctx()}},createImageBitmap:async()=>({width:1600,height:1000,close(){}}),
    fetch:async(u,o)=>{const p=String(u);if(o?.method==='POST'){posts.push([p,JSON.parse(o.body),T]);return {ok:true,status:200,json:async()=>(g.reply?.(p,JSON.parse(o.body))??{})}}const id=/^photo\/([\w-]+)$/.exec(p)?.[1];return id&&photos[id]!==false?{ok:true,status:200,blob:async()=>({size:1})}:{ok:false,status:404,blob:async()=>({size:0})}},
    EventSource:class{constructor(){this.on={};source=this}addEventListener(k,f){this.on[k]=f}close(){this.closed=true}},
    makeStage:()=>stage,makeLine:()=>({mark(){},pulse(){},paint(){},link(){},hold(){},speak(){},reserve(v){reserveSeen.push([T,v.slice()])}}),makeSetup:()=>({speak(){},shown:false}),makeMelt:()=>({set(){},step(){}}),
    makeWords:(air,on,given)=>{const c=cast=dummy({given,step:null,speak(s){c.step=s},leave(){c.step=null},marks(){},redraw(){},box:()=>null,spots:()=>[],kept:()=>[]});return c},
    atlas:{facing:m=>m.at,build:async()=>({tiles:[]})},Figures:{layout:()=>({texts:[],path:[],all:[],key:''})},Lines:{N:64},makeThread:()=>dummy(),SHAPE_HELPERS:{}};
  g.window=g.self=g.globalThis=g;vm.createContext(g);
  vm.runInContext(fs.readFileSync(new URL('languages.js',dir),'utf8'),g);vm.runInContext('window.LOOK_COLOURS='+coloursSource,g);
  vm.runInContext(fs.readFileSync(new URL('phrases.js',dir),'utf8'),g);
  vm.runInContext(fs.readFileSync(new URL('main.js',dir),'utf8'),g,{filename:'main.js'});
  const p={g,stage,posts,heard,doc,els,get T(){return T},flush,get log(){return g.flowLog},get state(){return g.flowLog.state()},reserveSeen,
    get source(){return source},get cast(){return cast},emit(k,d){source.on[k]({data:JSON.stringify(d)})},
    async run(ms,step=100){for(const end=T+ms;T<end;){T+=step;for(const t of timers.filter(t=>t.at<=T)){timers=timers.filter(x=>x!==t);t.f(...t.a)}if(!doc.hidden){const f=frames;frames=[];for(const one of f)one(T)}await flush()}},
    onAir:()=>Array.from(g.flowLog.steps,s=>s.id)};
  await flush();return p;
}
