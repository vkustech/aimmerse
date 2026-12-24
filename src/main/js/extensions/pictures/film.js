// Moving pictures: a few seconds of real footage, silent on the screen, each a picture like any other (its still, author,
// licence and page) that has a film besides. This file knows which films fit, keeps their files on disk and hands them out;
// it asks nobody by itself: the library gives its guarded fetch and its place in the line of Wikimedia's shared count.
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
// Seconds: shorter than two is a twitch, longer than forty is a story with a beginning, not a motion that can loop.
const SHORT=2,LONG=40;
// Bytes of one film. The heaviest 480p copy of forty seconds in the survey of December 2026 had 6 MB, so 12 MB leaves
// room for restless water and leaves; on a line of 20 Mbit/s that is five seconds, while the still stands in its place.
const HEAVIEST=12e6;
// A sharper copy than the smallest is taken only up to this weight: about two and a half seconds on the same line.
const LIGHT=6e6;
// The least short side in pixels: below it a film is a smear in a frame made for photographs.
const LEAST=480;
// Films kept on disk. They lie among the picture files, whose folder holds 500 MB: twelve of the heaviest take 144 MB, less
// than a third of it, and at the usual 3 MB far less. A run shows few films, so twelve are the ones seen lately.
const KEPT=12;
const types={webm:'video/webm',mp4:'video/mp4'};
// Licences the product shows pictures under, by name: a film whose licence is unknown, non-commercial or forbids changes
// is left out. (A still may stand without its licence until it is told; a film never does.)
const free=text=>{const t=String(text||'').trim();return /^(CC0|CC[ -]BY([ -]SA)?([ -]\d|$)|public domain|PD\b|GFDL|Attribution$|No restrictions$|FAL$)/i.test(t)&&!/\b(NC|ND)\b/i.test(t)};
// Made by a model: footage of nothing that ever was. The stream shows real things.
const invented=/\b(AI[- ]generated|generative AI|made with AI|(by|with) (Google )?(Veo|Sora|Runway|Midjourney|Kling|Stable (Video )?Diffusion))\b/i;
// The copy to fetch, of those the archive made ready (a program is refused originals): the sharpest one up to LIGHT, or the
// lightest there is. Its weight is reckoned from the rate the archive names, which on a file fetched for the survey was
// right to half a percent.
function copyOf(derivatives,seconds){
  const list=(derivatives||[]).map(d=>{
    if(!/^\d+p\.\w+\.webm$/.test(d?.transcodekey||'')||!/^video\/webm/.test(d.type||''))return;
    const width=Number(d.width),height=Number(d.height),bytes=Math.round(Number(d.bandwidth)*seconds/8);let url;try{url=new URL(d.src);url.search=''}catch{return}
    return Math.min(width,height)>=LEAST&&bytes>0&&bytes<=HEAVIEST?{url:url.href,width,height,bytes,kind:'webm'}:undefined;
  }).filter(Boolean).sort((a,b)=>a.bytes-b.bytes);
  return list.filter(c=>c.bytes<=LIGHT).at(-1)||list[0]||null;
}
// What the archive says of a video file -> {film,clip}: what the page is told of the film, and where it lies; or null.
function filmOf(info,cats=''){
  const seconds=Number(info?.duration);
  if(!(seconds>=SHORT&&seconds<=LONG)||!free(info.extmetadata?.LicenseShortName?.value)||invented.test(cats))return null;
  const c=copyOf(info.derivatives,seconds);if(!c)return null;
  const {url,...rest}=c;return {film:{seconds:Math.round(seconds*10)/10,...rest},clip:url};
}
// Why there is no film. status: what a route answers; seconds: how long its host asked to be left alone.
class NoFilm extends Error{constructor(why,status=502,seconds){super(why);this.status=status;this.seconds=seconds}}
const begins={webm:b=>b.length>4&&b.readUInt32BE(0)===0x1a45dfa3,mp4:b=>b.length>12&&b.toString('latin1',4,8)==='ftyp'};

