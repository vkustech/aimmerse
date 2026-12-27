// Real photographs from Openverse, each with its author and licence, and short
// Wikipedia texts to check sentences against. Both are asked politely: spaced
// out, remembered on disk, and left alone for as long as they ask.
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {home} from '../../core/home.js';
import {drop,openOwn,put} from '../../core/system.js';
import {cache} from '../../core/cache.js';
import {defaults} from '../../core/entrypoints.js';
import {guard} from '../../core/net.js';
import {extensionsOf} from '../../core/extensions.js';
import {creator,retag} from '../../core/plain.js';
import {closer,patient,readymade,longOf,wantedOf,LISTED} from './closer.js';
import {reel,filmOf,NoFilm} from './film.js';
// Where every question goes, from the table of entry points with the owner's changes (entrypoints.js); set by
// gallery() for the run, like the keys. A source the owner switched off answers nothing, as a 404 does.
let chosen=null;
const reachNow=()=>chosen??=defaults();
const via=(line,id,role,query,signal,order,vars)=>reachNow().on(id)?line(reachNow().entry(id,role,vars)+(query?'?'+new URLSearchParams(query):''),signal,order):Promise.resolve(null);
// Pictures come through Openverse's own delivery, not from the many hosts behind it: the hosts the collections
// deliver their files from, without Wikimedia's.
const delivered=host=>reachNow().hostsOf('pictures','file').includes(host)&&!reachNow().owns('commons',host,'file');
const commonsFile=host=>reachNow().owns('commons',host,'file');
const clean=(s,max=70)=>retag(String(s||''),'<').replace(/\s+/g,' ').trim().slice(0,max);

// One line per service. What the viewer will see sooner is asked for sooner.
// `pass` gives the owner's own key, where a service has handed one out.
// A service that counts by address shares one count with every Flow of this
// owner, kept on disk so that a restart does not forget it. It lives in the owner's
// own data folder: in a shared one another account could put a link in its place.
let ledger=null;
// Never through a link: neither read nor written (openOwn); one that stands there is replaced by a file (put).
const {O_RDONLY,O_WRONLY,O_APPEND,O_CREAT}=fs.constants;
const LONGEST=70000; // a pause up to this long is waited out; a longer one passes the question on
function counted(name){
  const file=()=>ledger&&join(ledger,name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.log');
  const opened=(f,flags,use)=>{const fd=openOwn(f,flags);try{return use(fd)}finally{fs.closeSync(fd)}};
  return {
    read(){
      const f=file(),out={times:[],until:0};if(!f)return out;
      let lines;try{lines=opened(f,O_RDONLY,fd=>fs.readFileSync(fd,'utf8')).split('\n')}catch{return out}
      const since=Date.now()-61000;
      for(const line of lines){const [k,v]=line.split(' '),t=Number(v);if(k==='t'&&t>since)out.times.push(t);else if(k==='p'&&t>out.until)out.until=t}
      if(lines.length>400)try{put(f,out.times.map(t=>'t '+t+'\n').join('')+(out.until>Date.now()?'p '+out.until+'\n':''))}catch{}
      out.times.sort((a,b)=>a-b);return out;
    },
    // A mark is added, not the file written anew: of two Flows that ask at the same moment neither loses the other's.
    note(kind,t){const f=file();if(!f)return;const line=kind+' '+t+'\n';
      try{fs.mkdirSync(ledger,{recursive:true,mode:0o700});try{opened(f,O_WRONLY|O_APPEND|O_CREAT,fd=>fs.writeSync(fd,line))}catch(error){if(!fs.lstatSync(f,{throwIfNoEntry:false})?.isSymbolicLink())throw error;put(f,line)}}catch{}}
  };
}
const wait=(ms,signal)=>new Promise(r=>{const t=setTimeout(r,Math.max(0,ms));t.unref?.();signal?.addEventListener('abort',()=>{clearTimeout(t);r()},{once:true})});
// Questions carry the number of the scene they are for. A scene that has left the screen asks behind those to come.
let passed=0,coming=[],filming=new Set(),placed=false;const rankOf=order=>order>0&&order<passed?order+1e5:order,waking=new Set();
// Where questions are counted, the last KEPT of a minute are for what the viewer sees now and in the next two scenes (and for what was
// asked on their behalf, which has no scene yet): studies and scenes further on wait for the next minute.
const KEPT=3,ONES=2,near=order=>!placed||order<=0||order===passed||coming.includes(order),
  // The one on the screen and the very next: they wait for nothing but the limit itself.
  soon=order=>!placed||order<=0||order===passed||order===coming[0];
// What such lines were told lately; a new run, or the writer's new order of sources, starts afresh.
// Questions about films (what a search or a shelf holds, which shelves there are). For a scene on or next to the screen whose
// motion is the point they go before every other question, and may use up the minute: a photograph of it would show less.
const reelOf=url=>/[?&]prop=(videoinfo|categoryinfo)\b/.test(url),ahead=j=>j.film&&filming.has(j.order);
const lately=new Set(),afresh=()=>{for(const m of lately)m.clear()};
// Whether anybody answers at all. An outage begins when a search ends with nothing, every question of it failed and
// nobody has answered since it began; it ends with the first answer of any service. Each is told once.
const health={answered:0,failed:0,out:false,tell:null};
const heard=()=>{health.answered++;if(health.out){health.out=false;health.tell?.(false)}};
const lost=()=>{if(!health.out){health.out=true;health.tell?.(true)}};
// ids: the entries of the table this line asks for; its questions go through a fetch that knows only their hosts.
function service(name,gap,pass,most=()=>Infinity,{shared=false,ids}={}){
  const net=(url,o)=>ids?guard(reachNow(),ids,(...a)=>fetch(...a))(url,o):fetch(url,o);
  const jobs=[],asked=[],resting=new Map(),book=counted(name),told=new Map();let busy=false,until=0,woken;if(shared)waking.add(()=>woken?.abort());
  const state=()=>{
    if(!shared||!ledger){while(asked.length&&asked[0]<Date.now()-60500)asked.shift();return {times:asked,until}}
    const s=book.read();return {times:s.times.filter(t=>t>Date.now()-60500),until:Math.max(until,s.until)};
  };
  const drop=()=>{for(let i=jobs.length-1;i>=0;i--)if(jobs[i].signal?.aborted)jobs.splice(i,1)[0].reject(Error('No longer needed'))};
  async function drain(){
    if(busy||!jobs.length)return;
    busy=true;
    try{
      // A pause the service asked for, or a minute that is used up, is waited
      // out by everyone who still has the time. Nobody is sent away early.
      for(;;){
        drop();if(!jobs.length)return;
        const s=state(),after=n=>s.times.length>=n?s.times[s.times.length-n]+60500:0,all=most(),full=after(all),far=shared&&all>KEPT?after(all-KEPT):full;
        // Those further on do not empty the minute at once: what is left of it is spread over its rest, and the names that
        // come meanwhile travel in the same question. Whoever is on or near the screen does not wait for that.
        const n=s.times.length,last=s.times[n-1],spread=shared&&n>=3&&n<all?last+(s.times[0]+60500-last)/(all-n+1):0;
        // A search serves one scene, a question that names titles serves all that wait: the last ONES of a minute are for those.
        const lone=shared&&all>KEPT?after(all-ONES):full;
        // The kept ones, too, are not spent within a second: in eight, two or three scenes more have come to share one.
        const pause=shared&&all>KEPT&&n>=all-KEPT&&n<all?last+8000:0;
        // While a film's question stands here (the search rests), the last of the minute is left for it: nobody else takes it meanwhile.
        const left=shared&&all>KEPT&&jobs.some(ahead)?after(all-1):full;
        for(const j of jobs)j.at=Math.max(s.until,j.kind&&!ahead(j)?lone:0,ahead(j)?full:left,soon(j.order)||ahead(j)?0:near(j.order)?Math.max(full,pause):Math.max(far,spread),resting.get(j.host)||0,resting.get(j.host+j.kind)||0);
        const ready=Math.min(...jobs.map(j=>j.at))-Date.now();
        if(ready<=0)break;
        if(ready>LONGEST){for(const j of jobs.splice(0)){health.failed++;j.reject(Error(name+' asked for a pause'))}return}
        // A question that comes meanwhile may be for a host that is not resting: it ends the wait and is looked at.
        woken=new AbortController();await wait(Math.min(ready,5000),AbortSignal.any(jobs.map(j=>j.signal).filter(Boolean).concat(woken.signal)));woken=null;
      }
      jobs.sort((a,b)=>ahead(b)-ahead(a)||rankOf(a.order)-rankOf(b.order));
      const {url,host,kind,signal,ticket,resolve,reject}=jobs.splice(jobs.findIndex(j=>j.at<=Date.now()),1)[0];
      // A question that gathers names is written down only now: whatever was wanted while it stood in the line is in it.
      const said=typeof url==='function'?url():url;
      try{
        signal?.throwIfAborted();
        const now=Date.now();if(shared&&ledger)book.note('t',now);else asked.push(now);
        // ticket: a place in the count and nothing else. Whoever has it asks by itself, for a file and not for an answer.
        const res=ticket?new Response('null'):await net(said,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(9000)]):AbortSignal.timeout(9000),redirect:'follow',headers:{...await pass?.()}});
        if(res.status===429||res.status===503){
          const says=await res.text().catch(()=>''),pause=Number(res.headers.get('retry-after'))||Number(/available in (\d+) sec/i.exec(says)?.[1])||0;
          until=Date.now()+Math.min(86400,Math.max(45,pause))*1000;if(shared)book.note('p',until);throw Error(name+' answered '+res.status);
        }
        if(res.status===404){heard();resolve(null)}
        else if(!res.ok)throw Error(name+' answered '+res.status);
        else if(ticket)resolve(null);
        else{
          // Some say with a cheerful 200 that they are overloaded. That is not "nothing found".
          const body=await res.json(),code=body?.error?.code;
          // A search that is overloaded is asked no more for a while; what needs no search goes on.
          if(/busy|maxlag|ratelimit|readonly|timeout/i.test(code||'')){resting.set(/search/i.test(code)?host+kind:host,Date.now()+12000);throw Error(name+' is busy: '+code)}
          heard();resolve(body);
        }
      }catch(error){if(!signal?.aborted)health.failed++;reject(error)}
      await new Promise(r=>setTimeout(r,gap));
    }finally{busy=false}
    drain();
  }
  const ask=(url,signal,order,job={})=>new Promise((resolve,reject)=>{jobs.push(Object.assign(job,{url,host:job.host||new URL(url).host,kind:typeof url==='string'&&/[?&/](generator=search|list=search|search\/page)/.test(url)?' search':'',signal,order,film:typeof url==='string'&&reelOf(url),resolve,reject}));woken?.abort();drain()});
  if(!shared)return (url,signal,order=0)=>ask(url,signal,order);
  lately.add(told);
  // Where questions are counted, the same question is not asked twice in ten minutes: two steps about one subject, or a
  // second search that begins with the first one's words, share the answer. Whoever wants it sooner moves it forward.
  return Object.assign(async(url,signal,order=0)=>{
    for(let had;(had=told.get(url))&&Date.now()-had.at<600000;){
      had.job.order=Math.min(had.job.order,order);
      // The first asker may have left, or the service failed: then the next one asks for itself.
      const body=await had.answer.catch(()=>undefined);signal?.throwIfAborted();if(body!==undefined)return structuredClone(body);
      if(told.get(url)===had)told.delete(url);
    }
    const job={},one={at:Date.now(),job,answer:ask(url,signal,order,job)};
    told.delete(url);told.set(url,one);if(told.size>60)told.delete(told.keys().next().value);
    try{return structuredClone(await one.answer)}catch(error){if(told.get(url)===one)told.delete(url);throw error}
  },{left:()=>{const s=state();return s.until>Date.now()?0:most()-s.times.length},late:(host,url,signal,order,job={})=>ask(url,signal,order,Object.assign(job,{host}))});
}
// The sites Wikimedia counts together.
const wiki=host=>/(^|\.)(wikimedia|wikipedia|wikidata)\.org$/.test(host);
// Free keys of the owner's, from the "keys" of the configuration. Without them
// everything works on what the services give to anyone.
let keys={},ticket;
async function bearer(){
  const k=keys.openverse;if(!k?.id||!k?.secret)return;
  if(!ticket||ticket.until<Date.now())ticket={until:Date.now()+60000,token:(async()=>{
    const r=await guard(reachNow(),['openverse'],(...a)=>fetch(...a))(reachNow().entry('openverse','token'),{method:'POST',body:new URLSearchParams({grant_type:'client_credentials',client_id:k.id,client_secret:k.secret}),signal:AbortSignal.timeout(9000)});
    if(!r.ok)throw Error('Openverse refused the key: '+r.status);
    const b=await r.json();ticket.until=Date.now()+Math.max(60,(b.expires_in||3600)-300)*1000;return b.access_token;
  })().catch(error=>{console.warn(error.message);return null})};
  const token=await ticket.token;return token?{authorization:'Bearer '+token}:undefined;
}
const pexels=service('Pexels',250,()=>({authorization:keys.pexels}),undefined,{ids:['pexels']});
async function stock(phrase,signal,order){
  if(!keys.pexels)return [];
  const b=await via(pexels,'pexels','search',{query:phrase,per_page:'12'},signal,order);
  return (b?.photos||[]).map(p=>{let u;try{u=new URL(p.src.large2x||p.src.large)}catch{return}if(!reachNow().owns('pexels',u.hostname,'file')||!(p.width/p.height>=.6&&p.width/p.height<=2.5))return;return own(u.href,{ratio:p.width/p.height,title:clean(p.alt||phrase,90),author:clean(p.photographer),license:'Pexels License',href:p.url})}).filter(Boolean).slice(0,8);
}
// How many questions a minute Wikimedia is asked, all its sites together: every line to one of them takes it from here.
// It asks automated clients to say how their operator can be reached, and lets those that do ask more: the entries of its
// sites take the owner's contact (contact.js).
const contacted=()=>reachNow().named('commons'),wikimediaMost=()=>contacted()?150:9;
const openverse=service('Openverse',320,bearer,undefined,{ids:['openverse']}),// Wikimedia counts all its sites together: ten questions a minute from a client
// nobody can write to, two hundred from one that names a contact.
  wikipedia=service('Wikimedia',350,undefined,wikimediaMost,{shared:true,ids:['wikipedia','commons']}),wikimedia=wikipedia,nasaImages=service('NASA',500,undefined,undefined,{ids:['nasa']}),naturalists=service('iNaturalist',1000,undefined,undefined,{ids:['inaturalist']}),cleveland=service('Cleveland Museum of Art',500,undefined,undefined,{ids:['cleveland']}),
  // Open collections that answer anyone, each with its own line: asked side by side, none waits for another.
  copenhagen=service('SMK',300,undefined,undefined,{ids:['smk']}),londonVA=service('V&A',300,undefined,undefined,{ids:['vam']}),wellcomeLibrary=service('Wellcome Collection',300,undefined,undefined,{ids:['wellcome']});
