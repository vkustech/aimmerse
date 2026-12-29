// A journey that can be sent: what a viewer has just seen, gathered into one
// page that plays by itself. No server, no models, no network: the scenes, their
// pictures and outlines, the map tiles and the page's own scripts are all inside
// the one file, and a small layer in the page (webapp/journey.js) answers what
// the page would otherwise ask its server. It can be opened from a disk, sent as
// a file, or put on any plain web host.
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import * as languages from './languages.js';
import {reserved} from './system.js';
import {barer} from './bare.js';
// What a journey may do, wherever it is opened: nothing that is not named here. No address outside itself is ever asked;
// its workers and pictures are made from what it carries (blob:, data:); it has no form and no other base for its links.
// scripts: which scripts may run. The styles of the page are set by its own scripts, so they stand in the page.
const policy=scripts=>"default-src 'none'; script-src "+scripts+" blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; connect-src blob: data:; base-uri 'none'; form-action 'none'";
// A browser reads every line end as \n before it weighs a script against its hash.
const inline=text=>String(text).replace(/\r\n?/g,'\n').replace(/<\/(script)/gi,'<\\/$1').replace(/<!--/g,'<\\!--');
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const key=(id,part)=>id+(part?'|'+part.map(v=>v.toFixed(3)).join(','):'');
// What a scene needs to be shown again, and no more. A journey is sent to other people: it carries what was on the
// screen, not how it came to be. Each name here is read by the page (webapp main.js, words.js, sheet.js, journey.js).
// The writers' working notes (what to look for, where, what to draw: see, door, part, lead), the times (made), the
// era, the artist (the credit names the maker), the handle of a page's picture (guest), the source's own records
// and anything not named here stay behind.
const shownOf=['id','from','focus','say','work','color','river','map','fig','list','code','photo','shape','model','mechanism',
  'place','things','source','frame','move','arrive','key','look','world','brand','brief','detail','bare','cut','language','question',
  // The second picture of a curtain with its two labels; a dial, shown at the value it had (a replay answers nobody).
  'versus','dial',
  // A free solid thing as its program: the page compiles it again, with no builder.
  'solidScene'];
