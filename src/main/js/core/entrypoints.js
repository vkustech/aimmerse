// Every way the engine reaches outside this computer, declared in one place,
// with what it is for and what is sent. No other file holds an address of an
// outside service: they all take it from here (src/test/js/entrypoints.test.js
// keeps it so). `aimmerse --sources` prints this table.
//
// An entry: `id`; `name` as a person would say it; `kind`; `purpose`, one plain
// sentence; `entry`, its entry points by role, each a full address or a
// template with {placeholders} (a list where several servers do the same job,
// asked in turn), or null where no address is fixed, and then `rule` says where
// a request may go; `links`, addresses the screen shows but the engine never
// asks; `hosts`, every host a request may go to ("*.x.org" for any name under
// x.org, "*" for any public host); `sends`, what goes out, in plain words;
// `key`, where its key comes from, if it has one (the name of an environment
// variable or of a configuration field, never a key); `credit` and `terms`, the
// credit line and the documentation the code shows or follows, if any.
// `provider` groups the services of one provider (Wikimedia: Wikipedia and
// Commons), so that a module of its own can later bring exactly its group;
// `also`, hosts besides those of its addresses; `env`, the environment
// variables its key is read from; `contact`, that the service takes the owner's contact, because its own terms ask its
// clients to name one: true, in the User-Agent, or {query:'<name>'}, as that parameter (contact.js; an entry that does
// not say so never gets it); `settled`, chosen with --llm, --api, the
// environment or "sources", never here; `searched`, its place when a picture
// is searched for; `collection`, a collection a step may name. Every entry is a
// plain object of its own: none refers to another.
//
// The owner may switch a source off, point it at other addresses, or add
// sources of the open web of their own, with "entrypoints" in the configuration
// (configure below). The writer may only change the order in which picture
// sources are asked and add pages of the open web for one session (steering).
import {catalogue} from '../extensions/index.js';
import {takes,clientName,addressed} from './contact.js';
const KINDS=['pictures','knowledge','maps','weather','transit','code','models','registry','open web',"owner's sources"];
// The declarations come from the drivers themselves (src/main/js/extensions/*/drivers): each says what it asks,
// what for and what is sent. The one place the owner sees them all is this assembled table: `aimmerse --sources`.
const declared=()=>{const seen=new Set();return catalogue().flatMap(e=>e.drivers.flatMap(d=>d.declares||[])).filter(e=>!seen.has(e.id)&&seen.add(e.id))};
const list=v=>v===undefined||v===null?[]:Array.isArray(v)?v:[v];
const hostOf=address=>{const h=/^[a-z]+:\/\/([^/?#]*)/i.exec(address)?.[1]||'';return h.replace(/^[^@]*@/,'').replace(/:\d+$/,'').toLowerCase()};
// A host written with a placeholder stands for every host in its place.
const patternOf=address=>{const h=hostOf(address);return h==='{domain}'?'*':h.replace(/^\{\w+\}\./,'*.')};
const matches=(pattern,host)=>pattern==='*'||pattern===host||pattern.startsWith('*.')&&host.endsWith(pattern.slice(1));
const addressesOf=e=>Object.values(e.entry||{}).flatMap(list);
const fill=(template,vars={})=>template.replace(/\{(\w+)\}/g,(m,k)=>{if(vars[k]===undefined||vars[k]===null)throw Error('No '+k+' for '+template);return encodeURIComponent(String(vars[k]))});
// Names of query parameters that carry a key: none is ever written into an address here.
const secretly=/(^|[_-])(key|apikey|api_key|token|secret|password|passwd|auth|signature|sig|session)([_-]|$)/i;
const keyed=address=>{const q=address.split('?')[1];return !!q&&q.split('&').some(p=>{const k=p.split('=')[0]||'';try{return secretly.test(decodeURIComponent(k))}catch{return secretly.test(k)}})};
const local=host=>/^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\]|::1)$/.test(host)||/\.(local|internal|lan|home|localhost)$/.test(host);

// One address of an entry point, checked. `open` asks for what the open-web reader takes: public https only.
function checked(address,where,{open=false}={}){
  if(typeof address!=='string'||address.length>400)throw Error(where+': an address must be a string of at most 400 characters');
  let u;try{u=new URL(address.replace(/\{\w+\}/g,'x'))}catch{throw Error(where+': "'+address+'" is not an address')}
  if(u.username||u.password)throw Error(where+': an address must not carry a user name or password');
  if(keyed(address))throw Error(where+': an address must not carry a key; give it in the environment');
  const near=local(u.hostname)||local(u.hostname.replace(/^\[|\]$/g,''));
  if(open&&(u.protocol!=='https:'||near||u.port&&u.port!=='443'||!u.hostname.includes('.')))throw Error(where+': a source of the open web needs a plain public https address');
  if(u.protocol!=='https:'&&!(u.protocol==='http:'&&near))throw Error(where+': only https addresses, or http for this computer and its own network');
  return address;
}
function entryOf(raw,where,{roles,open}={}){
  if(typeof raw==='string'&&!roles)raw={page:raw};
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Object.keys(raw).length)throw Error(where+' must be an object of roles and addresses: {"search":"https://..."}');
  const out={};
  for(const [role,v] of Object.entries(raw)){
    if(roles&&!roles.includes(role))throw Error(where+'.'+role+': this source has no such entry point (it has '+roles.join(', ')+')');
    if(!/^[a-zA-Z]{2,20}$/.test(role))throw Error(where+': "'+role+'" is not a name of an entry point');
    const all=list(v);if(!all.length||all.length>8)throw Error(where+'.'+role+': give one address or a list of up to eight');
    out[role]=Array.isArray(v)?all.map(a=>checked(a,where+'.'+role,{open})):checked(v,where+'.'+role,{open});
  }
  return out;
}
const TOLD='gets your contact, if you give one';
const text=(v,where,most)=>{if(typeof v!=='string'||!v.trim()||v.length>most)throw Error(where+' must be words, at most '+most+' characters');return v.replace(/\s+/g,' ').trim()};
// The hosts of an entry: those of its addresses, and those it names besides (`also`: where downloads are handed on, or
// any public host, "*", for an address made of a domain).
const hostsFor=(entry,also=[])=>[...new Set([...Object.values(entry||{}).flatMap(list).map(patternOf),...also])];
const sealed=e=>Object.freeze({...e,entry:e.entry&&Object.freeze(Object.fromEntries(Object.entries(e.entry).map(([k,v])=>[k,Array.isArray(v)?Object.freeze([...v]):v]))),
  hosts:Object.freeze([...e.hosts]),also:Object.freeze([...(e.also||[])]),...(e.env?{env:Object.freeze([...e.env])}:{}),links:e.links&&Object.freeze({...e.links}),credit:e.credit&&Object.freeze({...e.credit})});
