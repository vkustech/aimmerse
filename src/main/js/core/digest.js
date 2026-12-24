// A short version for the models: what the source says stays, pictures and
// markup go. All its words share one room: a single long text gets nearly all
// of it, thirty short records all fit, and only when there is too much are
// texts shortened and lists cut, the texts first.
import {retag,unlink} from './plain.js';
const pictureKey=/^(images?|image_?urls?|photos?|pictures?|thumbnails?|thumb|avatars?|avatar_url|icons?|logos?|slug|facets)$/i,addressKey=/^(url|link|href|uri|html_url|content_?url|web_?url|page_?url|source_?url)$/i;
function digest(result,max=9000){
  // Prose keeps its lines: headings and list marks say what belongs together.
  const tidy=t=>{t=retag(unlink(t,()=>' ',true),'<').replace(/[ \t\r]+/g,' ');return (t.length>160?t.replace(/ ?\n ?/g,'\n').replace(/\n{3,}/g,'\n\n'):t.replace(/\s+/g,' ')).trim()};
  const clean=(x,key='',keyed=false)=>{
    if(typeof x==='string'){
      if(/^https?:\/\/\S+$/.test(x))return addressKey.test(key)&&!keyed&&!/\.(webp|jpe?g|png|gif|svg|ico)(\?|$)/i.test(x)&&x.length<300?x:undefined;
      return tidy(x)||undefined;
    }
    if(Array.isArray(x))return x.map(i=>clean(i,key,keyed)).filter(i=>i!==undefined&&i!==null);
    if(x&&typeof x==='object'){
      // A record with an id is asked for by its id; an address is kept where it is the only way back.
      const own=x.id!==undefined&&x.id!==null,out={};
      for(const [k,v] of Object.entries(x)){
        if(pictureKey.test(k)||k==='category'&&v&&typeof v==='object')continue;
        const t=clean(v,k,own);
        if(t!==undefined&&t!==null&&t!==''&&!(Array.isArray(t)&&!t.length)&&!(typeof t==='object'&&!Array.isArray(t)&&!Object.keys(t).length))out[k]=t;
      }
      return out;
    }
    return x;
  };
  const whole=clean(typeof result==='string'?result:result??'');
  if(typeof whole==='string')return whole.length>max?whole.slice(0,max)+'…':whole;
  const cut=(x,most,items)=>typeof x==='string'?(x.length>most?x.slice(0,most)+'…':x):Array.isArray(x)?x.slice(0,items).map(i=>cut(i,most,items)):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,cut(v,most,items)])):x;
  let text=JSON.stringify(whole)??'';
  if(text.length<=max)return text;
  for(const items of [60,30,14,6]){
    // The longest texts that still fit, for this many records of each list.
    let low=120,high=max,best='';
    while(high-low>24){const mid=low+high>>1,t=JSON.stringify(cut(whole,mid,items));if(t.length<=max){best=t;low=mid}else high=mid}
    if(best&&(low>=280||items===6))return best;
  }
  text=JSON.stringify(cut(whole,120,6));
  return text.length>max?text.slice(0,max)+'…':text;
}
export {digest};