// A note that the page only asks "was there one?" of: the page waits for what it ordered, the words stay behind.
const ordered=['form','mech','build','solid'];
// What of a thing on a shelf the page shows or opens; the record, the source it came from and the rest stay behind.
const thingOf=['id','name','price','currency','unit','picture','href','plain','note'];
const held=[...thingOf,'count'];
const only=(o,keys)=>Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
function still(step){
  // Of what the viewer opened, only the basket is a scene of the journey: a thing looked into was a way through.
  if(!step||step.card&&!step.card.basket||!step.say&&!step.things?.length)return null;
  const kept=only(step,shownOf);
  for(const k of ordered)if(step[k])kept[k]=true;
  // What the viewer held when the scene left (held): the page shows it gathered again, scene by scene.
  if(step.held?.length)kept.held=step.held.map(t=>only(t,held));
  // A shelf stays as it stood: its other departments would need the source. How the source was asked (tool,
  // arguments), where it lives (from: the address of the connected source) and its pages are its own and stay behind.
  // What was taken from it is marked on it (basket: 'still'); nothing more can be taken.
  if(kept.place)kept.place={tabs:[{label:'',args:{}}],sorts:[],basket:kept.held?'still':false,pages:false};
  // The basket stands as it stood (still): its things, their sum, what was said of them, and the link its source gave
  // for exactly these things, if the viewer asked for one. Nothing in it can be changed, and no press of it asks the flow.
  if(step.card){
    const link=step.ordered?.link;
    kept.card={basket:true,still:true,ready:true,facts:(step.card.facts||[]).filter(f=>Array.isArray(f)).map(f=>f.slice(0,2).map(String)),actions:[],orders:!!link,...(link?{link}:{})};
    kept.focus='';if(step.chart?.items)kept.chart=only(step.chart,['items','unit']);
  }
  if(kept.things)kept.things=kept.things.map(t=>only(t,thingOf));
  // A picture that a page brought along may name the page it opens (opens): the page never follows it. A film stays behind
  // too: the journey has no server to ask for it, and its still is a picture like any other, with the same credit.
  if(kept.photo){const {opens,film,...photo}=kept.photo;kept.photo=photo}
  // Files counted from a repository keep the address their links would start from (base): the page draws no links.
  if(kept.fig?.base){const {base,...fig}=kept.fig;kept.fig=fig}
  // A way onward that a writer offered asks the flow, which is not here: it stays behind. One that means nothing but a public
  // address stays as a link (sealed looks at it as at every other).
  const ways=(step.offers||[]).filter(o=>/^https?:\/\/\S+$/.test(o?.means||'')).map(o=>({label:o.label,href:o.means}));if(ways.length)kept.offers=ways;
  kept.done=true;
  return kept;
}
// A link fit to be sent to other people, or null: http(s) only, no user name or password, no host of a private
// network or of this computer, no fragment, and none of the query parameters that track the viewer or carry a secret.
const secret=/^(utm_.*|fbclid|gclid|yclid|mc_eid|.*(token|secret|signature|password|passwd|session|auth|apikey|api_key|access_key).*|key|sig|code|sid)$/i;
const inner=/\.(local|localhost|internal|lan|home|corp|intranet|test|example|invalid|onion)$/i;
function closed(host){
  host=String(host).toLowerCase().replace(/\.$/,'');
  if(host.startsWith('[')){
    const v6=host.slice(1,-1),mapped=/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v6);
    // An IPv4 address written as IPv6 is judged as the IPv4 address it is.
    if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);return closed([a>>8,a&255,b>>8,b&255].join('.'))}
    return v6==='::'||v6==='::1'||/^f[cd][0-9a-f]{0,2}:/.test(v6)||/^fe[89ab][0-9a-f]?:/.test(v6);
  }
  const ip=/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if(ip){const [a,b]=[+ip[1],+ip[2]];return a===0||a===127||a===10||a===172&&b>=16&&b<=31||a===192&&b===168||a===169&&b===254||a===100&&b>=64&&b<=127}
  return host==='localhost'||!host.includes('.')||inner.test(host);
}
function linkOf(text){
  let u;try{u=new URL(String(text))}catch{return null}
  if(!/^https?:$/.test(u.protocol)||u.username||u.password||closed(u.hostname))return null;
  u.hash='';
  // Only the parameters that go are taken out; the rest of the query stays exactly as it was written.
  if(u.search){
    const name=p=>{try{return decodeURIComponent(p.split('=')[0].replace(/\+/g,' '))}catch{return p.split('=')[0]}};
    const kept=u.search.slice(1).split('&').filter(p=>p&&!secret.test(name(p)));
    u.search=kept.length?'?'+kept.join('&'):'';
  }
  return u.href;
}
// A host no one else should learn of: one that linkOf refuses, or one of the viewer's own prepared sources (own).
const bare=host=>String(host).toLowerCase().replace(/^www\./,'');
const privy=(host,own=[])=>{const h=bare(host).replace(/:\d+$/,'');return own.some(o=>{const k=bare(o);return h===k||h.endsWith('.'+k)})||linkOf('https://'+host)===null};
// A link, as it may leave: null if it is no link to share or it leads to a private host.
const shareable=(url,own)=>{const l=linkOf(url);if(!l)return null;return privy(new URL(l).host,own)?null:l};
// Words that look like a host: a name with dots, an IPv4 or bracketed IPv6 address, localhost; with a port maybe.
const hostlike=t=>/^(\[[0-9a-f:.]+\]|(\d{1,3}\.){3}\d{1,3}|localhost|([\p{L}\d-]+\.)+[\p{L}\d-]+)(:\d+)?$/iu.test(String(t));
// Free text, colours, pictures' handles and the shapes' code are not addresses and are left as they are.
const prose=new Set(['say','focus','key','question','list','code','shape','id','color','glsl']);
// Whether a link left with every word of its query, and had no fragment to lose.
const whole=(was,now)=>{try{const a=new URL(was),b=new URL(now);return a.search===b.search&&!a.hash}catch{return false}};
// One pass over everything a scene keeps, nested or not: an address goes out as a link fit to share, or not at all.
// What the page would put into a link must be one, whatever it looks like: "javascript:" has no "//".
const linked=/^(href|link|url)$/;
function sealed(scene,own=[]){
  const walk=v=>{
    if(Array.isArray(v))return v.flatMap(x=>typeof x==='string'&&/^[a-z][a-z0-9+.-]*:\/\//i.test(x)?[shareable(x,own)].filter(Boolean):[walk(x)]);
    if(!v||typeof v!=='object')return v;
    const out={};
    for(const [k,x] of Object.entries(v)){
      if(prose.has(k)){out[k]=x;continue}
      // Only an address that may not go is taken out; a null the page was given (no photograph) stays.
      if(typeof x==='string'&&(linked.test(k)||/^[a-z][a-z0-9+.-]*:\/\//i.test(x))){const l=shareable(x,own);if(l!==null)out[k]=l}
      else out[k]=walk(x);
    }
    return out;
  };
  const s=walk(scene);
  // A source named on the screen goes with the scene when it is public; a private one goes, and the scene stays.
  // What its shelf links to came from it too: the links go, the things stay.
  if(s.source&&(scene.source?.href&&!s.source.href||hostlike(s.source.title)&&privy(s.source.title,own))){
    delete s.source;
    for(const k of ['things','held'])if(s[k])s[k]=s[k].map(({href,...t})=>t);
  }
  // A link to an order is the whole link or none: one that could not leave as it was written would open nothing.
  if(s.card){if(!s.card.link||!whole(scene.card.link,s.card.link))delete s.card.link;s.card.orders=!!s.card.link}
  if(s.offers){s.offers=s.offers.filter(o=>o.href);if(!s.offers.length)delete s.offers}
  if(s.question!==undefined){const q=questionOf(s.question,own);if(q)s.question=q;else delete s.question}
  return s;
}
// The map tiles a journey carries: for each saved map scene, the ones the page fetched to build it (at most 400,
// each a real tile address); for a scene the page has nothing for (seen before a reload), all this run has shown.
const route=/^tile\/(relief|vector)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/;
function tilesFor(scenes,tiles={},asked=[],valid=()=>true){
  const real=p=>{const m=typeof p==='string'&&route.exec(p);return !!m&&valid(m[1],+m[2],+m[3],+m[4])},out=new Set();
  for(const s of scenes){
    if(!s.map)continue;
    const own=Array.isArray(tiles?.[s.id])?tiles[s.id].filter(real).slice(0,400):[];
    for(const p of own.length?own:asked.filter(real))out.add(p);
  }
  return [...out];
}
// The page's table of words (languages.js) speaks thirteen languages; a journey needs English, the one it was watched in and
// those of its scenes. The others are taken out by the shape of the file: a line "xx:{" opens a language, the next line
// "}," that stands as deep ends it. What is left must still load and hold every language that was to stay: a table written
// in another way goes whole, as it always did.
function wordsOf(source,keep){
  const kept=[],lines=String(source).split('\n');let shut=null;
  for(const line of lines){
    if(shut!==null){if(line.trimEnd()===shut)shut=null;continue}
    const [,deep,language]=/^(\s*)["']?([a-z]{2})["']?:\s*\{\s*$/.exec(line)||[];
    if(!language||keep.has(language)){kept.push(line);continue}
    // The remark right above a language belongs to it.
    while(/^\s*\/\//.test(kept.at(-1)||'')&&kept.at(-1).startsWith(deep+'//'))kept.pop();
    shut=deep+'},';
  }
  const less=kept.join('\n'),table=text=>{try{const self={};new Function('self',text)(self);return typeof self.flowTongue==='function'?self.flowLanguages:null}catch{return null}};
  const whole=table(source),left=table(less);
  return shut===null&&whole&&left&&Object.keys(whole).every(l=>keep.has(l)===Object.hasOwn(left,l))?less:source;
}
// steps: as they were on air, in order. pictures: {get(id), mask(id,part)}. tile(path): bytes of a map tile, or null.
// tiles: paths by step id, from the page; asked: every tile this run has shown; valid(kind,z,x,y): a tile that exists.
// quotes(scene): whether a scene repeats what may not leave this computer (quoted.js): it is left out whole.
// read(name): one of the page's own files, as the server gives it.
async function journey({steps,look,language='en',version='',own=[],pictures,tile=async()=>null,tiles={},asked=[],valid,quotes,read,most=90e6}){
  const all=steps.map(still).filter(Boolean).map(s=>sealed(s,own)),scenes=quotes?all.filter(s=>!quotes(s)):all,photos={},masks={},depths={},maps={};let bytes=0;
  // Every file goes in without what its camera, its source or the viewer's own computer wrote into it (bare.js).
  const strip=barer(),b64=file=>{const data=strip(file);bytes+=data.length;return Buffer.from(data).toString('base64')};
  const take=async id=>{
    if(!id||photos[id]!==undefined||bytes>most)return;
    const file=await Promise.resolve(pictures.get(id)).catch(()=>null);
    photos[id]=file?{type:file.type,data:b64(file.data)}:null;
  };
  for(const s of scenes){
    await take(s.photo?.id);
    for(const t of s.things||[]){
      await take(t.picture);
      // Goods on a shelf stand cut out of their pictures: each needs its outline too, or it comes back as a soft box.
      if(t.picture&&photos[t.picture]&&masks[t.picture]===undefined&&bytes<most){
        const m=await Promise.resolve(pictures.mask?.(t.picture)).catch(()=>null);
        masks[t.picture]=m?b64(m.data):null;
      }
    }
    // The second picture of a curtain comes with its depth, as the first does; the page asks no outline of it.
    const v=s.versus?.photo;await take(v?.id);
    if(v?.id&&photos[v.id]&&depths[v.id]===undefined&&bytes<most){const d=await Promise.resolve(pictures.depth?.(v.id)).catch(()=>null);if(d)depths[v.id]=b64(d.data)}
    const p=s.photo;
    // The depth the page measured for a photograph goes along: the journey has no model to measure it again.
    if(p?.id&&photos[p.id]&&depths[p.id]===undefined&&bytes<most){const d=await Promise.resolve(pictures.depth?.(p.id)).catch(()=>null);if(d)depths[p.id]=b64(d.data)}
    // The page asks for the outline of every picture that is not a logo, a plain one too (no part): it is kept for each.
    if(p?.id&&photos[p.id]&&!p.logo&&bytes<most){
      // The outline of the subject, and for a work of art the outline within the part that is spoken of.
      for(const part of [undefined,...(p.work&&Array.isArray(p.part)?[p.part]:[])]){
        const k=key(p.id,part);if(masks[k]!==undefined)continue;
        const m=await Promise.resolve(pictures.mask?.(p.id,part)).catch(()=>null);
        masks[k]=m?b64(m.data):null;
      }
    }
  }
  // A scene whose picture is gone cannot be shown as it was: it is left out, not shown bare.
  // A curtain whose second picture is gone is one picture, as it would have been without it.
  const shown=scenes.filter(s=>!(s.photo?.id&&!photos[s.photo.id])).map(s=>s.things?{...s,things:s.things.filter(t=>!t.picture||photos[t.picture])}:s).filter(s=>!s.things||s.things.length||s.photo)
    .map(s=>s.versus&&!photos[s.versus.photo?.id]?(({versus,...rest})=>rest)(s):s);
  // Which those are, by their names, is told to the one who saves: the file itself says nothing of them.
  const lost=scenes.filter(s=>!shown.some(k=>k.id===s.id)).map(s=>s.focus||s.say||'');
  for(const path of tilesFor(shown,tiles,asked,valid)){
    if(bytes>most)break;
    const data=await Promise.resolve(tile(path)).catch(()=>null);if(!data)continue;
    // Map vectors are text-like and shrink by a third or more; the page unpacks them (z). Relief is a PNG already.
    if(/relief/.test(path))maps[path]={type:'image/png',data:b64(data)};
    else maps[path]={type:'application/octet-stream',z:1,data:b64(zlib.gzipSync(data,{level:9}))};
  }
  const title=(shown.find(s=>!s.brief)||shown[0])?.focus||languages.say(language,'journey');
  const data={version,title,language,look,steps:shown,
    photos:Object.fromEntries(Object.entries(photos).filter(([,v])=>v)),
    // An outline that was looked for and is not there is kept as 0: the page then knows it asked for nothing unforeseen.
    masks:Object.fromEntries(Object.entries(masks).map(([k,v])=>[k,v||0])),depths,tiles:maps};
  return {html:page(data,read),title,scenes:shown.length,left:all.length-shown.length,lost,quoted:all.length-scenes.length,unstripped:strip.whole,pictures:Object.keys(data.photos).length};
}
// The page itself, with everything it loads written into it, round what a journey holds (data).
function page(data,read){
  const {title,language,version}=data,spoken=new Set(['en',language,...data.steps.map(s=>s.language),...Object.keys(data.words||{})]);
  let html=read('index.html');
  // Only the scripts written here may run, each known by its hash: one that got in with a word of a scene would not.
  const allowed=[],script=text=>{allowed.push("'sha256-"+createHash('sha256').update(text).digest('base64')+"'");return text};
  html=html.replace(/<title>[^<]*<\/title>/,()=>'<meta http-equiv="Content-Security-Policy" content="\n"><title>'+title.replace(/[<>&]/g,' ')+'</title><meta name="generator" content="aimmerse '+version+'">')
    .replace(/<link rel="stylesheet" href="style\.css">/,()=>'<style>'+read('style.css').replace(/<\/style/gi,'<\\/style')+'</style>');
  const first=html.indexOf('<script src=');
  const scripts=[...html.matchAll(/<script src="([\w.]+)"><\/script>\n?/g)].map(m=>m[1]);
  html=html.slice(0,first)+'<script>'+script('window.FLOW_JOURNEY='+json(data))+'</script>\n'
    +'<script>'+script(inline(read('journey.js')))+'</script>\n'
    // Scripts that also run as workers keep a name, so that the page can start them from itself; the worker that
    // is only a worker comes first, as the page starts it while its last script is being read.
    +'<script type="text/plain" id="js:scene.js">'+inline(read('scene.js'))+'</script>\n'
    +scripts.map(name=>'<script id="js:'+name+'">'+script(inline(name==='languages.js'?wordsOf(read(name),spoken):read(name)))+'</script>').join('\n')+'\n</html>\n';
  // The policy stands before everything it holds for, so it is filled in last.
  html=html.replace('http-equiv="Content-Security-Policy" content="\n"',()=>'http-equiv="Content-Security-Policy" content="'+policy(allowed.join(' '))+'"');
  return html;
}
// ---- one journey in several languages. Its scenes, pictures and forms stand in the file once, in the language they were seen
// in. For each other language the file holds only the strings that differ, by their place in the scene:
//   words: {ru: {title, steps: [{say, focus, list: {rows: {0: {1: '…'}}}}, 0, …]}}   (0: nothing differs)
// The page lays them over the scenes and shows a switch (webapp journey.js); a journey without them has neither.
// Which strings are read by the viewer is told by their names, at any depth; an array is read as its name says. All else
// (kinds, colours, programs, handles, addresses, the makers of pictures) is no language and is left alone.
const heard=new Set(['say','focus','key','question','title','unit','label','labels','text','note','ask','stops','rows','beats','items','parts','n','name','x','y','facts']);
// f gets each string that is read and gives the one to stand there; the scene itself is not touched.
function worded(scene,f){
  const walk=(v,k,fig)=>typeof v==='string'?(heard.has(k)||fig&&/^(from|to|at)$/.test(k))&&v.trim()?f(v):v
    :Array.isArray(v)?v.map((x,i)=>typeof x==='string'&&i!==1&&Number.isFinite(v[0])?x:walk(x,k,fig))
    :v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='photo'?pictured(x):k==='mechanism'?built(x):walk(x,k,fig||k==='fig')])):v;
  // Of a picture: its marks and the stops of a walk through it. Its title and its author stay as they are.
  const pictured=p=>p&&{...p,...(p.marks?{marks:walk(p.marks,'marks')}:{}),...(p.tour?{tour:walk(p.tour,'tour')}:{})};
  // Of a mechanism, whose program is a line of JSON for each part: the names of the parts and what is said at a moment,
  // [seconds, "words", part].
  const told=v=>Array.isArray(v)?v.map((x,i)=>i===1&&typeof x==='string'&&Number.isFinite(v[0])?f(x):told(x)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='label'&&typeof x==='string'&&x.trim()?f(x):told(x)])):v;
  const built=m=>m&&{...m,...(m.beats?{beats:walk(m.beats,'beats')}:{}),text:String(m.text).split('\n').map(l=>{try{return JSON.stringify(told(JSON.parse(l)))}catch{return l}}).join('\n')};
  return walk(scene,'');
}
// What of b differs from a, of the same shape; undefined if nothing does.
function differing(a,b){
  if(typeof b==='string')return a===b?undefined:b;
  if(!b||typeof b!=='object')return;
  const out={};for(const k of Object.keys(b)){const d=differing(a[k],b[k]);if(d!==undefined)out[k]=d}
  return Object.keys(out).length?out:undefined;
}
// A saved journey told in more languages, or only put again into the pages of this version. html: the file as it was saved.
// words: for each language what stands for each string of its scenes, {ru: {'The Moon': 'Луна', …}}; without it the file keeps
// the words it had. unsaid: strings that a language has nothing for: they stay as they were.
function retold(html,words,read){
  const held=/<script>window\.FLOW_JOURNEY=([^]*?)<\/script>/.exec(html);if(!held)throw Error('this is not a saved journey');
  const data=JSON.parse(held[1]),unsaid=[];
  if(words){
    delete data.words;const all={};
    for(const [to,book] of Object.entries(words)){
      if(to===data.language||!languages.known(to))continue;
      const say=text=>{if(Object.hasOwn(book,text))return book[text];if(/\p{L}/u.test(text)&&!unsaid.some(u=>u[0]===to&&u[1]===text))unsaid.push([to,text]);return text};
      all[to]={title:say(data.title),steps:data.steps.map(s=>differing(s,worded(s,say))||0)};
    }
    if(Object.keys(all).length)data.words=all;
  }
  return {html:page(data,read),data,unsaid};
}
// A line the viewer typed, as a journey shows it: of an address only its host is kept, so that nothing from a
// path or a query goes into a file people send.
// A host that is private (see privy; own: the viewer's prepared sources) is cut out of the line altogether.
const questionOf=(text,own=[])=>String(text).replace(/(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^\s/@]+@)?(\[[0-9a-f:.]+\]|(?:\d{1,3}\.){3}\d{1,3}|localhost|(?:[\p{L}\d-]+\.)+\p{L}{2,})(?::\d+)?(?:[/?#][^\s"'<>]*)?/giu,(m,host)=>privy(host,own)?'':host).replace(/\s+/g,' ').trim().slice(0,160);
// The name of its file: the letters and digits of any script, whole, with the marks that belong to them (й is one letter,
// a vowel of Hindi is a mark on the one before it), everything else a dash. So nothing in it can mean anything to a file
// system: no separator, dot, space or control character. At most 48 units, never cut inside a letter.
const letters=new Intl.Segmenter('en',{granularity:'grapheme'});
function slug(title){
  // Joiners and soft hyphens stand inside words and are not seen.
  const all=String(title).normalize('NFC').toLowerCase().normalize('NFC').replace(/[\u00ad\u200c\u200d]/g,'').replace(/[^\p{L}\p{N}\p{M}]+/gu,'-').replace(/(^|-)\p{M}+/gu,'$1').replace(/-+/g,'-').replace(/^-/,'');
  let out='';for(const {segment} of letters.segment(all.slice(0,400))){if(out.length+segment.length>48)break;out+=segment}
  out=out.replace(/-$/,'')||'journey';
  return reserved(out)?'journey-'+out:out;
}
export {journey,retold,worded,wordsOf,policy,still,sealed,linkOf,slug,questionOf,tilesFor};