// A table from a list of self-contained entries (the built-in ones below, or those an extension brings), checked and
// frozen: every entry has an id of its own, a name, a kind, a purpose, what it sends, and either addresses or a rule.
function tableOf(entries){
  const seen=new Set();
  return Object.freeze(entries.map(e=>{
    const where='entry '+String(e?.id).slice(0,40);
    if(!e||typeof e!=='object'||!/^[a-z][a-z0-9-]{1,39}$/.test(e.id||'')||seen.has(e.id))throw Error(where+': needs an id of its own, in small letters, digits and dashes');seen.add(e.id);
    if(!/^[a-z][a-z0-9-]{1,39}$/.test(e.provider||''))throw Error(where+': needs the id of its provider');
    if(!KINDS.includes(e.kind))throw Error(where+': its kind is one of '+KINDS.join(', '));
    for(const k of ['name','purpose','sends'])text(e[k],where+'.'+k,400);
    if(!e.entry&&!e.rule)throw Error(where+': without addresses it needs the rule that says where a request may go');
    const entry=e.entry?entryOf(e.entry,where+'.entry'):null,also=list(e.also);
    for(const l of Object.values(e.links||{}))checked(l,where+'.links');
    const hosts=hostsFor(entry,also),contact=takes(e.contact,where+'.contact');
    if(contact&&(e.kind==='open web'||!entry||hosts.includes('*')))throw Error(where+'.contact: the owner\'s contact goes to a service with hosts of its own, never to the open web');
    return sealed({...e,entry,also,hosts,contact,links:e.links||null,key:e.key||null,credit:e.credit||null,terms:e.terms||null,rule:e.rule||null});
  }));
}
// The built-in table, made on first use: the declarations come from the drivers, which may still be loading now.
let builtTable=null;
const table=()=>builtTable??=tableOf(declared());
// The built-in table with the entries of drivers the owner's configuration loaded (extensions.js load).
const tableWith=extra=>extra?.length?tableOf([...declared(),...extra]):table();

