// Pages: reads a public page, a feed, a table, a picture or a repository that the viewer, a page or a writer names,
// for reading only. Its drivers send nothing but the address: no cookies, no account, never an address inside this
// computer or its network; GitHub's driver asks only GitHub's declared hosts.
import * as openWeb from './drivers/open-web.js';
import * as github from './drivers/github.js';
import * as webSearch from './drivers/web-search.js';
import * as homepage from './drivers/homepage.js';
import {wrong,words,number,object,list,none,registryOf} from '../../core/contract.js';
export {address,page,amount,open,goods,get,speak} from './drivers/open-web.js';
const drivers=[webSearch,{id:'open-web',kind:'api',declares:openWeb.declares,calls:{read:openWeb.web,reader:openWeb.web,address:openWeb.address}},homepage,{id:'github',kind:'api',declares:github.declares,calls:{read:github.github}}];
// The reader of pages: the drivers in the owner's order where the owner has one of their own code, else the built-in
// ones. An address is held to the rules of the open web before any driver sees it. What a driver of code read is
// remembered for half an hour, like any page. Pictures are always fetched by the open web's own rules.
export function web(o={}){
  const base=openWeb.web(o),known=new Map();
  async function read(raw,signal){
    const own=o.extensions??registryOf(o.reach);if(!own?.guests?.('pages').length)return base.read(raw,signal);
    const u=openWeb.address(raw),key=u.href,old=known.get(key);if(old&&Date.now()-old.at<18e5)return old.page;
    const usual=/^(www\.)?github\.com$/.test(u.hostname)?'github':'open-web',found=await own.serve('pages',key,{signal},{[usual]:()=>base.read(raw,signal)});
    if(!found){if(o.reach&&!o.reach.on(usual))return base.read(raw,signal);throw Error('No driver of pages could read '+u.hostname)}
    if(!found.by)return found.value;
    const out={url:key,...found.value};known.set(key,{at:Date.now(),page:out});if(known.size>40)known.delete(known.keys().next().value);
    return out;
  }
  return {read,picture:base.picture};
}
// An address on a page, held to the open web's own rule; one that breaks it is left out, as on any page.
const door=(v,where)=>{if(typeof v!=='string')wrong(where,'an address',v);try{return openWeb.address(v).href}catch{return null}};
const body=v=>v.split(/\r?\n/).map(l=>l.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/ +/g,' ').trim()).filter(Boolean).join('\n').slice(0,6000);
function check(answer){
  if(none(answer))return null;
  const p=object(answer,'the page');if(typeof p.text!=='string'||!p.text.trim())wrong('text','words',p.text);
  // Names with amounts, or with a list of the same inside: at most 2000 in all.
  let left=2000;const amounts=(v,where,depth=0)=>list(v,where,2000,1).map((x,i)=>{const at=where+'['+i+']';list(x,at,2,2);if(--left<0)throw Error(where+' holds more than 2000 amounts');
    return [words(x[0],at+'[0]',60),Array.isArray(x[1])&&depth<6?amounts(x[1],at+'[1]',depth+1):number(x[1],at+'[1]')]});
  return {title:words(p.title,'title',140),about:none(p.about)||p.about===''?'':words(p.about,'about',300),text:body(p.text),
    links:list(p.links??[],'links',200).map((l,i)=>{const at='links['+i+']';list(l,at,2,2);return [words(l[0],at+'[0]',70),door(l[1],at+'[1]')]}).filter(l=>l[1]).slice(0,40),
    numbers:list(p.numbers??[],'numbers',6).map((n,i)=>{const at='numbers['+i+']';object(n,at);return {title:words(n.title,at+'.title',110),unit:none(n.unit)||n.unit===''?'':words(n.unit,at+'.unit',24),items:amounts(n.items,at+'.items')}}),
    pictures:list(p.pictures??[],'pictures',60).map((x,i)=>{const at='pictures['+i+']';list(x,at,3,2);const opens=none(x[2])?undefined:door(x[2],at+'[2]')||undefined;return [x[0]===''?'':words(x[0],at+'[0]',90),door(x[1],at+'[1]'),opens]}).filter(x=>x[1]).slice(0,14)};
}
export default {id:'pages',purpose:'Reads a public page, a feed, a table or a repository the viewer, a page or a writer names.',interface:{read:'address -> {title,text,links,numbers,pictures}'},
  settings:{most:{type:'number',min:.5,max:6,default:2.5,does:'how large a page may be, in MB'}},
  usage:{needs:{read:'a public https address (channel.js allowed())',search:'words to find on the open web, by the model\'s own search'},steps:{web:'a step\'s "from":"web"'},text:['voices.hand: the {"need":{"read":...}} paragraph','voices.scout']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['open-web','github'],model:['web-search']},
  // What an owner's driver of code answers (core/contract.js). It is asked for every page, its own or not.
  code:{call:'read',takes:'the address: public https only; null is the answer for a page that is not the driver\'s',
    gives:'`{title,text}` and maybe `about`, `links:[[name,address]]`, `numbers:[{title,unit,items:[[name,amount]]}]`, `pictures:[[words,address,page]]`',check,most:300}};