// folder: where the files lie. fetcher: the guarded fetch. turn(url,signal): waits for a place in the count of the host, where it
// has one. pauses: {until(host),rest(host,until)}, what hosts asked for, also in an earlier run.
function reel({folder,fetcher,turn=async()=>{},pauses,kept=KEPT,heaviest=HEAVIEST,now=Date.now}){
  const under=new Map(),refused=new Map(),until=new Map();
  pauses??={until:host=>until.get(host)||0,rest:(host,t)=>until.set(host,t)};
  const nameOf=(url,kind)=>join(folder,'film-'+createHash('sha1').update(url).digest('hex')+'.'+kind);
  function trim(but){
    let all=[];try{all=fs.readdirSync(folder).filter(f=>/^film-[0-9a-f]{40}\.(webm|mp4)$/.test(f)).map(f=>({f:join(folder,f),at:fs.statSync(join(folder,f)).mtimeMs}))}catch{return}
    // Whoever is reading one that goes still has it open, and reads it to its end.
    for(const x of all.filter(x=>x.f!==but).sort((a,b)=>b.at-a.at).slice(kept-1))try{fs.rmSync(x.f)}catch{}
  }
  const here=(file,kind)=>{try{const s=fs.statSync(file);if(!s.isFile()||!s.size)return null;fs.utimesSync(file,new Date(),new Date());return {file,type:types[kind],bytes:s.size}}catch{return null}};
  const paused=host=>{const left=pauses.until(host)-now();if(left>0)throw new NoFilm(host+' asked for a pause',503,Math.ceil(left/1000))};
  async function bring(url,film,file){
    const host=new URL(url).host;paused(host);
    try{await turn(url)}catch(error){throw new NoFilm('No turn for this film: '+error.message,503)}
    // While it stood in the line the host may have asked for a pause.
    paused(host);
    // Said once, a refusal is not asked for again in this run; a line that broke may be tried after a minute.
    const no=(why,time=Infinity)=>{refused.set(url,{until:now()+time,why});if(refused.size>200)refused.delete(refused.keys().next().value);return new NoFilm(why)};
    const signal=AbortSignal.timeout(45000);let res;
    try{res=await fetcher(url,{signal,redirect:'error'})}
    // The guarded fetch keeps to a pause of its own accord, too: one that a picture from the same host was told of.
    catch(error){if(/asked for a pause/.test(error.message))throw new NoFilm(error.message,503);throw /not declared|redirects/.test(error.message)?no(error.message):no('The film did not come: '+error.message,60000)}
    const leave=async error=>{await res.body?.cancel().catch(()=>{});return error};
    if(res.status===429||res.status===503){
      const s=res.headers.get('retry-after'),asked=Number(s)||(Date.parse(s||'')-now())/1000||0,seconds=Math.min(86400,Math.max(45,Math.ceil(asked)));
      pauses.rest(host,now()+seconds*1000);throw await leave(new NoFilm(host+' asked for a pause',503,seconds));
    }
    if(res.status!==200)throw await leave(no('The film was answered with '+res.status));
    if(res.headers.get('content-type')?.split(';')[0]!==types[film.kind])throw await leave(no('What came is no film'));
    if(Number(res.headers.get('content-length'))>heaviest)throw await leave(no('The film is too large'));
    const parts=[];let size=0;
    // The length a server names may be wrong or missing: what comes is counted as well, and cut off at the cap.
    try{for await(const part of res.body){size+=part.length;if(size>heaviest)break;parts.push(part)}}catch(error){throw no('The film broke off: '+error.message,60000)}
    if(size>heaviest)throw no('The film is too large');
    const data=Buffer.concat(parts);if(!begins[film.kind](data))throw no('What came is no film');
    const part=file+'.'+process.pid+'.'+randomBytes(4).toString('hex')+'.part';
    try{fs.mkdirSync(folder,{recursive:true,mode:0o700});fs.writeFileSync(part,data,{mode:0o600,flag:'wx'});fs.renameSync(part,file)}catch(error){fs.rmSync(part,{force:true});throw new NoFilm('The film cannot be kept: '+error.code)}
    trim(file);return {file,type:types[film.kind],bytes:data.length};
  }
  // {file,type,bytes} of a film, fetched on first use; two who want it at once share one download. A film over a cap is
  // never asked for. What is wrong is thrown as NoFilm.
  async function get(url,film){
    if(!url||!film||!Object.hasOwn(types,film.kind))throw new NoFilm('There is no film',404);
    if(!(film.seconds<=LONG)||!(film.bytes<=heaviest))throw new NoFilm('The film is too large');
    const file=nameOf(url,film.kind),had=here(file,film.kind);if(had)return had;
    const no=refused.get(url);if(no?.until>now())throw new NoFilm(no.why);
    if(!under.has(url))under.set(url,bring(url,film,file).finally(()=>under.delete(url)));
    return under.get(url);
  }
  return {get,has:(url,film)=>fs.existsSync(nameOf(url,film?.kind))};
}
// The bytes a browser asks for ("bytes=0-", "bytes=500-999", "bytes=-500"): {start,end}; null for the whole file (no range,
// one that is not understood, or several at once, all of which a server may answer whole); false where nothing lies there.
function rangeOf(header,size){
  const m=/^bytes=(\d*)-(\d*)$/.exec(String(header||'').trim());if(!m||!m[1]&&!m[2])return null;
  if(!m[1]){const n=Number(m[2]);return n>0&&size>0?{start:Math.max(0,size-n),end:size-1}:false}
  const start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),size-1):size-1;
  if(m[2]&&Number(m[2])<start)return null;
  return start<size?{start,end}:false;
}
export {reel,filmOf,copyOf,free,rangeOf,NoFilm,SHORT,LONG,HEAVIEST,LIGHT,LEAST,KEPT};
