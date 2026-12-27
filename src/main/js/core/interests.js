// What the viewer cares about, kept between runs (interests.json in the data folder): a short list of subjects in plain
// words, each with a weight and the day it was last fed. It is the viewer's: the settings show it, any of it can be
// forgotten, and the whole can be switched off. It goes to the writers as a few words beside the viewer's screen and
// pace (channel.js) and nowhere else: not to a log, not to a saved journey, not to any service.
import fs from 'node:fs';
import {dirname} from 'node:path';
import {pack} from './reserve.js';
import {busy,put} from './system.js';
import {reading} from './viewer.js';
const HALF=30,MOST=60,TOLD=10,LEAST=.1,FULL=8;
// What each thing the viewer does says of its subject. Only a scene hurried past speaks against it.
const worth={typed:3,pressed:2,zoomed:1.5,lingered:1,hurried:-.5};
const dayOf=t=>{const d=new Date(t),two=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())};
const age=(s,day)=>Math.max(0,(Date.parse(day)-Date.parse(s.fed))/864e5),fading=(s,day)=>2**(-age(s,day)/HALF),weightOf=(s,day)=>s.weight*fading(s,day);
const wordsOf=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/^(the|an?) (?=.)/,'').split(' ').filter(Boolean);
// One subject under two names: the same words, or two words and more of one that all stand in the other ("Great Wave",
// "The Great Wave off Kanagawa"). A single word is too little to go by: Vienna is not the metro of Vienna.
function same(a,b){const [x,y]=[wordsOf(a),wordsOf(b)].sort((p,q)=>p.length-q.length);return x.length>0&&(x.length>1||y.length===1)&&x.every(w=>y.includes(w))}
// An address, a path, the name of a file, a long number: never a subject, whoever wrote it.
const unfit=/:\/\/|[@\\]|^[~/.]|\/\S*\/|(?:^|\s)www\.|\d+\.\d+\.\d+|\d{6}|[\p{L}\d_-]{2,}\.\p{Ll}[\p{L}\d]{1,9}(?![\p{L}\d])|^(?:readme|makefile|dockerfile)$/iu;
// Names that are written with a dot and are no files: Node.js, St.Petersburg, Mt.Fuji.
const dotted=/(?<![\p{L}\p{N}._/\\-])(?:(?:[Nn]ode|[Vv]ue|[Rr]eact|[Nn]ext|[Nn]uxt|[Tt]hree|[Ee]mber|[Bb]ackbone|[Ee]xpress|[Dd]3|[Pp]5|[Aa]ngular|[Cc]hart|[Bb]abylon|[Aa]lpine)\.js(?![\p{L}\p{N}./])|\p{Lu}\p{Ll}{1,2}\.(?=\p{Lu}\p{Ll}))/gu;
// Words tied to the moment they were written are known to reserve.js, which leaves them out for the same reason.
const timeless=t=>!t||pack({seen:[{focus:'',say:t}]},{version:'',brief:s=>s}).seen.length>0;
// A subject fit to be kept, or nothing: a few plain words.
function plain(raw){
  const t=typeof raw==='string'?raw.replace(/\s+/g,' ').trim():'';
  if(t.length>=2&&t.length<=60&&t.split(' ').length<=8&&/\p{L}/u.test(t)&&!unfit.test(t.replace(dotted,' x '))&&timeless(t))return t;
}
// The file as it is trusted: what is not a subject with a weight and a day is dropped.
const clean=raw=>({on:raw?.on!==false,subjects:(Array.isArray(raw?.subjects)?raw.subjects:[]).filter(s=>plain(s?.subject)&&s.weight>0&&Number.isFinite(s.weight)&&/^\d{4}-\d\d-\d\d$/.test(s.fed)&&!Number.isNaN(Date.parse(s.fed))).map(({subject,weight,fed})=>({subject:plain(subject),weight:Math.min(FULL,weight),fed}))});
// Every change is small and says what to do, not what the list is to be: so it holds on whatever another instance has written.
function changed(state,{feed,by,forget,clear,on},day){
  if(on!==undefined)return {...state,on};
  let list=state.subjects;
  if(clear)list=[];
  else if(forget!==undefined)list=list.filter(s=>s.subject!==forget);
  else{
    if(!state.on)return state;
    const had=list.find(s=>same(s.subject,feed)),w=had?weightOf(had,day):0;if(!had&&by<0)return state;
    // What speaks against a subject does not feed it: its day stays, and the weight is written as of that day.
    const next=by<0?{...had,weight:Math.max(0,w+by)/fading(had,day)}:{subject:had?.subject||feed,weight:Math.min(FULL,w+by),fed:day};
    // The one just fed stands first among equals: a full list still takes in what is new.
    list=[next,...list.filter(s=>s!==had)];
  }
  const round=s=>({...s,weight:Math.round(s.weight*1000)/1000});
  return {...state,subjects:list.map(round).filter(s=>weightOf(s,day)>=LEAST).sort((a,b)=>weightOf(b,day)-weightOf(a,day)).slice(0,MOST)};
}
// file: where the list lies. fresh: a run that knows nothing of it and adds nothing to it: what it learns ends with it;
// only what the viewer has forgotten is forgotten in the file too. allowed: false when the owner wants none of this
// ("remember": false): then the file is neither read nor written.
function keeper({file,fresh=false,allowed=true,now=Date.now,platform}={}){
  let waiting=[],timer=null,barred=0;const dropped=[],today=()=>dayOf(now());
  const stored=()=>{let raw;try{raw=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}return clean(raw)};
  // Whether the viewer wants to be remembered at all is the one thing that a fresh run takes from the file.
  let own={on:!(fresh&&file&&allowed)||stored().on,subjects:[]};
  const pending=()=>waiting.reduce((s,c)=>changed(s,c,c.day),stored()),state=()=>fresh||!file?own:pending();
  // Read, changed and put in place whole under a lock, so that two instances on one folder lose nothing of each other's.
  // false: another one holds the lock. It says whose it is: one of a process that is gone was left by a crash and is taken
  // away at once, or the end of this run would lose its last changes; so is one that nobody has given back for five seconds.
  function clear(lock){
    try{
      const was=fs.statSync(lock),pid=Number(fs.readFileSync(lock,'utf8'));let gone=Date.now()-was.mtimeMs>5000;
      if(!gone&&pid>0&&pid!==process.pid)try{process.kill(pid,0)}catch(error){gone=error.code==='ESRCH'}
      if(!gone)return;
      // Another instance may have cleared the same old lock and made its own meanwhile: it is moved aside and looked at, and
      // one that is not the old one is put back.
      const aside=lock+'.'+process.pid;fs.renameSync(lock,aside);
      const now=fs.statSync(aside);if(now.ino!==was.ino||now.mtimeMs!==was.mtimeMs)try{fs.linkSync(aside,lock)}catch{}
      fs.rmSync(aside,{force:true});
    }catch{}
  }
  function write(){
    const lock=file+'.lock';let held;
    try{fs.mkdirSync(dirname(file),{recursive:true,mode:0o700});held=fs.openSync(lock,'wx',0o600);barred=0;try{fs.writeSync(held,String(process.pid))}catch{}}
    catch(error){
      // Windows says "not permitted" of a lock that is being taken away at this moment, and of a folder that cannot be written:
      // the first is over at once, so only one that lasts is taken for the second.
      if(error.code!=='EEXIST')return !(busy(error,platform)&&++barred<20);
      clear(lock);return false;
    }
    // Where nothing can be written, the changes stay with this run.
    try{put(file,JSON.stringify(pending()),{platform});waiting=[]}catch{}
    finally{fs.closeSync(held);try{fs.rmSync(lock,{force:true})}catch{}}
    return true;
  }
  function flush(){clearTimeout(timer);timer=null;if(waiting.length&&!write()){timer=setTimeout(flush,40);timer.unref?.()}}
  function change(c){
    c={...c,day:today()};if(fresh||!file)own=changed(own,c,c.day);
    if(!file||fresh&&(!('forget' in c||c.clear)||!fs.existsSync(file)))return;
    waiting.push(c);flush();
  }
  return {
    // Whether it was a subject at all. One the viewer has forgotten does not come back in this run by being looked at.
    feed(raw,kind,say=''){
      const subject=plain(raw);if(!allowed||!subject||!(kind in worth)||!timeless(say))return false;
      if(!(kind==='lingered'&&dropped.some(d=>same(d,subject)))&&state().on)change({feed:subject,by:worth[kind]});
      return true;
    },
    // The strongest, for the writers; without those the stream is about anyway (recent).
    told(recent=[]){
      const s=allowed&&state();if(!s||!s.on)return;
      const day=today(),list=s.subjects.filter(x=>weightOf(x,day)>=LEAST&&!recent.some(r=>same(r,x.subject))).sort((a,b)=>weightOf(b,day)-weightOf(a,day)).slice(0,TOLD).map(x=>x.subject);
      if(list.length)return list;
    },
    // For the settings: coarse, as the numbers would say more than they know.
    shown(){
      if(!allowed)return {allowed:false,on:false,subjects:[]};
      const s=state(),day=today();
      return {allowed:true,on:s.on,subjects:s.subjects.map(x=>[x.subject,weightOf(x,day)]).filter(([,w])=>w>=LEAST).sort((a,b)=>b[1]-a[1]).map(([subject,w])=>({subject,strength:w>=2?'strong':w>=.8?'some':'faint'}))};
    },
    forget(subject){if(allowed&&typeof subject==='string'){dropped.push(subject);change({forget:subject})}},
    clear(){if(allowed){dropped.push(...state().subjects.map(s=>s.subject));change({clear:true})}},
    remember(on){if(allowed&&typeof on==='boolean')change({on})},
    // The run ends: what still waits for another instance is written now, or half a second later.
    close(){for(let i=0;waiting.length&&!write()&&i<20;i++)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25);clearTimeout(timer)},
  };
}
// How long the page lets a scene stand by itself, in seconds, at the most: only well beyond that did the viewer hold it.
function stands(s){
  const say=reading(s?.say),own=s.map?11:s.fig&&s.fig.kind!=='share'?11+(s.fig.frames?.length?s.fig.frames.length*1.6+3:0):s.mechanism||s.mech?22:s.solid||s.solidScene||s.model||s.build?18:s.list?16:s.code?16:Math.min(10,7.7+say*.047);
  return own+(s.offers?.length?6:0)+(s.photo?.tour||[]).reduce((n,t)=>n+3.8+reading(t.say)*.047,0)+(s.photo?.film?Math.min(14,s.photo.film.seconds||14)+5:0);
}
export {keeper,plain,same,stands,worth};
