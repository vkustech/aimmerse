// Transit networks of real cities, from OpenStreetMap through the Overpass API (open data, no key): the lines of a
// metro, a light rail, a tram or a monorail around a named place, each in its real colour with its stations in
// order, and where lines meet. Only the name of the place goes to the register of places (as for the weather), and
// only the question about lines in a box around it goes to the map; nothing about the viewer. A network changes
// slowly: it is kept on disk for a month and asked for once.
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {home} from '../../../core/home.js';
import {label,placeName} from '../../../core/plain.js';
import {defaults} from '../../../core/entrypoints.js';
// The open map is answered by several public servers of the same kind. Any one of them is often busy, so they are
// asked in turn, each once, and the first that answers is taken: never one of them again and again.
// The servers are those of the table of entry points (entrypoints.js), in its order.
const modes=['subway','light_rail','tram','monorail'];
// How far around the place lines are looked for (km), how many are kept, and how long an answer is remembered.
const RADIUS=45,LINES=40,STATIONS=800,MONTH=30*864e5,BRIEFLY=10*6e4,BUSY=3*6e4;
const roles=new Set(['stop','stop_entry_only','stop_exit_only']);
// A line with no colour of its own on the map is drawn in a neutral grey; no colour is ever made up for it.
const NEUTRAL='#9a9a9a';
// Colours as the map gives them: "#rrggbb", "#rgb", or one of the plain names a mapper may write.
const names={black:'#000000',white:'#ffffff',red:'#ff0000',green:'#008000',blue:'#0000ff',yellow:'#ffff00',orange:'#ffa500',brown:'#a52a2a',purple:'#800080',grey:'#808080',gray:'#808080',
  pink:'#ffc0cb',violet:'#ee82ee',lime:'#00ff00',navy:'#000080',maroon:'#800000',olive:'#808000',teal:'#008080',aqua:'#00ffff',cyan:'#00ffff',magenta:'#ff00ff',silver:'#c0c0c0',gold:'#ffd700',
  darkgreen:'#006400',darkblue:'#00008b',darkred:'#8b0000',lightblue:'#add8e6',lightgreen:'#90ee90',skyblue:'#87ceeb'};
