// Rows that sum up the others, in the languages the server knows.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import * as tongues from './tongues.js';
const totals=new Set(tongues.all('totals'));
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
function get(raw,{signal,accept='text/html,application/json;q=.9,text/plain;q=.8,*/*;q=.1',max=2.5e6,hops=4}={}){
  return new Promise((resolve,reject)=>{
    const u=address(raw),req=https.get(u,{lookup,signal,headers:{'User-Agent':agent,Accept:accept,'Accept-Language':'en,ru;q=.8'},timeout:9000},res=>{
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
function page(r){
  const html=r.text.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|svg|noscript|template|iframe)\b[\s\S]*?<\/\1>/gi,' ');
  const main=/<(main|article)\b[\s\S]*?<\/\1>/i.exec(html)?.[0],part=main&&main.length>1500?main:html.replace(/<(nav|footer|header|aside|form)\b[\s\S]*?<\/\1>/gi,' ');
  const body=plain(part.replace(/<(h[1-4])[^>]*>/gi,'\n# ').replace(/<(p|li|br|tr|div|section|\/h[1-4])[^>]*>/gi,'\n')).split('\n').map(l=>clean(l,700)).filter(l=>l.length>2&&l!=='#').join('\n');
  const links=[];for(const [,h,t] of part.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){const name=clean(plain(t),70);if(name.length<3||links.length>=60)continue;try{const u=address(new URL(plain(h).trim(),r.url).href).href;if(!links.some(l=>l[1]===u))links.push([name,u])}catch{}}
  const meta=n=>clean(plain(new RegExp('<meta[^>]+(?:name|property)=["\\\']'+n+'["\\\'][^>]*content=["\\\']([^"\\\']*)','i').exec(r.text)?.[1]||''),300);
  return {title:clean(plain(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(r.text)?.[1]||''),140)||new URL(r.url).hostname,about:meta('description')||meta('og:description'),text:body.slice(0,6000),links:links.slice(0,40),numbers:tables(part),pictures:picturesOf(r.text.slice(0,20000).match(/<head[\s\S]*?<\/head>/i)?.[0]+part,r.url)};
}
function sheet(r){
  if(/json/.test(r.type)){const v=JSON.parse(r.text);return {title:r.url.split('/').pop()||r.url,about:'JSON',text:JSON.stringify(v).slice(0,5000),links:[],numbers:[]}}
  const lines=r.text.split(/\r?\n/).filter(Boolean),cut=/\t/.test(lines[0]||'')?'\t':',',rows=lines.slice(0,400).map(l=>l.split(cut).map(c=>clean(c.replace(/^"|"$/g,''),60)));
  const numbers=[];if(/csv|tab-separated/.test(r.type)||/\.(csv|tsv)$/i.test(new URL(r.url).pathname))for(let c=1;c<(rows[0]?.length||0)&&numbers.length<3;c++){const items=rows.slice(1).map(x=>[x[0],amount(x[c]||'')]).filter(i=>i[0]&&i[1]>=0);if(items.length>2)numbers.push({title:rows[0][c],unit:'',items:items.sort((a,b)=>b[1]-a[1]).slice(0,40)})}
  return {title:r.url.split('/').pop()||r.url,about:'text',text:r.text.slice(0,6000),links:[],numbers};
}
// ---- GitHub, through its public interface: 60 questions an hour without an account.
async function github(u,signal){
  const [,owner,repo,kind,...rest]=u.pathname.split('/').map(decodeURIComponent),api=async (path,accept='application/vnd.github+json')=>{
    const r=await get('https://api.github.com'+path,{signal,accept,max:9e6});
    if(r.status===403||r.status===429)throw Error('GitHub allows no more questions for now');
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
  const about=await api(base),quiet=p=>p.catch(()=>null);
  const [readme,languages,tree,people]=await Promise.all([quiet(api(base+'/readme','application/vnd.github.raw+json')),quiet(api(base+'/languages')),quiet(api(base+'/git/trees/'+encodeURIComponent(about.default_branch)+'?recursive=1')),quiet(api(base+'/contributors?per_page=12'))]);
  const numbers=[];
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
  return {title:about.full_name,about:clean(about.description,300),text:JSON.stringify({stars:about.stargazers_count,forks:about.forks_count,openIssues:about.open_issues_count,language:about.language,topics:about.topics?.slice(0,12),licence:about.license?.spdx_id,created:about.created_at?.slice(0,10),lastPush:about.pushed_at?.slice(0,10)})+'\nREADME\n'+String(readme||'(none)').replace(/<!--[\s\S]*?-->|<[^>]+>|!\[[^\]]*\]\([^)]*\)/g,' ').replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').slice(0,6000),
    links:about.homepage&&/^https:/.test(about.homepage)?[['homepage',about.homepage]]:[],numbers,
    base:'https://github.com'+base.slice(6)+'/blob/HEAD/',pictures:picturesOf(String(readme||'').replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g,(m,a,u)=>'<img alt="'+a.replace(/"/g,'')+'" src="'+u+'">').replace(/github\.com\/([^/"]+\/[^/"]+)\/(?:blob|raw)\//g,'raw.githubusercontent.com/$1/'),'https://raw.githubusercontent.com/'+base.slice(7)+'/HEAD/')};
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
      const r=await get(key,{signal:limit});
      if(r.status>=400)throw Error(new URL(r.url).hostname+' answered '+r.status);
      if(!/html|json|text|xml|csv/.test(r.type))throw Error('This is not a page to read: '+r.type.slice(0,40));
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
export {web,address,page,amount,open};
