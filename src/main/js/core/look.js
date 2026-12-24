// How the screen itself looks, reads and moves. A model may change it; this
// file keeps every value within what the page can show well.
import {defaults as entrypoints} from './entrypoints.js';
import {guard} from './net.js';
import {PARSED,tags} from './plain.js';
import {get} from '../extensions/pages/drivers/open-web.js';
const choices={theme:['dark','light'],font:['sans','serif','mono','rounded'],textPlace:['left','center','right','top'],
  river:['auto','silk','vortex','waves','lattice','rings','storm'],photos:['often','rarely','never'],manner:['none','swirl','facet','dots','blocks','carved','brush']};
const ranges={textSize:[.7,1.6],density:[.3,1.6],glow:[0,1.6],pace:[.5,2],hue:[-180,180],saturation:[0,2],brandWeight:[0,1],weight:[400,800],tracking:[-.05,.08],radius:[0,28],line:[.5,3],melt:[0,1],depth:[0,1.5],weave:[0,1],mannerAmount:[0,1],follow:[0,1]};
const paints=['accent','second','light','ground'];
// How pictures are treated, as part of the art direction.
const imaging={saturation:[0,1.6],contrast:[.6,2.2],light:[-.6,.6],tintAmount:[0,1],grain:[0,1]},edges=['soft','torn','ink','clean'];
const defaults=Object.freeze({theme:'dark',accent:null,second:null,light:null,ground:null,hue:0,saturation:1,brandWeight:.6,image:null,font:'sans',weight:600,tracking:-.021,radius:24,line:1.5,textSize:1,textPlace:'left',density:1,glow:1,pace:1,river:'auto',photos:'often',melt:0,depth:1,weave:.5,manner:'none',mannerAmount:.5,follow:.7,status:true});
// A step may carry a look of its own, whole; never against what the viewer has chosen.
const passing=Object.keys(defaults);
// What a place may wear for its own source: the brand, as Hand adjusts it.
const branding=['accent','ground','hue','saturation','theme','font','brandWeight'];
// Only known fields with usable values; everything else is dropped.
function lookOf(raw){
  if(raw==='default')return 'default';
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
  const out={};
  for(const [k,list] of Object.entries(choices))if(list.includes(raw[k]))out[k]=raw[k];
  for(const [k,[lo,hi]] of Object.entries(ranges))if(Number.isFinite(raw[k]))out[k]=Math.round(Math.min(hi,Math.max(lo,raw[k]))*1000)/1000;
  for(const k of paints)if(raw[k]===null||typeof raw[k]==='string'&&/^#[0-9a-f]{6}$/i.test(raw[k]))out[k]=raw[k]&&raw[k].toLowerCase();
  if(typeof raw.status==='boolean')out.status=raw.status;
  if(raw.image===null)out.image=null;
  else if(raw.image&&typeof raw.image==='object'){
    const i={};
    for(const [k,[lo,hi]] of Object.entries(imaging))if(Number.isFinite(raw.image[k]))i[k]=Math.round(Math.min(hi,Math.max(lo,raw.image[k]))*1000)/1000;
    if(raw.image.tint===null||typeof raw.image.tint==='string'&&/^#[0-9a-f]{6}$/i.test(raw.image.tint))i.tint=raw.image.tint&&raw.image.tint.toLowerCase();
    if(edges.includes(raw.image.edge))i.edge=raw.image.edge;
    if(Object.keys(i).length)out.image=i;
  }
  return Object.keys(out).length?out:undefined;
}
// The viewer's wish merges into what they wished before, and is remembered as theirs.
function merge(look,patch){
  if(patch==='default')return {...defaults,mine:[]};
  if(!patch)return look;
  return {...look,...patch,mine:[...new Set([...(look.mine||[]),...Object.keys(patch)])]};
}
function forStep(raw,look,allowed=passing){
  const patch=lookOf(raw);
  if(!patch||patch==='default')return;
  const out=Object.fromEntries(Object.entries(patch).filter(([k])=>allowed.includes(k)&&!look.mine?.includes(k)));
  return Object.keys(out).length?out:undefined;
}
// What was kept on disk, read as carefully as anything a model writes.
function start(saved){
  const p=lookOf(saved);
  return {...defaults,...(p&&p!=='default'?p:{}),mine:Array.isArray(saved?.mine)?saved.mine.filter(k=>Object.hasOwn(defaults,k)):[]};
}
// ---- colour. These functions are also served to the page, one definition for both.
// Linear sRGB to OKLab and back: lightness holds while hue and chroma change.
function oklab([r,g,b]){
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
function linear([L,a,b]){
  const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
}
// Turn a colour by degrees and scale its saturation, keeping its lightness.
function turn(rgb,degrees,saturation){
  const [L,a,b]=oklab(rgb),w=degrees*Math.PI/180,c=Math.cos(w),s=Math.sin(w),top=Math.max(1,...rgb);
  // Outside what a screen can show, chroma gives way and lightness stays.
  let k=1,x;
  for(let i=0;i<14;i++){x=linear([L,(a*c-b*s)*saturation*k,(a*s+b*c)*saturation*k]);if(x.every(v=>v>=-1e-4&&v<=top+1e-4))break;k*=.8}
  return x.map(v=>Math.max(0,v));
}
const unhex=h=>h.slice(1).match(/../g).map(v=>{const x=parseInt(v,16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});
const tohex=rgb=>'#'+rgb.map(v=>{const x=Math.min(1,Math.max(0,v));return Math.round(255*(x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055)).toString(16).padStart(2,'0')}).join('');
const luminance=([r,g,b])=>.2126*r+.7152*g+.0722*b;
// The same hue, lightened or darkened only as far as a 4.5:1 contrast needs.
function legible(rgb,ground,ratio=4.5){
  const lg=luminance(ground),good=x=>{const l=luminance(x);return (Math.max(l,lg)+.05)/(Math.min(l,lg)+.05)>=ratio};
  if(good(rgb))return rgb;
  const [L,a,b]=oklab(rgb),up=lg<.18;let lo=L,hi=up?1:0,best=turn(linear([hi,a,b]).map(v=>Math.min(1,Math.max(0,v))),0,1);
  for(let i=0;i<22;i++){const mid=(lo+hi)/2,x=linear([mid,a,b]).map(v=>Math.min(1,Math.max(0,v)));if(good(x)){best=x;hi=mid}else lo=mid}
  return best;
}
// What the screen wears for a step: the viewer's wish, then the step's own look,
// then the brand of its source, then what the look holds anyway.
// A brand's colours are not a wish: they merge with the pictures (see blend).
function worn(look,step){
  const out={},mine=k=>look.mine?.includes(k),colour=k=>k==='accent'||k==='ground';
  for(const k of Object.keys(look))if(k!=='mine')out[k]=mine(k)?look[k]:step?.look?.[k]??(colour(k)?undefined:step?.brand?.[k])??look[k];
  // The viewer asked for the dark: a ground the model picks keeps its hue and goes dark.
  if(mine('theme')&&out.theme==='dark'&&out.ground&&!mine('ground')){const q=unhex(out.ground),l=luminance(q);if(l>.03)out.ground=tohex(q.map(v=>v*.02/l))}
  // The viewer asked for the light: such a ground keeps its hue and goes pale, as paper of that colour would be.
  if(mine('theme')&&out.theme==='light'&&out.ground&&!mine('ground')){const [L,x,y]=oklab(unhex(out.ground)),c=Math.hypot(x,y)||1,k=Math.min(1,.03/c);if(L<.86)out.ground=tohex(linear([.94,x*k,y*k]).map(v=>Math.min(1,Math.max(0,v))))}
  out.brand=out.accent?null:step?.brand?.accent||null;out.brandGround=out.ground?null:step?.brand?.ground||null;
  return out;
}
// The brand is an anchor and the pictures pull on it. B and P are palettes of
// four linear colours: ground, body, light tone, neighbour. weight 1 is the pure
// brand, 0 the pictures alone; the shares below are those for 0.6.
function blend(B,P,weight=.6){
  const lch=c=>{const [L,a,b]=oklab(c);return [L,Math.hypot(a,b),Math.atan2(b,a)]},from=([L,c,h])=>linear([L,c*Math.cos(h),c*Math.sin(h)]).map(v=>Math.max(0,v));
  const mixLab=(x,y,t)=>{const p=oklab(x),q=oklab(y);return linear(p.map((v,i)=>v+(q[i]-v)*t)).map(v=>Math.max(0,v))};
  const b=lch(B[1]),p=lch(P[1]);
  // Pictures with hardly any colour leave everything to the brand; nothing turns grey.
  const w=weight+(1-weight)*(1-Math.min(1,p[1]/.05)),pull=1-w;
  if(pull>=1)return P;
  let d=p[2]-b[2];d=Math.atan2(Math.sin(d),Math.cos(d));
  const limit=24*Math.PI/180*pull/.4,h=b[2]+Math.max(-limit,Math.min(limit,d*pull*.55));
  const c=Math.max(b[1]*Math.min(1,w*1.25),b[1]+(p[1]-b[1])*pull*.625),L=b[0]+(p[0]-b[0])*Math.max(0,1-w/.6);
  const n=lch(P[3]),own=n[1]>.03?from([n[0],n[1]*.8,n[2]]):B[3];
  return [mixLab(B[0],P[0],Math.min(1,pull*1.25)),from([L,c,h]),mixLab(B[2],P[2],Math.min(1,pull*1.75)),mixLab(B[3],own,Math.min(1,pull*2.5))];
}
// Everything readable follows from the ground, whatever colour a model gives it.
// Grounds in the unreadable middle move to the nearer side; ink and paper are
// one continuous value of lightness, not a switch.
function surface(ground){
  const clip=c=>c.map(v=>Math.min(1,Math.max(0,v)));
  let g=clip(unhex(ground)),[L,a,b]=oklab(g);
  if(L>.45&&L<.62){L=L<.535?.45:.62;g=clip(linear([L,a,b]))}
  const paper=Math.min(1,Math.max(0,(L-.45)/.17)),c=Math.hypot(a,b),h=Math.atan2(b,a),near=paper>.5;
  const tint=(l,k)=>clip(linear([l,Math.min(c,k)*Math.cos(h),Math.min(c,k)*Math.sin(h)]));
  return {ground:tohex(g),paper,ink:tohex(legible(tint(near?.2:.96,.02),g,7)),dim:tohex(legible(tint(near?.44:.78,.03),g,4.7)),
    rule:tohex(legible(tint(near?.62:.5,.02),g,3.1)),trouble:tohex(legible(unhex(near?'#9a4300':'#ffc48c'),g,4.7))};
}
// The palette a step wears: four linear colours (ground, body, light tone,
// neighbour). A chosen accent rebuilds it, a brand merges with the pictures,
// and colours given one by one take their places in harmony with the rest.
function paint(tones,{hue=0,saturation=1,accent,second,light,ground,brand,brandGround,brandWeight=.6,picture,air}={}){
  const lift=(q,v)=>{const l=luminance(q)||.001;return q.map(x=>Math.min(1.3,x*v/l))};
  const from=hex=>{const p=unhex(hex);return [lift(turn(p,0,.55),.016),lift(p,.25),lift(p,.75).map((v,i)=>v+([.95,.93,.88][i]-v)*.45),lift(turn(p,38,.8),.17)]};
  // A treated picture gives a treated palette: black and white colours nothing.
  if(picture&&(picture.saturation!==1||picture.tintAmount>0))tones=tones.map(c=>{let x=turn(c,0,picture.saturation);if(picture.tint&&picture.tintAmount){const q=lift(unhex(picture.tint),luminance(x)||.001);x=x.map((v,i)=>v+(q[i]-v)*picture.tintAmount)}return x});
  let t=accent?from(accent):brand?blend(brandGround?[unhex(brandGround),...from(brand).slice(1)]:from(brand),tones,brandWeight):tones;
  // The air of the place is the ground, and half of what flows through it.
  if(air&&!brand){const a=unhex(air),n=lift(a,.19),near=Math.min(.027/(luminance(a)||.001),.072/Math.max(...a,.001));t=[a.map(v=>v*near),t[1],t[2],t[3].map((v,i)=>v*.25+n[i]*.75)]}
  if(second||light)t=[t[0],t[1],light?lift(unhex(light),.75):t[2],second?lift(unhex(second),.17):t[3]];
  if(hue||saturation!==1)t=t.map(c=>turn(c,hue,saturation));
  if(ground)t=[unhex(ground),...t.slice(1)];
  return t;
}
// The screen goes on where the picture ends: nine colours of what surrounds its
// subject, each from its own side, as dark as the stage and never loud. `at`
// gives a pixel (u, v in 0..1) as 0..255, or null where the subject is. A dark
// picture of little colour takes on the air of the place the model named; a
// pale one only a breath of it, or it would lie in there like a patch.
function surround(at,air){
  const spots=[.04,.5,.96],cells=Array.from({length:9},()=>[0,0,0,1e-6]),all=[0,0,0,1e-6];
  for(let r=0;r<36;r++)for(let q=0;q<48;q++){
    const u=(q+.5)/48,v=(r+.5)/36,p=at(u,v);if(!p)continue;const c=p.map(x=>(x/255)**2.2);
    for(let i=0;i<10;i++){const a=i<9?cells[i]:all,w=i<9?Math.exp(-((u-spots[i%3])**2+(v-spots[i/3|0])**2)/.045):1;for(let j=0;j<3;j++)a[j]+=c[j]*w;a[3]+=w}
  }
  const mean=a=>a.slice(0,3).map(v=>v/a[3]),whole=mean(all),L=luminance(whole)+1e-4,colourful=c=>{const top=Math.max(...c);return Math.min(1,Math.max(0,((top-Math.min(...c))/(top+1e-4)-.15)/.35))},bright=Math.min(1,Math.max(0,(L-.14)/.08)),own=Math.max(colourful(whole),bright*.85);
  // A black sky stays black; anything brighter comes down to the stage.
  const depth=Math.min(.026,L*.9+.003),place=air?unhex(air):null,dark=(c,l)=>{const k=Math.min(l/(luminance(c)+1e-5),.085/(Math.max(...c)+1e-5));return c.map(v=>v*k)};
  const field=cells.map(a=>{
    const c=a[3]>.5?mean(a):whole,l=depth*Math.min(1.7,Math.max(.45,((luminance(c)+1e-4)/L)**.6)),mine=dark(turn(c,0,1.25),l),k=Math.max(own,colourful(c)*bright);
    return place?mine.map((v,j)=>v*k+dark(place,l)[j]*(1-k)):mine;
  });
  return {field,own,air:tohex(dark([0,1,2].map(j=>field.reduce((s,c)=>s+c[j],0)/9),.06))};
}
// The treatment a picture gets. Goods of a live source keep their colours unless
// the viewer asked: people judge them by it. A colourless look with nothing said
// about images makes them black and white.
function imageFor(w,{goods=false,mine=false,paper=0}={}){
  let i=w.image;
  if(!i){
    const grey=hex=>!hex||Math.hypot(...oklab(unhex(hex)).slice(1))<.025;
    if((w.ground||w.accent)&&grey(w.ground)&&grey(w.accent)&&grey(w.second))i={saturation:0,contrast:1.25,light:paper>.5?.08:0};
  }
  const out={saturation:1,contrast:1,light:0,tint:null,tintAmount:0,grain:0,edge:'soft',...i};
  if(out.tint&&!i?.tintAmount)out.tintAmount=.6;
  if(goods&&!mine){out.saturation=Math.max(.7,out.saturation);out.tintAmount=0;out.tint=null}
  return out;
}
// The licences ask that a changed photograph says so.
const edited=i=>!!i&&(Math.abs(i.saturation-1)>.15||Math.abs(i.contrast-1)>.15||Math.abs(i.light)>.1||i.tint&&i.tintAmount>.1);
const contrast=(x,y)=>{const p=luminance(x),q=luminance(y);return (Math.max(p,q)+.05)/(Math.min(p,q)+.05)};
const colours={surround,oklab,linear,turn,unhex,tohex,luminance,legible,worn,blend,surface,paint,contrast,imageFor,edited};
// For the page: the same functions as source text, bound together.
const coloursSource='(()=>{'+[surround,oklab,linear,turn,legible,worn,blend,surface,paint,imageFor].map(String).join('\n')+'\nconst unhex='+unhex+',tohex='+tohex+',luminance='+luminance+',contrast='+contrast+',edited='+edited+';return {surround,oklab,linear,turn,unhex,tohex,luminance,legible,worn,blend,surface,paint,contrast,imageFor,edited}})()';
// ---- the brand of a source: its own colour, found once and never guessed here.
const domainOf=host=>host.toLowerCase().split('.').slice(-2).join('.');
// A real colour: not white, black or grey.
function real(hex){
  if(!/^#[0-9a-f]{6}$/i.test(hex||''))return;
  const rgb=unhex(hex),[L,a,b]=oklab(rgb);
  return Math.hypot(a,b)>.045&&L>.25&&L<.95?hex.toLowerCase():undefined;
}
// The page is data: only its theme colour is read, nothing in it is followed.
function siteColour(html){
  for(const {text:tag} of tags(String(html).slice(0,PARSED),'<meta\\b')){
    if(!/\bname\s*=\s*["']?theme-color\b/i.test(tag))continue;
    let hex=/\bcontent\s*=\s*(?:["']\s*)?(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/i.exec(tag)?.[1];
    if(hex?.length===4)hex='#'+[...hex.slice(1)].map(c=>c+c).join('');
    if(real(hex))return real(hex);
  }
}
// reach: the table of entry points with the owner's changes (entrypoints.js); with home pages switched off nothing is read.
async function brandOf(url,{references=[],fetcher,limit=1e6,reach=entrypoints()}={}){
  const domain=domainOf(new URL(url).hostname);
  for(const r of Array.isArray(references)?references:[]){
    let host;try{host=new URL(r.url).hostname}catch{continue}
    const accent=domainOf(host)===domain&&(r.palette||[]).map(real).find(Boolean);
    if(accent)return {accent,from:"the owner's settings"};
  }
  // Its own home page, once: same domain, no cookies, no redirects elsewhere, at most a megabyte.
  if(!reach.on('homepage'))return;
  let address=reach.entry('homepage','page',{domain}),res;
  // By the open web's own reader, so a name that leads into the owner's network is not followed; a fetcher given instead is only guarded.
  if(!fetcher){
    const entry=new URL(address).hostname,r=await get(address,{signal:AbortSignal.timeout(5000),accept:'text/html',max:limit,hops:2,allow:h=>reach.owns('homepage',h)&&(h===entry||domainOf(h)===domain)});
    const accent=r.status<300?siteColour(r.text):undefined;return accent&&{accent,from:'its own site'};
  }
  fetcher=guard(reach,['homepage'],fetcher);
  for(let hops=0;hops<3;hops++){
    res=await fetcher(address,{redirect:'manual',signal:AbortSignal.timeout(5000),headers:{Accept:'text/html'}});
    if(res.status<300||res.status>=400)break;
    const next=new URL(res.headers.get('location')||'',address);await res.body?.cancel();
    if(next.protocol!=='https:'||domainOf(next.hostname)!==domain)return;
    address=next.href;
  }
  if(!res.ok||Number(res.headers.get('content-length'))>limit){await res.body?.cancel();return}
  let size=0;const parts=[];
  for await(const part of res.body){size+=part.length;if(size>limit)return;parts.push(Buffer.from(part))}
  const accent=siteColour(Buffer.concat(parts).toString('utf8'));
  return accent&&{accent,from:'its own site'};
}
export {lookOf,merge,forStep,defaults,passing,branding,start,colours,coloursSource,real,siteColour,brandOf};