const hex=v=>{const s=String(v||'').trim().toLowerCase();return /^#[0-9a-f]{6}$/.test(s)?s:/^#[0-9a-f]{3}$/.test(s)?'#'+[...s.slice(1)].map(c=>c+c).join(''):undefined};
const colourOf=v=>hex(v)||names[String(v||'').trim().toLowerCase().replace(/[\s_-]+/g,'')];
const rad=Math.PI/180,r5=v=>Math.round(v*1e5)/1e5;
const km=(a,b)=>{const p=(b[0]-a[0])*rad,q=(b[1]-a[1])*rad,h=Math.sin(p/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(q/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,h)))};
// Two spellings of one name are the same name: case, accents, "ё", words in brackets and punctuation do not count.
const same=v=>String(v||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\(.*?\)/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const nameOf=(tags={},language='en')=>label(tags['name:'+language])||label(tags.name);
// A route's own name often carries its direction ("Line 1: A => B"): the line is what comes before it.
// One that only names its number and first stop ("U1 Oberlaa = Leopoldau") is called by its number.
function lineName(tags,language){
  const whole=String(nameOf(tags,language)||''),[first,...rest]=whole.split(/\s*(?::|<=>|=>|<->|->|→|↔|⇒|=)\s*/),ref=String(tags.ref||'');
  return label(rest.length&&ref&&first.startsWith(ref+' ')?ref:first);
}
// Only what a network is drawn from is kept of the map's answer: the tracks as plain lines of points, simplified to
// about ten metres (the eye sees no more on any map the page draws).
const keptTag=k=>['name','ref','colour','network','operator','route','type','railway','public_transport'].includes(k)||/^name:[a-z]{2}$/.test(k);
function simplify(points,metres=10){
  if(points.length<3)return points;
  const k=Math.cos(points[0][0]*rad)*111320,xy=points.map(([a,b])=>[b*k,a*110570]),keep=new Uint8Array(points.length),stack=[[0,points.length-1]];keep[0]=keep[points.length-1]=1;
  while(stack.length){
    const [i,j]=stack.pop(),[x0,y0]=xy[i],[x1,y1]=xy[j],dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1;let far=-1,at=-1;
    for(let q=i+1;q<j;q++){const d=Math.abs((xy[q][0]-x0)*dy-(xy[q][1]-y0)*dx)/l;if(d>far){far=d;at=q}}
    if(far>metres){keep[at]=1;stack.push([i,at],[at,j])}
  }
  return points.filter((_,i)=>keep[i]);
}
function trim(elements){
  return elements.filter(e=>e.type==='node'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)||e.type==='relation'||e.type==='way'&&Array.isArray(e.geometry)).map(e=>e.type==='way'?{type:'way',id:e.id,g:simplify(e.geometry.filter(p=>p&&Number.isFinite(p.lat)).map(p=>[r5(p.lat),r5(p.lon)]),3)}:({type:e.type,id:e.id,
    ...(e.type==='node'?{lat:r5(e.lat),lon:r5(e.lon)}:{members:(e.members||[]).filter(m=>['node','way','relation'].includes(m.type)).map(m=>({type:m.type,ref:m.ref,role:m.role||''}))}),
    tags:Object.fromEntries(Object.entries(e.tags||{}).filter(([k])=>keptTag(k)))}));
}
// The tracks a route runs on, joined end to end in its order into whole lines; a gap starts a new one.
function pathOf(route,ways){
  const parts=[],eq=(a,b)=>Math.abs(a[0]-b[0])<2e-5&&Math.abs(a[1]-b[1])<2e-5;let cur=null,single=false;
  for(const m of route.members||[]){
    const w=m.type==='way'&&ways.get(m.ref);if(!w||w.length<2)continue;
    if(cur){
      // The first track may have been taken the wrong way round: the second tells.
      if(single&&!eq(cur.at(-1),w[0])&&!eq(cur.at(-1),w.at(-1))&&(eq(cur[0],w[0])||eq(cur[0],w.at(-1))))cur.reverse();
      if(eq(cur.at(-1),w[0])){cur.push(...w.slice(1));single=false;continue}
      if(eq(cur.at(-1),w.at(-1))){cur.push(...[...w].reverse().slice(1));single=false;continue}
      parts.push(cur);
    }
    cur=[...w];single=true;
  }
  if(cur)parts.push(cur);
  return parts.map(p=>simplify(p)).filter(p=>p.length>1);
}
// The network in one language, from what the map answered (kept as it came, so that any language can be read from it).
function build(raw,language='en'){
  const {elements=[],mode='subway',at,radius=RADIUS}=raw||{},nodes=new Map(),ways=new Map(),routes=[],masterOf=new Map(),areaOf=new Map();
  for(const e of elements)if(e.type==='node')nodes.set(e.id,e);else if(e.type==='way')ways.set(e.id,e.g);else if(e.tags?.type==='route'&&e.tags.route===mode)routes.push(e);
  for(const e of elements)if(e.tags?.type==='route_master')for(const m of e.members||[])if(m.type==='relation')masterOf.set(m.ref,e);
  // A stop area holds a station's stops, platforms and the station itself: its name in the viewer's language is often there.
  for(const e of elements)if(e.tags?.public_transport==='stop_area'){const station=(e.members||[]).map(m=>m.type==='node'&&nodes.get(m.ref)).find(n=>n&&(n.tags?.railway==='station'||n.tags?.public_transport==='station'));for(const m of e.members||[])if(m.type==='node')areaOf.set(m.ref,{id:e.id,station})}
  const station=n=>['station','halt','stop'].includes(n.tags?.railway)||['station','stop_position'].includes(n.tags?.public_transport);
  const lines=new Map();
  for(const r of routes){
    const members=(r.members||[]).filter(m=>m.type==='node'&&nodes.has(m.ref)).map(m=>({...nodes.get(m.ref),role:m.role}));
    // Its stops in the order the route runs: by their role, or the stations it lists, or at least its platforms.
    let stops=members.filter(m=>roles.has(m.role));if(!stops.length)stops=members.filter(station);if(!stops.length)stops=members.filter(m=>/^platform/.test(m.role));
    const named=members.filter(m=>m.tags?.name),run=[];
    for(const s of stops){
      // Its name in the viewer's language from the stop itself, its station or its platform close by; else its own name.
      const p=[s.lat,s.lon],area=areaOf.get(s.id),near=named.map(m=>[m,km(p,[m.lat,m.lon])]).filter(([,d])=>d<.25).sort((a,b)=>a[1]-b[1]).map(([m])=>m),from=[s,area?.station,...near].filter(Boolean);
      const local=from.find(n=>label(n.tags?.['name:'+language])),name=local?label(local.tags['name:'+language]):from.map(n=>label(n.tags?.name)).find(Boolean);
      if(!name)continue;
      const key=same(name);if(run.at(-1)?.key===key)continue;
      run.push({name,key,at:p,area:area?.id});
    }
    if(run.length<2)continue;
    // The two directions of a line, and its branches, are one line: one master, or the same number, operator and colour.
    const m=masterOf.get(r.id),t=r.tags||{},mt=m?.tags||{},ref=label(mt.ref||t.ref);
    const id=m?'m'+m.id:[same(ref||lineName(t,language)),same(t.network||t.operator),colourOf(t.colour)||''].join('|');
    if(!lines.has(id))lines.set(id,{ref,name:m&&lineName({ref,...mt},language)||lineName(t,language),colours:[mt.colour],runs:[],paths:[]});
    const line=lines.get(id);line.colours.push(t.colour);line.runs.push(run);line.paths.push(pathOf(r,ways));
  }
  const all=[];
  for(const line of lines.values()){
    // A line's stations: the same name close by, or anything within a hundred metres, is one station.
    const list=[],find=s=>list.findIndex(o=>o.key===s.key&&km(o.at,s.at)<1.5||km(o.at,s.at)<.12);
    const runs=line.runs.map((run,k)=>{const ids=[];for(const s of run){let i=find(s);if(i<0)i=list.push({...s,areas:new Set()})-1;if(s.area)list[i].areas.add(s.area);if(ids.at(-1)!==i)ids.push(i)}ids.path=line.paths[k];return ids}).filter(r=>r.length>1).sort((a,b)=>b.length-a.length);
    // A run that another already holds, either way round, is the same way travelled back.
    const holds=(a,b)=>{const s=','+a.join(',')+',';return s.includes(','+b.join(',')+',')||s.includes(','+[...b].reverse().join(',')+',')};
    const kept=[];for(const r of runs)if(!kept.some(k=>holds(k,r)))kept.push(r);
    if(!kept.length)continue;
    // Its colour: an exact one given anywhere on the line before a colour's plain name (a master may say "blue" where its routes say "#0072ba").
    const color=line.colours.map(hex).find(Boolean)||line.colours.map(colourOf).find(Boolean);
    // Stations in order: along the longest run, then those only a branch reaches, each next to its neighbour on it.
    const order=[...new Set(kept[0])];
    for(const r of kept.slice(1))r.forEach((i,j)=>{if(order.includes(i))return;const before=r.slice(0,j).reverse().find(k=>order.includes(k)),after=r.slice(j+1).find(k=>order.includes(k));order.splice(before!==undefined?order.indexOf(before)+1:after!==undefined?order.indexOf(after):order.length,0,i)});
    // Only lines that serve the place itself: one of their stations lies within the radius.
    if(at&&!list.some(s=>km(s.at,at)<=radius))continue;
    all.push({ref:line.ref,name:line.name,color,list,order,runs:kept});
  }
  all.sort((a,b)=>b.order.length-a.order.length);
  const stations=[],out=[];
  for(const l of all.slice(0,LINES)){
    const li=out.length,to=new Map();
    for(const i of l.order){
      const s=l.list[i];let g=stations.findIndex(o=>o.key===s.key&&km(o.at,s.at)<.6);
      if(g<0){if(stations.length>=STATIONS)continue;g=stations.push({name:s.name,key:s.key,at:s.at,lines:[],areas:new Set()})-1}
      if(!stations[g].lines.includes(li))stations[g].lines.push(li);for(const a of s.areas)stations[g].areas.add(a);to.set(i,g);
    }
    const kept=l.runs.map(r=>{const v=r.filter(i=>to.has(i)).map(i=>to.get(i)).filter((g,j,r2)=>g!==r2[j-1]);v.path=r.path;return v}).filter(r=>r.length>1);
    if(!kept.length){for(const g of to.values())stations[g].lines=stations[g].lines.filter(x=>x!==li);continue}
    // The tracks of the runs kept, where the map has them: the true way the line goes between its stations.
    const paths=kept.flatMap(r=>r.path||[]);
    out.push({ref:l.ref,name:l.name||l.ref,color:l.color||NEUTRAL,stations:[...new Set(l.order.filter(i=>to.has(i)).map(i=>to.get(i)))],runs:kept.map(r=>[...r]),...(paths.length?{paths}:{})});
  }
  // Stations that no kept line serves any more leave; the indices of the others follow.
  const used=stations.map(s=>s.lines.length>0),index=[];let n=0;used.forEach((u,i)=>{index[i]=u?n++:-1});
  const left=stations.filter((_,i)=>used[i]);for(const l of out){l.stations=l.stations.map(i=>index[i]);l.runs=l.runs.map(r=>r.map(i=>index[i]))}
  if(!out.length||left.length<2)return null;
  // Interchanges: stations of different lines with one name or one stop area, or within three hundred metres of each other.
  const up=left.map((_,i)=>i),root=i=>up[i]===i?i:up[i]=root(up[i]);
  for(let i=0;i<left.length;i++)for(let j=i+1;j<left.length;j++){const d=km(left[i].at,left[j].at);if(d<.3||d<2&&left[i].key===left[j].key||[...left[i].areas].some(a=>left[j].areas.has(a)))up[root(i)]=root(j)}
  const groups=new Map();left.forEach((_,i)=>{const r=root(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(i)});
  let hubs=0;const hubOf=new Map();
  for(const g of groups.values())if(new Set(g.flatMap(i=>left[i].lines)).size>1){hubs++;for(const i of g)hubOf.set(i,hubs)}
  const lat=left.map(s=>s.at[0]),lon=left.map(s=>s.at[1]);
  return {place:raw.place,mode,lines:out,stations:left.map((s,i)=>({name:s.name,lat:s.at[0],lon:s.at[1],lines:s.lines,interchange:hubOf.has(i),...(hubOf.has(i)?{hub:hubOf.get(i)}:{})})),
    bounds:[[Math.min(...lat),Math.min(...lon)],[Math.max(...lat),Math.max(...lon)]],source:'OpenStreetMap'};
}
// The network in a few lines for a writer, so that every number it says is true (about 2 KB at most).
function facts(net){
  const s=net.stations,ends=l=>{const r=l.runs[0]||l.stations,a=s[r[0]]?.name,b=s[r.at(-1)]?.name;return r[0]===r.at(-1)?'a ring through '+a:a+' – '+b};
  const hubs=new Map();s.forEach(x=>{if(x.hub){if(!hubs.has(x.hub))hubs.set(x.hub,{names:[],lines:new Set()});const h=hubs.get(x.hub);if(!h.names.includes(x.name))h.names.push(x.name);x.lines.forEach(i=>h.lines.add(i))}});
  const busiest=[...hubs.values()].sort((a,b)=>b.lines.size-a.lines.size).slice(0,6).map(h=>h.names.join(' / ')+': '+h.lines.size+' lines ('+[...h.lines].map(i=>net.lines[i].ref||net.lines[i].name).join(', ')+')');
  const line=(l,short)=>[l.ref,short&&l.ref||l.name===l.ref?'':l.name,l.color,l.stations.length+' stations',ends(l)].filter(Boolean).join(' · ');
  const out={place:net.place,mode:net.mode,lines:net.lines.length,stations:s.length,interchanges:hubs.size,each:net.lines.map(l=>line(l)),busiest,source:net.source||'OpenStreetMap'};
  // Too long: first the names of lines that have a number go, then the fewest interchanges, then the smallest lines.
  if(JSON.stringify(out).length>2000)out.each=net.lines.map(l=>line(l,true));
  while(JSON.stringify(out).length>2000&&out.busiest.length>3)out.busiest.pop();
  while(JSON.stringify(out).length>2000&&out.each.length>1){out.each.pop();out.more=net.lines.length-out.each.length+' smaller lines not listed'}
  return out;
}
// What the page needs to draw a network: each line with its runs, every station once (name, latitude, longitude,
// interchange number or 0), which lines the sentence speaks about (stress) and which stations it names at once.
function scheme(net,{stress=[],names:named=[]}={}){
  // The map opens on the body of the network: the middle of its stations, wide enough for nine in ten of them, so the
  // dense centre is not drawn too small for the sake of a few far ends (the viewer goes out to see those). The page's
  // map is a sheet 1.22 wide and 0.86 high.
  const s=net.stations,mid=v=>{const o=[...v].sort((x,y)=>x-y);return o[o.length>>1]},lat=mid(s.map(x=>x.lat)),lon=mid(s.map(x=>x.lon)),c=Math.cos(lat*rad);
  const reach=s.map(x=>Math.max(Math.abs(x.lon-lon)*111.32*c,Math.abs(x.lat-lat)*110.57*1.22/.86)).sort((x,y)=>x-y),span=Math.min(120,Math.max(3,2*reach[Math.floor((reach.length-1)*.9)]*1.08));
  const wants=stress.map(same).filter(Boolean),stressed=l=>wants.some(w=>same(l.ref)===w||same(l.name)===w||w.length>2&&same(l.name).split(' ').includes(w));
  const index=[...new Set(named.map(n=>net.stations.findIndex(x=>same(x.name)===same(n))).filter(i=>i>=0))];
  return {at:[r5(lat),r5(lon)],span:Math.round(span*10)/10,places:[],routes:[],transit:{place:net.place,mode:net.mode,
    lines:net.lines.map(l=>({ref:l.ref||'',name:l.name,color:l.color,runs:l.runs,...(stressed(l)?{stress:true}:{})})),
    stations:net.stations.map(x=>[x.name,r5(x.lat),r5(x.lon),x.hub||0]),names:index}};
}
// radius: how far around the place lines are looked for, in km (the transit extension's setting).
// locate: the places extension's way of finding the place (the core passes it).
async function ask(name,mode,{fetcher,signal,language,folder,memo,patience=9000,reach,radius=RADIUS,locate}){
  // With the open map switched off by the owner no lines are known.
  if(!reach.on('overpass'))return null;
  const spot=await locate(name,{signal,language});if(!spot)return null;
  const servers=reach.entries('overpass','query');
  // One city has many names ("Moscow", "Москва"): what was fetched for the same spot under another name is taken.
  const spotKey='at '+spot.latitude.toFixed(2)+','+spot.longitude.toFixed(2)+'|'+mode+(radius===RADIUS?'':'|'+radius);
  if(folder){const same=recall(spotKey,folder,memo);if(same?.raw)return same.raw}
  const lat=spot.latitude,lon=spot.longitude,dy=radius/110.57,dx=radius/(111.32*Math.cos(lat*rad)),box=[lat-dy,lon-dx,lat+dy,lon+dx].map(v=>v.toFixed(4)).join(',');
  // The routes of that kind in the box, the nodes they stop at, and the masters that make one line of two directions.
  // Kept light on purpose: asking for the tracks' geometry and the stop areas as well was refused by the service
  // (502) again and again. Tracks and stop areas in an answer are still used when present (see pathOf and areaOf).
  const query=`[out:json][timeout:40];rel[type=route][route=${mode}](${box})->.r;.r out body;node(r.r)->.n;.n out body qt;rel(br.r)[type=route_master]->.m;.m out body;`;
  let data=null,why='';
  // A server that has just answered someone else says "not now" within a second; a little later it often answers.
  // So after one round the first server is asked once more, after a pause, and then nobody.
  for(const server of [...servers,servers[0]]){
    if(data)break;if(server===servers[0]&&why)await new Promise(done=>setTimeout(done,patience));
    try{
      const res=await fetcher(server,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({data:query}).toString(),
        signal:AbortSignal.any([signal,AbortSignal.timeout(60000)].filter(Boolean))});
      if(!res.ok){await res.body?.cancel?.();why=String(res.status);if(res.status===429||res.status>=500)continue;throw Error(new URL(server).hostname+' answered '+res.status)}
      const got=await res.json();
      if(/runtime error|timed out|out of memory/i.test(got.remark||'')){why=String(got.remark).slice(0,60);continue}
      data=got;break;
    }catch(error){if(signal?.aborted)throw error;if(/ answered \d+$/.test(error.message))throw error;why=error.name==='TimeoutError'?'no answer in time':String(error.message).slice(0,60)}
  }
  // All of them busy is "not now", remembered for a few minutes, so that nobody is asked again at once.
  if(!data)throw Object.assign(Error('The open map is busy now ('+why+')'),{busy:true});
  const raw={place:placeName(spot),at:[r5(lat),r5(lon)],mode,...(radius===RADIUS?{}:{radius}),elements:trim(data.elements||[])};
  if(folder&&raw.elements.length)try{fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(fileOf(folder,spotKey),JSON.stringify({at:Date.now(),raw}))}catch{}
  return raw;
}
// Four servers' turns of a minute each, with the pause between, and the look-up of the place.
const memory=new Map(),pending=new Map(),LIMIT=27e4;
const keyOf=(place,mode)=>String(place).toLowerCase().replace(/\s+/g,' ').trim()+'|'+mode;
const fileOf=(folder,key)=>join(folder,createHash('sha1').update(key).digest('hex').slice(0,20)+'.json');
const modeOf=m=>modes.includes(m)?m:'subway';
// What is known of a place without asking: from memory, or from the disk while it is fresh.
function recall(key,folder,memo){
  const had=memo.get(key);if(had&&Date.now()<had.until)return had;
  memo.delete(key);
  try{const kept=JSON.parse(fs.readFileSync(fileOf(folder,key),'utf8'));if(kept.raw&&Date.now()-kept.at<MONTH){const v={raw:kept.raw,until:kept.at+MONTH,built:{}};memo.set(key,v);return v}}catch{}
  return null;
}
const shaped=(had,language)=>(had.built??={})[language]===undefined?had.built[language]=build(had.raw,language):had.built[language];
// Without asking anybody: the network if it is known, null if the place is known to have none, undefined if not asked yet.
function known(place,{mode,language='en',folder=home('transit'),memory:memo=memory,radius=RADIUS}={}){
  radius=Number.isFinite(radius)?Math.min(80,Math.max(10,radius)):RADIUS;
  const had=recall(keyOf(String(place||'').replace(/\s+/g,' ').trim(),modeOf(mode))+(radius===RADIUS?'':'|'+radius),folder,memo);
  if(!had||had.busy)return undefined;
  return had.raw?shaped(had,language):null;
}
// place: a city as a person names it ("Moscow", "Vienna"). mode: subway (default), light_rail, tram or monorail.
// Answers the network, or null when the place or its network is not known; throws when the map is busy.
// reach: the table of entry points with the owner's changes (entrypoints.js).
async function network(place,{mode,fetcher=fetch,signal,language='en',folder=home('transit'),memory:memo=memory,patience,reach=defaults(),radius=RADIUS,locate}={}){
  signal?.throwIfAborted();
  const name=String(place||'').replace(/\s+/g,' ').trim().slice(0,80);if(name.length<2)return null;
  mode=modeOf(mode);language=/^[a-z]{2}$/.test(language)?language:'en';
  radius=Number.isFinite(radius)?Math.min(80,Math.max(10,radius)):RADIUS;
  const key=keyOf(name,mode)+(radius===RADIUS?'':'|'+radius),had=recall(key,folder,memo);
  if(had){if(had.busy)throw Error(had.busy);return had.raw?shaped(had,language):null}
  const job=folder+'|'+key;
  // The question lives by a limit of its own, not by whoever asked it first: others may wait for the same lines, and what it
  // brings is kept for the next one. An asker who leaves only stops waiting.
  if(!pending.has(job))pending.set(job,ask(name,mode,{fetcher,signal:AbortSignal.timeout(LIMIT),language,folder,memo,patience,reach,radius,locate}).then(raw=>{
    // An unknown place, or one with no such lines, is remembered briefly: it may be a slip of the tongue.
    const v={raw:raw&&build(raw,'en')?raw:null,until:Date.now()+(raw?MONTH:BRIEFLY),built:{}};
    if(v.raw)try{fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(fileOf(folder,key),JSON.stringify({at:Date.now(),raw:v.raw}))}catch{}
    else v.until=Date.now()+BRIEFLY;
    memo.set(key,v);return v;
  },error=>{if(error.busy)memo.set(key,{raw:null,until:Date.now()+BUSY,busy:error.message});throw error}).finally(()=>pending.delete(job)));
  const work=pending.get(job);work.catch(()=>{});
  let left;const gone=new Promise((_,no)=>{left=()=>no(signal.reason);signal?.addEventListener('abort',left,{once:true})});
  const v=await Promise.race([work,gone]).finally(()=>signal?.removeEventListener('abort',left));return v.raw?shaped(v,language):null;
}
export {network,known,build,facts,scheme,trim,colourOf,modes,NEUTRAL,RADIUS};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'overpass',provider:'overpass',name:'Overpass API',kind:'transit',purpose:'The metro, light rail, tram and monorail lines of a city from OpenStreetMap; the servers are asked in turn.',contact:true,
    entry:{query:['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter']},
    sends:'a question about lines of one kind in a box around a city',credit:{title:'OpenStreetMap',href:'https://www.openstreetmap.org/copyright'}}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='overpass',kind='api',calls={network,known};
