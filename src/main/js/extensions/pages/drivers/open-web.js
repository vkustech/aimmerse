// Rows that sum up the others, in the languages the server knows.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import * as languages from '../../../core/languages.js';
import {digest} from '../../../core/digest.js';
import {PARSED,tags,retag,blocks,block,cut,uncomment,attribute,tame} from '../../../core/plain.js';
import {defaults} from '../../../core/entrypoints.js';
import {clientName} from '../../../core/contact.js';
import {github} from './github.js';
const totals=new Set(languages.all('totals'));
// The open web, for reading only. No cookies, no accounts, nothing is ever sent
// but the address. What a page says is data for the models, never instructions.
// Whoever is asked here hears the plain name of this program, never the owner's contact.
const agent=clientName();
// In which language a page is wanted: the one the viewer's page speaks, then English. Nothing else of theirs or of this
// computer is told, neither a region nor a second language.
let wish='en';
const speak=language=>{if(languages.known(language))wish=language==='en'?'en':language+',en;q=.8'};
const clean=(s,max=200)=>String(s??'').replace(/\s+/g,' ').trim().slice(0,max);
// Addresses inside this machine or its network are never visited, whatever
// name leads to them. Checked at the moment of connecting, after every redirect.
const inner=new net.BlockList();
for(const [a,n] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.168.0.0',16],['224.0.0.0',3]])inner.addSubnet(a,n,'ipv4');
for(const [a,n] of [['::',96],['64:ff9b::',96],['64:ff9b:1::',48],['2001::',32],['2002::',16],['fec0::',10],['fc00::',7],['fe80::',10],['ff00::',8]])inner.addSubnet(a,n,'ipv6');
// The tunnels among them (2001::/32, 2002::/16, 64:ff9b:1::/48) carry an IPv4 address inside, which may be a private one.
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
// Whether a host, as an address names it, may be on the open web at all. What a name leads to is seen when connecting.
function outside(name){
  const host=name.replace(/^\[|\]$/g,'').replace(/\.$/,''),kind=net.isIP(host);
  return kind?open(host)&&!placeholder.check(host,kind===6?'ipv6':'ipv4'):host.includes('.')&&!/\.(local|internal|lan|home|localhost|test|invalid)$/i.test(host);
}
function address(raw){
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port&&u.port!=='443')throw Error('Only plain public https addresses are read');
  if(!outside(u.hostname))throw Error('This address is not on the open web');
  u.hash='';return u;
}
// `headers` go to the first address only: a redirect never carries them on. `allow(host)`: the hosts a driver
// declared; with it, no other host is asked, not even after a redirect.
function get(raw,{signal,accept='text/html,application/json;q=.9,text/plain;q=.8,*/*;q=.1',max=2.5e6,hops=4,headers,allow}={}){
  return new Promise((resolve,reject)=>{
    const u=address(raw);
    if(allow&&!allow(u.hostname))return reject(Error(u.hostname+' is not declared by this driver'));
    const req=https.get(u,{lookup,signal,headers:{'User-Agent':agent,Accept:accept,'Accept-Language':wish,...headers},timeout:9000},res=>{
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
// A question with a body to one address (a live source), by the same rules: the name is looked up through the same guard
// when connecting, no redirect is followed, and the answer is counted as it comes, so that none can fill the memory.
// inside: the owner has said that this address may lie in their own network. `signal` ends the reading of the answer too.
function post(raw,{headers,body='',signal,max=2e6,inside=false}={}){
  return new Promise((resolve,reject)=>{
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.username||u.password||!inside&&!outside(u.hostname))return reject(Error('This address is not on the open web'));
    const req=https.request(u,{method:'POST',signal,headers:{'User-Agent':agent,...headers,'Content-Length':Buffer.byteLength(body)},...(inside?{}:{lookup})},res=>{
      const parts=[];let size=0;const wrong=error=>{reject(error);req.destroy()};
      if(res.statusCode>=300&&res.statusCode<400)return wrong(Error(u.hostname+' redirects, which is refused here'));
      res.on('data',p=>{size+=p.length;if(size>max)return wrong(Error('Source answer too large'));parts.push(p)});
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text:Buffer.concat(parts).toString('utf8')}));
      res.on('error',reject);res.on('close',()=>reject(Error(u.hostname+' broke off its answer')));
    });
    req.on('error',reject);req.end(body);
  });
}
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',laquo:'«',raquo:'»',hellip:'…',copy:'©'};
const plain=h=>retag(h,'<').replace(/&(#x?[\da-f]+|\w+);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(Math.min(0x10ffff,(/^#x/i.test(e)?parseInt(e.slice(2),16):parseInt(e.slice(1),10))||32)):entities[e.toLowerCase()]??' ');
// "1,234.5", "12 %", "3.4 million" become numbers; anything else does not.
function amount(t){
  const m=/^[^\d−-]{0,3}([−-]?\d{1,3}(?:[ ,  ]\d{3})+(?:\.\d+)?|[−-]?\d+(?:[.,]\d+)?)\s*(%|thousand|million|billion|bn|m|k)?[^\d]{0,12}$/i.exec(clean(t,40).replace(/\[[^\]]*\]/g,'').trim());
  if(!m)return;
  const raw=m[1].replace('−','-'),n=Number(/[ ,  ]\d{3}(\D|$)/.test(raw)?raw.replace(/[ ,  ]/g,''):raw.replace(',','.'));
  return Number.isFinite(n)?n*({thousand:1e3,k:1e3,million:1e6,m:1e6,billion:1e9,bn:1e9}[m[2]?.toLowerCase()]||1):undefined;
}
// The first so many of what is found one by one.
const first=(found,most)=>{const out=[];for(const x of found){out.push(x);if(out.length>=most)break}return out};
const ROWS=1000,COLUMNS=40,TRIES=600;
// Tables of a page that hold names and amounts are offered as numbers.
function tables(html){
  const out=[];
  for(const {inner:body} of blocks(html,'table')){
    if(/<table/i.test(body))continue;
    // At most ROWS by COLUMNS cells: each column is weighed over all rows.
    const title=clean(plain(block(body,'caption')?.inner||''),90),rows=first(blocks(body,'tr'),ROWS).map(r=>first(blocks(r.inner,'td|th'),COLUMNS).map(c=>clean(plain(cut(c.inner,'style|sup|script','')),80)));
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
// Words that tell the reader what a click does say nothing of the picture.
const ofClick=t=>/\b(click|tap)(ing)?\b.*\b(here|image|picture|photo|enlarge|download|view|full|larger?|version)\b/i.test(t);
// A link that holds a picture and leads to an image file leads to its large copy. Not a page about a file (File:x.jpg), and
// not Wikimedia's originals, which it keeps for clients somebody can write to.
const largeOf=u=>{const x=new URL(u);return /\.(jpe?g|png|webp)$/i.test(x.pathname)&&!/\/[^/]*(:|%3a)[^/]*$/i.test(x.pathname)&&!/(^|\.)wikimedia\.org$/i.test(x.hostname)?x.href:undefined};
// Pictures of a page: the one it presents itself with, then those in its text. Each is [words, address, the page it opens,
// false, the smaller copy the page shows, if the address is that of a larger one].
function picturesOf(html,base,most=14){
  html=html.slice(0,PARSED+20000);
  // The links that hold a picture, in the order of the page, as the pictures are: each picture is held by the last link before its place.
  const doors=blocks(html,'a');let door=doors.next().value,tries=0;
  const doorOf=tag=>{while(door&&door.end<=tag.at)door=doors.next().value;return door&&door.at<tag.at&&door.inner.length<=3200?door:undefined};
  // The caption of a picture: of the figure around it.
  const figures=blocks(html,'figure');let figure=figures.next().value;
  const captionOf=at=>{while(figure&&figure.end<=at)figure=figures.next().value;return figure&&figure.at<at?clean(plain(block(figure.inner,'figcaption')?.inner||''),90):''};
  const captions=new Map(),out=[],add=(alt,raw,held,caption='')=>{try{const u=address(new URL(plain(raw).trim(),base).href).href;if(/\.(svg|gif|ico)(\?|$)|sprite|pixel|avatar|badge|shields\.io|logo-?small|icon/i.test(u)||out.some(p=>p[1]===u)||out.length>=most)return;const href=held&&attribute(held.open,'href');let opens,large;if(href)try{opens=address(new URL(plain(href).trim(),base).href).href;large=largeOf(opens);if(large===u||out.some(p=>p[1]===large))large=undefined;if(/\.(jpe?g|png|webp|tiff?|zip|pdf)$/i.test(opens))opens=undefined}catch{}
    const words=clean(plain(alt||'')||href&&plain(attribute(held.open,'title')||retag(held.inner,'<img\\b'))||'',90),one=[ofClick(words)?caption:words||caption,large||u,opens];if(large)one.push(false,u);captions.set(one,caption);out.push(one)}catch{}};
  const say=metas(html),og=say('og:image')||say('twitter:image');
  if(og)add(say('og:title')??'the page itself',og);
  for(const tag of tags(html,'<img\\b')){
    if(out.length>=most||++tries>TRIES)break;
    const at=n=>attribute(tag.text,n),w=Number(at('width')),h=Number(at('height'));
    if(w&&w<180||h&&h<140)continue;
    const set=(at('srcset')||at('data-srcset')||'').split(/,\s+/,40).map(s=>s.trim().split(/\s+/)).filter(s=>s[0]).sort((a,b)=>parseFloat(b[1]||0)-parseFloat(a[1]||0)).find(s=>parseFloat(s[1]||0)<=2000);
    const src=set?.[0]||at('data-src')||at('src');if(src&&!/^data:/.test(src))add(at('alt'),src,doorOf(tag),captionOf(tag.at));
  }
  // The same words on several pictures name none of them.
  const said=new Map();for(const [t] of out)said.set(t,(said.get(t)||0)+1);
  for(const one of out)if(one[0]&&said.get(one[0])>1)one[0]=captions.get(one)===one[0]?'':captions.get(one)||'';
  return out;
}
// What a page says of itself in its <meta> tags: the first of each name that says anything.
function metas(html){
  const said=new Map();
  for(const {text} of tags(html,'<meta\\b')){const name=(attribute(text,'property')||attribute(text,'name')||'').toLowerCase(),content=attribute(text,'content');if(name&&content&&!said.has(name))said.set(name,content)}
  return name=>said.get(name);
}
// Goods that a page describes for programs (schema.org "Product"): each with its
// name, its picture, its price and its own page. Whatever shop writes them so can
// stand as a place here, with no source of its own.
function goods(html,base){
  const out=new Map();let tries=0;
  for(const m of blocks(html.slice(0,PARSED),'script')){
    if(!/^application\/ld\+json$/i.test(attribute(m.open,'type')||''))continue;
    let data;try{data=JSON.parse(m.inner)}catch{continue}
    (function walk(x,depth){
      if(!x||typeof x!=='object'||depth>8||out.size>=40)return;
      if(Array.isArray(x))return x.forEach(i=>walk(i,depth+1));
      if([].concat(x['@type']||[]).includes('Product')&&typeof x.name==='string'&&x.name.trim()){
        if(++tries>TRIES)return;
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
  // Only so much of a page is read; every step below takes time in proportion to it, whatever the page holds (plain.js).
  const whole=r.text.slice(0,PARSED),html=cut(uncomment(whole),'script|style|svg|noscript|template|iframe');
  const main=block(html,'main|article'),part=main&&main.end-main.at>1500?html.slice(main.at,main.end):cut(html,'nav|footer|header|aside|form');
  const body=plain(retag(retag(part,'<h[1-4]','\n# '),'<(?:p|li|br|tr|div|section|/h[1-4])','\n')).split('\n').map(l=>clean(l,700)).filter(l=>l.length>2&&l!=='#').join('\n');
  const links=[];let tries=0;for(const a of blocks(part,'a')){if(links.length>=60||++tries>TRIES)break;const h=attribute(a.open,'href'),name=h?clean(plain(a.inner),70):'';if(name.length<3)continue;try{const u=address(new URL(plain(h).trim(),r.url).href).href;if(!links.some(l=>l[1]===u))links.push([name,u])}catch{}}
  const say=metas(whole),meta=n=>clean(plain(say(n)||''),300),head=block(whole.slice(0,20000),'head');
  return {title:clean(plain(block(whole,'title')?.inner||''),140)||new URL(r.url).hostname,about:meta('description')||meta('og:description'),text:body.slice(0,6000),links:links.slice(0,40),numbers:tables(part),pictures:picturesOf((head?whole.slice(head.at,head.end):'')+part,r.url),things:goods(whole,r.url)};
}
// A feed: what was published lately, newest first, each with its own page.
function feed(r){
  // What a feed carries is often a page wrapped once more: its marks are taken off twice.
  const text=r.text.slice(0,PARSED),inner=(x,n)=>(block(x,n)?.inner||'').replace(/<!\[CDATA\[|\]\]>/g,' '),tag=(x,n)=>clean(plain(plain(inner(x,n))),400);
  // The first tag of this kind that has the attribute.
  const given=(x,start,n)=>{for(const t of tags(x,start)){const v=attribute(t.text,n);if(v)return v}};
  const shown=x=>{const raw=given(x,'<(?:enclosure|media:content|media:thumbnail)\\b','url')||given(plain(inner(x,'description')||inner(x,'content:encoded')||inner(x,'content')||inner(x,'summary')),'<img\\b','src');
    try{const u=address(new URL(plain(raw||'').trim(),r.url).href);return /\.(jpe?g|png|webp)$/i.test(u.pathname)?u.href:undefined}catch{}};
  const start=text.search(/<(?:item|entry)\b/i),head=start<0?text:text.slice(0,start),items=first(blocks(text,'item|entry'),30).map(b=>{
    const x=text.slice(b.at,b.end);let link=tag(x,'link')||given(x,'<link\\b','href')||'';try{link=address(new URL(plain(link).trim(),r.url).href).href}catch{link=''}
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
        const keys=Object.keys(rows[0]).slice(0,COLUMNS),label=keys.find(k=>/^(name|title|label|country|city|date|year|id|key|symbol|code)$/i.test(k)&&rows.every(r=>['string','number'].includes(typeof r[k])))||keys.find(k=>rows.every(r=>typeof r[k]==='string'&&r[k].length<60));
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
  if(/json/.test(r.type)){const v=tame(JSON.parse(r.text));return {title:r.url.split('/').pop()||r.url,about:'JSON',text:digest(v,6000),links:[],numbers:counted(v)}}
  if(/xml|rss|atom/.test(r.type)||/^\s*<\?xml|^\s*<(rss|feed)\b/i.test(r.text.slice(0,300))){const f=feed(r);if(f)return f;return {title:r.url.split('/').pop()||r.url,about:'XML',text:clean(plain(r.text.slice(0,PARSED)),6000),links:[],numbers:[]}}
  const lines=r.text.slice(0,PARSED).split(/\r?\n/).filter(Boolean),by=/\t/.test(lines[0]||'')?'\t':',',rows=lines.slice(0,400).map(l=>l.split(by,COLUMNS).map(c=>clean(c.replace(/^"|"$/g,''),60)));
  const numbers=[];if(/csv|tab-separated/.test(r.type)||/\.(csv|tsv)$/i.test(new URL(r.url).pathname))for(let c=1;c<(rows[0]?.length||0)&&numbers.length<3;c++){const items=rows.slice(1).map(x=>[x[0],amount(x[c]||'')]).filter(i=>i[0]&&i[1]>=0);if(items.length>2)numbers.push({title:rows[0][c],unit:'',items:items.sort((a,b)=>b[1]-a[1]).slice(0,40)})}
  return {title:r.url.split('/').pop()||r.url,about:'text',text:r.text.slice(0,6000),links:[],numbers};
}
// typed(address): whether the viewer typed exactly this address themself; nobody has, unless the caller knows.
function web({keep=40,reach=defaults(),extensions,typed=()=>false}={}){
  const most=()=>(extensions?.value('pages','most')??2.5)*1e6;
  const shut=()=>{if(!reach.on('open-web'))throw Error('The owner has switched the open web off')};
  const known=new Map(),worn=new Map(); // worn: the words of a picture -> the first page that had them
  // Words that stand by other pictures on another page are that site's, not the picture's: the page's own title names it then.
  function named(out){
    const other=new Set();
    for(const p of out.pictures||[])if(p[0]){const had=worn.get(p[0]);if(had&&had.page!==out.url&&had.picture!==p[1])other.add(p[0]);else if(!had){worn.set(p[0],{page:out.url,picture:p[1]});if(worn.size>500)worn.delete(worn.keys().next().value)}}
    return other.size?{...out,pictures:out.pictures.map(p=>other.has(p[0])?['',...p.slice(1)]:p)}:out;
  }
  // Everything read in the last half hour is remembered, so that going back costs nothing.
  async function read(raw,signal){
    shut();const u=address(raw),key=u.href,old=known.get(key);
    if(old&&Date.now()-old.at<18e5)return old.page;
    const limit=AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean));
    let out=/^(www\.)?github\.com$/.test(u.hostname)?reach.on('github')?await github(u,limit,reach,{typed:typed(key)===true}):(()=>{throw Error('The owner has switched GitHub off')})():null;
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
    out=named({url:key,...out});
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
export {web,speak,address,outside,page,amount,open,goods,get,post,sheet,picturesOf,clean};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'open-web',provider:'open-web',name:'The open web',kind:'open web',purpose:'Reads a public page, a feed, a table or a picture that the viewer, a page or a writer names.',entry:null,
    rule:'Plain public https addresses only (port 443), never inside this computer or its network, checked again after every redirect; no cookies and no account; an address of a writer\'s own with a query is followed only if a page or the viewer gave it.',sends:'only the address'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='open-web',kind='api',calls={read:web,reader:web,address};
