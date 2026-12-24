import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {home} from '../../main/js/core/home.js';
import {reel,filmOf,free,rangeOf,HEAVIEST,KEPT} from '../../main/js/extensions/pictures/film.js';
import {gallery,start} from './closing.js';
import {quick} from './clock.js';
// Nothing here reaches the network: every fetch is a stand-in.
const webm=(n=2000)=>{const b=Buffer.alloc(n,7);b.writeUInt32BE(0x1a45dfa3,0);return b},served=(data=webm(),head={},status=200)=>new Response(data,{status,headers:{'content-type':'video/webm','content-length':String(data.length),...head}});
const json=b=>new Response(JSON.stringify(b),{headers:{'content-type':'application/json'}}),film={seconds:8,width:854,height:480,bytes:2000,kind:'webm'};
let n=0;const fresh=()=>'Film_'+process.pid+'_'+n++,folderOf=()=>fs.mkdtempSync(join(tmpdir(),'flow-film-'));
async function fetching(reply,run){const real=globalThis.fetch,seen=[];globalThis.fetch=async(u,o)=>{u=String(u);if(u.startsWith('http://127.0.0.1'))return real(u,o);seen.push(u);return reply(u,o)||new Response('none',{status:404})};try{return await quick(()=>run(seen))}finally{globalThis.fetch=real}}
// A video file as the archive describes it. A copy's weight is told as a rate: bytes*8/seconds.
const copy=(name,h,w,bytes,seconds)=>({src:'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/'+name+'.webm/'+name+'.webm.'+h+'p.vp9.webm?utm_source=x',type:'video/webm; codecs="vp9, opus"',transcodekey:h+'p.vp9.webm',width:w,height:h,bandwidth:bytes*8/seconds});
const page=(name,{seconds=8,licence='CC BY-SA 4.0',cats='Videos of herons',sizes=[[240,426,2e5],[480,854,1e6],[1080,1920,4e6]],w=1920,h=1080,still='1920px',index=1,host='upload.wikimedia.org'}={})=>({title:'File:'+name+'.webm',index,videoinfo:[{duration:seconds,width:w,height:h,mime:'video/webm',thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/'+name+'.webm/'+still+'-'+name+'.webm.jpg?utm=1',descriptionurl:'https://commons.wikimedia.org/wiki/File:'+name+'.webm',
  extmetadata:{Artist:{value:'<b>A Hand</b>'},Categories:{value:cats},...(licence?{LicenseShortName:{value:licence}}:{})},derivatives:sizes.map(([a,b,c])=>{const d=copy(name,a,b,c,seconds);d.src=d.src.replace('upload.wikimedia.org',host);return d})}]});
const pages=(...list)=>json({query:{pages:Object.fromEntries(list.map((p,i)=>[i,p]))}}),opened=o=>gallery({book:'/dev/null/never.json',count:false,...o});

