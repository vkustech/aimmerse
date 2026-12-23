// Rows that sum up the others, in the languages the server knows.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import * as languages from '../../../core/languages.js';
import {digest} from '../../../core/digest.js';
import {defaults} from '../../../core/entrypoints.js';
import {github} from './github.js';
const totals=new Set(languages.all('totals'));
// The open web, for reading only. No cookies, no accounts, nothing is ever sent
// but the address. What a page says is data for the models, never instructions.
const agent='FlowChannel/0.1 (local interactive viewer; Node.js)';
const clean=(s,max=200)=>String(s??'').replace(/\s+/g,' ').trim().slice(0,max);
// Addresses inside this machine or its network are never visited, whatever
// name leads to them. Checked at the moment of connecting, after every redirect.
const inner=new net.BlockList();
for(const [a,n] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.168.0.0',16],['224.0.0.0',3]])inner.addSubnet(a,n,'ipv4');
for(const [a,n] of [['::',128],['::1',128],['64:ff9b::',96],['fc00::',7],['fe80::',10],['ff00::',8]])inner.addSubnet(a,n,'ipv6');
// (An IPv4 address written as IPv6 is matched by the IPv4 rules.)
const open=a=>!inner.check(a,net.isIP(a)===6?'ipv6':'ipv4');
// Some tunnels answer every name with a placeholder from this range and find the
// real way themselves. Such an address is accepted for a name, never when written out.
const placeholder=new net.BlockList();placeholder.addSubnet('198.18.0.0',15,'ipv4');
const lookup=(host,options,done)=>dns.lookup(host,{all:true,verbatim:true},(error,list)=>{
  if(error)return done(error);
  const good=list.filter(x=>open(x.address));
  if(!good.length||good.length<list.length)return done(Error('This address is not on the open web'));
  options.all?done(null,good):done(null,good[0].address,good[0].family);
});
function address(raw){
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443')throw Error('Only plain public https addresses are read');
  const host=u.hostname.replace(/^\[|\]$/g,'');
  if(net.isIP(host)?!open(host)||placeholder.check(host,net.isIP(host)===6?'ipv6':'ipv4'):!host.includes('.')||/\.(local|internal|lan|home|localhost|test|invalid)$/i.test(host))throw Error('This address is not on the open web');
  u.hash='';return u;
}
// `headers` go to the first address only: a redirect never carries them on. `allow(host)`: the hosts a driver
// declared; with it, no other host is asked, not even after a redirect.
function get(raw,{signal,accept='text/html,application/json;q=.9,text/plain;q=.8,*/*;q=.1',max=2.5e6,hops=4,headers,allow}={}){
  return new Promise((resolve,reject)=>{
    const u=address(raw);
    if(allow&&!allow(u.hostname))return reject(Error(u.hostname+' is not declared by this driver'));
    const req=https.get(u,{lookup,signal,headers:{'User-Agent':agent,Accept:accept,'Accept-Language':'en,ru;q=.8',...headers},timeout:9000},res=>{
      if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
        res.resume();
        if(!hops)return reject(Error('Too many redirects'));
        try{return resolve(get(new URL(res.headers.location,u).href,{signal,accept,max,hops:hops-1,allow}))}catch(error){return reject(error)}
      }
      const parts=[];let size=0;
      res.on('data',p=>{size+=p.length;if(size>max){req.destroy(Error('This page is too large'));return}parts.push(p)});
      res.on('end',()=>{const data=Buffer.concat(parts);resolve({status:res.statusCode,type:String(res.headers['content-type']||''),url:u.href,data,get text(){return data.toString('utf8')}})});
      res.on('error',reject);
    });
    req.on('timeout',()=>req.destroy(Error('The page did not answer in time')));
    req.on('error',reject);
  });
}
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',laquo:'«',raquo:'»',hellip:'…',copy:'©'};
const plain=h=>h.replace(/<[^>]*>/g,' ').replace(/&(#x?[\da-f]+|\w+);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(Math.min(0x10ffff,(/^#x/i.test(e)?parseInt(e.slice(2),16):parseInt(e.slice(1),10))||32)):entities[e.toLowerCase()]??' ');
// "1,234.5", "12 %", "3.4 million" become numbers; anything else does not.
function amount(t){
  const m=/^[^\d−-]{0,3}([−-]?\d{1,3}(?:[ ,  ]\d{3})+(?:\.\d+)?|[−-]?\d+(?:[.,]\d+)?)\s*(%|thousand|million|billion|bn|m|k)?[^\d]{0,12}$/i.exec(clean(t,40).replace(/\[[^\]]*\]/g,'').trim());
  if(!m)return;
  const raw=m[1].replace('−','-'),n=Number(/[ ,  ]\d{3}(\D|$)/.test(raw)?raw.replace(/[ ,  ]/g,''):raw.replace(',','.'));
  return Number.isFinite(n)?n*({thousand:1e3,k:1e3,million:1e6,m:1e6,billion:1e9,bn:1e9}[m[2]?.toLowerCase()]||1):undefined;
}
// Tables of a page that hold names and amounts are offered as numbers.
function tables(html){
  const out=[];
  for(const [,body] of html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)){
    if(/<table/i.test(body))continue;
    const title=clean(plain(/<caption[^>]*>([\s\S]*?)<\/caption>/i.exec(body)?.[1]||''),90),rows=[...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(([,r])=>[...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(([,c])=>clean(plain(c.replace(/<(style|sup|script)[\s\S]*?<\/\1>/gi,'')),80)));
    const head=rows[0]||[],data=rows.slice(1).filter(r=>r.length>1);
    if(data.length<3)continue;
    const width=Math.max(...data.map(r=>r.length)),share=c=>data.filter(r=>amount(r[c]||'')!==undefined).length/data.length;
    const name=[0,1,2].find(c=>c<width&&share(c)<.3&&new Set(data.map(r=>r[c])).size>data.length*.7);
    if(name===undefined)continue;
    for(let c=0,n=0;c<width&&n<3;c++){
      if(c===name||share(c)<.7)continue;
      const items=data.map(r=>[clean(r[name],40),amount(r[c]||'')]).filter(([k,v])=>k&&v!==undefined&&v>=0&&!totals.has(k.toLowerCase()));
      if(items.length<3||items.every(i=>i[1]>=1500&&i[1]<=2100&&Number.isInteger(i[1])))continue;
      out.push({title:clean([title,head[c]].filter(Boolean).join(': '),110)||'table',unit:/%|percent|share/i.test(head[c]||'')?'%':'',items:items.sort((a,b)=>b[1]-a[1]).slice(0,40)});n++;
    }
    if(out.length>=6)break;
  }
  return out.slice(0,6);
}
// Pictures of a page: the one it presents itself with, then those in its text.
function picturesOf(html,base,most=14){
  const doors=[...html.matchAll(/<a\b([^>]*)>((?:(?!<\/a>)[\s\S]){0,1600}?<img\b[\s\S]{0,1600}?)<\/a>/gi)].map(([,a,inner])=>({inner,href:/href=["']([^"']+)/i.exec(a)?.[1],name:clean(plain(/title=["']([^"']+)/i.exec(a)?.[1]||inner.replace(/<img[^>]*>/gi,' ')),90)}));
  const out=[],add=(alt,raw,tag)=>{try{const u=address(new URL(plain(raw).trim(),base).href).href;if(/\.(svg|gif|ico)(\?|$)|sprite|pixel|avatar|badge|shields\.io|logo-?small|icon/i.test(u)||out.some(p=>p[1]===u)||out.length>=most)return;const door=tag&&doors.find(d=>d.inner.includes(tag));let opens;if(door?.href)try{opens=address(new URL(plain(door.href).trim(),base).href).href;if(/\.(jpe?g|png|webp|tiff?|zip|pdf)$/i.test(opens))opens=undefined}catch{}out.push([clean(plain(alt||'')||door?.name||'',90),u,opens])}catch{}};
  const og=/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)/i.exec(html)?.[1]||/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']og:image["']/i.exec(html)?.[1];
  if(og)add(/<meta[^>]+og:title["'][^>]*content=["']([^"']*)/i.exec(html)?.[1]||'the page itself',og);
  for(const [tag] of html.matchAll(/<img\b[^>]*>/gi)){
    const at=n=>new RegExp('\\b'+n+'=["\']([^"\']*)','i').exec(tag)?.[1],w=Number(at('width')),h=Number(at('height'));
    if(w&&w<180||h&&h<140)continue;
    const set=(at('srcset')||at('data-srcset')||'').split(/,\s+/).map(s=>s.trim().split(/\s+/)).filter(s=>s[0]).sort((a,b)=>parseFloat(b[1]||0)-parseFloat(a[1]||0)).find(s=>parseFloat(s[1]||0)<=2000);
    const src=set?.[0]||at('data-src')||at('src');if(src&&!/^data:/.test(src))add(at('alt'),src,tag);
  }
  return out;
}
// Goods that a page describes for programs (schema.org "Product"): each with its
// name, its picture, its price and its own page. Whatever shop writes them so can
// stand as a place here, with no source of its own.
function goods(html,base){
  const out=new Map();
  for(const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    let data;try{data=JSON.parse(m[1])}catch{continue}
    (function walk(x,depth){
      if(!x||typeof x!=='object'||depth>8||out.size>=40)return;
      if(Array.isArray(x))return x.forEach(i=>walk(i,depth+1));
      if([].concat(x['@type']||[]).includes('Product')&&typeof x.name==='string'&&x.name.trim()){
        const shown=[].concat(x.image||[]).map(i=>typeof i==='string'?i:i?.url||i?.contentUrl).find(Boolean),offer=[].concat(x.offers||[])[0]||{};
        const price=Number(offer.price??offer.lowPrice??offer.priceSpecification?.price??NaN),currency=offer.priceCurrency||offer.priceSpecification?.priceCurrency;
        let image,href;
        if(typeof shown==='string'&&shown.trim())try{image=address(new URL(plain(shown).trim(),base).href).href}catch{}
        if(typeof (x.url||offer.url)==='string')try{href=address(new URL(plain(x.url||offer.url).trim(),base).href).href}catch{}
        if(image){
          const id=clean(String(x.sku||x.productID||x.mpn||'')||(href||x.name).replace(/[^\w-]+/g,'-').slice(-40),40);
          if(!out.has(id))out.set(id,{id,name:clean(plain(x.name),90),image,guest:true,...(href?{href}:{}),...(Number.isFinite(price)&&price>=0&&/^[A-Z]{3}$/.test(currency||'')?{price,currency}:{}),
            record:JSON.stringify({name:clean(plain(x.name),160),about:clean(plain(String(x.description||'')),500)||undefined,brand:clean(x.brand?.name||(typeof x.brand==='string'?x.brand:''),60)||undefined,rating:x.aggregateRating?.ratingValue,votes:x.aggregateRating?.reviewCount??x.aggregateRating?.ratingCount,price:Number.isFinite(price)?price:undefined,currency,inStock:/InStock/i.test(String(offer.availability||''))||undefined})});
        }
        return;
      }
      for(const v of Object.values(x))walk(v,depth+1);
    })(data,0);
  }
  return [...out.values()];
}
function page(r){
  const html=r.text.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|svg|noscript|template|iframe)\b[\s\S]*?<\/\1>/gi,' ');
  const main=/<(main|article)\b[\s\S]*?<\/\1>/i.exec(html)?.[0],part=main&&main.length>1500?main:html.replace(/<(nav|footer|header|aside|form)\b[\s\S]*?<\/\1>/gi,' ');
  const body=plain(part.replace(/<(h[1-4])[^>]*>/gi,'\n# ').replace(/<(p|li|br|tr|div|section|\/h[1-4])[^>]*>/gi,'\n')).split('\n').map(l=>clean(l,700)).filter(l=>l.length>2&&l!=='#').join('\n');
  const links=[];for(const [,h,t] of part.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){const name=clean(plain(t),70);if(name.length<3||links.length>=60)continue;try{const u=address(new URL(plain(h).trim(),r.url).href).href;if(!links.some(l=>l[1]===u))links.push([name,u])}catch{}}
  const meta=n=>clean(plain(new RegExp('<meta[^>]+(?:name|property)=["\\\']'+n+'["\\\'][^>]*content=["\\\']([^"\\\']*)','i').exec(r.text)?.[1]||''),300);
  return {title:clean(plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(r.text)?.[1]||''),140)||new URL(r.url).hostname,about:meta('description')||meta('og:description'),text:body.slice(0,6000),links:links.slice(0,40),numbers:tables(part),pictures:picturesOf(r.text.slice(0,20000).match(/<head[\s\S]*?<\/head>/i)?.[0]+part,r.url),things:goods(r.text,r.url)};
}
// A feed: what was published lately, newest first, each with its own page.
function feed(r){
  // What a feed carries is often a page wrapped once more: its marks are taken off twice.
  const inner=(x,n)=>(new RegExp('<'+n+'\\b[^>]*>([\\s\\S]*?)</'+n+'>','i').exec(x)?.[1]||'').replace(/<!\[CDATA\[|\]\]>/g,' '),tag=(x,n)=>clean(plain(plain(inner(x,n))),400);
  const shown=x=>{const raw=/<(?:enclosure|media:content|media:thumbnail)\b[^>]*url=["']([^"']+)["'][^>]*>/i.exec(x)?.[1]||/<img\b[^>]*src=["']([^"']+)/i.exec(plain(inner(x,'description')||inner(x,'content:encoded')||inner(x,'content')||inner(x,'summary')))?.[1];
    try{const u=address(new URL(plain(raw||'').trim(),r.url).href);return /\.(jpe?g|png|webp)$/i.test(u.pathname)?u.href:undefined}catch{}};
  const head=r.text.split(/<(?:item|entry)\b/i)[0],items=[...r.text.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].slice(0,30).map(([x])=>{
    let link=tag(x,'link')||/<link\b[^>]*href=["']([^"']+)/i.exec(x)?.[1]||'';try{link=address(new URL(plain(link).trim(),r.url).href).href}catch{link=''}
    return {title:tag(x,'title'),link,picture:shown(x),date:clean(tag(x,'pubDate')||tag(x,'updated')||tag(x,'published')||tag(x,'dc:date'),32),about:clean(tag(x,'description')||tag(x,'summary')||tag(x,'content'),260)}}).filter(i=>i.title);
  if(!items.length)return;
  return {title:tag(head,'title')||new URL(r.url).hostname,about:tag(head,'description')||tag(head,'subtitle')||'a feed',text:items.map(i=>(i.date?i.date+' ':'')+i.title+(i.about&&i.about!==i.title?': '+i.about:'')).join('\n').slice(0,7000),links:items.filter(i=>i.link).slice(0,30).map(i=>[clean(i.title,70),i.link]),numbers:[],
    pictures:items.filter(i=>i.picture).slice(0,12).map(i=>[clean(i.title,120),i.picture,i.link||undefined])};
}
// Records of one kind in a JSON answer, with the amounts they carry: offered as numbers.
function counted(v){
  const out=[];
  (function walk(x,key,depth){
    if(out.length>=3||depth>4||!x||typeof x!=='object')return;
    if(Array.isArray(x)){
      const rows=x.filter(i=>i&&typeof i==='object'&&!Array.isArray(i));
      if(rows.length>2&&rows.length===x.length){
        const keys=Object.keys(rows[0]),label=keys.find(k=>/^(name|title|label|country|city|date|year|id|key|symbol|code)$/i.test(k)&&rows.every(r=>['string','number'].includes(typeof r[k])))||keys.find(k=>rows.every(r=>typeof r[k]==='string'&&r[k].length<60));
        if(label)for(const k of keys){
          if(k===label||out.length>=3||/(^|_)(id|lat|lon|lng|latitude|longitude|timestamp|zip|code)$/i.test(k))continue;
          const items=rows.map(r=>[clean(String(r[label]),50),r[k]]).filter(i=>i[0]&&typeof i[1]==='number'&&Number.isFinite(i[1])&&i[1]>=0);
          if(items.length>2&&items.length>=rows.length*.8&&new Set(items.map(i=>i[1])).size>1)out.push({title:(key?key+': ':'')+k+' by '+label,unit:'',items:items.slice(0,60)});
        }
        return;
      }
      return x.slice(0,3).forEach(i=>walk(i,key,depth+1));
    }
    for(const [k,i] of Object.entries(x))walk(i,k,depth+1);
  })(v,'',0);
  return out;
}
function sheet(r){
  if(/json/.test(r.type)){const v=JSON.parse(r.text);return {title:r.url.split('/').pop()||r.url,about:'JSON',text:digest(v,6000),links:[],numbers:counted(v)}}
  if(/xml|rss|atom/.test(r.type)||/^\s*<\?xml|^\s*<(rss|feed)\b/i.test(r.text.slice(0,300))){const f=feed(r);if(f)return f;return {title:r.url.split('/').pop()||r.url,about:'XML',text:clean(plain(r.text),6000),links:[],numbers:[]}}
  const lines=r.text.split(/\r?\n/).filter(Boolean),cut=/\t/.test(lines[0]||'')?'\t':',',rows=lines.slice(0,400).map(l=>l.split(cut).map(c=>clean(c.replace(/^"|"$/g,''),60)));
  const numbers=[];if(/csv|tab-separated/.test(r.type)||/\.(csv|tsv)$/i.test(new URL(r.url).pathname))for(let c=1;c<(rows[0]?.length||0)&&numbers.length<3;c++){const items=rows.slice(1).map(x=>[x[0],amount(x[c]||'')]).filter(i=>i[0]&&i[1]>=0);if(items.length>2)numbers.push({title:rows[0][c],unit:'',items:items.sort((a,b)=>b[1]-a[1]).slice(0,40)})}
  return {title:r.url.split('/').pop()||r.url,about:'text',text:r.text.slice(0,6000),links:[],numbers};
}
function web({keep=40,reach=defaults(),extensions}={}){
  const most=()=>(extensions?.value('pages','most')??2.5)*1e6;
  const shut=()=>{if(!reach.on('open-web'))throw Error('The owner has switched the open web off')};
  const known=new Map();
  // Everything read in the last half hour is remembered, so that going back costs nothing.
  async function read(raw,signal){
    shut();const u=address(raw),key=u.href,old=known.get(key);
    if(old&&Date.now()-old.at<18e5)return old.page;
    const limit=AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean));
    let out=/^(www\.)?github\.com$/.test(u.hostname)?reach.on('github')?await github(u,limit,reach):(()=>{throw Error('The owner has switched GitHub off')})():null;
    if(!out){
      const r=await get(key,{signal:limit,max:/\.(jpe?g|png|webp)$/i.test(u.pathname)?12e6:most()});
      if(r.status>=400)throw Error(new URL(r.url).hostname+' answered '+r.status);
      // An address of a picture is the picture itself: it is there to be shown.
      if(/^image\/(jpeg|png|webp)/.test(r.type)){const name=decodeURIComponent(u.pathname.split('/').pop()||'picture').replace(/\.\w+$/,'').replace(/[_-]+/g,' ');out={title:name,about:'a picture',text:'This address is a single picture, "'+name+'". Show it with "picture"; say what it shows only as far as its name tells.',links:[],numbers:[],pictures:[[name,key,key,true]]}}
      else if(/pdf/.test(r.type))throw Error('This is a PDF, which cannot be read here yet. Look for the same thing as a web page');
      else if(!/html|json|text|xml|csv/.test(r.type))throw Error('This is not a page to read: '+r.type.slice(0,40));
      else
      out=/html/.test(r.type)?page(r):sheet(r);
    }
    out={url:key,...out};
    known.set(key,{at:Date.now(),page:out});if(known.size>keep)known.delete(known.keys().next().value);
    return out;
  }
  // A picture named by a page, by the same rules as the page itself.
  async function picture(raw,signal){
    shut();
    const r=await get(raw,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean)),accept:'image/webp,image/jpeg,image/png;q=.9,*/*;q=.1',max:12e6}),d=r.data;
    if(r.status>=400)throw Error('The picture answered '+r.status);
    const type=d[0]===0xff&&d[1]===0xd8?'image/jpeg':d.subarray(1,4).toString()==='PNG'?'image/png':d.subarray(8,12).toString()==='WEBP'?'image/webp':null;
    if(!type)throw Error('This is not a photograph');
    return {data:d,type};
  }
  return {read,picture};
}
export {web,address,page,amount,open,goods,get,sheet,picturesOf,clean};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'open-web',provider:'open-web',name:'The open web',kind:'open web',purpose:'Reads a public page, a feed, a table or a picture that the viewer, a page or a writer names.',entry:null,
    rule:'Plain public https addresses only (port 443), never inside this computer or its network, checked again after every redirect; no cookies and no account; an address of a writer\'s own with a query is followed only if a page or the viewer gave it.',sends:'only the address'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='open-web',kind='api',calls={read:web,reader:web,address};