// The table with the owner's "entrypoints" applied, made once at start. Throws with the reason for anything malformed.
// "<id>": false switches a declared source off; {"entry","purpose","key"} changes one; an unknown id with
// {"name","purpose","entry"} adds a source of the open web of the owner's own.
// base: any table made by tableOf, the built-in one by default. contact: where the owner can be reached (contact.js
// contactOf), or none. It is held here and handed to nobody but the services that take it.
function configure(given,base=table(),{contact=null}={}){
  if(given!==undefined&&given!==null&&(typeof given!=='object'||Array.isArray(given)))throw Error('"entrypoints" must be an object: {"<id>": false or {...}}');
  const rows=base.map(e=>({...e}));
  for(const [id,v] of Object.entries(given||{})){
    const where='entrypoints.'+id,at=rows.find(e=>e.id===id);
    if(!/^[a-z][a-z0-9-]{1,39}$/.test(id))throw Error(where+': an id is a short name in small letters, digits and dashes');
    if(at?.settled)throw Error(where+': this is chosen with --llm, --api, the environment or "sources", not here');
    if(v===false){if(!at)throw Error(where+': there is no such source to switch off');at.off=true;at.owner='off';continue}
    if(!v||typeof v!=='object'||Array.isArray(v))throw Error(where+' must be false or an object');
    if(at){
      const wrong=Object.keys(v).find(k=>!['entry','purpose','key'].includes(k));if(wrong)throw Error(where+'.'+wrong+': only "entry", "purpose" and "key" of a declared source can be changed');
      if(v.purpose!==undefined)at.purpose=text(v.purpose,where+'.purpose',300);
      if(v.key!==undefined){if(!/environment/.test(at.key||''))throw Error(where+'.key: this source takes no key from the environment');
        if(typeof v.key!=='string'||!/^[A-Z][A-Z0-9_]{1,63}$/.test(v.key))throw Error(where+'.key: the name of an environment variable, such as MY_TOKEN');at.key=v.key+' in the environment';at.env=[v.key]}
      if(v.entry!==undefined){if(!at.entry)throw Error(where+'.entry: this source has no fixed address to change');
        at.entry={...at.entry,...entryOf(v.entry,where+'.entry',{roles:Object.keys(at.entry)})};at.hosts=hostsFor(at.entry,at.also)}
      at.owner='changed';
    }else{
      const wrong=Object.keys(v).find(k=>!['name','kind','purpose','entry'].includes(k));if(wrong)throw Error(where+'.'+wrong+': a source of the owner\'s own has "name", "purpose" and "entry", and no key or headers');
      if(v.kind!==undefined&&v.kind!=='open web')throw Error(where+'.kind: a source of the owner\'s own is read as the open web: "open web"');
      const entry=entryOf(v.entry,where+'.entry',{open:true});
      rows.push({id,provider:'owner',name:text(v.name,where+'.name',60),kind:'open web',purpose:text(v.purpose,where+'.purpose',300),entry,links:null,also:[],hosts:hostsFor(entry),
        rule:'Read as the open web, by its own address only.',sends:'what fills its address: words, a name',key:null,credit:null,terms:null,owner:'added'});
    }
  }
  return reachOf(Object.freeze(rows.map(e=>sealed({...e,hosts:e.hosts}))),contact);
}
// The helpers every caller uses, bound to one applied table.
function reachOf(rows,contact){
  const byId=new Map(rows.map(e=>[e.id,e])),memo=new Map();
  const get=id=>byId.get(id);
  const on=id=>{const e=byId.get(id);return !!e&&!e.off};
  const entries=(id,role,vars)=>{const e=byId.get(id);if(!e?.entry?.[role])throw Error('No entry point '+id+'.'+role);return list(e.entry[role]).map(t=>fill(t,vars))};
  const entry=(id,role,vars)=>entries(id,role,vars)[0];
  const link=(id,role,vars)=>{const t=byId.get(id)?.links?.[role];if(!t)throw Error('No link '+id+'.'+role);return fill(t,vars)};
  // Hosts of one source, of one role of it (as the table writes them, wildcards too); none for a source that is off.
  const hosts=(id,role)=>{const e=byId.get(id);if(!e||e.off)return [];return role?[...new Set(list(e.entry?.[role]).map(patternOf))]:[...e.hosts]};
  const hostsOf=(kind,role)=>{const k=kind+'|'+(role||'');if(!memo.has(k))memo.set(k,[...new Set(rows.filter(e=>e.kind===kind).flatMap(e=>hosts(e.id,role)))]);return memo.get(k)};
  // Whether a request to this host would go to that source (and that role of it).
  const owns=(id,host,role)=>hosts(id,role).some(p=>matches(p,String(host).toLowerCase()));
  // How a request goes out: {url,agent}. who: the entries it is asked for, or one declared driver with its `contact`.
  // The contact is in it only if the entry this very host belongs to takes it.
  function dress(who,url){
    const host=new URL(url).hostname,to=typeof who==='object'&&!Array.isArray(who)?who:list(who).map(get).find(e=>e?.contact&&!e.hosts.includes('*')&&owns(e.id,host));
    return {url:addressed(url,to,contact),agent:clientName(to,contact)};
  }
  // Whether this service is told the owner's contact: it takes one, and there is one.
  const named=id=>!!contact&&!!byId.get(id)?.contact;
  // For --sources: whether a contact is set, never which.
  const contacting=()=>'YOUR CONTACT\n  '+(contact?'set in the configuration':'not set ("contact" in the configuration)')+'; only the services marked "gets your contact" ever receive it';
  const creditOf=id=>{const c=byId.get(id)?.credit;return c?{title:c.title,href:c.href}:null};
  const envOf=id=>[...(byId.get(id)?.env||[])];
  // An address the owner's own source makes: its template with anything in the places of the placeholders.
  const shapes=rows.filter(e=>e.owner==='added').flatMap(e=>addressesOf(e)).map(t=>new RegExp('^'+t.split(/\{\w+\}/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[^#&/?]*')+'$'));
  const fits=url=>shapes.some(r=>r.test(url));
  function describe(){
    const mark={off:' [switched off by the owner]',changed:' [changed by the owner]',added:' [added by the owner]'};
    return KINDS.map(kind=>{const of=rows.filter(e=>e.kind===kind);if(!of.length)return '';
      return kind.toUpperCase()+'\n'+of.map(e=>['  '+e.name+' ('+e.id+')'+(e.from?' [loaded by the owner from '+e.from+']':'')+(mark[e.owner]||''),'    '+e.purpose,
        ...(e.entry?Object.entries(e.entry).map(([r,v])=>'    '+r+': '+list(v).join('  ')):['    no fixed address: '+e.rule]),
        ...(e.entry&&e.rule?['    '+e.rule]:[]),'    hosts: '+(e.hosts.join(', ')||'none of its own'),'    sends: '+e.sends,
        ...(e.contact?['    '+TOLD]:[]),        ...(e.key?['    key: '+e.key]:[]),...(e.credit?['    credit: '+e.credit.title+' '+e.credit.href]:[]),...(e.terms?['    terms: '+e.terms]:[])].join('\n')).join('\n\n');
    }).filter(Boolean).join('\n\n');
  }
    // Picture sources in the order a search asks them, and the collections a step may name.
  const order=Object.freeze(rows.filter(e=>e.searched).sort((a,b)=>a.searched-b.searched).map(e=>e.id)),collections=Object.freeze(rows.filter(e=>e.collection).map(e=>e.id));
  return Object.freeze({table:rows,get,on,entry,entries,link,hosts,hostsOf,owns,dress,named,contacting,contacted:!!contact,creditOf,envOf,fits,describe,order,collections});
}
let builtReach=null;
const defaults=()=>builtReach??=configure();
const entry=(...a)=>defaults().entry(...a),entries=(...a)=>defaults().entries(...a),link=(...a)=>defaults().link(...a),hostsOf=(...a)=>defaults().hostsOf(...a),creditOf=id=>defaults().creditOf(id),describe=()=>defaults().describe();

// What the writer may do with the sources, for one session: ask the picture sources in another order, leave some
// out, and add up to eight pages of the open web. The owner's table always wins: a declared source is never
// changed, one that is off never comes back on, and nothing the writer adds carries a key or a private address.
function steering(reach,{most=8}={}){
  let prefer=[],avoid=[];const own=[];
  const steerable=id=>[...reach.order,...reach.collections].includes(id)&&reach.on(id);
  const ids=(v,what)=>{if(v===undefined)return [];if(!Array.isArray(v)||v.length>12)throw Error(what+' is a list of ids');
    for(const id of v)if(typeof id!=='string'||!steerable(id))throw Error(String(id).slice(0,40)+' is no picture source that is on');return [...new Set(v)]};
  function steer(raw){
    if(raw.sources!==undefined){
      if(raw.sources==='default'){prefer=[];avoid=[];return 'the usual order'}
      const s=raw.sources;if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!['prefer','avoid'].includes(k)))throw Error('"sources" is {"prefer":[...],"avoid":[...]} or "default"');
      const p=ids(s.prefer,'prefer'),a=ids(s.avoid,'avoid');if(p.some(id=>a.includes(id)))throw Error('A source cannot be preferred and avoided at once');
      prefer=p;avoid=a;return 'prefer '+(p.join(', ')||'none')+'; avoid '+(a.join(', ')||'none');
    }
    const s=raw.source;
    if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!['name','purpose','entry'].includes(k)))throw Error('"source" is {"name","purpose","entry"} and nothing else');
    if(own.length>=most)throw Error('At most '+most+' sources of the open web can be added in one session');
    if(typeof s.entry!=='string')throw Error('"entry" is one address');
    const name=text(s.name,'name',60),purpose=text(s.purpose,'purpose',200),address=checked(s.entry,'entry',{open:true});
    if(reach.table.some(e=>e.name.toLowerCase()===name.toLowerCase())||own.some(e=>e.name.toLowerCase()===name.toLowerCase()))throw Error('A source of this name is already declared');
    own.push(Object.freeze({name,purpose,entry:address}));return 'added '+name;
  }
  // The ids of sources in the order to ask them: the preferred first, the avoided left out.
  const order=ids=>[...prefer.filter(id=>ids.includes(id)),...ids.filter(id=>!prefer.includes(id)&&!avoid.includes(id))];
  const ranked=()=>prefer.length||avoid.length?{key:prefer.join('.')+'-'+avoid.join('.'),order}:null;
  // What the writer is told: the sources that are on, by id and name, and the pages of the open web it may read.
  function told(){
    const on=[...reach.order,...reach.collections.filter(id=>!reach.order.includes(id))].filter(id=>reach.on(id)).map(id=>id+' ('+reach.get(id).name+')');
    const pages=[...reach.table.filter(e=>e.owner==='added'&&!e.off).map(e=>({name:e.name,purpose:e.purpose,entry:addressesOf(e)[0]})),...own];
    return '\n\nSOURCES ON NOW for pictures, in the order they are asked: '+on.join(', ')+'.'+(prefer.length||avoid.length?' You asked to prefer '+(prefer.join(', ')||'none')+' and to avoid '+(avoid.join(', ')||'none')+'.':'')+
      (pages.length?' Pages of the open web to read with {"need":{"read":"<address>"}}, filling its {places}: '+pages.map(p=>p.name+': '+p.purpose+' '+p.entry).join('; ')+'.':'');
  }
  return {steer,order,ranked,told,fits:reach.fits,get own(){return [...own]}};
}
export {table,tableWith,tableOf,KINDS,TOLD,configure,defaults,steering,entry,entries,link,hostsOf,creditOf,describe};