test('a film fits by its length, its licence and its copies; never the original, never one over the cap',()=>{
  const of=(o,name='F')=>filmOf(page(name,o).videoinfo[0],o?.cats),got=of({});
  assert.deepEqual(got.film,{seconds:8,width:1920,height:1080,bytes:4e6,kind:'webm'});assert.equal(got.clip,'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/F.webm/F.webm.1080p.vp9.webm','the address without its tail');
  assert.equal(of({sizes:[[480,854,1e6],[1080,1920,7e6]]}).film.height,480,'sharper only while it is light');assert.equal(of({sizes:[[480,854,8e6]]}).film.bytes,8e6);
  assert.equal(of({sizes:[[480,854,HEAVIEST+1]]}),null,'over the cap');assert.equal(of({sizes:[[240,426,1e5]]}),null,'too small');assert.equal(of({sizes:[[480,270,1e5]]}),null,'an upright film by its short side');assert.equal(of({sizes:[]}),null,'no ready-made copy');
  for(const seconds of [1,41,NaN])assert.equal(of({seconds}),null,String(seconds));
  for(const licence of ['CC BY-NC 4.0','CC BY-ND 2.0','CC BY-NC-SA 3.0','Fair use','All rights reserved','',undefined])assert.equal(of({licence:licence??null}),null,String(licence));
  for(const t of ['CC0','CC BY 3.0','CC BY-SA 3.0 nl','Public domain','GFDL 1.2','Attribution'])assert.ok(free(t),t);
  assert.equal(of({cats:'AI-generated videos'}),null,'footage of nothing that ever was');
});
test('film candidates are pictures with a film besides; the page is told nothing of where it lies',()=>fetching(u=>/generator=search/.test(u)&&pages(page('Heron_flying',{index:2}),page('Heron_long',{seconds:300,index:1}),page('Heron_closed',{licence:'CC BY-NC 2.0',index:3}),page('Heron_odd',{still:'1280.5px',index:4}),page('Heron_away',{host:'evil.example.org',index:5}),page('Tractor',{cats:'Tractors',index:6})),async seen=>{
  const g=opened();try{
    const list=await g.films('heron flying');assert.deepEqual(list.map(p=>p.title),['Heron flying']);assert.equal(seen.length,2,'no shelf: then the search');assert.match(decodeURIComponent(seen[1]),/heron\+flying\+filetype:video/);
    const [p]=list;assert.deepEqual([p.author,p.license,p.href,p.flat,p.px.w,p.url],['A Hand','CC BY-SA 4.0','https://commons.wikimedia.org/wiki/File:Heron_flying.webm',true,1920,'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Heron_flying.webm/1920px-Heron_flying.webm.jpg']);
    const told=g.share(p);assert.deepEqual(told.film,{seconds:8,width:1920,height:1080,bytes:4e6,kind:'webm'});assert.ok(!JSON.stringify(told).includes('upload.wikimedia.org'));
    assert.equal(g.flat(p.id),true);assert.equal(await g.mask(p.id),null);assert.equal(g.address(p.id).clip,p.clip,'what a restart needs to have it again');
  }finally{g.close()}
}));
test('the shelves of the archive are read before its search, which is overloaded more often than not',()=>fetching(u=>/generator=search/.test(u)?json({error:{code:'cirrussearch-too-busy-error'}}):/categoryinfo/.test(u)?json({query:{pages:{1:{title:'Category:Videos of steam engines',categoryinfo:{files:25}},2:{title:'Category:Videos of engines',categoryinfo:{files:90}},3:{title:'Category:Videos of steam',missing:''}}}}):/gcmtitle=Category%3AVideos\+of\+steam\+engines&/.test(u)&&pages(page('Steam_engine_at_work',{cats:'Videos of steam engines'})),async seen=>{
  const g=opened();try{assert.deepEqual((await g.films('steam engine')).map(p=>p.title),['Steam engine at work']);assert.equal(seen.length,2,'the search is not asked where a shelf gives films');
    assert.deepEqual(await g.films('steam engine working',undefined,0,'Jellyfish'),[],'a shelf and a film must speak of the article the writer named')}finally{g.close()}
}));
const tooBusy=()=>json({error:{code:'cirrussearch-too-busy-error'}}),shelfNamed=(...list)=>json({query:{pages:Object.fromEntries(list.map((p,k)=>[k,p]))}});
test('the shelf nearest the words is opened, its plural is no other word, and one that only points to another leads there',()=>fetching(u=>/generator=search/.test(u)?tooBusy()
  :/categoryinfo/.test(u)?/cheetah/.test(u)?shelfNamed({title:'Category:Videos of cheetahs',categoryinfo:{files:0},links:[{title:'Category:Videos of Acinonyx jubatus'}]}):shelfNamed({title:'Category:Videos of steam',categoryinfo:{files:7}},{title:'Category:Videos of steam engines',categoryinfo:{files:25}})
  :pages(page(/jubatus/.test(u)?'Cheetah running':'Steam engine at work')),async seen=>{
  const g=opened(),opens=()=>new URL(seen.at(-1)).searchParams.get('gcmtitle');try{
    assert.equal((await g.films('steam engine running',undefined,0,'Steam engine')).length,1);assert.equal(opens(),'Category:Videos of steam engines');
    assert.equal((await g.films('cheetah sprinting',undefined,0,'Cheetah')).length,1);assert.equal(opens(),'Category:Videos of Acinonyx jubatus');
  }finally{g.close()}
}));
test('films with too small a still go before the list is cut: of the archive\'s own shelf of steam engines more than two are left',()=>{
  // Recorded in December 2026 (Category:Videos of steam engines), trimmed to what is read of it.
  const shelf=JSON.parse(fs.readFileSync(new URL('../resources/films-steam-engine.json',import.meta.url),'utf8'));
  return fetching(u=>/generator=search/.test(u)?json({error:{code:'cirrussearch-too-busy-error'}}):/categoryinfo/.test(u)?json({query:{pages:{1:{title:'Category:Videos of steam engines',categoryinfo:{files:25}}}}}):json(shelf),async seen=>{
    const g=opened();try{const list=await g.films('steam engine running',undefined,0,'Steam engine');
      assert.ok(list.length>2,String(list.length));assert.ok(list.every(p=>Math.max(p.px.w,p.px.h)>=1100&&Math.min(p.px.w,p.px.h)>=600&&p.film));assert.equal(seen.length,2,'and no question more')}finally{g.close()}
  });
});
test('a film is fetched once, whole, kept on disk, and nothing over a cap is asked for',async()=>{
  const folder=folderOf(),asked=[],make=(reply,o)=>reel({folder,fetcher:async(u,q)=>{asked.push(u);assert.equal(q.redirect,'error');return reply(u)},...o});
  try{
    const r=make(()=>served()),[a,b]=await Promise.all([r.get('https://a.example/1',film),r.get('https://a.example/1',film)]);assert.deepEqual(a,b);assert.equal(asked.length,1);assert.equal(a.type,'video/webm');assert.equal(a.bytes,2000);if(process.platform!=='win32')assert.equal(fs.statSync(a.file).mode&0o777,0o600);
    await make(()=>assert.fail()).get('https://a.example/1',film);assert.equal(asked.length,1,'also by the next run');
    for(const f of [{...film,bytes:HEAVIEST+1},{...film,seconds:41},{...film,bytes:undefined}])await assert.rejects(r.get('https://a.example/2',f),/too large/);await assert.rejects(r.get(undefined,film),{status:404});assert.equal(asked.length,1);
    // A server may name a false length, or none: what comes is counted.
    let sent=0;const endless=()=>new Response(new ReadableStream({pull(c){sent+=1e6;c.enqueue(new Uint8Array(1e6))}}),{headers:{'content-type':'video/webm'}});
    await assert.rejects(make(endless).get('https://a.example/3',film),/too large/);assert.ok(sent<HEAVIEST+4e6,'and cut off');
    await assert.rejects(make(()=>served(webm(),{'content-length':String(HEAVIEST+1)})).get('https://a.example/4',film),/too large/);
    await assert.rejects(make(()=>served(webm(),{'content-type':'text/html'})).get('https://a.example/5',film),/no film/);await assert.rejects(make(()=>served(Buffer.alloc(2000))).get('https://a.example/6',film),/no film/);
    const no=make(()=>served(webm(),{},403)),count=asked.length;for(let i=0;i<3;i++)await assert.rejects(no.get('https://a.example/7',film),{status:502});assert.equal(asked.length,count+1,'a refusal is not asked for again');
    assert.deepEqual(fs.readdirSync(folder).filter(f=>f.endsWith('.part')),[]);
    for(let i=0;i<KEPT+3;i++)await r.get('https://a.example/k'+i,film);assert.equal(fs.readdirSync(folder).length,KEPT);assert.ok(r.has('https://a.example/k'+(KEPT+2),film));
  }finally{fs.rmSync(folder,{recursive:true,force:true})}
});
test('a host that asks for a pause is left alone for as long as it says, also after a restart, and the caller is told',()=>{
  const dir=folderOf(),name=fresh(),other=fresh();
  return fetching(u=>/transcoded/.test(u)?new Response('',{status:429,headers:{'retry-after':'600'}}):null,async seen=>{
    const p=(name,id)=>{const {film,clip}=filmOf(page(name).videoinfo[0]);return {id,url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/'+name+'.webm/960px-'+name+'.webm.jpg',film,clip}};
    let g=opened({count:dir});try{g.adopt(p(name,'film01'));g.adopt(p(other,'film02'));
      await assert.rejects(g.film('film01'),e=>e.status===503&&e.seconds===600);await assert.rejects(g.film('film01'),{status:503});await assert.rejects(g.film('film02'),e=>e.status===503&&e.seconds>590);assert.equal(seen.length,1)}finally{g.close()}
    assert.equal(fs.readFileSync(join(dir,'wikimedia.log'),'utf8').match(/^t /gm).length,1,'the film took its place in the shared count');
    g=opened({count:dir});try{g.adopt(p(name,'film01'));await assert.rejects(g.film('film01'),e=>e.status===503&&e.seconds>590);assert.equal(seen.length,1,'the next run knows')}finally{g.close()}
  }).finally(()=>{gallery({book:'/dev/null/never.json',count:false}).close();fs.rmSync(dir,{recursive:true,force:true})});
});
test('a film waits for its turn in a minute that is used up, and an undeclared host is never asked',()=>{
  const dir=folderOf();
  return fetching(()=>served(),async seen=>{
    fs.writeFileSync(join(dir,'wikimedia.log'),Array.from({length:9},()=>'t '+Date.now()+'\n').join(''));
    const g=opened({count:dir}),still='https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/X.webm/960px-X.webm.jpg';
    try{
      g.adopt({id:'evil01',url:still,film,clip:'https://evil.example.org/a.webm'});await assert.rejects(g.film('evil01'),/not declared/);
      g.adopt({id:'full01',url:still,film,clip:'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/'+fresh()+'.webm'});
      const late=g.film('full01');late.catch(()=>{});assert.equal(await Promise.race([late,new Promise(r=>setTimeout(r,300,'waiting'))]),'waiting');assert.deepEqual(seen,[]);
      await assert.rejects(g.film('nobody1'),{status:404});g.adopt({id:'still01',url:still});await assert.rejects(g.film('still01'),{status:404});
    }finally{g.close()}
  }).finally(()=>{gallery({book:'/dev/null/never.json',count:false}).close();fs.rmSync(dir,{recursive:true,force:true})});
});
test('ranges as browsers ask for them',()=>{
  const of=h=>rangeOf(h,1000);
  assert.deepEqual(of('bytes=0-'),{start:0,end:999});assert.deepEqual(of('bytes=100-199'),{start:100,end:199});assert.deepEqual(of('bytes=900-5000'),{start:900,end:999});assert.deepEqual(of('bytes=-300'),{start:700,end:999});assert.deepEqual(of('bytes=-3000'),{start:0,end:999});
  for(const h of [undefined,'','bytes=-','bytes=5-2','bytes=0-1,4-5','lines=0-4','bytes=a-b'])assert.equal(of(h),null,String(h));for(const h of ['bytes=1000-','bytes=-0'])assert.equal(of(h),false,h);
});
test('the route gives a film by ranges on the private path only, and says plainly why there is none',async()=>{
  const folder=folderOf(),file=join(folder,'f.webm'),data=Buffer.from(Array.from({length:1000},(_,i)=>i%251));fs.writeFileSync(file,data);
  const why=(status,seconds)=>Object.assign(Error('told why'),{status,seconds}),pictures={search:async()=>[],get:async()=>null,film:async id=>{if(id==='paused1')throw why(503,77);if(id==='nofilm1')throw why(404);if(id==='broken1')throw Error('/private/path');if(id==='lost001')return {file:file+'x',type:'video/webm',bytes:5};return {file,type:'video/webm',bytes:1000}},trust(){},outage(){},steer(){},passed(){},close(){}};
  const s=await start({models:{role:()=>({warm(){},ask:async()=>''}),close(){}},pictures,depth:false,memory:null,data:home(),outline:{prepare:async()=>false,file:()=>null},connect:()=>null});
  try{
    const ask=(id,range)=>fetch(s.url+'photo/'+id+'/film',{headers:range?{range}:{}}),bytes=async r=>Buffer.from(await r.arrayBuffer());
    let r=await ask('moving1');assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'video/webm');assert.equal(r.headers.get('accept-ranges'),'bytes');assert.deepEqual(await bytes(r),data);
    r=await ask('moving1','bytes=100-299');assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 100-299/1000');assert.equal(r.headers.get('content-length'),'200');assert.deepEqual(await bytes(r),data.subarray(100,300));
    r=await ask('moving1','bytes=0-');assert.equal(r.status,206);assert.equal((await bytes(r)).length,1000);r=await ask('moving1','bytes=2000-');assert.equal(r.status,416);assert.equal(r.headers.get('content-range'),'bytes */1000');
    r=await ask('paused1');assert.equal(r.status,503);assert.equal(r.headers.get('retry-after'),'77');assert.deepEqual(await r.json(),{film:null,why:'told why'});
    r=await ask('nofilm1');assert.equal(r.status,404);for(const id of ['broken1','lost001']){r=await ask(id);assert.equal(r.status,502);assert.ok(!(await r.text()).includes('/'),'no path of this computer')}
    const at=new URL(s.url);assert.equal((await fetch(at.origin+'/photo/moving1/film')).status,404);assert.equal((await fetch(at.origin+'/'+'x'.repeat(24)+'/photo/moving1/film')).status,404);
    // Another site's page that names this address in its own host is not answered.
    assert.equal(await new Promise((ok,no)=>http.get({host:'127.0.0.1',port:at.port,path:at.pathname+'photo/moving1/film',headers:{Host:'evil.example.org'}},q=>{q.resume();ok(q.statusCode)}).on('error',no)),404);
  }finally{s.close();fs.rmSync(folder,{recursive:true,force:true})}
});
