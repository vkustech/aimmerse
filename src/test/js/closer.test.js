import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {article,counting} from '../../main/js/extensions/pictures/index.js';
import {readymade,LISTED,serviceOf,told,regionOf,copiesOf,upright,larger,chosen,longOf,wantedOf,patient,HEAVY} from '../../main/js/extensions/pictures/closer.js';
import {journey} from '../../main/js/core/journey.js';
import {gallery,start,reachable} from './closing.js';
import {quick} from './clock.js';
const jpeg=(w,h,pad=0)=>Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,17,8,h>>8,h&255,w>>8,w&255,3,0,0,0,0,0,0,0,0,0,0]),Buffer.alloc(pad)]);
const picture=(w,h,{pad=0,status=200,head={}}={})=>new Response(jpeg(w,h,pad),{status,headers:{'content-type':'image/jpeg',...head}}),json=b=>new Response(JSON.stringify(b),{headers:{'content-type':'application/json'}});
async function fetching(reply,run){const real=globalThis.fetch,seen=[];globalThis.fetch=async(u,o)=>{u=String(u);seen.push(u);return reply(u,o)||new Response('none',{status:404})};try{return await run(seen)}finally{globalThis.fetch=real}}
const opened=o=>gallery({book:'/dev/null/never.json',count:false,...o});let n=0;const fresh=()=>'t'+process.pid+'n'+n++;

