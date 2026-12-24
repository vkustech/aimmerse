// Before a mechanism is built, the real thing is looked at: photographs and
// diagrams are gathered and studied, the mechanism is built from the study,
// drawn, and compared with the pictures again. A mechanism that cannot be
// recognised is never shown: a labelled photograph is shown instead.
import fs from 'node:fs';
import {join,resolve as absolute} from 'node:path';
import {createHash} from 'node:crypto';
import {rows} from '../../../core/rows.js';
import kit from './mechanism.cjs';
import * as voices from './mechanisms.voices.js';
import {home} from '../../../core/home.js';
import {extensionsOf} from '../../../core/extensions.js';
import {defaults} from '../../../core/entrypoints.js';
import {guard} from '../../../core/net.js';
import {creator} from '../../../core/plain.js';
const headers={'User-Agent':'FlowChannel/0.1 (local interactive viewer; Node.js)'};
const clean=(s,max=200)=>String(s||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const slug=s=>clean(s,80).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'thing';
// Wikipedia is asked through the one line the whole program shares, with its
// count per minute and its pauses; studies wait behind the pictures on screen.
// Every answer is kept on disk. Switched off by the owner, it answers nothing.
function wikipedia(folder,reach=defaults()){
  // The line is the pictures extension's own; it is reached through the host (extensions.js use), never imported.
  const shared=extensionsOf(reach).use('pictures','line');
  const file=join(folder,'wikipedia.json');let book;try{book=new Map(JSON.parse(fs.readFileSync(file,'utf8')))}catch{book=new Map()}
  const save=()=>{try{fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(file,JSON.stringify([...book].slice(-400)))}catch{}};
  return function ask(params,signal){
    if(!reach.on('wikipedia')||!shared)return Promise.resolve(null);
    const url=reach.entry('wikipedia','api')+'?'+new URLSearchParams({format:'json',formatversion:'2',origin:'*',maxlag:'5',...params});
    if(book.has(url))return Promise.resolve(book.get(url));
    return shared(url,signal,1e6).then(body=>{if(body){book.set(url,body);save()}return body});
  };
}
// The article about the thing, as plain text, and its diagrams with authors.
async function wiki(ask,subject,signal,request='',reach=defaults()){
  const wanted=String(request).toLowerCase().split(/[^a-z]+/).filter(w=>w.length>3);
  const found=await ask({action:'query',list:'search',srsearch:subject,srlimit:'1',srnamespace:'0'},signal);
  const title=found?.query?.search?.[0]?.title;if(!title)return null;
  const page=(await ask({action:'query',prop:'extracts|images|pageprops',explaintext:'1',exsectionformat:'plain',titles:title,imlimit:'40'},signal))?.query?.pages?.[0];
  if(!page?.extract)return null;
  const names=(page.images||[]).map(i=>i.title).filter(t=>/\.(svg|png|jpe?g)$/i.test(t)&&!/logo|icon|commons-|wiktionary|question|edit|symbol|flag|portal|wikiquote/i.test(t));
  // Diagrams first: they show what a photograph cannot.
  const rank=t=>-.6*wanted.filter(w=>t.toLowerCase().includes(w)).length+(/diagram|cutaway|cross|section|exploded|schem|scheme|parts|inside|working|principle|labell?ed|animation|cycle/i.test(t)?0:1)+(/\.svg$/i.test(t)?0:.5);
  const chosen=names.sort((a,b)=>rank(a)-rank(b)).slice(0,6);
  let media=[];
  if(chosen.length){
    const info=await ask({action:'query',prop:'imageinfo',iiprop:'url|extmetadata|size|mime',iiurlwidth:'900',titles:chosen.join('|')},signal).catch(()=>null);
    // Commons serves thumbnails from two hosts; tracking parameters are left off.
    media=(info?.query?.pages||[]).map(p=>{const i=p.imageinfo?.[0],m=i?.extmetadata||{};return i&&{title:clean(p.title.replace(/^File:/,'').replace(/\.\w+$/,''),90),url:String(i.thumburl||i.url).split('?')[0],page:i.descriptionurl,
      author:creator(m.Artist?.value),license:clean(m.LicenseShortName?.value,30)||'see Commons',diagram:rank(p.title)<1,source:'wikimedia'}}).filter(x=>x&&/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(x.url)&&/\.(png|jpe?g)$/i.test(x.url));
    media.sort((a,b)=>rank(a.title)-rank(b.title));
  }
  return {title:page.title,href:reach.link('wikipedia','page',{id:page.pageid}),text:page.extract.slice(0,9000),media};
}
// fetcher: the study's guarded fetch, which knows only the hosts the picture drivers declared.
async function download(url,max=8e6,fetcher=fetch){
  const res=await fetcher(url,{signal:AbortSignal.timeout(15000),redirect:'error',headers});
  const type=res.headers.get('content-type')?.split(';')[0];
  if(!res.ok||!['image/jpeg','image/webp','image/png'].includes(type)){await res.body?.cancel();throw Error('Picture answered '+res.status)}
  const parts=[];let size=0;
  for await(const part of res.body){size+=part.length;if(size>max)throw Error('Picture too large');parts.push(part)}
  return {data:Buffer.concat(parts),type};
}
function one(text){let v;rows({row(x){v??=x}}).write(String(text||''));return v}
// What a mechanism was built after. Pictures of one author are named once; where nobody is named, that is said, and a
// library is never put in the author's place.
const creditOf=kept=>'After '+[...new Map(kept.map(r=>[r.author||r.url,r])).values()].slice(0,3).map(r=>(r.source==='wikimedia'?'a diagram':'a photograph')+(r.author?' by '+r.author:', author not named')+(r.license?' ('+r.license+')':'')).join(', ');
// models: from models.js. pictures: {search(phrase)} from pictures.js, polite and cached.
// render(text,shots): draws the mechanism off screen and gives the path of a picture.
// reach: the table of entry points with the owner's changes (entrypoints.js).
function studio({models,pictures,render,folder=home('mechanisms'),names={},debug=false,rounds=2,ask:asked,reach=defaults()}={}){
  const look=models.role({name:'study',model:()=>names.eye||'gpt-6.1-terra',system:voices.study});
  const judge=models.role({name:'judge',model:()=>names.eye||'gpt-6.1-terra',system:voices.compare});
  const builder=models.role({name:'build',model:()=>names.hand||'gpt-6.2-sol',system:voices.builder,effort:'medium'});
  // Corrections are smaller decisions: answered sooner, with less thought.
  const fixer=models.role({name:'fix',model:()=>names.hand||'gpt-6.2-sol',system:voices.builder});
  const ask=asked||wikipedia(folder,reach),files=join(folder,'refs'),net=guard(reach,reach.table.filter(e=>e.kind==='pictures').map(e=>e.id),(...a)=>fetch(...a));
  const log=(...a)=>{if(debug)console.log('study:',...a)};
  async function keep(p){
    const name=join(files,createHash('sha1').update(p.url).digest('hex').slice(0,20)+'.'+(p.url.match(/\.(png|webp)(\?|$)/i)?.[1]||'jpg'));
    if(!fs.existsSync(name)){const {data}=await download(p.url,undefined,net);fs.mkdirSync(files,{recursive:true});fs.writeFileSync(name,data)}
    return {...p,file:name};
  }
  // Up to four pictures: photographs from Openverse, diagrams from the article. Asked behind every picture of a scene
  // (1e6), like the article: a study must not use up the minute's questions while the viewer waits for a photograph.
  async function gather(subject,signal,onReference,request=''){
    const queries=[subject,subject+' mechanism',subject+' cutaway'].slice(0,3);
    const photos=(async()=>{
      const seen=new Set(),list=[];
      for(const q of queries.slice(0,2)){
        for(const p of await pictures.search(q,signal,1e6).catch(()=>[]))if(!seen.has(p.id)){seen.add(p.id);list.push({...p,source:'openverse'})}
        if(list.length>=4)break;
      }
      const got=[];
      for(const p of list.slice(0,4)){if(got.length>=2)break;const k=await keep(p).catch(()=>null);if(k){got.push(k);if(got.length===1)onReference?.(k)}}
      return got;
    })();
    const article=wiki(ask,subject,signal,request,reach).catch(error=>{log('wikipedia',error.message);return null});
    const [p,a]=await Promise.all([photos,article]);
    const diagrams=[];for(const m of a?.media||[]){if(diagrams.length>=4-Math.min(2,p.length))break;const k=await keep(m).catch(()=>null);if(k)diagrams.push(k)}
    return {pictures:[...p,...diagrams].slice(0,4),article:a};
  }
  const cacheFile=subject=>join(folder,slug(subject)+'.json');
  // Subjects match loosely, but never to another machine: the thing itself must
  // agree, and every word that sets it apart. "burr grinder" and "a coffee
  // grinder cut open" are the stored grinder; an angle grinder is not.
  const nameOf=t=>{const s=clean(t.split(':')[0],200).replace(/^\s*(an?|the)\s+/i,'');return clean(s.split(/[,;(]|\s(?:cut|cutaway|shown|showing|turning|rotating|running|moving|working|opened|with|under|while|that|which|whose|in|of|from|at|on|and|is|seen)\s?/i)[0],60)||clean(t,60)};
  const plain=new Set(['mechanism','set','system','assembly','unit','train','stage','device','machine','section','simple','typical','modern','basic','real','mechanical','electric','swiss','the','how','does','work','inside','one']);
  const alike={gearbox:'gear',gearing:'gear',gearset:'gear',epicyclic:'planetary',wristwatch:'watch',clockwork:'watch'},generic=new Set(['gear','engine','lock','pump','valve','motor','press','drive']);
  const words=t=>clean(t,80).toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(' ').map(w=>w.length>3?w.replace(/ies$/,'y').replace(/([^s])s$/,'$1'):w).map(w=>alike[w]||w).filter(w=>w.length>2&&!plain.has(w));
  function matches(asked,stored){
    const want=words(nameOf(asked)),have=words(stored),thing=have.at(-1);
    if(!want.length||want.at(-1)!==thing||want.some(w=>!have.includes(w)))return 0;
    if(want.length===1&&have.length>1&&generic.has(thing))return 0;
    return want.length;
  }
  function cached(subject){
    const read=f=>{try{const c=JSON.parse(fs.readFileSync(f,'utf8'));return c.approved?c:null}catch{return null}};
    const exact=read(cacheFile(nameOf(subject)));if(exact)return exact;
    let best=null,score=0;
    for(const f of (()=>{try{return fs.readdirSync(folder).filter(f=>f.endsWith('.json')&&!['wikipedia.json','openverse.json'].includes(f))}catch{return []}})()){
      const c=read(join(folder,f));if(!c)continue;
      const v=matches(subject,c.subject);if(v>score){score=v;best=c}
    }
    return best;
  }
  // request: "name: what to show, how it moves, what to open".
  async function make(request,{language='en',signal,onReference=()=>{},onText=()=>{},onStage=()=>{}}={}){
    const subject=nameOf(request),t0=Date.now(),times={};
    const done=cached(subject);if(done){onStage('cached');return {...done,cached:true}}
    const mark=k=>{times[k]=Date.now()-t0;onStage(k)};
    // 1. Look at the real thing.
    const {pictures:refs,article}=await gather(subject,signal,onReference,request);mark('references');
    log(subject,'references',refs.map(r=>r.source+': '+r.title));
    const images=list=>list.map(r=>({type:'localImage',path:r.file}));
    let study=null;
    if(refs.length||article){
      const answer=await look.ask([{type:'text',text:JSON.stringify({subject,request,pictures:refs.map((r,i)=>({n:i+1,title:r.title,kind:r.source==='wikimedia'?'diagram or picture from the article':'photograph'})),article:article?.text.slice(0,6000)||'(none)'})},...images(refs)],{signal,status:()=>{}});
      study=one(answer);
    }
    mark('study');
    const kept=(Array.isArray(study?.keep)?study.keep:refs.map((_,i)=>i+1)).map(n=>refs[n-1]).filter(Boolean);
    // The backdrop is shown, so it carries its author and licence, from Openverse or Commons.
    const back=Number.isInteger(study?.backdrop)&&refs[study.backdrop-1]?.license?refs[study.backdrop-1]:null;
    const box=Array.isArray(study?.box)&&study.box.length===4&&study.box.every(v=>Number.isFinite(v)&&v>=0&&v<=1000)?study.box.map(v=>v/1000):null;
    const view=Array.isArray(study?.view)&&study.view.length===2&&study.view.every(Number.isFinite)?[Math.max(-180,Math.min(180,study.view[0])),Math.max(-89,Math.min(89,study.view[1]))]:null;
    log('study',JSON.stringify(study).slice(0,400));
    // 2. Build, correct what code finds, draw, compare with the pictures.
    let text='',facts=[],verdict=null,pictureOf=[],tries=0;
    const findings=[],drafts=[];
    const brief=JSON.stringify({request,language,study:study||'(no references were found: build from knowledge)',seenFrom:view?{yaw:view[0],pitch:view[1]}:undefined});
    async function build(extra){
      tries++;let out='';
      const input=[{type:'text',text:(extra?extra+'\n\n':'')+'Build: '+brief+(kept.length?'\nThe pictures you were studied from follow.':'')},...(extra?[]:images(kept))];
      const whole=await (extra?fixer:builder).ask(input,{signal,text:d=>{out+=d;onText(d,tries)}});if(!out)out=String(whole||'');
      out=out.replace(/^```\w*\n?|```\s*$/gm,'').trim();drafts.push(out);return out;
    }
    const checkOf=t=>{try{const m=kit.build(t);return {model:m,facts:kit.check(m)}}catch(error){return {facts:['The description could not be read: '+error.message]}}};
    text=await build();mark('build');
    for(let fix=0;fix<2;fix++){
      ({facts}=checkOf(text));if(!facts.length)break;
      log('facts',facts.join(' | '));
      text=await build('Your description:\n'+text+'\n\nCode found these facts. Correct them and reply with the whole corrected description:\n- '+facts.slice(0,12).join('\n- '));mark('fix'+(fix+1));
    }
    ({facts}=checkOf(text));
    // Parts running through each other, locked trains or jammed links are never shown.
    const serious=list=>list.filter(x=>/pass through|locks|cannot mesh|cannot both mesh|jams|would have to stretch|could not be read|no parts/.test(x));
    let best=null,round=0;
    for(;round<=rounds;round++){
      if(!render||!refs.length)break;
      const shot=absolute(await render(text,{view,round}));pictureOf.push(shot);mark('render'+round);
      const answer=await judge.ask([{type:'text',text:JSON.stringify({subject,request,references:kept.length,note:'The first pictures are the references. The last picture is the mechanism, drawn from two sides, one of them cut open, at two moments.'})},...images(kept),{type:'localImage',path:shot}],{signal,status:()=>{}});
      verdict=one(answer)||{recognisable:'unclear',score:0};findings.push(verdict);mark('compare'+round);
      log('verdict',JSON.stringify(verdict).slice(0,300));
      const score=Number(verdict.score)||0,clean=!serious(facts).length;
      if(verdict.recognisable==='yes'&&clean&&(!best||score>best.score))best={text,score,verdict,facts};
      // Approved from 8; a 7 with a list of defects uses the next round.
      if(verdict.recognisable==='yes'&&score>=8&&clean||round===rounds)break;
      text=await build('Your description:\n'+text+'\n\nA reviewer compared a drawing of it with pictures of the real thing and found:\n'+JSON.stringify(verdict)+(facts.length?'\nCode also found:\n- '+facts.slice(0,10).join('\n- '):'')+'\nCorrect all of it and reply with the whole corrected description.');mark('rebuild'+(round+1));
      ({facts}=checkOf(text));
      if(serious(facts).length){text=await build('Your description:\n'+text+'\n\nCode found these facts. Correct them and reply with the whole corrected description:\n- '+facts.slice(0,12).join('\n- '));({facts}=checkOf(text))}
    }
    if(best){text=best.text;facts=best.facts;verdict=best.verdict}
    // approved: 8 or more; best: a clean 7 when nothing better came out; otherwise
    // the labelled photograph is shown instead.
    const status=best?.score>=8?'approved':best?.score>=7?'best':!render&&!serious(facts).length?'unjudged':'rejected';
    const approved=status!=='rejected';
    const note=status==='best'?'Nothing better came out: '+best.score+' of 10 after '+Math.min(round+1,rounds+1)+' comparisons; still wrong: '+(Array.isArray(best.verdict.wrong)?best.verdict.wrong.slice(0,3).join('; '):''):status==='rejected'?'Not recognisable after '+findings.length+' comparisons'+(serious(facts).length?'; code still finds: '+serious(facts).slice(0,3).join('; '):''):'';
    const credit=kept.length?creditOf(kept):'From general knowledge; no reference pictures were found';
    const marks=(Array.isArray(study?.marks)?study.marks:[]).slice(0,5).map(m=>({at:Array.isArray(m?.at)?m.at.map(v=>v/1000):null,text:clean(m?.text,40)})).filter(m=>m.at&&m.text);
    const result={subject,request,text,facts,approved,status,note,credit,verdict,findings,times,tries,drafts,
      references:refs.map(({file,...r})=>r),article:article&&{title:article.title,href:article.href},
      backdrop:back&&{...(({file,...r})=>r)(back),box,view,marks},pictures:pictureOf,made:new Date().toISOString(),
      fallback:approved?null:back?{photo:(({file,...r})=>r)(back),marks}:null};
    mark('done');
    if(approved)try{fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(cacheFile(subject),JSON.stringify(result))}catch{}
    return result;
  }
  const ready=()=>{try{return fs.readdirSync(folder).filter(f=>f.endsWith('.json')&&!['wikipedia.json','openverse.json'].includes(f)).map(f=>{try{const c=JSON.parse(fs.readFileSync(join(folder,f),'utf8'));return c.approved&&c.subject}catch{return null}}).filter(Boolean).slice(0,40)}catch{return []}};
  return {make,cached,ready,gather,warm(){look.warm();builder.warm();fixer.warm();judge.warm()}};
}
export {studio,wiki,wikipedia,slug,creditOf};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='mechanisms',kind='model',calls={studio};
export const declares=[];
