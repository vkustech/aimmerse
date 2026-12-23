// The scenes that were ready and never seen are kept between runs (last.json): the next start with nothing said shows
// them at once, while the writers get ready, and the stream goes on from them. The last scenes that were seen are kept
// as words only, for the writers to know what has been told; the page never gets them again.
import fs from 'node:fs';
import {dirname} from 'node:path';
const DAYS=7,AHEAD=9,TOLD=3;
// Words that tie a sentence to the moment it was written.
const moment=/\b(today|tonight|tomorrow|yesterday|right now|just now|at this hour|this (?:morning|afternoon|evening|night|week|weekend|month|year|season|winter|spring|summer|autumn|fall))\b|(?<!\p{L})(?:сегодня\p{L}*|завтра|вчера|сейчас|этим утром|этим вечером|этой ночью|этой (?:зимой|весной|осенью)|этим летом)(?!\p{L})/iu;
const own=p=>!!p&&(p.own===true||String(p.id).startsWith('own'));
// What may outlive the run at all, seen or not: nothing of a place, a shop or a live source, no picture the viewer brought.
const lasting=s=>!s.place&&!s.card&&!s.brief&&!s.things&&!s.source?.live&&!own(s.photo)&&!own(s.versus?.photo)&&!moment.test([s.focus,s.say,...(s.photo?.tour||[]).map(t=>t.say)].join(' '));
// One that has its photograph and waits for something to be built is a plain picture.
const building=s=>s.mech&&!s.mechanism||s.build&&!s.model||s.solid&&!s.solidScene||s.form&&!s.shape;
const settle=s=>{if(s.done||!s.photo||!building(s))return s;const {mech,part,lead,machine,build,solid,solidOf,form,insured,...plain}=s;return {...plain,done:true}};
// Nothing of it is still being made, and there is something to show. One whose photograph alone was still looked for
// when the run ended is shown with what was made in its place.
const complete=s=>!!s.say&&(!!s.done||s.photo===undefined)&&!!(s.photo||s.shape||s.model||s.map||s.fig||s.solidScene||s.mechanism)&&(!s.form||!!s.shape)&&(!s.build||!!s.model)&&(!s.solid||!!s.solidScene)&&(!s.mech||!!s.mechanism);
// A way on that opens a live source belongs to the run that found the source.
const offersOf=s=>{const left=(s.offers||[]).filter(o=>!/^join\b/i.test(o.means||''));return left.length?left:undefined};
// The languages the page speaks are told apart by their script, as the page itself does it (main.js, speak).
const languageOf=s=>/\p{Script=Cyrillic}/u.test(s.say)?'ru':'en';
const pictured=s=>[s.photo?.id,s.versus?.photo?.id].filter(Boolean);
// seen, ahead: scenes; brief: how a scene is told to the writers; address: where a picture comes from.
// rest: kept scenes of other languages, as they lie in the file; they stay there until they expire.
function pack({seen=[],ahead=[],rest=[]},{version,brief,address}){
  const kept=[];
  for(const one of ahead){
    const s=settle(one);if(kept.length>=AHEAD)break;if(!lasting(s)||!complete(s))continue;
    const addresses=pictured(s).map(address);if(addresses.every(Boolean))kept.push({...s,photo:s.photo||null,done:true,addresses,offers:offersOf(s),language:languageOf(s)});
  }
  return {version,ahead:[...kept,...rest],seen:seen.filter(s=>s.say&&lasting(s)).slice(-TOLD).map(s=>({...brief(s),made:s.made}))};
}
// language: only scenes in it come back. adopt: takes a picture's address back, or throws; stored: whether its file is still on this disk.
function unpack(raw,{version,language='en',adopt,stored=()=>true,now=Date.now()}){
  const none={ahead:[],seen:[],rest:[]};if(!raw||typeof raw!=='object'||raw.version!==version||!Array.isArray(raw.ahead)||!Array.isArray(raw.seen))return none;
  const young=s=>s&&typeof s==='object'&&typeof s.say==='string'&&now-s.made>=0&&now-s.made<DAYS*864e5;
  const fresh=raw.ahead.filter(young),here=s=>s.language===language;
  return {seen:raw.seen.filter(young).slice(-TOLD),rest:fresh.filter(s=>!here(s)).slice(0,AHEAD*2),
    ahead:fresh.filter(here).filter(s=>{try{return lasting(s)&&complete(s)&&Array.isArray(s.addresses)&&s.addresses.length===pictured(s).length&&s.addresses.every(a=>{adopt(a);return stored(a)})}catch{return false}}).slice(0,AHEAD).map(({addresses,language,...s})=>s)};
}
const read=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}};
// Written aside and put in place at once: two instances on one folder may replace each other's list, never tear it.
let count=0;
function write(file,data){
  const part=file+'.'+process.pid+'.'+(++count)+'.part';
  try{fs.mkdirSync(dirname(file),{recursive:true});fs.writeFileSync(part,JSON.stringify(data));fs.renameSync(part,file)}catch{try{fs.rmSync(part,{force:true})}catch{}}
}
export {pack,unpack,read,write};
