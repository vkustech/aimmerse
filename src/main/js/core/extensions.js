// The engine as extensions: reusable abilities with a stable interface (find pictures, facts about a subject,
// where a place is, read a page, maps, transit, weather), each fulfilled by drivers. A driver is one way of doing
// it: "api", a built-in integration with an outside service (each in src/main/js/extensions/<id>/drivers);
// "model", the writing model does it with its own tools; "library", it runs here; "declared", described as data
// with no code (address templates and where the answer says what), brought by the owner or by the writer; "code",
// an owner's module, declared but not loaded in this version.
//
// The core asks an extension, never a driver. Which drivers answer and in what order comes from the built-in
// order, then the owner's configuration ("extensions"), then the writer's lines, in that order of authority: the
// owner always wins. Settings are knobs that exist in the code as thresholds; each is read where it acts.
import {createHash} from 'node:crypto';
import {isAbsolute,resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {guard} from './net.js';
import {table as builtInTable,tableOf} from './entrypoints.js';
import {get as webGet} from '../extensions/pages/index.js';
import {catalogue} from '../extensions/index.js';

// Placeholders an address template may hold, and the fields an answer may be read into, per ability.
const HOLES=['words','id','name','lang'];
const FIELDS={pictures:['title','image','by','page','licence','width','height'],facts:['title','text','page'],places:['name','lat','lon','country','region']};
const BRINGS=Object.keys(FIELDS);
const MOST_BROUGHT=6,MOST_ASKED=30,MOST_ITEMS=6;
// The one call a driver of code answers, per ability the host can ask it for.
const CALLS={pictures:'search',facts:'ask',places:'find'};
// The abilities, their calls, their knobs, and which drivers work them, as each extension's index.js declares them
// (src/main/js/extensions/*/index.js). Made on use: the extensions may still be loading when this module is.
const abilities=()=>catalogue().filter(e=>e.listed).map(e=>({id:e.id,purpose:e.purpose,calls:e.interface,drivers:e.asks,settings:e.settings}));


const text=(v,where,most)=>{if(typeof v!=='string'||!v.trim()||v.length>most)throw Error(where+' must be words, at most '+most+' characters');return v.replace(/\s+/g,' ').trim()};
// A host a stranger may be sent words to: a registrable public name, never an address written as numbers, never this
// computer or a private network, plain https on port 443, without user, password, key or fragment.
const privateName=/(^|\.)(localhost|local|internal|lan|home|intranet|corp|test|invalid|example|onion)$/i;
function publicAddress(raw,where){
  if(typeof raw!=='string'||raw.length>400)throw Error(where+': an address of at most 400 characters');
  let u;try{u=new URL(raw.replace(/\{(\w+)\}/g,'x'))}catch{throw Error(where+': not an address')}
  const host=u.hostname;
  if(u.protocol!=='https:'||u.port&&u.port!=='443')throw Error(where+': only plain https on port 443');
  if(u.username||u.password||u.hash)throw Error(where+': no user, password or fragment in an address');
  if(/^\[|^[\d.]+$|:/.test(host)||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(host)||privateName.test(host))throw Error(where+': '+host+' is not a public name');
  if([...u.searchParams.keys()].some(k=>/(^|[_-])(key|apikey|api_key|token|secret|password|auth|signature|session|sig)([_-]|$)/i.test(k)))throw Error(where+': no key in an address');
  return u;
}
function template(raw,where){
  const u=publicAddress(raw,where),holes=[...raw.matchAll(/\{(\w+)\}/g)].map(m=>m[1]);
  if(holes.some(h=>!HOLES.includes(h)))throw Error(where+': only the places '+HOLES.map(h=>'{'+h+'}').join(' ')+' may be filled');
  if(/\{/.test(/^https:\/\/([^/?#]*)/.exec(raw)?.[1]||''))throw Error(where+': the host is fixed; only the path and the query may be filled');
  return {raw,host:u.hostname};
}
// The path language: dotted keys, [n] and [a:b], nothing else. Own properties of plain data only.
const banned=new Set(['__proto__','prototype','constructor']);
function pathOf(raw,where){
  if(typeof raw!=='string'||!raw||raw.length>120)throw Error(where+': a path such as items[0].title');
  const steps=[];
  for(const part of raw.split('.')){
    const m=/^([A-Za-z_$][\w$-]*)?((?:\[\d{1,3}\]|\[\d{0,3}:\d{0,3}\])*)$/.exec(part);
    if(!m||!m[1]&&!m[2])throw Error(where+': "'+raw+'" is not a path');
    if(m[1]){if(banned.has(m[1]))throw Error(where+': "'+m[1]+'" cannot be read');steps.push({key:m[1]})}
    for(const b of m[2].matchAll(/\[(\d*)(:?)(\d*)\]/g))steps.push(b[2]?{from:b[1]?+b[1]:0,to:b[3]?+b[3]:undefined}:{at:+b[1]});
  }
  return steps;
}
function walk(value,steps){
  let v=value;
  for(const s of steps){
    if(v===null||typeof v!=='object')return undefined;
    if(s.key!==undefined)v=!Array.isArray(v)&&Object.hasOwn(v,s.key)?v[s.key]:undefined;
    else if(s.at!==undefined)v=Array.isArray(v)?v[s.at]:undefined;
    else v=Array.isArray(v)?v.slice(s.from,Math.min(s.to??v.length,s.from+20)):undefined;
  }
  return v;
}
const plain=v=>typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim():typeof v==='number'||typeof v==='boolean'?v:undefined;

// A declared driver, checked: what it is for, its templates, and how its answers are read.
function declared(raw,who,taken){
  const where=who+"'s driver "+String(raw?.id).slice(0,30);
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('A driver is {"for","id","name","purpose","entry","read"}');
  if(raw.kind==='code'){if(who!=='owner')throw Error(where+': a driver of code comes only from the owner\'s configuration');
    if(!BRINGS.includes(raw.for)&&!abilities().some(e=>e.id===raw.for))throw Error(where+': "for" is one of the extensions');
    return {id:raw.id,for:raw.for,kind:'code',name:text(raw.name||raw.id,where+'.name',60),purpose:'Not loaded in this version.',by:who,off:true}}
  const wrong=Object.keys(raw).find(k=>!['for','id','name','purpose','entry','read','credit','kind'].includes(k));
  if(wrong)throw Error(where+': "'+wrong+'" is not part of a driver; it carries no key, header or cookie');
  if(raw.kind!==undefined&&raw.kind!=='declared')throw Error(where+': a brought driver is "declared"');
  if(!BRINGS.includes(raw.for))throw Error(where+': "for" is one of '+BRINGS.join(', '));
  if(typeof raw.id!=='string'||!/^[a-z][a-z0-9-]{1,30}$/.test(raw.id))throw Error(where+': an id in small letters, digits and dashes');
  if(taken(raw.id))throw Error(where+': this id is taken');
  const e=raw.entry;if(!e||typeof e!=='object'||Array.isArray(e)||!e.search||Object.keys(e).some(k=>!['search','item'].includes(k)))throw Error(where+': "entry" has "search" and maybe "item"');
  const entry={search:template(e.search,where+'.entry.search'),...(e.item?{item:template(e.item,where+'.entry.item')}:{})};
  const r=raw.read,fields=FIELDS[raw.for],fieldsOf=(m,w)=>Object.fromEntries(Object.entries(m).filter(([k])=>k!=='ids'&&k!=='items').map(([k,p])=>{if(!fields.includes(k))throw Error(w+': "'+k+'" is none of '+fields.join(', '));return [k,pathOf(p,w+'.'+k)]}));
  if(!r?.search||typeof r.search!=='object')throw Error(where+': "read.search" says where the answer has its ids or its items');
  const read={};
  if(r.search.ids){if(!entry.item||!r.item)throw Error(where+': ids need an "item" address and "read.item"');read.ids=pathOf(r.search.ids,where+'.read.search.ids');read.fields=fieldsOf(r.item,where+'.read.item')}
  else if(r.search.items){read.items=pathOf(r.search.items,where+'.read.search.items');read.fields=fieldsOf(r.search,where+'.read.search')}
  else throw Error(where+': "read.search" has "ids" or "items"');
  if(!Object.keys(read.fields).length)throw Error(where+': read at least one field');
  if(raw.for==='pictures'&&!read.fields.image)throw Error(where+': a pictures driver reads an "image"');
  let credit=null;if(raw.credit!==undefined){if(!raw.credit||typeof raw.credit!=='object')throw Error(where+'.credit: {"title","href"}');credit={title:text(raw.credit.title,where+'.credit.title',80),href:publicAddress(raw.credit.href,where+'.credit.href').href}}
  return {id:raw.id,for:raw.for,kind:'declared',name:text(raw.name,where+'.name',60),purpose:text(raw.purpose,where+'.purpose',200),entry,read,credit,by:who};
}

// Drivers of the owner's own code, from the configuration only: {"for":"pictures","kind":"code","module":"./my.js"}
// (or "library"; "module" is an absolute path, a path from the configuration file's folder, or a package found
// from there). Each module must export what every built-in driver exports: id, kind, declares (its entries for the
// table: plain https addresses) and calls (the call its ability asks: pictures.search, facts.ask, places.find).
// Anything wrong refuses that driver with one line naming the file and the fault; the others load, and the app starts.
// from: the folder of the configuration file. importer: how a module is loaded (tests give their own).
async function load(config,{from=process.cwd(),importer=spec=>import(spec)}={}){
  const out={drivers:[],declares:[],refused:[]};
  if(!config||typeof config!=='object'||Array.isArray(config))return out;
  const takenIds=new Set([...builtInTable().map(e=>e.id),...catalogue().flatMap(e=>[e.id,...e.drivers.map(d=>d.id)])]);
  for(const [k,v] of Object.entries(config)){
    if(!v||typeof v!=='object'||v.module===undefined)continue;
    let file=String(v.module);
    const fault=why=>{out.refused.push(file+': '+why)};
    try{
      if(typeof v.module!=='string'||!v.module.trim())throw Error('"module" is a path or a package name');
      if(!Object.hasOwn(CALLS,v.for))throw Error('"for" is one of '+Object.keys(CALLS).join(', ')+'; other abilities take no code drivers yet');
      if(!['code','library'].includes(v.kind))throw Error('"kind" is "code" or "library"');
      const wrong=Object.keys(v).find(x=>!['for','kind','module','id','name','purpose'].includes(x));if(wrong)throw Error('"'+wrong+'" is not part of a driver of code');
      // An absolute path, a path from the configuration's folder, or a package found from there.
      if(isAbsolute(v.module))file=v.module;
      else if(/^\.\.?\//.test(v.module))file=resolve(from,v.module);
      else try{file=createRequire(join(from,'aimmerse.config.js')).resolve(v.module)}catch{throw Error('no such package is found from '+from)}
      let m;try{m=await importer(pathToFileURL(file).href)}catch(error){throw Error('cannot be loaded: '+String(error.message).split('\n')[0].slice(0,160))}
      const id=m.id;
      if(typeof id!=='string'||!/^[a-z][a-z0-9-]{1,30}$/.test(id))throw Error('exports no "id" in small letters, digits and dashes');
      if(id!==(v.id??k))throw Error('exports the id "'+id+'", but the configuration names it "'+(v.id??k)+'"');
      if(takenIds.has(id))throw Error('the id "'+id+'" is taken');
      if(m.kind!==v.kind)throw Error('exports the kind '+JSON.stringify(m.kind)+', but the configuration says "'+v.kind+'"');
      if(!Array.isArray(m.declares))throw Error('exports no "declares" list (an empty one if it reaches nothing outside)');
      if(!m.calls||typeof m.calls!=='object')throw Error('exports no "calls"');
      const unknown=Object.keys(m.calls).find(c=>c!==CALLS[v.for]);if(unknown)throw Error('calls "'+unknown+'", which '+v.for+' does not know (it asks "'+CALLS[v.for]+'")');
      if(typeof m.calls[CALLS[v.for]]!=='function')throw Error('has no "'+CALLS[v.for]+'" call, which '+v.for+' asks');
      const entries=m.declares.map(e=>({...e}));
      for(const e of entries){
        if(!e||typeof e!=='object')throw Error('declares something that is not an entry');
        if(takenIds.has(e.id)||entries.filter(x=>x.id===e.id).length>1)throw Error('declares the entry "'+String(e.id).slice(0,30)+'", whose id is taken');
        for(const a of Object.values(e.entry||{}).flat())try{publicAddress(a,'its entry')}catch(error){throw Error('declares '+String(a).slice(0,80)+', which is not a plain https address of a public host')}
        if(e.settled)throw Error('cannot declare a settled entry');
      }
      // The table's own checks, with the file named; an entry is marked with where it came from.
      try{tableOf(entries.map(e=>({...e,from:file})))}catch(error){throw Error(error.message)}
      for(const e of entries)takenIds.add(e.id);takenIds.add(id);
      out.declares.push(...entries.map(e=>({...e,from:file})));
      out.drivers.push(Object.freeze({id,for:v.for,kind:v.kind,from:file,name:typeof v.name==='string'?text(v.name,'name',60):id,purpose:typeof v.purpose==='string'?text(v.purpose,'purpose',200):'A driver of the owner\'s own code.',
        call:m.calls[CALLS[v.for]],ids:entries.map(e=>e.id),by:'owner'}));
    }catch(error){fault(error.message)}
  }
  return out;
}

// The applied registry for one run. reach: the table of entry points (entrypoints.js configure). config: the
// owner's "extensions". get: how a declared driver's address is read (the open web's own reader; tests give theirs).
// loaded: the drivers of code that load() brought in for this run.
function extensionsOf(reach,config={},{get=webGet,loaded={drivers:[]}}={}){
  if(config!==undefined&&config!==null&&(typeof config!=='object'||Array.isArray(config)))throw Error('"extensions" must be an object');
  config??={};
  const built=abilities(),byId=new Map(built.map(e=>[e.id,e])),brought=new Map(),asked=new Map();
  const blank=()=>({prefer:{},avoid:{},set:{}});
  let owner=blank(),writer=blank(),locked=new Set(),bring='session',writerBrought=new Set();
  const builtIns=id=>{const d=byId.get(id).drivers;return [...(d.api||[]),...(d.model||[]),...(d.library||[])].map(x=>({id:x,kind:(d.api||[]).includes(x)?'api':(d.model||[]).includes(x)?'model':'library'}))};
  const isDriver=(ext,id)=>builtIns(ext).some(d=>d.id===id)||brought.get(id)?.for===ext;
  const taken=id=>byId.has(id)||brought.has(id)||!!reach.get(id);
  const on=id=>brought.has(id)?!brought.get(id).off:reach.on(id);
  function value(id,name){const s=byId.get(id)?.settings[name];if(!s)throw Error('No setting '+id+'.'+name);return writer.set[id]?.[name]??owner.set[id]?.[name]??s.default}
  function checkSetting(id,name,v){
    const s=byId.get(id)?.settings[name];if(!s)throw Error(id+' has no setting "'+name+'"'+(byId.get(id)?' (it has '+(Object.keys(byId.get(id).settings).join(', ')||'none')+')':''));
    if(s.type==='enum'){if(!s.of.includes(v))throw Error(id+'.'+name+' is one of '+s.of.join(', '));return v}
    if(typeof v!=='number'||!Number.isFinite(v)||v<s.min||v>s.max||s.type==='int'&&!Number.isInteger(v))throw Error(id+'.'+name+' is a'+(s.type==='int'?'n integer':' number')+' from '+s.min+' to '+s.max);
    return v;
  }
  // The drivers of an extension in the order they are asked; those that are off or avoided are left out.
  function order(id){
    const all=[...builtIns(id).map(d=>d.id),...[...brought.values()].filter(d=>d.for===id).map(d=>d.id)].filter(on);
    const prefer=[...(writer.prefer[id]||[]),...(owner.prefer[id]||[])],avoid=new Set([...(owner.avoid[id]||[]),...(writer.avoid[id]||[]).filter(x=>!(owner.prefer[id]||[]).includes(x))]);
    const first=[...new Set(prefer)].filter(x=>all.includes(x)&&!avoid.has(x));
    return [...first,...all.filter(x=>!first.includes(x)&&!avoid.has(x))];
  }
  const layerOf=who=>who==='owner'?owner:writer;
  function steer(id,{prefer,avoid},who){
    const ext=byId.get(id);if(!ext)throw Error('No extension '+String(id).slice(0,30));
    if(who!=='owner'&&locked.has(id))throw Error(id+' is locked by the owner');
    if(!ext.drivers.order)throw Error(id+' has one way of working; nothing to reorder');
    const ids=(v,what)=>{if(v===undefined)return undefined;if(!Array.isArray(v)||v.length>16)throw Error(what+' is a list of driver ids');
      for(const x of v)if(typeof x!=='string'||!isDriver(id,x)||!on(x))throw Error(String(x).slice(0,30)+' is no driver of '+id+' that is on');return [...new Set(v)]};
    const p=ids(prefer,'prefer'),a=ids(avoid,'avoid');if(p&&a&&p.some(x=>a.includes(x)))throw Error('A driver cannot be preferred and avoided at once');
    const layer=layerOf(who);if(p)layer.prefer[id]=p;if(a)layer.avoid[id]=a;
  }
  function set(id,name,v,who){
    if(!byId.has(id))throw Error('No extension '+String(id).slice(0,30));
    if(who!=='owner'&&locked.has(id))throw Error(id+' is locked by the owner');
    const layer=layerOf(who);(layer.set[id]??={})[name]=checkSetting(id,name,v);
  }
  function add(raw,who){
    if(who!=='owner'){if(bring==='off')throw Error('The owner does not let drivers be brought');if(writerBrought.size>=MOST_BROUGHT)throw Error('At most '+MOST_BROUGHT+' drivers can be brought in one session')}
    const d=declared(raw,who,taken);
    if(who!=='owner'&&locked.has(d.for))throw Error(d.for+' is locked by the owner');
    brought.set(d.id,Object.freeze(d));if(who!=='owner')writerBrought.add(d.id);return d;
  }
  function drop(id,who){
    const d=brought.get(id);if(!d)throw Error(String(id).slice(0,30)+' was not brought; built-in drivers are switched off by the owner only');
    if(who!=='owner'&&d.by==='owner')throw Error(id+' is the owner\'s');
    brought.delete(id);writerBrought.delete(id);for(const l of [owner,writer])for(const k of ['prefer','avoid'])l[k][d.for]=(l[k][d.for]||[]).filter(x=>x!==id);
  }
  // Everything the writer changed goes; what the owner set stays.
  function reset(){writer=blank();for(const id of writerBrought)brought.delete(id);writerBrought.clear()}

  // A declared driver at work: only its own hosts, GET, JSON, no key, header or cookie, at most 30 questions.
  async function run(id,vars,{signal}={}){
    const d=brought.get(id);if(!d||d.kind!=='declared'||!on(id))throw Error(String(id).slice(0,30)+' is no declared driver that is on');
    const ask=async(role,v)=>{
      const n=asked.get(id)||0;if(n>=MOST_ASKED)throw Error(id+' has been asked '+MOST_ASKED+' times in this session');asked.set(id,n+1);
      const t=d.entry[role],url=t.raw.replace(/\{(\w+)\}/g,(m,k)=>{const x=v[k];if(x===undefined||x===null||String(x).length>120)throw Error('Nothing to fill {'+k+'} with');return encodeURIComponent(String(x))});
      if(new URL(url).hostname!==t.host)throw Error('Not the declared host');
      const r=await get(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean)),accept:'application/json',max:value('pages','most')*1e6});
      if(r.status>=400)throw Error(t.host+' answered '+r.status);
      try{return JSON.parse(r.text)}catch{throw Error(t.host+' did not answer in JSON')}
    };
    const read=(body,fields)=>Object.fromEntries(Object.entries(fields).map(([k,p])=>[k,plain(walk(body,p))]).filter(([,x])=>x!==undefined&&x!==''));
    const first=await ask('search',vars);
    if(d.read.items){const list=walk(first,d.read.items);return (Array.isArray(list)?list:[]).slice(0,MOST_ITEMS).map(x=>read(x,d.read.fields))}
    const ids=walk(first,d.read.ids),some=(Array.isArray(ids)?ids:[ids]).filter(x=>(typeof x==='string'||typeof x==='number')&&String(x).length<=80).slice(0,MOST_ITEMS);
    return (await Promise.all(some.map(x=>ask('item',{...vars,id:x}).then(b=>read(b,d.read.fields),()=>null)))).filter(Boolean);
  }
  // A driver of code at work: its one call, with a fetch that asks only the hosts of its own entries (none if it
  // declared none), at most 30 times a session, and what it answers read into the ability's fields like any other.
  async function runCode(id,vars,{signal}={}){
    const d=brought.get(id),n=asked.get(id)||0;if(n>=MOST_ASKED)throw Error(id+' has been asked '+MOST_ASKED+' times in this session');asked.set(id,n+1);
    const limit=AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean)),fetcher=guard(reach,d.ids,(...a)=>fetch(...a));
    const said=await Promise.race([d.call(d.for==='places'?vars.name:vars.words,{fetch:fetcher,signal:limit}),new Promise((r,no)=>limit.addEventListener('abort',()=>no(Error(id+' did not answer in time')),{once:true}))]);
    const list=Array.isArray(said)?said:said&&typeof said==='object'?[said]:[];
    return list.slice(0,MOST_ITEMS).filter(x=>x&&typeof x==='object').map(x=>Object.fromEntries(FIELDS[d.for].map(k=>[k,plain(x[k])]).filter(([,v])=>v!==undefined&&v!=='')));
  }
  // What a brought driver answers: a declared one through its templates, a driver of code through its call.
  const items=(id,vars,ctx)=>brought.get(id)?.call&&!brought.get(id).off?runCode(id,vars,ctx):run(id,vars,ctx);
  const https=v=>{try{const u=new URL(String(v));return u.protocol==='https:'?u.href:undefined}catch{return undefined}};
  // Pictures from a declared driver, as candidates like any other: fetched by the rules of the open web, credited to it.
  async function pictures(id,words,signal){
    const d=brought.get(id),found=await items(id,{words},{signal});
    return found.map(x=>{const url=https(x.image);if(!url||x.licence===false)return null;
      return {id:createHash('sha1').update(url).digest('hex').slice(0,24),url,guest:true,from:id,title:String(x.title||words).slice(0,90),author:String(x.by||d.credit?.title||d.name).slice(0,70),
        license:typeof x.licence==='string'?x.licence.slice(0,30):x.licence===true?'public domain':'',href:https(x.page)||d.credit?.href,
        ...(x.width>0&&x.height>0?{ratio:x.width/x.height}:{})}}).filter(Boolean);
  }
  // For the picture search: the order of its sources, the brought ones among them, and how to ask those.
  function plan(id){const ids=order(id),mine=ids.filter(x=>brought.has(x));return {key:ids.join('.'),order:list=>{const at=new Map(ids.map((x,i)=>[x,i]));return list.filter(x=>at.has(x)).sort((a,b)=>at.get(a)-at.get(b))},brought:mine,run:(x,words,signal)=>pictures(x,words,signal)}}

  // The writer's need: what is there, or facts and places from the drivers in order.
  async function need(n,{article,locate,signal}={}){
    if(n.extensions!==undefined)return answer(typeof n.extensions==='string'?n.extensions:undefined);
    const kind=typeof n.facts==='string'?'facts':'places',words=String(n[kind]).replace(/\s+/g,' ').trim().slice(0,80);if(!words)throw Error('Nothing to look for');
    const only=typeof n.from==='string'?n.from:undefined,tried=[];
    for(const id of order(kind).filter(x=>!only||x===only)){
      try{
        if(brought.has(id)){const found=await items(id,kind==='facts'?{words}:{name:words,words},{signal});if(found.length){const d=brought.get(id),out={[kind==='facts'?'factsFor':'placesFor']:words,from:d.name,found,note:'From '+d.name+', a source brought for this session: say what it says, credit it, never more.'};if(d.credit)Object.defineProperty(out,'ground',{value:{...d.credit,live:true},enumerable:false});return out}}
        else if(kind==='facts'&&id==='wikipedia'&&article){const a=await article(words,signal);if(a)return {factsFor:words,from:'Wikipedia',found:[{title:a.title,text:String(a.text).slice(0,1400),page:a.href}]}}
        else if(kind==='places'&&id==='open-meteo'&&locate){const s=await locate(words,{signal});if(s)return {placesFor:words,from:'Open-Meteo',found:[{name:s.name,lat:s.latitude,lon:s.longitude,region:s.admin1,country:s.country}]}}
      }catch(error){signal?.throwIfAborted?.();tried.push(id+': '+String(error.message).slice(0,80))}
    }
    return {[kind==='facts'?'factsFor':'placesFor']:words,found:[],note:'No driver of '+kind+' knew it'+(tried.length?' ('+tried.join('; ')+')':'')+'. Bring one with a public JSON API, or say plainly what is not known.'};
  }
  // What the writer is told: each extension, its drivers in order, its knobs, what it may change, and the lines.
  function answer(id){
    const of=id?[byId.get(id)||(()=>{throw Error('No extension '+String(id).slice(0,30))})()]:built;
    const out={extensions:of.map(e=>({id:e.id,purpose:e.purpose,...(locked.has(e.id)?{locked:true}:{}),
      drivers:[...order(e.id),...[...builtIns(e.id).map(d=>d.id),...[...brought.values()].filter(d=>d.for===e.id).map(d=>d.id)].filter(x=>!order(e.id).includes(x))].map(x=>{const b=brought.get(x),k=b?b.kind:builtIns(e.id).find(d=>d.id===x).kind;
        return x+' '+k+(b?' by '+b.by:'')+(on(x)?order(e.id).includes(x)?'':' avoided':' off')}),
      ...(Object.keys(e.settings).length?{settings:Object.fromEntries(Object.entries(e.settings).map(([k,s])=>[k,value(e.id,k)+(s.type==='enum'?' of '+s.of.join('|'):' ('+s.min+'-'+s.max+')')+(id?': '+s.does:'')]))}:{})})),
      bring:bring==='off'?'refused by the owner':'pictures, facts or places; at most '+MOST_BROUGHT+' per session, '+MOST_ASKED+' questions each; public https only, no key',
      lines:['{"extension":{"id":"pictures","prefer":["<driver>"],"avoid":["<driver>"]}}','{"extension":{"id":"pictures","set":{"minLong":1400}}}',
        '{"extension":{"for":"pictures|facts|places","id":"<new>","name":"...","purpose":"...","entry":{"search":"https://...{words}","item":"https://.../{id}"},"read":{"search":{"ids":"path"},"item":{"title":"path","image":"path","by":"path","page":"path"}},"credit":{"title":"...","href":"https://..."}}}',
        '{"extension":{"id":"<brought>","drop":true}}','{"extension":"default"}','{"need":{"facts":"words","from":"<driver>"}}','{"need":{"places":"name"}}'],
      paths:'dotted keys, [n], [a:b]; for ids or items[0:6]'};
    return id?{extensions:out.extensions,lines:out.lines}:out;
  }
  // One line of the writer's (or an entry of the owner's configuration), carried out or refused with the reason.
  function line(raw,who='writer'){
    if(raw==='default'){if(who!=='writer')throw Error('Only the writer has a default to go back to');reset();return 'back to the owner\'s state'}
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('"extension" is an object or "default"');
    // Code is loaded from the owner's configuration only; what a model brings is data.
    if(who!=='owner'&&(['module','path','code','package','file','script','require','import','url'].some(k=>raw[k]!==undefined)||['code','library'].includes(raw.kind)))
      throw Error('A line never brings code: a module, a path or code comes only from the owner\'s configuration. Bring the source as data, with "entry" and "read".');
    if(raw.for!==undefined||raw.kind!==undefined){const d=add(raw,who);return 'brought '+d.id+' for '+d.for}
    if(raw.drop===true){drop(raw.id,who);return 'dropped '+raw.id}
    const wrong=Object.keys(raw).find(k=>!['id','prefer','avoid','set'].includes(k));if(wrong)throw Error('"'+wrong+'" cannot be changed here');
    if(raw.prefer!==undefined||raw.avoid!==undefined)steer(raw.id,raw,who);
    if(raw.set!==undefined){if(!raw.set||typeof raw.set!=='object'||Array.isArray(raw.set))throw Error('"set" is {"<setting>":value}');
      const layer=layerOf(who),was=structuredClone(layer.set);try{for(const [k,v] of Object.entries(raw.set))set(raw.id,k,v,who)}catch(error){if(who==='owner')owner.set=was;else writer.set=was;throw error}}
    return 'changed '+raw.id;
  }
  // The owner's configuration, applied once: anything malformed stops the start with the reason.
  // Drivers first, so that the owner's order of an extension may name them.
  const drivers1st=Object.entries(config).sort(([a,x],[b,y])=>(byId.has(a)||a==='bring')-(byId.has(b)||b==='bring'));
  for(const [k,v] of drivers1st){
    const where='extensions.'+k;
    try{
      if(k==='bring'){if(!['off','session'].includes(v))throw Error('is "off" or "session"');bring=v;continue}
      if(byId.has(k)){
        if(!v||typeof v!=='object'||Array.isArray(v))throw Error('is {"prefer","avoid","set","lock"}');
        const {lock,...rest}=v;if(lock!==undefined&&typeof lock!=='boolean')throw Error('"lock" is true or false');
        if(Object.keys(rest).length)line({id:k,...rest},'owner');if(lock)locked.add(k);continue;
      }
      if(!v||typeof v!=='object'||(v.for===undefined&&v.kind===undefined))throw Error('is neither an extension ('+built.map(e=>e.id).join(', ')+') nor a driver with "for"');
      // A driver of code is the one load() checked and brought in; one it refused, or that was never loaded, stays off.
      if(v.module!==undefined){const d=loaded.drivers.find(x=>x.id===(v.id??k));if(!d&&taken(v.id??k))continue;
        brought.set(v.id??k,d?Object.freeze({...d}):Object.freeze({id:v.id??k,for:v.for,kind:v.kind,name:String(v.id??k),purpose:'Not loaded: see the start.',by:'owner',off:true}));continue}
      add({...v,id:v.id??k},'owner');
    }catch(error){throw Error(where+': '+error.message)}
  }
  function describe(){
    return 'EXTENSIONS\n'+built.map(e=>'  '+e.id+(locked.has(e.id)?' [locked by the owner]':'')+': '+e.purpose+'\n    drivers in order: '+(order(e.id).map(x=>x+(brought.has(x)?' ('+brought.get(x).kind+', by '+brought.get(x).by+(brought.get(x).from?', from '+brought.get(x).from:'')+')':'')).join(', ')||'none')+
      (Object.keys(e.settings).length?'\n    settings: '+Object.entries(e.settings).map(([k,s])=>k+'='+value(e.id,k)+(s.type==='enum'?' ('+s.of.join('|')+')':' ('+s.min+'-'+s.max+')')).join(', '):'')).join('\n')+
      '\n  bringing drivers: '+(bring==='off'?'off':'for a session, at most '+MOST_BROUGHT);
  }
  return {list:()=>built.map(e=>e.id),describe,answer,settings:id=>Object.fromEntries(Object.keys(byId.get(id)?.settings||{}).map(k=>[k,value(id,k)])),value,set:(id,name,v,who='writer')=>set(id,name,v,who),
    order,prefer:(id,drivers,who='writer')=>steer(id,{prefer:drivers},who),avoid:(id,drivers,who='writer')=>steer(id,{avoid:drivers},who),
    bring:(raw,who='writer')=>add(raw,who),drop:(id,who='writer')=>drop(id,who),reset,line,need,plan,call:(id,name,args,ctx)=>run(id,args,ctx),pictures,
    // The usage interface between extensions: one extension reaches another's call only here, from a driver that is on.
    use:(ext,call)=>{for(const d of catalogue().find(e=>e.id===ext)?.drivers||[])if(typeof d.calls?.[call]==='function'&&(!reach.get(d.id)||reach.on(d.id)))return d.calls[call]},
    // The drivers put first, the writer's before the owner's, of those that are on and not avoided.
    preferred:id=>[...new Set([...(writer.prefer[id]||[]),...(owner.prefer[id]||[])])].filter(x=>order(id).includes(x)),
    // Whether anyone changed the order of an extension's drivers or brought one for it.
    changed:id=>[owner,writer].some(l=>l.prefer[id]?.length||l.avoid[id]?.length)||[...brought.values()].some(d=>d.for===id),
    get brought(){return [...brought.values()]},locked:id=>locked.has(id)};
}
export {extensionsOf,load,pathOf,walk,publicAddress,FIELDS};
