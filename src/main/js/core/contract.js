// What the owner's drivers of code are held to. A driver's answer is data the flow must not trust blindly, whoever
// wrote the driver: each ability reads it with the few functions below, which give back only what was asked for,
// cleaned and cut to size, or refuse it with one plain sentence that names the place and the fault.
//
// It imports only plain.js, which imports nothing, so that any extension may use it while the others are still loading.
//
// An extension takes drivers of code by declaring `code` in its index.js:
//   {call, takes, gives, check, most, seconds}
// call: the one call a driver answers; takes, gives: what it receives and returns, in words (docs/extensions.md);
// check(answer, asked): the answer read into the ability's own shape, null (or an empty list) for "not known here",
// or an error with the reason; most: questions a session (30 unless said); seconds: how long one may take (15).
// Then it asks its drivers with registryOf(reach).serve(id, asked, context, {"<built-in driver>": () => answer}).

import {retag} from './plain.js';
// A name that leads nowhere public: this computer, a private network, or a name reserved for examples.
const privateName=/(^|\.)(localhost|local|internal|lan|home|intranet|corp|test|invalid|example|onion)$/i;
const what=v=>v===undefined?'missing':v===null?'null':Array.isArray(v)?'a list':typeof v==='object'?'an object':typeof v==='string'?'the text '+JSON.stringify(v.slice(0,30)):typeof v==='number'?String(v):'a '+typeof v;
// Refuses a value: where it stands, what it must be, and what it is.
const wrong=(where,must,v)=>{throw Error(where+' must be '+must+'; it is '+what(v))};
const none=v=>v===undefined||v===null;
// Words for the screen or for a writer: no markup, no control or direction marks, on one line, cut to `most`.
const tidy=v=>retag(v,'<').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
function words(v,where,most=200){const t=typeof v==='string'?tidy(v).slice(0,most):'';return t||wrong(where,'words',v)}
function number(v,where,min=-Infinity,max=Infinity,{whole=false}={}){
  if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||whole&&!Number.isInteger(v))wrong(where,'a'+(whole?' whole':'')+' number'+(min>-Infinity?' from '+min+' to '+max:''),v);
  return v;
}
function object(v,where){return v&&typeof v==='object'&&!Array.isArray(v)?v:wrong(where,'an object',v)}
function list(v,where,most,least=0){
  if(!Array.isArray(v))wrong(where,'a list',v);
  if(v.length>most||v.length<least)throw Error(where+' must have '+(least?'from '+least+' ':'at most ')+(least?'to ':'')+most+' entries; it has '+v.length);
  return v;
}
function link(v,where){
  let u;try{u=new URL(typeof v==='string'&&v.length<=2000?v:'')}catch{wrong(where,'an https address',v)}
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(u.hostname)||privateName.test(u.hostname))wrong(where,'an https address of a public host',v);
  return u.href;
}
// What may be left out: the value read, or nothing at all.
const maybe=(key,v,read)=>none(v)||v===''?{}:{[key]:read(v)};
// An answer that is one thing or several. Things that cannot be used are left out while others can; if none can, the
// answer as a whole is refused with the first fault.
function several(answer,name,most,read){
  if(none(answer))return [];
  if(typeof answer!=='object')wrong('the answer','an object or a list of '+name,answer);
  const all=Array.isArray(answer)?answer.slice(0,most):[answer],good=[];let fault;
  all.forEach((x,i)=>{try{const at=name+'['+i+']';good.push(read(object(x,at),at))}catch(error){fault??=error}});
  if(!good.length&&fault)throw fault;
  return good;
}
// A place as the drivers of code see it, from the register's own words for it.
const placeOf=s=>s?{name:s.name,lat:s.latitude,lon:s.longitude,...(s.admin1?{region:s.admin1}:{}),...(s.country?{country:s.country}:{})}:null;

// Which registry (extensions.js) serves a table of entry points: the extensions are handed the table, and find here
// whether the owner has drivers of their own for them. The latest one answers where no table is handed over.
const registries=new WeakMap();let latest;
const register=(reach,registry)=>{registries.set(reach,registry);latest=registry;return registry};
const registryOf=reach=>reach&&registries.get(reach);
const latestRegistry=()=>latest;
export {wrong,words,number,object,list,link,maybe,several,none,placeOf,privateName,register,registryOf,latestRegistry};
