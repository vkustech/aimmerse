// Stand-in writers and pictures for tests of the channel: each act gets the question and a way to send its rows one by one.
import './home.js';
import {channel} from './closing.js';
export const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
let n=0;
const words=['amber','basalt','cedar','delta','ember','fjord','garnet','harbour','indigo','juniper','kelp','lantern','marble','nectar','obsidian','pewter','quartz','russet','saffron','tundra','umber','velvet','willow','yarrow','zephyr'];
export const row=o=>{n++;return JSON.stringify({see:'rye',focus:'w'+n,say:words[n%25]+' '+words[(n*7+3)%25]+' '+words[(n*11+5)%25]+' '+n+'.',...o})+'\n'};
// Something that can be sculpted, so that a scene without a picture has a thing to show.
const form='{"x":"2*a-1","y":"0.3*sin(6*pi*a+t)","z":"b-0.5","c":"0.8"}';
export function studio(acts,pictures={}){
  acts={shape:async(q,send)=>send(form),...acts};
  const log=[],events=[],models={close(){},role:({name})=>({warm(){},async ask(input,{signal,effort,text=()=>{}}={}){
    const said=typeof input==='string'&&input[0]==='{'?JSON.parse(input):input,one={role:name,said,effort};log.push(one);
    signal?.addEventListener('abort',()=>{one.cut=true},{once:true});
    let out='';const send=t=>{out+=t;text(t)};if(acts[name])await acts[name](said,send,signal);one.done=true;return out||(acts[name]?'':'{}');
  }})};
  return {log,events,of:role=>log.filter(a=>a.role===role),open:extra=>channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,address:id=>({id,url:id}),...pictures},publish:(e,d)=>events.push([e,structuredClone(d)]),brands:async()=>null,...extra})};
}