test('an image service is asked for the part itself, at the wanted size and never above its real pixels',()=>{
  const base=serviceOf('https://framemark.vam.ac.uk/collections/2016JR4703/full/!1920,1920/0/default.jpg');assert.equal(base,'https://framemark.vam.ac.uk/collections/2016JR4703');
  assert.equal(serviceOf('https://upload.wikimedia.org/wikipedia/commons/a/ab/full.jpg'),null);
  const size=told({width:6000,height:4000,profile:['level2',{maxWidth:2500}]});assert.deepEqual([size.w,size.h,size.most],[6000,4000,2500]);
  assert.deepEqual(regionOf(base,size,[.25,.5,.5,.25],1600),{url:base+'/1500,2000,3000,1000/!1600,1600/0/default.jpg',long:1600});
  assert.equal(regionOf(base,size,[.25,.5,.5,.25],9000).long,2500,'no more than the service gives at once');
  assert.deepEqual(regionOf(base,size,[0,0,.1,.1],1600),{url:base+'/0,0,600,400/!600,600/0/default.jpg',long:600},'never enlarged');
  assert.equal(regionOf(base,told({width:6000,height:4000}),[0,0,1,1],9000).long,4000,'and never more than 4000');
  assert.equal(regionOf(base,told({width:6000,height:4000,maxArea:6e6}),[0,0,1,1],4000).long,3000);
  assert.ok(/\/5999,3999,1,1\//.test(regionOf(base,size,[1,1,.1,.1]).url),'inside the picture');
  assert.deepEqual([wantedOf(),wantedOf(NaN),wantedOf(-3),wantedOf(1200.2),wantedOf(1e6)],[1600,1600,1600,1201,4000]);
});
test('of ready-made copies the smallest with enough pixels in the part is chosen; an original only within the cap',()=>{
  const c=copiesOf('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Wave.jpg/1920px-Wave.jpg'),usual={w:1920,h:1280};
  assert.equal(c.original,'https://upload.wikimedia.org/wikipedia/commons/a/a5/Wave.jpg');
  const widths=full=>larger(c,full,usual).map(x=>x.w);
  assert.deepEqual(widths({w:9000,h:6000,bytes:20e6}),[3840,9000]);assert.deepEqual(widths({w:9000,h:6000,bytes:HEAVY+1}),[3840],'too heavy');
  assert.deepEqual(widths({w:12000,h:8000,bytes:20e6}),[3840],'too many pixels to open');assert.deepEqual(widths({w:9000,h:6000,bytes:0}),[3840],'of unknown weight');
  assert.deepEqual(widths({w:3859,h:2573,bytes:2e6}),[3840],'an original hardly larger is not worth it');assert.deepEqual(widths({w:2000,h:1333,bytes:2e6}),[]);
  const list=larger(c,{w:9000,h:6000,bytes:20e6},usual),asks=(part,want)=>chosen(list,part,want).map(x=>x.w);
  assert.deepEqual(asks([0,0,.5,.5],1600),[3840],'a large part needs no original');assert.deepEqual(asks([0,0,.2,.2],1600),[9000,3840]);assert.equal(longOf(list[1],[0,0,.2,.1]),1800);
  assert.equal(copiesOf('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Scan.tif/lossy-page1-1920px-Scan.tif.jpg'),null,'nothing is guessed about a scan with pages');
  assert.deepEqual(upright({w:4000,h:6000},{w:1920,h:1280}),{w:6000,h:4000},'a camera\'s original lying on its side');assert.equal(upright({w:4000,h:4000},{w:1920,h:1280}),null,'another picture under the name');
});
test('a close view from an image service: one region is one file, its credit is the picture\'s, a host nobody declared is refused',()=>{
  const id=fresh(),base='https://iiif.wellcomecollection.org/image/'+id;
  return fetching(u=>u.endsWith('/info.json')?json({width:6000,height:9000}):u===base+'/full/1920,/0/default.jpg'?picture(1920,2880):/\/\d+,\d+,\d+,\d+\//.test(u)&&picture(1600,1600),async seen=>{
    const g=opened();try{
      const p={id,url:base+'/full/1920,/0/default.jpg',title:'Skeleton',author:'A Hand',license:'CC BY',href:'https://wellcomecollection.org/works/x'};g.adopt(p);
      const v=await g.view(id,[.25,.25,.5,.25],1600);assert.deepEqual(v.part,[0,0,1,1]);assert.equal(v.long,1600);assert.equal(v.type,'image/jpeg');
      assert.equal(seen.at(-1),base+'/1500,2250,3000,2250/!1600,1600/0/default.jpg');const asked=seen.length;
      await g.view(id,[.25,.25,.5,.25],1600);assert.equal(seen.length,asked,'kept');await g.view(id,[.25,.25,.5,.25],900);assert.equal(seen.length,asked+1,'another size is another file, what the service said is known');
      assert.deepEqual(await g.sharp(id),{w:6000,h:9000});const {title,author,license,href}=g.address(id);assert.deepEqual([title,author,license,href],['Skeleton','A Hand','CC BY',p.href]);
      assert.equal(await g.view('nobody1',[0,0,1,1]),null);
      // Through a picture of a host only the caller vouched for in its data: the guard still knows the declared ones only.
      g.share({id:id+'x',url:'https://evil.example.org/i/full/!1920,1920/0/default.jpg'});await assert.rejects(g.view(id+'x',[0,0,.5,.5]),/not declared/);assert.ok(!seen.some(u=>u.includes('evil')));
    }finally{g.close()}
  });
});
test('Wikimedia\'s originals are asked for only with a contact; without one, or refused, the ready-made copy serves and says its real pixels',async()=>{
  const run=(o,refuse)=>{const name=fresh()+'.jpg',id=fresh();return fetching((u,o)=>/1920px/.test(u)?picture(1920,1280):/3840px/.test(u)?picture(3840,2560):u.endsWith('/a/a5/'+name)&&(refuse?new Response('',{status:429,headers:{'retry-after':'600'}}):o.headers.Range?picture(9000,6000,{status:206,head:{'content-range':'bytes 0-262143/15000000'}}):picture(9000,6000)),async seen=>{
    const g=opened(o);try{g.adopt({id,url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/'+name+'/1920px-'+name});
      const size=await g.sharp(id),v=await g.view(id,[.4,.4,.2,.2],1600);await g.view(id,[.1,.1,.2,.2],1600);return {size:size.w,long:v.long,part:v.part,originals:seen.filter(u=>u.startsWith('https://upload.')).length}}finally{g.close()}})};
  assert.deepEqual(await run({}),{size:3840,long:768,part:[.4,.4,.2,.2],originals:0},'below 900 is said as it is');
  assert.deepEqual(await run({reach:reachable()}),{size:9000,long:1800,part:[.4,.4,.2,.2],originals:2},'its first bytes, then the file, once');
  assert.deepEqual(await run({reach:reachable()},true),{size:3840,long:768,part:[.4,.4,.2,.2],originals:1},'refused once, it is left alone');
});
test('a Wikimedia original is never the usual copy without a contact: the listed size below it is, and a refusal ends the asking',async()=>{
  const at='https://upload.wikimedia.org/wikipedia/commons/a/ab/',thumb='https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/',widths=(w,name='F.jpg')=>readymade(at+name,w&&{w,h:w}).map(u=>+/(\d+)px-/.exec(u)[1]);
  assert.deepEqual([widths(2400),widths(1920),widths(1376),widths(960),widths()],[[1920,1280],[1280,960],[1280,960],[500,330],[1920,1280,960,500]]);assert.ok(widths().every(w=>LISTED.includes(w)));
  assert.equal(readymade(at+'F%20a.jpg',{w:1376})[0],thumb+'F%20a.jpg/1280px-F%20a.jpg');assert.match(readymade(at+'x'.repeat(170)+'.jpg',{w:1376})[0],/\/1280px-thumbnail\.jpg$/);
  assert.equal(readymade(thumb+'F.jpg/1920px-F.jpg'),null);assert.equal(readymade('https://images-assets.nasa.gov/a.jpg'),null);
  const run=(o,px,refuse)=>{const name=fresh()+'.jpg',id=fresh();return fetching(u=>refuse?new Response('',{status:429,headers:{'retry-after':'600'}}):u===at+name?picture(1376,1000):/1280px-/.test(u)&&picture(1280,930),async seen=>{
    const g=opened(o);try{g.adopt({id,url:at+name,...(px?{px}:{})});const got=await g.get(id).catch(e=>e.message);if(!refuse)await g.large(id);return {got:got.data?'picture':got,asked:seen.map(u=>u.startsWith(at)?'original':+/(\d+)px-/.exec(u)[1])}}finally{g.close()}})};
  assert.deepEqual(await run({},{w:1376,h:1000}),{got:'picture',asked:[1280]});assert.deepEqual(await run({}),{got:'picture',asked:[1920,1280]},'of unknown size');
  assert.deepEqual(await run({reach:reachable()},{w:1376,h:1000}),{got:'picture',asked:['original']});
  assert.deepEqual(await run({},{w:1376,h:1000},true),{got:'Picture answered 429',asked:[1280]},'not asked again in another size');
});
test('a host that asks for a pause gets it; Wikimedia\'s ready-made copies are another line',async()=>{
  let now=0,asked=0;const get=patient(async u=>{asked++;return new Response('',/thumb/.test(u)?{status:200}:{status:429,headers:{'retry-after':'600'}})},()=>now);
  await get('https://upload.wikimedia.org/a.jpg');await assert.rejects(get('https://upload.wikimedia.org/b.jpg'),/pause/);assert.equal(asked,1);
  assert.equal((await get('https://upload.wikimedia.org/x/thumb/b.jpg')).status,200);now=601000;await get('https://upload.wikimedia.org/b.jpg');assert.equal(asked,3);
});
test('the route of close views gives the part with its place and its pixels, and takes nothing malformed',async()=>{
  const asked=[],models={role:()=>({ask:async()=>'',warm(){},close(){},cancel(){}}),close(){}},app=await start({memory:null,models,pictures:{search:async()=>[],close(){},trust(){},adopt:p=>p.id,view:async(...a)=>{asked.push(a);return a[0]==='picture1'?{type:'image/jpeg',data:jpeg(800,600),part:[0,0,1,1],long:800}:null}},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)}});
  try{
    const get=path=>fetch(app.url+'photo/'+path),r=await get('picture1/close?part=.2,.2,.3,.3&long=1400');
    assert.equal(r.status,200);assert.equal(r.headers.get('x-part'),'0,0,1,1');assert.equal(r.headers.get('x-long'),'800');assert.deepEqual(asked[0],['picture1',[.2,.2,.3,.3],1400]);
    for(const bad of ['picture1/close','picture1/close?part=.9,.9,.3,.3','picture1/close?part=a,b,c,d'])assert.equal((await get(bad)).status,400,bad);
    assert.equal((await get('picture2/close?part=.2,.2,.3,.3')).status,404);
  }finally{await app.close()}
});
test('SMK\'s pictures come from its image service, with the ready-made thumbnail behind them',()=>{
  const of=fresh(),iiif='https://iip.smk.dk/iiif/jp2/'+of+'.jp2';
  return fetching(u=>/art\/search/.test(u)?json({items:[{image_iiif_id:iiif,image_thumbnail:'https://iip-thumb.smk.dk/iiif/jp2/'+of+'.jp2/full/!1024,/0/default.jpg',image_width:5750,image_height:7229,titles:[{title:'Interior'}],artist:['V. H.']},{image_thumbnail:'https://api.smk.dk/api/v1/thumbnail/a.jpg',titles:[{title:'Old'}]}]}):/iip-thumb/.test(u)?picture(814,1024):null,async seen=>{
    const g=opened();try{const list=(await g.house('museum','interior')).filter(p=>/smk/.test(p.url));assert.deepEqual(list.map(p=>p.url),[iiif+'/full/!1920,1920/0/default.jpg','https://api.smk.dk/api/v1/thumbnail/a.jpg']);
      g.adopt(list[0]);assert.equal((await g.get(list[0].id)).data.length,28);assert.deepEqual(seen.slice(-2).map(u=>new URL(u).host),['iip.smk.dk','iip-thumb.smk.dk'],'silent, the service gives way')}finally{g.close()}
  });
});
const folderOf=()=>fs.readdirSync(tmpdir()).filter(f=>f.startsWith('flow-pictures-'+process.pid+'-')).map(f=>join(tmpdir(),f));
test('what was shown stays for the journey while candidates give way, within a bound of bytes; past it the oldest go and are named',()=>fetching(()=>picture(1920,1080,{pad:1000}),async()=>{
  const play=async shownMost=>{const was=new Set(folderOf()),run=fresh(),g=opened(shownMost?{shownMost}:{}),[dir]=folderOf().filter(d=>!was.has(d));try{
    const steps=[];for(let s=0;s<60;s++)for(let k=0;k<4;k++){const p={id:run+'-'+s+'-'+k,url:'https://api.openverse.org/'+run+'/'+s+'/'+k+'.jpg'};await g.file(p);if(!k)steps.push({id:s,say:'Said.',focus:'Scene '+s,photo:g.share(p)})}
    await new Promise(r=>setTimeout(r,20));const candidate=g.address(run+'-0-1'),brief={steps,look:{},pictures:{get:id=>g.get(id)},read:name=>name==='index.html'?'<title>x</title><script src="main.js"></script>\n</html>':''};
    const made=await journey(brief);return {made,candidate,dir}}finally{g.close();assert.ok(!fs.existsSync(dir),'the folder goes with the run')}};
  const all=await play();assert.equal(all.made.scenes,60);assert.deepEqual(all.made.lost,[]);assert.equal(all.candidate,undefined,'an old candidate is forgotten');
  const few=await play(1028*20);assert.equal(few.made.scenes,20);assert.equal(few.made.lost.length,40);assert.deepEqual([few.made.lost[0],few.made.lost.at(-1)],['Scene 0','Scene 39']);assert.ok(!few.made.html.includes('Scene 0"'),'nothing is saved broken');
}));
test('the folder of a run is trimmed by age and by size, never of what was shown; a folder left by a crash goes at the next start',t=>{
  // A temporary folder of its own: files that run side by side start galleries too, and each clears what it takes for forsaken.
  const own=fs.mkdtempSync(join(tmpdir(),'flow-aside-')),names=['TMPDIR','TEMP','TMP'],was=names.map(k=>process.env[k]);for(const k of names)process.env[k]=own;
  t.after(()=>{names.forEach((k,i)=>{if(was[i]===undefined)delete process.env[k];else process.env[k]=was[i]});fs.rmSync(own,{recursive:true,force:true})});
  return fetching(()=>picture(1920,1080,{pad:1000}),async()=>{
  const dead=join(tmpdir(),'flow-pictures-999999999-gone'),alive=join(tmpdir(),'flow-pictures-'+process.ppid+'-here');fs.mkdirSync(dead,{recursive:true});fs.mkdirSync(alive,{recursive:true});
  const was=new Set(folderOf()),g=opened({aside:{most:1028*3,idle:60,fresh:0}}),[dir]=folderOf().filter(d=>!was.has(d)),run=fresh(),p=k=>({id:run+'-'+k,url:'https://api.openverse.org/'+run+'/'+k+'.jpg'});
  try{
    assert.ok(!fs.existsSync(dead));assert.ok(fs.existsSync(alive),'of a process that runs it is not touched');
    g.share(p(0));for(let k=0;k<4;k++)await g.file(p(k));await new Promise(r=>setTimeout(r,120));await g.file(p(9));
    assert.deepEqual(fs.readdirSync(dir).sort(),[run+'-0.jpg',run+'-9.jpg']);
    assert.ok(fs.existsSync(await g.file(p(1))),'asked for again, it is there again');
  }finally{g.close();fs.rmSync(alive,{recursive:true,force:true})}
  assert.ok(!fs.existsSync(dir));
})});
test('a question everybody left is not joined: whoever asks in the same moment gets a fresh one',()=>{
  // The first question is not answered before it is left, however slow the computer is.
  let gone=false;return quick(()=>fetching(async(u,o)=>{o?.signal?.throwIfAborted();if(!gone)await new Promise((_,no)=>o.signal.addEventListener('abort',()=>no(o.signal.reason),{once:true}));return json({query:{pages:{1:{pageid:1,title:'Rye',extract:'Rye is a cereal.'}}}})},async()=>{
  counting(null);opened().close();const first=new AbortController(),left=article('Rye',first.signal,5).catch(()=>'left');
  await new Promise(r=>setTimeout(r,5));gone=true;first.abort(Error('Hand says it'));const b=await article('Rye',new AbortController().signal,6);
  assert.equal(b?.title,'Rye');assert.equal(await left,'left');
}))});
