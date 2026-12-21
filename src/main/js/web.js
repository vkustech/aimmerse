// Rows that sum up the others, in the languages the server knows.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import * as languages from './languages.js';
import {digest} from './sources.js';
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
// `headers` go to the first address only: a redirect never carries them on.
function get(raw,{signal,accept='text/html,application/json;q=.9,text/plain;q=.8,*/*;q=.1',max=2.5e6,hops=4,headers}={}){
  return new Promise((resolve,reject)=>{
    const u=address(raw),req=https.get(u,{lookup,signal,headers:{'User-Agent':agent,Accept:accept,'Accept-Language':'en,ru;q=.8',...headers},timeout:9000},res=>{
      if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
        res.resume();
        if(!hops)return reject(Error('Too many redirects'));
        try{return resolve(get(new URL(res.headers.location,u).href,{signal,accept,max,hops:hops-1}))}catch(error){return reject(error)}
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
// ---- GitHub, through its public interface: 60 questions an hour without an
// account. The owner's own token (GITHUB_TOKEN or GH_TOKEN in the environment)
// lifts that to thousands; it is sent to api.github.com and nowhere else.
let warned=false;
const day=d=>String(d||'').slice(0,10),line=(t,n=110)=>clean(String(t||'').split('\n')[0],n);
async function github(u,signal){
  const token=process.env.GITHUB_TOKEN||process.env.GH_TOKEN;
  const [,owner,repo,kind,...rest]=u.pathname.split('/').map(decodeURIComponent),api=async (path,accept='application/vnd.github+json')=>{
    const r=await get('https://api.github.com'+path,{signal,accept,max:9e6,...(token&&/^[\w.-]{20,255}$/.test(token)?{headers:{Authorization:'Bearer '+token}}:{})});
    if(r.status===403||r.status===429){if(!token&&!warned){warned=true;console.warn('GitHub: the hourly limit for readers without an account is used up. Set GITHUB_TOKEN to lift it.')}throw Error('GitHub allows no more questions for now')}
    if(r.status===404)throw Error('GitHub shows nothing at this address; it may be private');
    if(r.status>=300)throw Error('GitHub answered '+r.status);
    return /raw/.test(accept)?r.text:JSON.parse(r.text);
  };
  if(!owner)return;
  if(!repo){
    const [who,repos]=await Promise.all([api('/users/'+encodeURIComponent(owner)),api('/users/'+encodeURIComponent(owner)+'/repos?sort=pushed&per_page=60')]);
    return {title:who.name||who.login,about:clean(who.bio,200),text:clean(JSON.stringify({type:who.type,publicRepositories:who.public_repos,followers:who.followers,since:who.created_at?.slice(0,4)}),600)+'\n'+repos.slice(0,30).map(r=>r.name+': '+clean(r.description,120)).join('\n'),
      links:repos.slice(0,30).map(r=>[r.name,r.html_url]),numbers:[{title:'stars by repository',unit:'stars',items:repos.filter(r=>r.stargazers_count).map(r=>[r.name,r.stargazers_count]).sort((a,b)=>b[1]-a[1]).slice(0,30)},{title:'size by repository',unit:'bytes',items:repos.map(r=>[r.name,r.size*1024]).filter(i=>i[1]).sort((a,b)=>b[1]-a[1]).slice(0,30)}].filter(d=>d.items.length>1)};
  }
  const base='/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo.replace(/\.git$/,''));
  if(kind==='blob'&&rest.length>1)return {...sheet({...await get('https://raw.githubusercontent.com/'+[owner,repo,...rest].map(encodeURIComponent).join('/'),{signal}),type:'text/plain',url:u.href}),title:rest.slice(1).join('/')};
  const quiet=p=>p.catch(()=>null);
  // One issue or pull request: what it says and how the talk went.
  if((kind==='issues'||kind==='pull')&&/^\d+$/.test(rest[0]||'')){
    const [it,talk]=await Promise.all([api(base+'/issues/'+rest[0]),quiet(api(base+'/issues/'+rest[0]+'/comments?per_page=12'))]);
    return {title:owner+'/'+repo+' #'+it.number+': '+clean(it.title,140),about:(it.pull_request?'pull request':'issue')+', '+it.state+(it.pull_request?.merged_at?', merged '+day(it.pull_request.merged_at):''),
      text:JSON.stringify({by:it.user?.login,opened:day(it.created_at),updated:day(it.updated_at),closed:day(it.closed_at)||undefined,labels:it.labels?.map(l=>l.name).slice(0,8),comments:it.comments,reactions:it.reactions?.total_count||undefined})+'\n'+clean(String(it.body||'(no description)').replace(/<!--[\s\S]*?-->/g,' '),2400)+
        (talk?.length?'\nCOMMENTS\n'+talk.map(c=>day(c.created_at)+' '+c.user?.login+': '+clean(c.body,420)).join('\n'):''),links:[['the repository','https://github.com/'+owner+'/'+repo]]};
  }
  // The releases, or the commits, when just these are asked for: more of them and in more words.
  if(kind==='releases'&&!rest.length){
    const list=await api(base+'/releases?per_page=12');
    return {title:owner+'/'+repo+' releases',about:list.length?'the '+list.length+' newest releases':'no releases',text:list.map(r=>day(r.published_at)+' '+(r.name||r.tag_name)+(r.prerelease?' (pre-release)':'')+'\n'+clean(String(r.body||'').replace(/[#*`>]|\[([^\]]*)\]\([^)]*\)/g,'$1'),700)).join('\n\n')||'No releases are published here.',links:[['the repository','https://github.com/'+owner+'/'+repo]]};
  }
  if(kind==='commits'&&rest.length<2){
    const list=await api(base+'/commits?per_page=60');
    return {title:owner+'/'+repo+' commits',about:'the last '+list.length+' commits, newest first',text:list.map(c=>day(c.commit?.author?.date)+' '+(c.author?.login||c.commit?.author?.name||'?')+': '+line(c.commit?.message,160)).join('\n'),links:[['the repository','https://github.com/'+owner+'/'+repo]]};
  }
  const about=await api(base);
  const [readme,languages,tree,people,commits,releases,open]=await Promise.all([quiet(api(base+'/readme','application/vnd.github.raw+json')),quiet(api(base+'/languages')),quiet(api(base+'/git/trees/'+encodeURIComponent(about.default_branch)+'?recursive=1')),quiet(api(base+'/contributors?per_page=12')),
    quiet(api(base+'/commits?per_page=100')),quiet(api(base+'/releases?per_page=6')),quiet(api(base+'/issues?state=open&sort=updated&per_page=14'))]);
  const numbers=[],lately=[];
  // What has been happening: the last commits, releases, and what is being discussed now.
  if(commits?.length){
    const weeks=new Map(),authors=new Map();
    for(const c of commits){
      const at=new Date(c.commit?.author?.date||0);if(!at.getTime())continue;
      const monday=new Date(Date.UTC(at.getUTCFullYear(),at.getUTCMonth(),at.getUTCDate()-(at.getUTCDay()+6)%7)).toISOString().slice(0,10);
      weeks.set(monday,(weeks.get(monday)||0)+1);const who=c.author?.login||c.commit?.author?.name||'?';authors.set(who,(authors.get(who)||0)+1);
    }
    lately.push('LAST COMMITS (newest first; '+commits.length+' read, back to '+day(commits.at(-1).commit?.author?.date)+')\n'+commits.slice(0,14).map(c=>day(c.commit?.author?.date)+' '+(c.author?.login||c.commit?.author?.name||'?')+': '+line(c.commit?.message)).join('\n'));
    const byWeek=[...weeks].sort((a,b)=>a[0]<b[0]?-1:1).slice(-20);
    if(byWeek.length>2)numbers.push({title:'commits by week (week beginning)',unit:'commits',items:byWeek});
    if(authors.size>1)numbers.push({title:'who wrote the last '+commits.length+' commits',unit:'commits',items:[...authors].sort((a,b)=>b[1]-a[1]).slice(0,12)});
  }
  if(releases?.length)lately.push('RELEASES (newest first)\n'+releases.map(r=>day(r.published_at)+' '+(r.name||r.tag_name)+(r.prerelease?' (pre-release)':'')+': '+clean(String(r.body||'').replace(/[#*`>]|\[([^\]]*)\]\([^)]*\)/g,'$1'),260)).join('\n'));
  if(open?.length)lately.push('OPEN NOW, LAST TOUCHED FIRST\n'+open.map(i=>'#'+i.number+(i.pull_request?' [pull request] ':' [issue] ')+clean(i.title,110)+' (by '+i.user?.login+', '+i.comments+' comments, '+day(i.updated_at)+')').join('\n'));
  if(tree?.tree?.length){
    const root={name:about.name,children:new Map()};let files=0;
    for(const f of tree.tree){
      if(f.type!=='blob'||!f.size)continue;files++;let at=root;const parts=f.path.split('/');
      parts.forEach((p,i)=>{if(i===parts.length-1)at.children.set(p,{name:p,size:f.size});else{if(!at.children.get(p)?.children)at.children.set(p,{name:p,children:new Map()});at=at.children.get(p)}});
    }
    const pack=n=>{if(!n.children)return [n.name,n.size];let list=[...n.children.values()].map(pack);return [n.name,list]};
    numbers.push({title:'files by folder and size',unit:'bytes',items:pack(root)[1],files});
  }
  if(languages&&Object.keys(languages).length)numbers.push({title:'code by language',unit:'bytes',items:Object.entries(languages).slice(0,20)});
  if(people?.length>1)numbers.push({title:'commits by contributor',unit:'commits',items:people.filter(p=>p.login).map(p=>[p.login,p.contributions])});
  return {title:about.full_name,about:clean(about.description,300),text:JSON.stringify({stars:about.stargazers_count,forks:about.forks_count,openIssues:about.open_issues_count,language:about.language,topics:about.topics?.slice(0,12),licence:about.license?.spdx_id,created:about.created_at?.slice(0,10),lastPush:about.pushed_at?.slice(0,10)})+(lately.length?'\n'+lately.join('\n'):'')+'\nREADME\n'+String(readme||'(none)').replace(/<!--[\s\S]*?-->|<[^>]+>|!\[[^\]]*\]\([^)]*\)/g,' ').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').slice(0,4500),
    links:[...(about.homepage&&/^https:/.test(about.homepage)?[['homepage',about.homepage]]:[]),...(open||[]).slice(0,8).map(i=>['#'+i.number+' '+clean(i.title,60),i.html_url]).filter(l=>/^https:\/\/github\.com\//.test(l[1]||''))],numbers,
    base:'https://github.com'+base.slice(6)+'/blob/HEAD/',pictures:picturesOf(String(readme||'').replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g,(m,a,u)=>'<img alt="'+a.replace(/"/g,'')+'" src="'+u+'">').replace(/github\.com\/([^/"]+\/[^/"]+)\/(?:blob|raw)\//g,'raw.githubusercontent.com/$1/'),'https://raw.githubusercontent.com/'+base.slice(7)+'/HEAD/')};
}
// The public register of live sources (MCP): which of them know a subject and
// can be opened by their address alone, without an account.
async function register(words,signal){
  const r=await get('https://registry.modelcontextprotocol.io/v0/servers?limit=40&search='+encodeURIComponent(String(words).slice(0,60)),{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)].filter(Boolean)),accept:'application/json'});
  if(r.status>=400)throw Error('The register of sources answered '+r.status);
  const seen=new Set(),out=[];
  for(const e of JSON.parse(r.text).servers||[]){
    const s=e.server||{},state=e._meta?.['io.modelcontextprotocol.registry/official'];
    if(state&&(state.status!=='active'||state.isLatest===false))continue;
    const remote=(s.remotes||[]).find(x=>x.type==='streamable-http'&&/^https:\/\/[^{}\s]+$/.test(x.url||'')&&!(x.headers||[]).some(h=>h.isRequired));
    if(!remote)continue;
    let url;try{url=address(remote.url).href}catch{continue}
    if(seen.has(url))continue;seen.add(url);
    out.push({name:clean(s.title||s.name,60),about:clean(s.description,200),address:url});
    if(out.length>=8)break;
  }
  return out;
}
function web({keep=40}={}){
  const known=new Map();
  // Everything read in the last half hour is remembered, so that going back costs nothing.
  async function read(raw,signal){
    const u=address(raw),key=u.href,old=known.get(key);
    if(old&&Date.now()-old.at<18e5)return old.page;
    const limit=AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean));
    let out=/^(www\.)?github\.com$/.test(u.hostname)?await github(u,limit):null;
    if(!out){
      const r=await get(key,{signal:limit,max:/\.(jpe?g|png|webp)$/i.test(u.pathname)?12e6:2.5e6});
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
    const r=await get(raw,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean)),accept:'image/webp,image/jpeg,image/png;q=.9,*/*;q=.1',max:12e6}),d=r.data;
    if(r.status>=400)throw Error('The picture answered '+r.status);
    const type=d[0]===0xff&&d[1]===0xd8?'image/jpeg':d.subarray(1,4).toString()==='PNG'?'image/png':d.subarray(8,12).toString()==='WEBP'?'image/webp':null;
    if(!type)throw Error('This is not a photograph');
    return {data:d,type};
  }
  return {read,picture};
}
export {web,address,page,amount,open,register,goods};