// A picture's name for the rest of the program. A file of the open archive is one picture under any of its addresses and sizes.
const nameOf=url=>{const m=/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?]+)/.exec(url);let file=url;if(m)try{file='File:'+decodeURIComponent(m[1])}catch{}return createHash('sha1').update(file).digest('hex').slice(0,24)};
const own=(url,rest)=>({id:nameOf(url),url,...rest});
// The pixels a copy has, where its source says so before it is downloaded. Larger is better among equals.
const size=(w,h)=>(w=Number(w),h=Number(h),w>0&&h>0?{px:{w,h}}:{});
const pixels=p=>p?.px?p.px.w*p.px.h:0;
// Twice the pixels is one step larger: a copy only a little larger is no reason to change the order.
const room=n=>n>0?Math.round(Math.log2(n)):0;
// Collections that know their own field better than any general library.
const houses={
  // kind: what kind of thing the subject is ("planet"), where its name alone means several. It searches all that is written
  // of a picture, so the kind goes into the question; if that leaves too little, the name alone is asked for too.
  async nasa(q,signal,order,kind){
    const ask=words=>via(nasaImages,'nasa','search',{q:words,media_type:'image',page_size:'24'},signal,order).then(b=>b?.collection?.items||[]);
    let items=kind?await ask(q+' '+kind):await ask(q);if(kind&&items.length<4)items=[...items,...await ask(q).catch(()=>[])];
    const found=items.map(i=>{const d=i.data?.[0],u=i.links?.find(l=>l.rel==='preview')?.href||i.links?.[0]?.href;if(!d||!/^https?:\/\/images-assets\.nasa\.gov\/.+~(thumb|small|medium)\.jpg$/i.test(u||''))return;const base=u.replace(/^http:/,'https:');
    const words=[].concat(d.keywords||[]).join(' ');if(!wantsSheet(q)&&(unwanted.test(d.title||'')||/\b(logo|insignia|emblem|patch)\b/i.test(words)))return;
    const said={cats:clean(words,400),title:clean(d.title),author:clean(d.secondary_creator||d.photographer||'NASA/'+(d.center||''),60),license:'NASA',href:reachNow().link('nasa','page',{id:d.nasa_id}),shape:'unknown'};
    // It lists the copies a picture really has, with their sizes: many have no large one, only the original.
    const copies=(i.links||[]).filter(l=>/^https?:\/\/images-assets\.nasa\.gov\/.+~(large|medium|orig)\.jpg$/i.test(l.href||'')&&l.width>0&&l.height>0);
    if(copies.length){const fit=copies.filter(l=>Math.max(l.width,l.height)>=1100&&Math.min(l.width,l.height)>=600&&!(l.size>11e6)).sort((a,b)=>Math.abs(Math.log(a.width/2400))-Math.abs(Math.log(b.width/2400)))[0];
      if(fit)return own(fit.href.replace(/^http:/,'https:'),{ratio:fit.width/fit.height,...size(fit.width,fit.height),...said})}
    // Of some it does not know the size of the original: that one is fetched and measured. A copy it does not list is not
    // there (it answers 403), so none is guessed where it lists any besides the preview.
    const whole=(i.links||[]).find(l=>/^https?:\/\/images-assets\.nasa\.gov\/.+~orig\.(jpg|png)$/i.test(l.href||'')&&!(l.width>0));
    if(whole)return own(whole.href.replace(/^http:/,'https:'),said);
    if((i.links||[]).some(l=>l.rel!=='preview'))return;
    // The large copy first; the medium one if this picture has none.
    return own(base.replace(/~(thumb|small|medium)\.jpg$/i,'~large.jpg'),{less:base.replace(/~(thumb|small|medium)\.jpg$/i,'~medium.jpg'),...said})}).filter(Boolean);
    // Its search finds the words anywhere: those called by the subject's name come before those that only mention it.
    // Originals of no known size are mostly 1024 px, too small for the screen: they stand behind those known to be large.
    const l=ranked(found.filter((p,i)=>found.findIndex(o=>o.id===p.id)===i),q);return [...l.filter(p=>p.px),...l.filter(p=>!p.px)].slice(0,12);
  },
  async nature(q,signal,order){
    const b=await via(naturalists,'inaturalist','search',{taxon_name:q,photo_license:'cc0,cc-by,cc-by-sa',quality_grade:'research',order_by:'votes',per_page:'30',photos:'true'},signal,order);
    // The taxon's own name is the question, not a word that sounds like it: no cuckoo for "oil paint".
    const fold=w=>w.replace(/(es|s)$/,''),asked=new Set(plain(q).split(' ').map(fold)),is=n=>!!n&&plain(n).split(' ').every(w=>asked.has(fold(w)));
    return (b?.results||[]).filter(o=>is(o.taxon?.preferred_common_name)||is(o.taxon?.name)).flatMap(o=>(o.photos||[]).slice(0,1).map(p=>{const u=String(p.url||'').replace(/\/square\./,'/original.');if(!/^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\//.test(u))return;
      // It says how large the original is: one too small for the screen is no choice.
      const {width:w,height:h}=p.original_dimensions||{};if(w>0&&h>0&&(Math.max(w,h)<1100||Math.min(w,h)<600))return;
      return own(u,{...size(w,h),title:clean(o.taxon?.preferred_common_name||o.taxon?.name||q),author:clean(/\(c\)\s*([^,]+)/.exec(p.attribution||'')?.[1],60),license:clean(p.license_code,12).toUpperCase().replace(/^CC-/,'CC ').replace('CC0','CC0'),href:o.uri})})).filter(Boolean).slice(0,24).map(p=>Object.assign(p,{sure:true}));
  },
  async museum(q,signal,order){
    const b=await via(cleveland,'cleveland','search',{q,has_image:'1',cc0:'1',limit:'12'},signal,order);
    return (b?.data||[]).filter(x=>x.images?.web?.url).map(x=>{const i=Number(x.images.web.width)<1400&&/^https:\/\/openaccess-cdn\.clevelandart\.org\//.test(x.images.print?.url||'')?x.images.print:x.images.web;return own(i.url,{...size(i.width,i.height),title:clean(x.title),author:clean([x.creators?.[0]?.description,x.creation_date].filter(Boolean).join(', ')||'Cleveland Museum of Art',70),license:'CC0',href:x.url})}).slice(0,8);
  },
  // The National Gallery of Denmark: public domain works only.
  async smk(q,signal,order){
    const b=await via(copenhagen,'smk','search',{keys:q,offset:'0',rows:'12',filters:'[has_image:true],[public_domain:true]'},signal,order);
    // Its image service was silent early in December 2026 and answered on the 24th: the picture is asked for there, and the
    // ready-made thumbnail of 1024 px stands behind it. A work without the service has a thumbnail of the API itself.
    return (b?.items||[]).map(x=>{let u;const base=/^https:\/\/iip\.smk\.dk\/iiif\/jp2\/[\w.-]+$/.test(x.image_iiif_id||'')?x.image_iiif_id:null;try{u=new URL(x.image_thumbnail)}catch{return}if(!reachNow().owns('smk',u.hostname,'file'))return;const w=Number(x.image_width),h=Number(x.image_height);
      return own(base?base+'/full/!1920,1920/0/default.jpg':u.href,{...(base?{less:u.href}:{}),...(w&&h?{ratio:w/h}:{}),title:clean(x.titles?.find(t=>/engelsk|english/i.test(t.language||''))?.title||x.titles?.[0]?.title),author:clean([(x.artist||[]).join(', '),x.production_date?.[0]?.period].filter(Boolean).join(', ')||'SMK',70),license:'public domain',href:/^https:/.test(x.frontend_url||'')?x.frontend_url:undefined})}).filter(Boolean).slice(0,8);
  },
  // The V&A: design, costume, posters, ceramics, furniture. Its photographs are for non-commercial use, with credit.
  async vam(q,signal,order){
    const b=await via(londonVA,'vam','search',{q,images_exist:'1',page_size:'12'},signal,order);
    return (b?.records||[]).map(x=>{const base=x._images?._iiif_image_base_url;if(!/^https:\/\/framemark\.vam\.ac\.uk\/collections\/[\w.-]+\/$/.test(base||''))return;
      return own(base+'full/!1920,1920/0/default.jpg',{title:clean(x._primaryTitle||x.objectType),author:clean([x._primaryMaker?.name,x._primaryDate].filter(Boolean).join(', ')||'V&A',70),license:'© V&A, non-commercial',href:reachNow().link('vam','page',{id:x.systemNumber||''})})}).filter(Boolean).slice(0,8);
  },
  // The Wellcome Collection: medicine, anatomy, instruments, machines and travels, mostly old engravings and photographs.
  async wellcome(q,signal,order){
    const b=await via(wellcomeLibrary,'wellcome','search',{query:q,pageSize:'12'},signal,order);
    const free={pdm:'public domain','cc-0':'CC0','cc-by':'CC BY','cc-by-sa':'CC BY-SA'};
    return (b?.results||[]).map(x=>{const l=x.locations?.[0],u=String(l?.url||'');if(!free[l?.license?.id]||!/^https:\/\/iiif\.wellcomecollection\.org\/image\/[\w.-]+\/info\.json$/.test(u))return;
      return own(u.replace(/info\.json$/,'full/1920,/0/default.jpg'),{...(x.aspectRatio>0?{ratio:x.aspectRatio}:{}),title:clean(x.source?.title,90),author:clean(l.credit||'Wellcome Collection',60),license:free[l.license.id],href:x.source?.id?reachNow().link('wellcome','page',{id:x.source.id}):undefined})}).filter(Boolean).slice(0,8);
  }
};
// What the models may name, and who answers under that name, side by side.
const groups={museum:['museum','smk','vam'],art:['museum','smk','vam'],design:['vam'],science:['wellcome'],nasa:['nasa'],nature:['nature']};
// Each house under its id in the table of entry points, by which the writer may prefer or avoid it.
const idOf={museum:'cleveland',smk:'smk',vam:'vam',wellcome:'wellcome',nasa:'nasa',nature:'inaturalist'};
const mixed=lists=>{const out=[];for(let i=0;i<Math.max(0,...lists.map(l=>l.length));i++)for(const l of lists){const p=l[i];if(p&&!out.some(q=>q.id===p.id))out.push(p)}return out};
// rank: the writer's order of sources for this session (see steering in entrypoints.js), or none for the usual one.
// Drivers brought for pictures stand with the museums: a named work is looked for there too, by its title and maker.
// wiki: the article the writer named for the words; it tells which of several things of one name is meant (kindOf).
async function house(name,q,signal,order,rank,wiki){
  const kind=name==='nasa'?await kindOf(q,wiki,signal,order):'';
  // "Leopard" also finds leopard seals and leopard frogs, and "leopard tail" nothing: a creature is asked for by the
  // scientific name its article gives.
  if(name==='nature'&&wiki)q=await Promise.race([creature(wiki,signal,order).catch(()=>null),wait(2500,signal)])||wiki;
  let who=Object.hasOwn(groups,name)?groups[name]:[];const guests=/^(museum|art)$/.test(name)?rank?.brought||[]:[];
  const ask=(rank?rank.order([...who.map(h=>idOf[h]),...guests]):who.map(h=>idOf[h])).map(id=>{const h=who.find(h=>idOf[h]===id);return h?()=>houses[h](clean(q,80),signal,order,kind):()=>rank.run(id,clean(q,80),signal)});
  if(!ask.length)return [];
  const lists=await Promise.all(ask.map(go=>go().catch(()=>{signal?.throwIfAborted();return []})));
  // What a museum shows is a sheet, a canvas or an object as photographed for its catalogue: it stands whole.
  return mixed(lists).map(p=>name==='nasa'||name==='nature'?p:Object.assign(p,{flat:true}));
}

function photo(p){
  const ratio=p.width/p.height;
  if(p.mature||!(Math.max(p.width,p.height)>=1400&&Math.min(p.width,p.height)>=800)||!(ratio>=.6&&ratio<=2.5)||/clip ?art|\bpng\b|\bpsd\b|vector|illustration|sticker|mockup|template|wallpaper|\b(child|children|kid|kids|boy|girl|baby|toddler|nude|naked|bikini|lingerie)\b/i.test(p.title||''))return;
  let url;try{url=new URL(p.thumbnail+'?full_size=true&compressed=true')}catch{return}
  if(url.protocol!=='https:'||!delivered(url.hostname)||url.username)return;
  let page;try{page=new URL(p.foreign_landing_url);if(!/^https?:$/.test(page.protocol))page=null}catch{}
  const license=p.license==='cc0'?'CC0':p.license==='pdm'?'public domain':'CC '+clean(p.license,12).toUpperCase()+' '+clean(p.license_version,5);
  return {id:p.id,url:url.href,ratio,...size(p.width,p.height),title:clean(p.title),author:clean(p.creator),license,href:page?.href};
}
// A sheet, not a view: a drawing, a print, a painting, a map or a diagram, by what its source files it under.
const sheets=/\b(diagrams|engravings|etchings|woodcuts?|lithographs?|paintings|prints|drawings|watercolou?rs|illustrations|posters|maps|charts|schematics|manuscripts|frescos|frescoes|murals|digital representation of 2D work)\b|^PD-Art\b/i;
const sheet=(mime,cats)=>/svg/.test(mime||'')||cats.some(c=>sheets.test(c)&&!/photograph|albumen|gelatin|street art/i.test(c));
const unwanted=/\b(map|logo|icon|diagram|coat of arms|flag|chart|seal|signature|nude|naked)\b/i;
// A drawing of numbers or of a scheme, by what it is filed under. Eye refuses every one, so none is brought unless asked for.
const scheme=p=>/\b(diagrams?|charts?|plots?|graphs|matplotlib|gnuplot|infographics?|schematics|maps)\b/i.test(p.cats||'')&&!!(p.flat||/matplotlib|gnuplot/i.test(p.cats));
const seeable=(list,phrase)=>wantsSheet(phrase)?list:list.filter(p=>!scheme(p));
const details={prop:'imageinfo',iiprop:'url|size|mime|extmetadata',iiurlwidth:'1920',iiextmetadatafilter:'Artist|LicenseShortName|Categories'};
// A file of the open archive as the archive itself describes it: its real size, its author, its licence, what it is.
// long, short: the least pixels it must have. null: nothing for the screen.
function archived(p,long=1400,short=800){
  const i=p?.imageinfo?.[0],m=i?.extmetadata||{},title=clean(String(p?.title||'').replace(/^File:/,'').replace(/\.\w+$/,'').replace(/_/g,' '));
  if(!i||!/jpe?g|png|webp/.test(i.mime)||Math.max(i.width,i.height)<long||Math.min(i.width,i.height)<short||i.width/i.height<.5||i.width/i.height>2.6||unwanted.test(title))return null;
  let u;try{u=new URL((i.thumburl||i.url).split('?')[0])}catch{return null}
  if(!commonsFile(u.hostname))return null;
  // It never enlarges: of a smaller original it hands out the original, whatever width it says.
  const cats=String(m.Categories?.value||'').split('|'),k=i.thumburl?Math.min(1,i.thumbwidth/i.width):1;
  return own(u.href,{ratio:i.width/i.height,...size(Math.round(i.width*k),Math.round(i.height*k)),title,author:creator(m.Artist?.value),license:clean(m.LicenseShortName?.value,30),href:i.descriptionurl,cats:cats.join(' ').slice(0,400),...(sheet(i.mime,cats)?{flat:true}:{})});
}
// How much of the subject a picture's own words name: its title counts, then what it is filed under.
const speaks=(p,roots)=>{const t=folded(p.title),c=folded(p.cats);return roots.reduce((n,r)=>n+(t.includes(r)?1:c.includes(r)?.8:0),0)};
const folded=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const small=new Set(['the','and','for','with','from','des','del','las','los','der','die','das']);
const rootsIn=t=>[...new Set((folded(t).match(/[\p{L}\p{N}]{3,}/gu)||[]).filter(w=>!small.has(w)).map(w=>w.length>4?w.replace(/(ies|es|s)$/,''):w))];
const wantsSheet=t=>/\b(diagram|drawing|engraving|painting|print|poster|map|manuscript|chart|blueprint|sketch|plate|patent)s?\b/i.test(t);
// The ones that name the subject first; a sheet stands behind photographs unless a sheet was asked for. sure: it names all of it.
function ranked(list,phrase){
  const roots=rootsIn(phrase),drawn=wantsSheet(phrase);
  return list.map((p,i)=>{const n=roots.length?speaks(p,roots)/roots.length:0;if(n>=.8)p.sure=true;return {p,at:n-(p.flat&&!drawn?.5:0)-i*.01}}).sort((a,b)=>b.at-a.at).map(x=>x.p);
}
// Wikimedia Commons itself, a search in all that is written about a file. One question brings thirty of them as cheaply as ten.
async function commons(phrase,signal,order){
  const body=await via(wikimedia,'commons','api',{action:'query',format:'json',maxlag:'5',generator:'search',gsrsearch:phrase+' filetype:bitmap boost-templates:"Template:Featured_picture|300% Template:Quality_image|200% Template:Valued_image|150%"',gsrnamespace:'6',gsrlimit:'30',...details},signal,order);
  return ranked(Object.values(body?.query?.pages||{}).sort((a,b)=>a.index-b.index).map(p=>archived(p)).filter(Boolean),phrase).slice(0,12);
}
// Films of the open archive (film.js says which fit). What it tells of one: how long it is, the copies it made ready, its still.
const footage={prop:'videoinfo',viprop:'url|size|mime|extmetadata|derivatives',viurlwidth:'1920',viextmetadatafilter:'Artist|LicenseShortName|Categories'};
function filmed(p){
  const i=p?.videoinfo?.[0],m=i?.extmetadata||{},title=clean(String(p?.title||'').replace(/^File:/,'').replace(/\.\w+$/,'').replace(/_/g,' ')),ratio=i?.width/i?.height;
  if(!i||!/^(video\/|application\/ogg)/.test(i.mime||'')||!(ratio>=.5&&ratio<=2.6)||unwanted.test(title))return null;
  const cats=String(m.Categories?.value||'').split('|').join(' '),found=filmOf(i,title+' '+cats);if(!found)return null;
  let u;try{u=new URL(String(i.thumburl||'').split('?')[0])}catch{return null}
  // Its still comes in the widths the archive keeps ready-made, and in no other.
  const w=Number(/\/(\d+)px-[^/]*$/.exec(u.pathname)?.[1]);if(!commonsFile(u.hostname)||!commonsFile(new URL(found.clip).hostname)||!LISTED.includes(w))return null;
  // A film stands whole and flat: nothing is lifted off it, and it has no depth.
  return own(u.href,{ratio,...size(w,Math.round(w/ratio)),title,author:creator(m.Artist?.value),license:clean(m.LicenseShortName.value,30),href:i.descriptionurl,cats:cats.slice(0,400),flat:true,...found});
}
// Where the writer named the article, a film must speak of that: zebrafish swim as well, but they are no jellyfish.
const reels=(body,phrase,named)=>{const roots=rootsIn(phrase),subject=rootsIn(named);return ranked(Object.values(body?.query?.pages||{}).sort((a,b)=>(a.index||0)-(b.index||0)).map(filmed).filter(p=>p&&(!roots.length||speaks(p,roots)>0)&&(!subject.length||speaks(p,subject)>=subject.length*.4)),phrase)};
// The archive's search says for minutes on end that it is overloaded; its shelves ("Videos of steam engines") are read
// without it. One question tells which of the names near the words are shelves with files, the next one opens the best.
function shelvesOf(phrase,named){
  const words=phrase.split(' ').filter(w=>w.length>2),low=t=>t.slice(0,1).toLowerCase()+t.slice(1),many=t=>/[^aeiou]y$/i.test(t)?t.slice(0,-1)+'ies':/(s|x|ch|sh|[^aeiou]o)$/i.test(t)?t+'es':t+'s';
  const of=[named,named&&low(named),phrase,...words.slice(1).map((w,i)=>words[i]+' '+w),...words.filter(w=>w.length>3)].filter(Boolean);
  return [...new Set(of.flatMap(t=>[t,many(t)]))].slice(0,50).map(t=>'Category:Videos of '+t);
}
async function filed(phrase,named,signal,order){
  const api=(query)=>via(wikimedia,'commons','api',{action:'query',format:'json',maxlag:'5',...query},signal,order),roots=rootsIn(phrase+' '+named),subject=rootsIn(named);
  // A plural's root may be shorter than its word's (engines: engin), so one beginning with the other is the same. A shelf that
  // only points to another (cheetahs: Acinonyx jubatus) names it among its links, in the same answer.
  const alike=(r,list)=>list.some(x=>x.startsWith(r)||r.startsWith(x)),b=await api({prop:'categoryinfo|links',plnamespace:'14',pllimit:'max',titles:shelvesOf(phrase,named).join('|')}),at=t=>{const own=rootsIn(t.replace(/^Category:Videos of /,'')),hit=own.filter(r=>alike(r,roots)).length;return hit-(own.length-hit)*.5};
  const best=Object.values(b?.query?.pages||{}).map(p=>{const to=p.links?.find(l=>/^Category:Videos of /.test(l.title))?.title,files=p.categoryinfo?.files||0;return {title:p.title,files,from:files?p.title:p.categoryinfo&&to}})
    .filter(p=>p.from&&(!subject.length||alike(rootsIn(p.title.replace(/^Category:Videos of /,'')).at(-1)||'-',subject)||subject.some(r=>folded(p.title).includes(r)))).sort((x,y)=>at(y.title)-at(x.title)||y.files-x.files)[0];
  if(!best)return null;
  return reels(await api({generator:'categorymembers',gcmtitle:best.from,gcmtype:'file',gcmlimit:'50',...footage}),phrase,named);
}
// key: as for search(). Each find is a picture candidate (its still) that carries film:{seconds,width,height,bytes,kind}.
// It costs two questions of the shared count, three at most; an empty list means: take a photograph.
// long, short: the least sides of a still in pixels, those of a photograph, as it stands first and may stand alone. The answer
// names its size, so what is too small goes before the list is cut, and counts for nothing when the shelves are to be asked.
async function films(key,signal,order,{long=1100,short=600}={}){
  const [phrase,named='']=key.split('\t'),q=phrase.replace(/[^\p{L}\p{N} -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);if(!q)return [];
  let busy=false,retried=false,shelved=false;const large=l=>l.filter(({px})=>px&&Math.max(px.w,px.h)>=long&&Math.min(px.w,px.h)>=short),failed=error=>{signal?.throwIfAborted();busy=/ is busy/.test(error?.message);return []};
  // Whoever says "busy" is asked once more after its rest (the line waits it out): one such question a scene.
  const twice=async ask=>{busy=false;const first=await ask();if(!busy||retried)return first;retried=true;return ask()};
  const found=()=>via(wikimedia,'commons','api',{action:'query',format:'json',maxlag:'5',generator:'search',gsrsearch:q+' filetype:video',gsrnamespace:'6',gsrlimit:'30',...footage},signal,order).then(b=>large(reels(b,q,named))).catch(failed);
  const shelves=()=>filed(q,named.replace(/[|_#<>[\]{}]/g,' ').replace(/\s+/g,' ').trim().slice(0,80),signal,order).then(l=>{shelved=!!l;return large(l||[])}).catch(failed);
  // The shelves first: two questions that are answered. The search says more often than not that it is overloaded, so it is
  // asked only where no shelf gives a film.
  let list=await twice(shelves);if(shelved)retried=true;
  if(!list.length)list=await twice(found);
  return [...list.filter(p=>p.sure),...list.filter(p=>!p.sure)].slice(0,8);
}
// The logo of a company, bank, brand or team: first the picture its own article
// shows, which for an organisation is nearly always its logo, then the open
// archive. Drawings come as sharp PNG renderings of any size.
const vector=name=>/\.svg$/i.test(name||'');
async function logos(name,signal,order){
  if(!name)return [];
  const out=[],mark=(url,w,h,title,href,license='')=>{let u;try{u=new URL(url.split('?')[0])}catch{return}if(!commonsFile(u.hostname)||out.some(p=>p.url===u.href))return;
    out.push({id:nameOf(u.href),url:u.href,ratio:w/h,...size(w,h),title:clean(title,90),author:'',license,href,logo:true})};
  const b=await via(wikipedia,'wikipedia','api',{action:'query',format:'json',maxlag:'5',redirects:'1',titles:name.slice(0,100),prop:'pageimages',piprop:'original|thumbnail|name',pithumbsize:'1280',pilicense:'any'},signal,order).catch(()=>null);
  for(const p of Object.values(b?.query?.pages||{})){const o=p.original,t=p.thumbnail;if(!o||!t?.source)continue;
    // A drawing renders sharp at any size; a small bitmap would only be blown up.
    if(vector(p.pageimage)||/logo|emblem|wordmark/i.test(p.pageimage||'')&&o.width>=500)mark(t.source,o.width||t.width,o.height||t.height,p.title+' logo',reachNow().link('commons','filePage',{name:p.pageimage}))}
  if(out.length)return out;
  const c=await via(wikimedia,'commons','api',{action:'query',format:'json',maxlag:'5',generator:'search',gsrsearch:name+' logo',gsrnamespace:'6',gsrlimit:'6',prop:'imageinfo',iiprop:'url|size|mime|extmetadata',iiurlwidth:'1280',iiextmetadatafilter:'LicenseShortName'},signal,order).catch(()=>null);
  for(const p of Object.values(c?.query?.pages||{}).sort((a,b)=>a.index-b.index)){const i=p.imageinfo?.[0];if(!i?.thumburl||!/svg|png/.test(i.mime||'')||!/logo/i.test(p.title)||!/svg/.test(i.mime)&&i.width<500)continue;
    mark(i.thumburl,i.width,i.height,p.title.replace(/^File:/,'').replace(/\.\w+$/,'').replace(/_/g,' '),i.descriptionurl,clean(i.extmetadata?.LicenseShortName?.value,30))}
  return out.slice(0,4);
}
// Word roots, and whether a picture's own title or tags speak of them at all.
const rootsOf=t=>t.toLowerCase().split(' ').filter(w=>w.length>2).map(w=>w.replace(/(ing|es|s)$/,''));
const named=(p,root)=>(p.title||'').toLowerCase().includes(root)||(p.tags||[]).some(t=>t.name?.toLowerCase().includes(root));
// One part, up close. The last word is the thing itself and must be named.
// Only with a key: the ten searches a day that Openverse gives without one are worth more as a last resort, and the
// article of a part and the open archive are asked for it as for anything else.
async function closeup(phrase,signal,order){
  if(!keys.openverse)return [];
  const words=phrase.replace(/[^\p{L}\p{N} -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80).split(' ').filter(Boolean);
  const found=[];
  for(let q=words;q.length&&found.length<2;q=q.slice(1)){
    if(q!==words&&q.length<2)break; // one bare word names too much
    const body=await via(openverse,'openverse','search',{q:q.join(' '),page_size:12,license_type:'commercial,modification',mature:'false',size:'large'},signal,order).catch(()=>null);
    const head=rootsOf(words.at(-1)).at(-1)||words.at(-1).toLowerCase();
    for(const p of body?.results||[]){const at=named(p,head)&&photo(p);if(at&&!found.some(f=>f.id===at.id))found.push({at,score:rootsOf(words.join(' ')).filter(r=>named(p,r)).length})}
  }
  const list=found.sort((a,b)=>b.score-a.score).map(x=>x.at).slice(0,6);
  return list.length>1?list:[...list,...await commons(words.join(' '),signal,order).catch(()=>[])].slice(0,6);
}
// The lead photographs of the articles about it: twelve in one question, and
// their first lines with them, for the check of the sentence that follows.
const intros=new Map(),intro=title=>intros.get(title.trim().replace(/_/g,' ').toLowerCase());
async function leads(phrase,signal,order){
  const b=await via(wikipedia,'wikipedia','api',{action:'query',format:'json',maxlag:'5',generator:'search',gsrsearch:phrase,gsrlimit:'12',prop:'pageimages|extracts',exintro:'1',explaintext:'1',exlimit:'12',exchars:'1200',piprop:'original|thumbnail|name',pithumbsize:'1920',pilicense:'free'},signal,order);
  for(const p of Object.values(b?.query?.pages||{}))if(p.extract&&p.pageid&&!/may (also )?refer to/i.test(p.extract.slice(0,160))){intros.set(p.title.toLowerCase(),{title:clean(p.title,90),href:reachNow().link('wikipedia','page',{id:p.pageid}),text:p.extract.slice(0,1400),what:'',art:false});if(intros.size>400)intros.delete(intros.keys().next().value)}
  // The search finds words anywhere in a text. Only an article whose own name, or
  // whose picture's name, speaks of the subject can show it; the closest name first.
  const roots=rootsOf(phrase),near=p=>{const t=(p.title||'').toLowerCase(),f=(p.pageimage||'').toLowerCase();return roots.filter(r=>t.includes(r)).length*2+roots.filter(r=>f.includes(r)).length+(t===phrase.toLowerCase()?5:0)-Math.max(0,t.split(' ').length-roots.length)*.4};
  const list=Object.values(b?.query?.pages||{}).filter(p=>!roots.length||near(p)>=Math.min(2,roots.length)).sort((a,b)=>near(b)-near(a)||room(b.original?.width*b.original?.height)-room(a.original?.width*a.original?.height)||a.index-b.index).map(p=>{
    const o=p.original,name=(p.pageimage||'').replace(/_/g,' ');let u;
    if(!o||!(Math.max(o.width,o.height)>=1400&&Math.min(o.width,o.height)>=800)||o.width/o.height<.5||o.width/o.height>2.6||!/\.(jpe?g|webp)$/i.test(name)||/\b(map|logo|icon|diagram|coat of arms|flag|chart|cover|poster|nude|naked)\b/i.test(name))return;
    const thumb=o.width>2400&&p.thumbnail?.source;try{u=new URL((thumb||o.source).split('?')[0])}catch{return}
    if(!commonsFile(u.hostname))return;
    return own(u.href,{ratio:o.width/o.height,...(thumb?size(p.thumbnail.width,p.thumbnail.height):size(o.width,o.height)),title:clean(p.title+': '+name.replace(/\.\w+$/,''),90),author:'',license:'',href:reachNow().link('commons','filePage',{name:p.pageimage})});
  }).filter(Boolean).slice(0,8);
  return credited(list,signal,order);
}
// Which of several things of one name is meant: Mercury the planet, not the metal or the crewed flights. The writer has said
// it with the article: its title carries the kind in brackets ("Mercury (planet)"), or its short description names it
// ("Fourth planet from the Sun"). Only a name of one word needs it. The article is on its way anyhow, for the check of the
// sentence; it is not waited for long.
const latinIn=text=>/^[^(]{0,90}\(([A-Z][a-z]{2,} [a-z]{3,})\b/.exec(String(text||'').split(/\b(?:is|are|was|were)\b/)[0])?.[1]||null;
// The scientific name of the creature an article is about ("The leopard (Panthera pardus) is"); null for all else.
const creature=(wiki,signal,order)=>article(wiki,signal,order).then(a=>latinIn(a?.text));
const bracket=wiki=>/\(([\p{L} ]{3,30})\)$/u.exec(String(wiki||'').trim())?.[1]||'';
const headOf=what=>/([\p{L}]{3,})$/u.exec(String(what||'').split(/\s*(?:[,;(]|\b(?:from|of|in|on|at|for|with|between|by|native|that|which|and|near|to)\b)/i)[0].trim())?.[1]?.toLowerCase()||'';
async function kindOf(q,wiki,signal,order){
  if(!wiki||/\s/.test(q.trim()))return '';if(bracket(wiki))return bracket(wiki);
  const a=await Promise.race([article(wiki,signal,order).catch(()=>null),wait(2500,signal)]);
  return a&&folded(a.title)===folded(q)?headOf(a.what):'';
}
const both=(a,b)=>{const out=[];for(let i=0;i<Math.max(a.length,b.length);i++)for(const p of [a[i],b[i]])if(p&&!out.some(q=>q.id===p.id))out.push(p);return out};
// Every source in turn until there is a choice. A resting or busy one only
// passes the question on; that nobody has a picture is the very last answer.
// key: the words, and after a tab the article the writer named for them. That article's own pictures come first and cost a
// share of a question; then the open archive under the words; and only if that leaves too few, the general libraries.
// Each source is asked only while there are fewer pictures that name the subject than it waits for. Without a key Openverse
// answers ten searches a day, so it is asked when the others have nothing. rank: the writer's order, if any.
async function search(key,signal,order,rank,down=()=>false){
  const [phrase,named='']=key.split('\t'),q=phrase.replace(/[^\p{L}\p{N} -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);if(!q)return [];
  const quiet=p=>p.catch(error=>{signal?.throwIfAborted();return []});
  // A logo asked for by name is looked for as a logo, not as a photograph.
  if(/\blogo\b/i.test(q))return quiet(logos(q.replace(/\blogo\b/ig,' ').replace(/\s+/g,' ').trim(),signal,order));
  // A name of one word goes to the libraries with the kind that the article's title carries: "Mercury planet".
  const sure=list=>list.filter(p=>p.sure).length,exact=/\s/.test(q)||!bracket(named)?q:q+' '+bracket(named);
  const stages={
    pexels:async list=>{const found=ranked(await quiet(stock(exact,signal,order)),q);return list.length?both(list,found):found},
    openverse:async list=>both(list,await quiet(library(exact,signal,order).then(l=>ranked(l,q)))),
    // An article under the very words of the question is about them as well.
    // "Mercury" beside "Mercury (planet)" is that very article's name: the bare word would cost a question and lead to a list of meanings.
    wikipedia:async list=>{const apart=!!named&&![named,named.replace(/\s*\([^)]*\)$/,'')].some(n=>folded(n)===folded(phrase.trim()));if(apart)article(phrase.trim(),signal,order).catch(()=>{}); // in the same question as the named one
      // A subject with an article of its own, beside the article about something else that confirms the sentence (Neptune,
      // beside Pluto): of the latter only the pictures that name the subject serve.
      const other=apart&&await foreign(phrase.trim(),named,signal,order);
      let found=named?await quiet(inside(q,named,signal,order,other)):[];
      if(sure(found)<2&&!found.some(p=>p.later)&&(apart||!named))found=both(found,await quiet(inside(q,phrase.trim(),signal,order)));return both(list,found)},
    // Where the article has something to look at already, a search that rests or stands in the line is not waited for long:
    // it is asked again if none of that serves (nearest).
    commons:async list=>both(list,await quiet(commons(exact,list.length?AbortSignal.any([AbortSignal.timeout(6000),...(signal?[signal]:[])]):signal,order))),
    inaturalist:async list=>list.length?list:quiet(houses.nature(q,signal,order))};
  // Drivers brought for pictures (extensions.js) are asked like the others, after them unless preferred.
  for(const id of rank?.brought||[])stages[id]=async list=>{const found=await quiet(rank.run(id,q,signal));for(const p of found)p.sure=true;return both(list,found)};
  const usual=[...reachNow().order],ids=rank?rank.order([...usual,...(rank.brought||[])]):keys.openverse?usual:[...usual.filter(id=>id!=='openverse'),...usual.filter(id=>id==='openverse')];
  let list=[];
  for(const id of ids)if(!down(id)&&sure(list)<2&&!list.some(p=>p.later)&&!(id==='openverse'&&!keys.openverse&&!rank&&list.length>=3))list=await stages[id](list);
  // Nobody knows the words: the articles whose own name comes near them.
  if(!list.length&&!down('wikipedia'))list=await quiet(leads(exact,signal,order));
  // Those that name the subject are looked at first; the best of each source stand side by side already.
  list=seeable(list,q);const out=[...list.filter(p=>p.sure),...list.filter(p=>!p.sure)];
  // One picture for want of the others is not what the words give: it is not remembered as that.
  return out.some(p=>p.later)?Object.defineProperty(out,'partial',{value:true}):out;
}
async function library(phrase,signal,order){
  const words=phrase.replace(/[^\p{L}\p{N} -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);
  if(!words)return [];
  const ask=async extra=>{
    const body=await via(openverse,'openverse','search',{q:words,page_size:12,license_type:'commercial,modification',mature:'false',size:'large',...extra},signal,order);
    return (body?.results||[]).map(p=>({p,at:photo(p)})).filter(x=>x.at);
  };
  const speaks=x=>rootsOf(words).some(r=>named(x.p,r));
  let found=(await ask({}).catch(()=>[])).filter(speaks);
  // Fewer words find more. The first two usually carry the subject.
  const list=words.split(' ');
  if(found.length<2&&list.length>1)found=[...found,...(await ask({q:list.slice(0,Math.max(1,list.length-1)).join(' ')}).catch(()=>[])).filter(speaks)];
  if(!found.length)return [];
  // A picture whose own title names the subject is looked at first.
  const roots=words.toLowerCase().split(' ').filter(w=>w.length>2).map(w=>w.replace(/(ing|es|s)$/,''));
  const fit=({p})=>roots.filter(w=>(p.title||'').toLowerCase().includes(w)).length*2+roots.filter(w=>(p.tags||[]).some(t=>t.name?.toLowerCase().includes(w))).length;
  // Pictures that fit equally well share their places, and the clearly larger one takes the earlier place.
  // A picture that fits better never gives its place to a larger one.
  const rated=found.map((x,i)=>({x,i,fit:fit(x)})),even=new Map();
  for(const r of rated)(even.get(r.fit)||even.set(r.fit,[]).get(r.fit)).push(r);
  for(const group of even.values()){const places=group.map(r=>r.i);[...group].sort((a,b)=>room(pixels(b.x.at))-room(pixels(a.x.at))||a.i-b.i).forEach((r,n)=>r.place=places[n])}
  return rated.map(r=>({...r.x.at,score:r.fit-r.place*.12})).sort((a,b)=>b.score-a.score).map(({score,...rest})=>rest);
}
const facts={format:'json',action:'query',maxlag:'5',prop:'pageimages|extracts|description|pageprops',ppprop:'disambiguation',exintro:'1',explaintext:'1',exlimit:'20',piprop:'original|thumbnail|name',pithumbsize:'1920',pilicense:'any',pilimit:'20'};
// A page's own picture: the original, or above 2400 px its 1920 px copy, with the size of what is served.
// Real sizes of originals by their addresses, so that a ready-made copy of a size that exists is asked for at once.
const real=new Map(),sized=i=>{if(i?.url&&i.w>0){real.set(i.url,{w:i.w,h:i.h});if(real.size>2000)real.delete(real.keys().next().value)}return i};
function pageImage(p){
  const full=p?.original;if(!full)return;
  const thumb=full.width>2400&&p.thumbnail?.source,url=(thumb||full.source).split('?')[0];
  let host;try{host=new URL(url).hostname}catch{return}
  if(!/^https:\/\/[^/]+\/.+\.(jpe?g|png|webp)$/i.test(url)||!commonsFile(host))return;
  return sized({url,ratio:full.width/full.height,...(thumb?size(p.thumbnail.width,p.thumbnail.height):size(full.width,full.height)).px});
}
// A page as the rest of the program knows it: its first lines and its picture.
function known(p){
  if(!p?.extract||!Number.isSafeInteger(p.pageid)||p.pageprops&&'disambiguation' in p.pageprops)return null;
  // An article about a work of art shows the work itself. Large ones are asked for at a common size.
  const what=clean(p.description,90),image=pageImage(p);
  const art=!!image&&/\b(painting|fresco|mural|drawing|engraving|etching|woodcut|print|lithograph|sculpture|statue|relief|mosaic|tapestry|altarpiece|triptych|diptych|polyptych|portrait|photograph|poster|artwork|installation|watercolou?r|gouache)s?\b/i.test(what);
  const files=(p.images||[]).map(i=>String(i.title||'').replace(/^File:/,'')).filter(n=>/\.(jpe?g|png|webp)$/i.test(n)&&n.length<160).slice(0,80),lead=String(p.pageimage||'').replace(/_/g,' ');
  return {title:clean(p.title,90),href:reachNow().link('wikipedia','page',{id:p.pageid}),text:p.extract.slice(0,1400),image,what,art,...(files.length?{files,lead}:{})};
}
// Names that are wanted at the same time travel in one question, and so do those that come while it stands in the line:
// the fuller the minute, the more scenes one question serves. read: the answer -> what each name gets.
// room: whether one more name fits into a question that has these.
function together(id,room,query,read){
  let open=null;const kept=new Map();lately.add({clear(){kept.clear();open=null}});
  function start(batch){
    const url=()=>{if(open===batch)open=null;return reachNow().entry(id,'api')+'?'+new URLSearchParams(query([...batch.names]))};
    wikipedia.late(new URL(reachNow().entry(id,'api')).host,url,AbortSignal.any([AbortSignal.timeout(90000),batch.left.signal]),batch.job.order,batch.job).then(b=>batch.done.resolve(read(b)),batch.done.reject);
  }
  return (name,signal,order=0)=>{
    if(!reachNow().on(id))return Promise.resolve(null);
    let one=kept.get(name);
    // A question that everybody left is being given up at this moment: nobody joins it, whoever comes now gets a fresh one.
    if(!one||one.batch.left.signal.aborted||Date.now()-one.at>600000){
      if(!open||!room(open.names,name)){const batch=open={names:new Set(),job:{order},left:new AbortController(),asking:0,done:Promise.withResolvers()};batch.done.promise.catch(()=>{});setTimeout(start,40,batch)}
      const batch=open;batch.names.add(name);one={at:Date.now(),batch,answer:batch.done.promise.then(of=>of(name))};one.answer.catch(()=>{if(kept.get(name)===one)kept.delete(name)});
      kept.set(name,one);if(kept.size>300)kept.delete(kept.keys().next().value);
    }
    // Whoever wants it sooner moves the question forward; when nobody wants it any more it is not asked.
    const {batch}=one;if(order<batch.job.order)batch.job.order=order;batch.asking++;
    return new Promise((resolve,reject)=>{
      const leave=()=>{if(--batch.asking<=0){if(open===batch)open=null;batch.left.abort();for(const [n,o] of kept)if(o.batch===batch)kept.delete(n)}reject(signal.reason)};
      if(signal?.aborted)return leave();signal?.addEventListener('abort',leave,{once:true});
      one.answer.finally(()=>signal?.removeEventListener('abort',leave)).then(resolve,reject);
    });
  };
}
// Where each asked title ended up: the answer names its own spelling, and where a redirect led.
const led=b=>{const step=new Map([...(b?.query?.normalized||[]),...(b?.query?.redirects||[])].map(r=>[r.from,r.to])),pages=new Map(Object.values(b?.query?.pages||{}).map(p=>[p.title,p]));
  return name=>{let t=name;for(let n=0;n<4&&step.has(t);n++)t=step.get(t);return pages.get(t)||null}};
// The encyclopedia answers for its articles (first lines, own picture, names of all pictures in them) and for the files of
// the open archive (as the archive describes them) in one and the same question: the files of one scene travel with the
// articles of the next. It gives the text of twenty articles
// at most, and the own pictures of fifty pages: files are pages too, and with a lower limit they took an article's away.
const isFile=n=>n.startsWith('File:');
const titled=together('wikipedia',(names,name)=>names.size<50&&(isFile(name)||[...names].filter(n=>!isFile(n)).length<18),names=>{const f=names.some(isFile),t=names.some(n=>!isFile(n));
  return {...facts,...(f?details:{}),prop:[...(t?[facts.prop,'images']:[]),...(f?[details.prop]:[])].join('|'),pilimit:'50',...(t?{imlimit:'500'}:{}),redirects:'1',titles:names.join('|')}},led);
const archive=together('commons',names=>names.size<50,names=>({action:'query',format:'json',maxlag:'5',redirects:'1',titles:names.join('|'),...details}),led);
function article(title,signal,order=0){
  const name=title.replace(/[|_#<>[\]{}]/g,' ').replace(/\s+/g,' ').trim().slice(0,120).replace(/^File:/i,'');
  return name?titled(name,signal,order).then(known):Promise.resolve(null);
}
// Files of the open archive by their names. A picture that only the encyclopedia has (one that is not free) is left out.
const describe=(name,signal,order)=>(reachNow().on('wikipedia')?titled:archive)('File:'+name.replace(/^File:/,'').replace(/[|_#<>[\]{}]/g,' ').trim(),signal,order).then(p=>p?.imagerepository&&p.imagerepository!=='shared'&&reachNow().on('wikipedia')?null:p);
const described=(names,signal,order,long=1100,short=600)=>Promise.all(names.map(n=>describe(n,signal,order).then(p=>p&&archived(p,long,short)))).then(l=>l.filter(Boolean));
// Pictures known by their file name only get their author, licence and real size; what the archive does not have, or does
// not tell in a few seconds, stays as it is: without an author, never with somebody else in the author's place.
async function credited(list,signal,order){
  const nameIn=p=>{try{return /^https:\/\/commons\.wikimedia\.org\/wiki\/(File:[^?#]+)/.exec(decodeURIComponent(p.href||''))?.[1]}catch{}},want=list.filter(nameIn).slice(0,12);
  const got=new Map((await described(want.map(nameIn),AbortSignal.any([AbortSignal.timeout(4000),...(signal?[signal]:[])]),order,1,1).catch(()=>{signal?.throwIfAborted();return []})).map(p=>[p.id,p]));
  return list.map(p=>{const d=got.get(p.id);return d?{...d,title:p.title}:nameIn(p)?{...p,later:true}:p});
}
// An article's own picture, if it is a photograph from the open archive (never one that only the encyclopedia may show) and large enough.
function ownPicture(a){
  const i=a.image;if(!i||!a.lead||!/\/wikipedia\/commons\//.test(i.url)||!/\.(jpe?g|webp)$/i.test(a.lead)||unwanted.test(a.lead)||Math.max(i.w,i.h)<1100||Math.min(i.w,i.h)<600||i.ratio<.5||i.ratio>2.6)return null;
  return own(i.url,{ratio:i.ratio,...size(i.w,i.h),title:clean(a.title+': '+a.lead.replace(/\.\w+$/,''),90),author:'',license:'',href:reachNow().link('commons','filePage',{name:a.lead.replace(/ /g,'_')}),later:true});
}
// That picture for the words of a scene, from the answer that brought the article; none if the article is about something else.
function leadOf(a,phrase,title){
  const names=a?plainly(title+' '+a.title):[],p=a&&rootsIn(phrase).some(r=>names.some(n=>n.includes(r)||r.includes(n)))&&ownPicture(a);
  return p?{...p,sure:true}:null;
}
// The author and the licence of one picture that was shown before they were known.
const credit=(p,signal,order)=>{let name;try{name=/^https:\/\/commons\.wikimedia\.org\/wiki\/(File:[^?#]+)/.exec(decodeURIComponent(p.href||''))?.[1]}catch{}return name?described([name],signal,order,1,1).then(l=>l[0]||null):Promise.resolve(null)};
// The pictures of the article about a subject. The writer names the article, the question may name only a part of what it
// is about ("bread dough" in Bread): then those whose file is called so come first.
const nameOfFile=f=>folded(clean(String(f||'').replace(/\.\w+$/,'').replace(/_/g,' ')));
const plainly=t=>rootsIn(String(t).replace(/[()]/g,' '));
async function foreign(phrase,title,signal,order){
  const [own,a]=await Promise.all([phrase,title].map(t=>article(t,signal,order).catch(()=>{signal?.throwIfAborted();return null})));
  if(!own||!a||own.title===a.title)return false;
  const roots=rootsIn(phrase),names=plainly(title+' '+a.title);return !roots.some(r=>names.some(n=>n.includes(r)||r.includes(n)));
}
// other: the article is about something else than the phrase; only what names the phrase is taken from it.
async function inside(phrase,title,signal,order,other=false){
  const a=await article(title,signal,order);if(!a?.files?.length)return [];
  const roots=rootsIn(phrase),about=new Set(other?[]:[...plainly(title),...plainly(a.title),...rootsIn(a.text.slice(0,200))]),beyond=roots.filter(r=>!about.has(r));
  // One word of four that the article does not use ("view", "Dona") makes no other subject of it.
  const extra=beyond.length*3>roots.length?beyond:[],hits=(t,of)=>of.filter(r=>folded(t).includes(r)).length;
  const own=f=>hits(f,roots)+(a.lead&&folded(a.lead)===folded(f)?1.5:0),files=a.files.filter(f=>!unwanted.test(f.replace(/[_-]/g,' ')));
  const by=(l,rate)=>l.map((f,i)=>({f,i,n:rate(f)})).sort((x,y)=>y.n-x.n||x.i-y.i).map(x=>x.f);
  const part=extra.length?by(files.filter(f=>hits(f,extra)),f=>hits(f,extra)*2+hits(f,roots)).slice(0,8):[],rest=by(files.filter(f=>!part.includes(f)),own).slice(0,extra.length?4:10);
  const asking=described([...part,...rest],signal,order),drawn=wantsSheet(phrase);asking.catch(()=>{});
  // The minute may be used up between the article and its files. Its own picture came with the text, with its real size: it
  // is not kept back for that. Who made it is told as soon as the files are (credit).
  const first=!extra.length&&!other&&ownPicture(a);let list=await(first?Promise.race([asking,wait(3000,signal).then(()=>[first])]):asking);
  // They come in the order of their names' fitness, sheets behind photographs. To the subject are the article's own picture
  // and those whose words name it, by the article's title or the other name it gives in brackets; of a part's, those whose
  // words name at least half of what the article is not about. An article also carries pictures of the boxes at its foot
  // (a nebula and a comet under every planet): they are there only if nobody has better.
  const names=[...new Set([...roots,...plainly(a.title),...rootsIn(/^[^(]{0,80}\(([^)]*)\)/.exec(a.text.split(/\b(?:is|are|was|were)\b/)[0])?.[1]).filter(r=>r.length>3)])],mine=nameOfFile(a.lead);
  // Whole words here: "Mars" is not in "Marshall", nor "not" in "annotations".
  const called=(t,of)=>{const words=folded(t).match(/[\p{L}\p{N}]+/gu)||[];return of.filter(r=>words.some(w=>w.startsWith(r)&&(r.length>4||w.length<=r.length+1))).length};
  const least=Math.max(1,Math.min(roots.length,plainly(a.title).length)*.5);
  for(const p of list)if(extra.length?hits(p.title+' '+p.cats,extra)*2>=extra.length:p.later||mine&&folded(p.title)===mine||called(p.title+' '+p.cats,names)>=least)p.sure=true;
  if(other||!extra.length&&list.filter(p=>p.sure).length>1)list=list.filter(p=>p.sure);
  return drawn?list:[...list.filter(p=>!p.flat),...list.filter(p=>p.flat)];
}
// All photographs of an article, the encyclopedia's own choice for its subject.
async function album(title,signal,order){
  const b=await via(wikipedia,'wikipedia','media',null,signal,order,{title:title.trim().replace(/ /g,'_').slice(0,120)});
  const list=(b?.items||[]).filter(i=>i.type==='image'&&i.srcset?.length&&/\.(jpe?g|webp)$/i.test(i.title)).slice(0,14).map(i=>{
    let u;try{u=new URL('https:'+i.srcset.at(-1).src.replace(/^https?:/,''))}catch{return}
    if(!commonsFile(u.hostname))return;
    // The original's size is not told here: 1920 px is asked for first, and 1280 px if the original is smaller than that.
    const thumb=/\/\d+px-[^/]+$/.test(u.pathname),large=u.origin+u.pathname.replace(/\d+px-(?=[^/]*$)/,'1920px-');
    return own(large,{...(thumb?{less:u.origin+u.pathname.replace(/\d+px-(?=[^/]*$)/,'1280px-')}:{}),title:clean(i.caption?.text||i.title.replace(/^File:|\.\w+$/g,'').replace(/_/g,' '),90),author:'',license:'',href:reachNow().link('commons','page',{title:i.title})});
  }).filter(Boolean);
  return credited(list,signal,order);
}
// A second look when nothing fitted, in what has not been asked yet: the open archive under the same words, then the
// neighbouring articles' own pictures, then the article that the encyclopedia finds for the words.
async function nearest(key,signal,order){
  const quiet=p=>p.catch(()=>{signal?.throwIfAborted();return []}),[phrase]=key.split('\t'),q=phrase.replace(/[^\p{L}\p{N} -]/gu,' ').replace(/\s+/g,' ').trim().slice(0,80)||phrase;
  // In the words search() has asked it with, so that the answer is not asked for twice.
  let list=seeable(await quiet(commons(q,signal,order)),q);
  if(list.length<3)list=both(list,seeable(await quiet(leads(q,signal,order)),q));
  if(list.length)return list;
  const body=await via(wikipedia,'wikipedia','search',{q:phrase.slice(0,100),limit:'3'},signal,order);
  for(const page of (body?.pages||[]).slice(0,2)){const found=await quiet(album(page.title,signal,order));if(found.length)return found}
  return [];
}
const plain=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\([^)]*\)/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// Is this article about that very work? A similar name is another work: Composition IX is not Composition VIII.
function about(a,title,by){
  const t=plain(title),n=plain(a.title),said=plain(a.what+' '+a.text),who=plain(by).split(' ').at(-1);
  return (!who||said.includes(who))&&(n===t||(' '+said+' ').includes(' '+t+' ')||n.length>6&&(t.startsWith(n+' ')||n.startsWith(t+' ')));
}
// A work by its title and its maker, "title<tab>maker". If the title is not
// exact, the encyclopedia is searched; another work is never taken for it.
async function work(key,signal,order){
  const [title,by='']=key.split('\t'),who=plain(by).split(' ').at(-1),exact=await article(title,signal,order);
  if(exact?.image&&(!who||plain(exact.what+' '+exact.text).includes(who)))return exact;
  const b=await via(wikipedia,'wikipedia','api',{...facts,generator:'search',gsrsearch:(title+' '+by).trim().slice(0,160),gsrlimit:'6'},signal,order);
  return Object.values(b?.query?.pages||{}).sort((a,b)=>a.index-b.index).map(known).find(a=>a?.art&&about(a,title,by))||null;
}
// The English page of a work often has only a small copy (a work under copyright), while another edition keeps its
// own large file of the same picture. The article's language links name the same article there; at most three
// editions are asked, the viewer's own first, and the first copy clearly larger is taken. Its credit is that edition's article.
const editions=['ru','de','fr','es','it'];
// larger: below this long side a copy is looked for larger (the pictures extension's setting).
async function edition(a,lang,signal,order,larger=900){
  const long=Math.max(a?.image?.w||0,a?.image?.h||0);
  if(!a?.image||!long||long>=larger)return {none:true};
  const b=await via(wikipedia,'wikipedia','api',{action:'query',format:'json',maxlag:'5',redirects:'1',titles:a.title,prop:'langlinks',lllimit:'500'},signal,order);
  const links=new Map(Object.values(b?.query?.pages||{}).flatMap(p=>(p.langlinks||[]).map(l=>[l.lang,l['*']||l.title])).filter(([l,t])=>/^[a-z]{2,3}$/.test(l||'')&&t));
  const own=/^[a-z]{2,3}$/.test(lang||'')&&lang!=='en'?[lang]:[];
  let failed=false;
  for(const l of [...new Set([...own,...editions])].filter(l=>links.has(l)).slice(0,3)){
    const c=await via(wikipedia,'wikipedia','edition',{action:'query',format:'json',maxlag:'5',redirects:'1',titles:links.get(l).slice(0,200),prop:'pageimages',piprop:'original|thumbnail|name',pithumbsize:'1920',pilicense:'any'},signal,order,{lang:l}).catch(()=>{signal?.throwIfAborted();failed=true;return null});
    for(const p of Object.values(c?.query?.pages||{})){const i=pageImage(p);
      if(i&&Number.isSafeInteger(p.pageid)&&Math.max(i.w,i.h)>=Math.max(larger,long*1.25))return {...i,href:reachNow().link('wikipedia','editionPage',{lang:l,id:p.pageid})}}
  }
  // An edition that did not answer may have it: such a "nothing" is not remembered.
  return failed?Object.defineProperty({none:true},'partial',{value:true}):{none:true};
}
// The works of one artist that certainly can be shown, in one question.
async function oeuvre(by,signal,order){
  const who=plain(by).split(' ').at(-1);if(!who)return [];
  // Works the open museums hold, by this very maker, stand beside the encyclopedia's.
  const held=house('museum',by,signal,order).then(l=>l.filter(p=>plain(p.author).includes(who)&&!/^(untitled|poster|print|drawing|painting|photograph|sketch|study|object)$/i.test(p.title)).map(p=>({title:p.title,href:p.href,text:'',image:{url:p.url,ratio:p.ratio},what:p.author+(p.license?', '+p.license:''),art:true})),()=>[]);
  const read=encyclopedia(by,who,signal,order).then(l=>({l}),error=>({error}));
  // Sheets of one portfolio count as one work: two of them at most.
  const series=new Map(),one=a=>{const k=plain(a.title).split(' ').slice(-2).join(' '),n=series.get(k)||0;series.set(k,n+1);return n<2};
  const [kept0,{l=[],error}]=await Promise.all([held,read]),kept=kept0.filter(one);
  const out=[...l,...kept.filter(k=>!l.some(a=>plain(a.title)===plain(k.title)))];
  if(error){if(!out.length)throw error;Object.defineProperty(out,'partial',{value:true})}
  return out;
}
async function encyclopedia(by,who,signal,order){
  const b=await via(wikipedia,'wikipedia','api',{...facts,generator:'search',gsrsearch:'"'+by.replace(/"/g,'').slice(0,80)+'" painting OR print OR sculpture OR drawing',gsrlimit:'20'},signal,order);
  return Object.values(b?.query?.pages||{}).sort((a,b)=>a.index-b.index).map(known).filter(a=>a?.art&&(/\bby\b/i.test(a.what)?plain(a.what.split(/\bby\b/i).at(-1)).includes(who):plain(a.text.slice(0,300)).includes('by '+plain(by))||plain(a.text.slice(0,300)).includes('by '+who)));
}
// fetcher: the gallery's guarded fetch, which knows only the hosts pictures are trusted from.
async function download(url,max=12e6,fetcher=fetch){
  const res=await fetcher(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
  const type=res.headers.get('content-type')?.split(';')[0];
  if(!res.ok||!['image/jpeg','image/webp','image/png'].includes(type)){await res.body?.cancel();throw Error('Picture answered '+res.status)}
  const parts=[];let size=0;
  for await(const part of res.body){size+=part.length;if(size>max)throw Error('Picture too large');parts.push(part)}
  return {data:Buffer.concat(parts),type};
}
// Answers are remembered between runs, so nothing is asked twice, each beside the words it was asked with. So the file
// tells what somebody was looking for: an answer goes after ANSWERED days, and all of them when the viewer empties it.
// fresh: a run that neither reads the file nor writes it; what it learns ends with it.
const ANSWERED=30;
function remembered(file,{fresh=false,now=Date.now}={}){
  const book=new Map(),since=new Map();let saving=null,era=0;
  const past=id=>!(now()-since.get(id)<ANSWERED*864e5);
  function save(){clearTimeout(saving);saving=null;if(!fresh)try{put(file,JSON.stringify([...book].map(([id,value])=>[id,value,since.get(id)])))}catch{}}
  // A map keeps its order: the oldest answers stand first.
  function add(id,value,at=now()){book.delete(id);book.set(id,value);since.set(id,Math.min(at,now()));if(book.size>800){const [first]=book.keys();book.delete(first);since.delete(first)}}
  function tidy(){let gone=0;for(const id of [...book.keys()])if(past(id)){book.delete(id);since.delete(id);gone++}if(gone)save()}
  // An earlier version wrote no days: such an answer is at least as old as the file.
  if(!fresh)try{const {mtimeMs}=fs.statSync(file);for(const [id,value,at] of JSON.parse(fs.readFileSync(file,'utf8')))add(id,value,Number.isFinite(at)?at:mtimeMs)}catch{}
  tidy();
  const keep=(kind,work)=>async(key,signal,order)=>{
    const id=kind+':'+key.toLowerCase().trim();
    if(book.has(id)&&!past(id))return book.get(id);
    const own=era,value=await work(key,signal,order);
    // One lone find is no choice: ask again another time.
    if(!value||Array.isArray(value)&&!value.length||value.partial)return value;
    // Asked before the viewer emptied it, answered after: that is gone too.
    if(own!==era)return value;
    add(id,value);
    saving??=setTimeout(save,1500);saving.unref?.();
    return value;
  };
  return Object.assign(keep,{book,put:add,tidy,forget(){era++;clearTimeout(saving);saving=null;book.clear();since.clear();if(file)drop(file)}});
}
// Photographs found before, whose own title names every word of the question.
function shelf(book,phrase){
  const roots=rootsOf(phrase);if(!roots.length)return [];
  const out=new Map();
  for(const [id,value] of book)if(/^(search[78]|closeup5|album2|nearest[45])/.test(id)&&Array.isArray(value))for(const p of value)if(p?.id&&p.url&&roots.every(r=>(p.title||'').toLowerCase().includes(r)))out.set(p.id,p);
  return [...out.values()].slice(0,8);
}
// Width and height from the first bytes of a JPEG, PNG or WebP file, without decoding it.
function measure(b){
  try{
    if(b[0]===0x89&&b.toString('ascii',1,4)==='PNG')return {w:b.readUInt32BE(16),h:b.readUInt32BE(20)};
    if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'){const k=b.toString('ascii',12,16);
      if(k==='VP8X')return {w:1+b.readUIntLE(24,3),h:1+b.readUIntLE(27,3)};if(k==='VP8 ')return {w:b.readUInt16LE(26)&0x3fff,h:b.readUInt16LE(28)&0x3fff};if(k==='VP8L')return {w:1+((b.readUInt32LE(21))&0x3fff),h:1+((b.readUInt32LE(21)>>14)&0x3fff)}}
    if(b[0]===0xff&&b[1]===0xd8)for(let i=2;i+9<b.length;){if(b[i]!==0xff){i++;continue}const m=b[i+1],len=b.readUInt16BE(i+2);if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m))return {w:b.readUInt16BE(i+7),h:b.readUInt16BE(i+5)};i+=2+len}
  }catch{}
  return null;
}
// The run's folder in the system's temporary one carries the number of its process, so that the next run can tell a
// folder that a crash left behind from one in use.
const RUN='flow-pictures-';
function forsaken(){
  let all=[];try{all=fs.readdirSync(tmpdir())}catch{return}
  for(const name of all){
    const pid=Number(new RegExp('^'+RUN+'(\\d+)-').exec(name)?.[1]);if(!pid||pid===process.pid)continue;
    const at=join(tmpdir(),name);
    try{
      const s=fs.lstatSync(at);if(!s.isDirectory()||process.getuid&&s.uid!==process.getuid())continue;
      let alive=true;try{process.kill(pid,0)}catch(error){alive=error.code!=='ESRCH'}
      if(!alive)fs.rmSync(at,{recursive:true,force:true});
    }catch{}
  }
}
// What a scene of this run has shown stays until the run ends, for the journey and for looking closer: on disk, at most
// this many bytes; past that the one shown longest ago goes. A journey carries 90 MB at most, so three times that is ample.
const SHOWN=300e6;
// The other files of the folder are candidates somebody looked at once. One not used for ten minutes goes; past the
// size the oldest go sooner, but never one of the last two minutes, which a model may be reading at this moment.
const ASIDE={most:150e6,idle:600000,fresh:120000};
// Downloaded pictures live in a private temporary folder for this run only.
// reach: the table of entry points with the owner's changes (entrypoints.js configure), for this run.
// extensions: the run's registry (extensions.js): the order of the picture drivers, those brought, and the settings.
function gallery({book=home('library.json'),fresh=false,also=[],guest,keys:given={},count=home('asked'),reach:table=defaults(),extensions,shownMost=SHOWN,aside=ASIDE}={}){
  afresh();passed=0;coming=[];placed=false;keys=given||{};ledger=count||null;ticket=undefined;chosen=table;
  const trusted=new Set([...reachNow().hostsOf('pictures','file'),...also]);let pictured=()=>false;
  // Picture files are fetched only from the hosts the picture drivers declared, the owner's, and those of live sources.
  const fetchFile=patient(guard(reachNow(),reachNow().table.filter(e=>e.kind==='pictures').map(e=>e.id),(...a)=>fetch(...a),h=>also.includes(h)||pictured(h)));
  // Other abilities are reached through the host only: the looks lift subjects off their backgrounds, the pages read
  // a picture a page brought along. Without them a picture simply stays whole, or such a picture is not taken.
  extensions??=extensionsOf(table);
  const lifting=extensions.use('looks','lifter'),reader=extensions.use('pages','reader'),addressOf=extensions.use('pages','address')||(()=>{throw Error('No reader of pages')});
  const files=cache(),lift=lifting?lifting():{build:()=>false,lift:async()=>false,close(){}};lift.build();
  const keep=remembered(book,{fresh}),folder=(forsaken(),fs.mkdtempSync(join(tmpdir(),RUN+process.pid+'-'))),known=new Map(),shown=new Map();
  // What a program still reads may stay (Windows): the next start takes it away (forsaken).
  const gone=()=>drop(folder);process.once('exit',gone);let shownBytes=0,swept=Date.now();
  // Pictures the viewer brought have no address to fetch them again from: they are kept apart, never pushed out by the found ones.
  let brought=0;const mine=new Map(),at=id=>known.get(id)||mine.get(id);
  const entry=p=>{
    if(mine.has(p.id))return mine.get(p.id);
    if(!known.has(p.id)){known.set(p.id,{p});
      // Only those nobody has been shown give way.
      if(known.size-shown.size>140)for(const id of known.keys())if(!shown.has(id)&&id!==p.id){known.delete(id);break}}
    return known.get(p.id);
  };
  // A larger copy is asked for first where the source may not have it; the smaller one, on a host of the same source, if it does not.
  const less=p=>{try{const a=new URL(p.less).hostname,b=new URL(p.url).hostname;return a===b||reachNow().table.some(e=>e.kind==='pictures'&&reachNow().owns(e.id,a)&&reachNow().owns(e.id,b))?p.less:null}catch{return null}};
  // Close views from the best pixels a source has. Wikimedia refuses originals to a client nobody can write to and asks
  // it to take the ready-made sizes, 3840 px at most: its originals are asked for only with the owner's contact.
  const near=closer({files,fetcher:fetchFile,download,measure,originals:contacted});
  // Films are fetched from the same hosts by the same guarded fetch. Wikimedia's take a place in its shared count, and what a
  // host asked for is written down beside that count: the next run obeys it too.
  const pause=host=>counted('films '+host),rests=new Map(),cinema=reel({folder:home('files'),fetcher:fetchFile,
    turn:url=>wiki(new URL(url).hostname)?wikimedia.late(new URL(url).host,url,AbortSignal.timeout(60000),0,{ticket:true}):undefined,
    pauses:{until:host=>Math.max(rests.get(host)||0,pause(host).read().until),rest(host,until){rests.set(host,until);pause(host).note('p',until)}}});
  // What is known of a picture's best pixels. A failure is not remembered longer than a minute.
  const bestOf=(e,usual)=>{if(e.p.own||e.p.guest||!usual)return Promise.resolve(null);if(e.best&&!(e.best.until<Date.now()))return e.best.said;
    const one=e.best={said:near.best(e.p.url,usual).catch(()=>{one.until=Date.now()+60000;return null})};return one.said};
  // Wikimedia's originals are for a client somebody can write to; without the owner's contact a ready-made copy stands for one,
  // whoever named the address and however long ago it was remembered.
  const bring=async(p,url)=>{
    const copies=contacted()?null:readymade(url,p.px||real.get(url));if(!copies)return download(url,undefined,fetchFile);
    let failed=Error('No ready-made copy of this original');for(const c of copies)try{return await download(c,undefined,fetchFile)}catch(error){failed=error;if(/answered (429|503)|asked for a pause/.test(error.message))break}
    throw failed;
  };
  const fetched=p=>files.get(p.url,p.guest?(guest??=reader?reader().picture:()=>Promise.reject(Error('No reader of pages'))):u=>bring(p,u).catch(error=>{if(!less(p))throw error;return bring(p,less(p))})).catch(error=>{
    // The large file a page links to may be too heavy or gone: the copy the page itself shows, by the same guards.
    if(!p.guest||!p.less)throw error;return files.get(p.less,guest)});
  const load=p=>{const e=entry(p);if(e.kept)try{return Promise.resolve({data:fs.readFileSync(e.kept.file),type:e.kept.type})}catch{}
    return e.load??=fetched(p).then(got=>{if(shown.has(p.id))hold(p.id,got);return got}).catch(error=>{delete e.load;throw error})};
  const written=(p,{data,type})=>{const name=join(folder,p.id.replace(/[^\w-]/g,'')+'.'+type.slice(6).replace('jpeg','jpg'));
    // The time of its last use is what it is trimmed by.
    if(fs.existsSync(name))fs.utimesSync(name,new Date(),new Date());else fs.writeFileSync(name,data);return name};
  // A shown picture stands on disk, not in memory; its place in the run's folder is not trimmed.
  function hold(id,got){
    const e=known.get(id);if(!e||e.kept)return;
    try{e.kept={file:written(e.p,got),type:got.type}}catch{return}
    delete e.load;shown.set(id,got.data.length);shownBytes+=got.data.length;
    for(const [old,n] of shown){if(shownBytes<=shownMost)break;if(old===id||!n)continue;shown.delete(old);shownBytes-=n;const o=known.get(old);known.delete(old);if(o?.kept)drop(o.kept.file)}
  }
  function show(id){const e=known.get(id);if(!e||shown.has(id))return;shown.set(id,0);e.load?.then(got=>hold(id,got),()=>{})}
  // The files of a picture begin with its name: its copy, its outlines.
  function sweep(now=Date.now()){
    swept=now;const held=new Set([...shown.keys()].map(id=>id.replace(/[^\w-]/g,'')));let all=[];
    try{all=fs.readdirSync(folder).filter(f=>!held.has(f.split('.')[0])).map(f=>{const at=join(folder,f),s=fs.statSync(at);return {at,size:s.size,used:s.mtimeMs}}).sort((a,b)=>a.used-b.used)}catch{return}
    let size=all.reduce((n,x)=>n+x.size,0);
    for(const x of all){const idle=now-x.used;if(idle<=aside.idle&&(size<=aside.most||idle<=aside.fresh))break;try{fs.rmSync(x.at);size-=x.size}catch{}}
  }
  async function file(p){
    const name=written(p,await load(p));
    if(Date.now()-swept>Math.min(60000,aside.idle))sweep();
    return name;
  }
  // An outline is kept as a file beside its picture, and is cut again if that was swept away.
  async function outlined(p,ending,...part){
    const input=await file(p),output=input+ending;
    return fs.existsSync(output)||await lift.lift(input,output,...part)?{data:fs.readFileSync(output),type:'image/png'}:null;
  }
  // The writer's order of sources for this session; what it finds is remembered apart from the usual order's.
  let rank=null;
  // The order the extensions give, with the writer's "sources" line on top of it.
  const plan=()=>{const p=extensions?.changed('pictures')?extensions.plan('pictures'):null;if(!p)return rank;return {key:p.key+(rank?'~'+rank.key:''),brought:p.brought,run:p.run,order:ids=>rank?rank.order(p.order(ids)):p.order(ids)}};
  health.out=false;health.tell=null;
  // Scenes about one animal come together: the naturalists are asked once for all of them, and not again for ten minutes.
  const herds=new Map();
  function herd(q,signal,order,wiki){
    const p=plan(),key=[wiki||q,p?.key].join('|').toLowerCase(),had=herds.get(key);if(had&&Date.now()-had.at<600000)return had.list.then(l=>l.map(x=>({...x})));
    const one={at:Date.now(),list:house('nature',q,AbortSignal.timeout(20000),order,p,wiki)};herds.set(key,one);if(herds.size>40)herds.delete(herds.keys().next().value);
    const gone=()=>{if(herds.get(key)===one)herds.delete(key)};one.list.then(l=>{if(!l.length)gone()},gone);return one.list.then(l=>l.map(x=>({...x})));
  }
  return {async search(phrase,signal,order,wiki){
      if(wiki)phrase+='\t'+wiki;const r=plan(),{answered,failed}=health,list=await (r?keep('search8~'+r.key,(k,s,o)=>search(k,s,o,r)):keep('search8',search))(phrase,signal,order);
      if(!list?.length&&health.failed>failed&&health.answered===answered)lost();
      return list;
    },
    // tell(true) when no picture source can be reached, tell(false) when one answers again.
    outage(tell){health.tell=tell;if(health.out)tell(true)},steer(r){rank=r||null;afresh()},passed(id,next=[],films=[]){const moved=passed!==id||String(coming)!==String(next)||String([...filming])!==String(films);passed=id;coming=next;filming=new Set(films);placed=true;if(moved)for(const wake of waking)wake()},
    // Is this article about that very work of that maker, and does it show it?
    own:(a,title,by)=>!!(a?.art&&a.image&&title&&by&&about(a,title,by)),
    // The pictures of `found` could not be fetched: the same search again, without the sources that deliver from there.
    async next(phrase,found,signal,order){
      const hosts=[...new Set(found.map(p=>{try{return new URL(p.url).hostname}catch{return ''}}))],down=id=>hosts.some(h=>reachNow().owns(id==='wikipedia'?'commons':id,h,'file')),tried=new Set(found.map(p=>p.id));
      return (await search(phrase,signal,order,plan(),down)).filter(p=>!tried.has(p.id));
    },reach:table,intro,credited,credit,shelf:phrase=>shelf(keep.book,phrase),closeup:keep('closeup5',closeup),article:keep('article5',article),async work(key,signal,order=0,lang){
      const a=await keep('work4',work)(key,signal,order);if(!a?.image)return a;sized(a.image);
      // A small copy is looked for larger in the other editions once per article; the answer is remembered too.
      const larger=extensions?.value('pictures','larger')??900,other=await keep(larger===900?'edition1':'edition1~'+larger,(t,s,o)=>edition(a,lang,s,o,larger))(a.title,signal,order).catch(()=>null);
      return other?.url?{...a,image:sized(other)}:a;
    },async oeuvre(by,signal,order=0){const list=await keep('oeuvre3',oeuvre)(by,signal,order);for(const a of list)for(const k of [a.title,a.title+'\t'+by])keep.put('work4:'+k.toLowerCase().trim(),a);return list},album:keep('album2',album),
    // Moving pictures for the words of a scene: candidates like those of search(), each with its film beside its still.
    // What is remembered was sifted by the limits of its time, so they are part of its name.
    films:(phrase,signal,order,wiki)=>{const long=extensions?.value('pictures','minLong')??1100,short=extensions?.value('pictures','minShort')??600;
      return keep('films3~'+long+'x'+short,(k,s,o)=>films(k,s,o,{long,short}))(wiki?phrase+'\t'+wiki:phrase,signal,order)},
    // The film of one of them, {file,type,bytes}: a file on this disk, fetched once. It throws with the reason (film.js NoFilm).
    film:async id=>{const p=at(id)?.p;if(!p?.film||!p.clip)throw new NoFilm('This picture has no film',404);return cinema.get(p.clip,p.film)},
    nearest:keep('nearest5',nearest),lead:async(phrase,wiki,signal,order)=>leadOf(await keep('article5',article)(wiki,signal,order),phrase,wiki),archive:keep('archive3',commons),house:(name,q,signal,order,wiki)=>name==='nature'?herd(q,signal,order,wiki):house(name,q,signal,order,plan(),wiki),
    // Whether an article is about a creature, by its scientific name; and whether little is left of Wikimedia's minute.
    creature:(wiki,signal,order)=>keep('article5',article)(wiki,signal,order).then(a=>latinIn(a?.text)),short:()=>wikipedia.left()<=KEPT,file,
    // A collection's picture of the very work, by its title and its maker.
    names:(p,title,by)=>{const t=plain(title),n=plain(p.title),who=plain(by).split(' ').at(-1);return !!t&&(n===t||n.startsWith(t+' ')||t.startsWith(n+' ')&&n.length>6)&&(!who||plain(p.author+' '+p.title).includes(who))},
    share(p){const e=entry(p);show(p.id);if(p.flat)e.p.flat=true;const {url,less,px,sure,cats,later,clip,...rest}=p;
      // What an earlier version kept of a caption beside the name goes by the rule of today (creator).
      return rest.author&&/^https:\/\/commons\.wikimedia\.org\//.test(rest.href||'')?{...rest,author:creator(rest.author)}:rest},
    // A sheet that stands whole: nothing is lifted off it, and it has no depth.
    flat:id=>!!at(id)?.p.flat,
    // How large a downloaded picture really is: pages often bring only thumbnails.
    size(file){try{const fd=fs.openSync(file,'r'),b=Buffer.alloc(65536);const n=fs.readSync(fd,b,0,b.length,0);fs.closeSync(fd);return measure(b.subarray(0,n))}catch{return null}},
    address:id=>at(id)?.p,
    stored:p=>files.has(p.url),
    // A picture the viewer brought: its bytes are all there is. It is theirs, so it has no title, author, licence or
    // page; nothing is ever fetched for it, and it lives for this run only, in its private folder.
    // clear: the same picture as a PNG with its own outline, for the page alone; the writers get the one over white.
    clear:id=>mine.get(id)?.clear||null,
    bring({type,data,clear}){
      const id='own'+createHash('sha1').update(data).digest('hex').slice(0,21);
      if(!mine.has(id)){mine.set(id,{bytes:data.length+(clear?.length||0),p:{id,own:true},...(clear?{clear:{type:'image/png',data:clear}}:{}),load:Promise.resolve({type,data})});brought+=mine.get(id).bytes;
        // Theirs live in memory, within a hundred megabytes; past that the one brought longest ago goes.
        for(const [old,e] of mine){if(brought<=100e6||old===id)break;mine.delete(old);brought-=e.bytes}}
      return id;
    },
    // Any picture must come from a host that the owner or the library trusts.
    // One that a page brought along is fetched by the rules of the open web.
    adopt(p){const u=new URL(p.url);if(p.guest){addressOf(p.url);entry(p);show(p.id);return p.id}if(u.protocol!=='https:'||!trusted.has(u.hostname)&&!pictured(u.hostname))throw Error('Untrusted picture host');entry(p);show(p.id);return p.id},
    trust(test){pictured=test},
    // Whether this computer can lift a subject off its background by itself.
    cuts:()=>lift.build(),
    // Why not, where the owner can change that.
    uncut:()=>lift.why,
    name:nameOf,
    get:id=>at(id)?load(at(id).p):null,
    // A copy for looking closely: twice the usual width where the library keeps
    // one; otherwise the usual one.
    large(id){
      const e=at(id);if(!e)return null;
      // A still is no larger anywhere than its film.
      if(e.p.film)return load(e.p);
      let u;try{u=new URL(e.p.url)}catch{return load(e.p)}
      const big=/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)&&/\/thumb\/.+\/\d+px-[^/]+$/.test(u.pathname)?u.origin+u.pathname.replace(/\d+px-(?=[^/]*$)/,'3840px-')
        :/\/full\/!?\d+,\d*\/0\/default\.jpg$/.test(u.pathname)?u.href.replace(/\/full\/!?\d+,\d*\//,'/full/!2560,2560/'):null;
      if(!big||big===e.p.url)return load(e.p);
      return e.large??=files.get(big,v=>download(v,undefined,fetchFile)).catch(()=>load(e.p));
    },
    // One part of a picture, looked at closely: {data,type,part,long}, from the best pixels the source has and never
    // enlarged. wanted: its long side in screen pixels. part: where the part lies in the file that is given (all of it, if
    // the source cut it); long: how many real pixels its long side has, for the caller to judge. Its author, licence and
    // link are those of the picture itself (address).
    async view(id,part,wanted){
      const e=at(id);if(!e)return null;
      const as=f=>{const m=measure(f.data);return {...f,part,long:m?longOf(m,part):0}},usual=await load(e.p),have=as(usual),n=wantedOf(wanted);
      // What is here already may be enough. Only a service can tell that its usual copy was not enlarged.
      const best=!e.p.own&&(have.long<n||/\/full\/[^/]+\/0\/default\.jpg$/.test(e.p.url))?await bestOf(e,measure(usual.data)):null;
      const got=best&&await near.view(best,part,n).catch(()=>null);
      if(got&&(best.service||got.long>have.long))return got;
      if(have.long>=n)return have;
      const large=as(await this.large(id));return large.long>have.long?large:have;
    },
    // How many pixels the largest copy has that a close view can be cut from: how closely a part can be looked at.
    async sharp(id){
      const e=at(id);if(!e)return null;
      const best=await bestOf(e,measure((await load(e.p)).data)),top=best&&(best.service?best:best.list.at(-1));
      if(top)return {w:top.w,h:top.h};
      const got=await this.large(id);return got?measure(got.data):null;
    },
    async mask(id,part){
      const e=at(id);
      if(!e||e.p.flat)return null;
      // Only what stands in one area of the picture.
      if(part){const k=part.map(v=>v.toFixed(3)).join(',');e.parts??=new Map();if(e.parts.size>12)e.parts.clear();
        if(!e.parts.has(k))e.parts.set(k,outlined(e.p,'.'+k.replace(/[,.]/g,'')+'.png',part).catch(()=>null));
        return e.parts.get(k)}
      return e.mask??=outlined(e.p,'.mask.png').catch(()=>null);
    },
    // The answers of past searches: those too old go, or all of them, the file too.
    tidy:keep.tidy,forget:keep.forget,
    close(){lift.close();process.off('exit',gone);gone()}
  };
}
// Tests keep their own count of questions, or none.
const counting=dir=>{ledger=dir||null};
export {gallery,remembered,search,article,download,photo,service,wikimediaMost,shelf,about,measure,wikimedia,counting,houses,stock,library,commons,films,leads,album,logos};
