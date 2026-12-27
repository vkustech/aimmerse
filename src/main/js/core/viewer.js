// What the writers may know about the viewer's screen and pace: coarse, true, and nothing that tells who they are.
// The page measures its screen; the server keeps only values from a fixed list, numbers clamped, the rest dropped.
// The page's own count of how long a sentence is to a reader, whatever script it is written in (webapp/phrases.js).
import '../../webapp/phrases.js';
const reading=globalThis.flowReading;
const shapes={'phone-upright':'phone, upright','phone-side':'phone, on its side',tablet:'tablet',desktop:'desktop',wide:'wide desktop'};
// The pixels such a screen has on its two sides, dense as most are: the page tells its shape and not its size.
const pixels={'phone, upright':[1290,2796],'phone, on its side':[2796,1290],tablet:[2360,1640],desktop:[2880,1800],'wide desktop':[3840,2160]};
// How many pixels the long side of a picture of this ratio is drawn with there, as the page lays it out; none if the
// page has told nothing.
function shownAt(shape,ratio){
  const s=Object.hasOwn(pixels,shape||'')&&pixels[shape];if(!s||!(ratio>0))return;
  const [W,H]=s,w=W<H?W:Math.min(W*.86,H*.9*ratio);return Math.ceil(Math.max(w,w/ratio));
}
const whole=(v,min,max)=>Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v))):undefined;
// The page's report, as the writers will read it, or null when nothing in it is usable.
function screenOf(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const out={};
  if(Object.hasOwn(shapes,raw.shape))out.shape=shapes[raw.shape];
  if(raw.input==='touch'||raw.input==='pointer')out.input=raw.input;
  const words=whole(raw.words,3,40),names=whole(raw.names,0,16);
  if(words!==undefined)out.sentenceWords=words;
  if(names!==undefined)out.namesOnAThing=names;
  if(raw.calm===true)out.lessMotion=true;
  return Object.keys(out).length?out:null;
}
// How long a scene would hold a viewer who simply reads along, in seconds: the page's own pacing, roughly.
function expected(step){
  const say=reading(step?.say);
  if(step?.map||step?.fig&&step.fig.kind!=='share')return 11;
  if(step?.mechanism||step?.mech||step?.build||step?.solid)return 14;
  if(step?.list)return Math.min(16,2.3+say*.047+2.4+(step.list.rows?.length||0)*1.1);
  if(step?.code)return Math.min(16,2.3+say*.047+2.6+String(step.code.text||'').split('\n').length*.9);
  return Math.min(10,Math.max(3,2.3+say*.047));
}
const median=list=>{const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
// The viewer's pace from the last scenes they watched: each with how long it stood, how long a reader would need, and
// how often they pressed, pointed, zoomed or went back on it. Unknown until three scenes are behind them.
function paceOf(samples){
  const last=samples.slice(-6);if(last.length<3)return null;
  const ratio=median(last.map(s=>s.seconds/Math.max(1,s.expected))),acts=last.reduce((n,s)=>n+(s.acts||0),0)/last.length,seconds=Math.round(median(last.map(s=>s.seconds)));
  const pace=ratio>=1.6||ratio>=1&&acts>=1?'lingers':ratio<=.6&&acts<.5?'hurries':'steady';
  return {pace,secondsPerScene:seconds};
}
// The moment, as the writers hear it: the date, the weekday and the hour of this computer's clock, which is all that a
// scene needs to suit the hour. Not the minute, and never the name of the time zone or how far it is from others.
function momentOf(date=new Date()){
  const hour=date.getHours(),clock=h=>String(h%24).padStart(2,'0')+':00';
  return date.toLocaleString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+', between '+clock(hour)+' and '+clock(hour+1);
}
export {reading,shownAt,momentOf,screenOf,paceOf,expected,shapes};
