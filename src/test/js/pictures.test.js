import {nowhere} from './home.js';
import {links} from './program.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {service,shelf,article,about,counting,measure} from '../../main/js/extensions/pictures/index.js';
import {gallery,reachable} from './closing.js';
import {within} from './clock.js';
const answer=(body,status=200,head={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json',...head}});
async function fetching(reply,run){const real=globalThis.fetch,seen=[];globalThis.fetch=async(u,o)=>{seen.push([String(u),o]);return reply(String(u),seen.length)};try{return await run(seen)}finally{globalThis.fetch=real}}
test('an overloaded service is not an empty one',()=>fetching(()=>answer({error:{code:'cirrussearch-too-busy-error'}}),async seen=>{
  const ask=service('Busy',0);await assert.rejects(ask('https://a.example/1'),/busy/);
  // The next question waits for the end of the pause, as long as its asker still has the time.
  const stop=new AbortController();
  let settled=false;const patient=ask('https://a.example/3',stop.signal);patient.then(()=>settled=true,()=>settled=true);
  try{
    await assert.rejects(ask('https://a.example/2',within(200)),/No longer needed|abort/i);
    assert.equal(seen.length,1,'it is left alone for a while');assert.equal(settled,false,'and nobody is sent away early');
  }finally{stop.abort();await patient.catch(()=>{})}
}));
test('every Flow on this computer keeps one count, on disk',()=>fetching(()=>answer({ok:1}),async seen=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'flow-count-'));counting(dir);
  try{
    const a=service('Twin',0,undefined,()=>2,{shared:true}),b=service('Twin',0,undefined,()=>2,{shared:true});
    await a('https://a.example/1');await a('https://a.example/2');
    const late=b('https://a.example/3',within(400));await assert.rejects(late,/No longer needed|abort/i);
    assert.equal(seen.length,2,'a second Flow, or the same one restarted, knows the minute is used up');
    assert.equal(fs.readFileSync(join(dir,'twin.log'),'utf8').trim().split('\n').length,2);
  }finally{counting(null);fs.rmSync(dir,{recursive:true,force:true})}
}));
test('the count is kept in the data folder, private, and a link planted in its place is replaced, not followed',{skip:!links(process.env.AIMMERSE_HOME)&&'this account may make no links'},()=>fetching(()=>answer({ok:1}),async()=>{
  gallery({book:nowhere}).close();
  const dir=join(process.env.AIMMERSE_HOME,'asked'),log=join(dir,'planted.log'),theirs=join(fs.mkdtempSync(join(tmpdir(),'flow-theirs-')),'diary.txt'),lines=()=>fs.readFileSync(log,'utf8').trim().split('\n').length;
  try{
    fs.mkdirSync(dir,{recursive:true,mode:0o700});fs.writeFileSync(theirs,'p '+(Date.now()+60000)+'\nmine\n');const was=fs.readFileSync(theirs,'utf8');fs.symlinkSync(theirs,log);
    const a=service('Planted',0,undefined,()=>9,{shared:true}),b=service('Planted',0,undefined,()=>9,{shared:true});
    await a('https://a.example/1',AbortSignal.timeout(2000));
    assert.equal(fs.readFileSync(theirs,'utf8'),was,'what the link led to is as it was, and its pause was not believed');
    const now=fs.lstatSync(log);assert.ok(now.isFile()&&!now.isSymbolicLink());if(process.platform!=='win32')assert.equal(now.mode&0o777,0o600);
    await b('https://a.example/2');assert.equal(lines(),2,'two of them share it');
    // Grown long, it is written anew by the same rule, and leaves nothing beside it.
    fs.appendFileSync(log,'t 1\n'.repeat(500));await a('https://a.example/3');assert.equal(lines(),3);assert.deepEqual(fs.readdirSync(dir).filter(f=>f.endsWith('.part')),[]);
  }finally{counting(null);for(const d of [dir,join(theirs,'..')])fs.rmSync(d,{recursive:true,force:true})}
}));
test('a naturalist\'s photograph only for the very creature asked for',()=>fetching(()=>answer({results:[
  {taxon:{preferred_common_name:'Painted Oil-digger-Cuckoo',name:'Oil cuckoo'},uri:'https://www.inaturalist.org/observations/1',photos:[{url:'https://inaturalist-open-data.s3.amazonaws.com/photos/1/square.jpg',license_code:'cc-by',attribution:'(c) A'}]},
  {taxon:{preferred_common_name:'Snowy Owl',name:'Bubo scandiacus'},uri:'https://www.inaturalist.org/observations/2',photos:[{url:'https://inaturalist-open-data.s3.amazonaws.com/photos/2/square.jpg',license_code:'cc-by',attribution:'(c) B'}]}]}),async()=>{
  const g=gallery({book:nowhere,count:false});
  try{assert.deepEqual(await g.house('nature','oil paint'),[]);assert.deepEqual((await g.house('nature','snowy owls')).map(p=>p.title),['Snowy Owl'])}finally{g.close()}
}));
test('where questions are counted, one asked twice is asked once, and whoever wants it sooner moves it forward',()=>fetching(async u=>{await new Promise(r=>setTimeout(r,20));return answer({at:u})},async seen=>{
  const ask=service('Shared',0,undefined,()=>9,{shared:true}),of=n=>'https://a.example/'+n,order=()=>seen.map(([u])=>u.at(-1)).join('');
  // The line is busy with 0; a study asks 1 far behind, a scene asks 2, then the scene on the screen asks 1 as well.
  const all=[ask(of(0)),ask(of(1),undefined,1e6),ask(of(2),undefined,5),ask(of(1),undefined,1)],got=await Promise.all(all);
  assert.equal(order(),'012');assert.deepEqual(got[1],got[3]);assert.notEqual(got[1],got[3],'each has a copy of its own');
  await ask(of(2));assert.equal(seen.length,3,'an answer is kept for a while');
  // One who left takes nothing from the one who stayed.
  const left=new AbortController(),busy=ask(of(3)),gone=ask(of(4),left.signal),stays=ask(of(4));gone.catch(()=>{});left.abort();
  await busy;await assert.rejects(gone);assert.deepEqual(await stays,{at:of(4)});
}));
test('a question for a host that answers does not wait for one that rests',()=>fetching(u=>answer(/busy/.test(u)&&!/again/.test(u)?{error:{code:'maxlag'}}:{ok:1}),async seen=>{
  const ask=service('Two hosts',0,undefined,()=>9,{shared:true});await assert.rejects(ask('https://busy.example/1'),/busy/);
  const stop=new AbortController(),late=ask('https://busy.example/again',stop.signal);late.catch(()=>{});await new Promise(r=>setTimeout(r,30));
  const t=Date.now();await ask('https://free.example/2');assert.ok(Date.now()-t<500,'it is asked at once, not after the present wait of up to five seconds');
  stop.abort();await assert.rejects(late);
}));
test('no more questions a minute than a service allows',()=>fetching(()=>answer({ok:1}),async seen=>{
  const stop=new AbortController(),ask=service('Narrow',0,undefined,()=>3),all=Promise.allSettled(Array.from({length:5},(_,i)=>ask('https://a.example/'+i,stop.signal)));
  try{await new Promise(r=>setTimeout(r,300));assert.equal(seen.length,3)}
  finally{stop.abort();await all}
}));
// Before the test below, which leaves the library resting for the rest of this file.
test('of photographs that fit equally well the clearly larger comes first; one that fits better keeps its place',()=>fetching(u=>{
  const shot=(id,title,width,height)=>({id,title,width,height,thumbnail:'https://api.openverse.org/v1/images/'+id+'/thumb/',foreign_landing_url:'https://example.org/'+id,license:'by',license_version:'4.0',creator:'A'});
  if(/openverse/.test(u))return answer({results:[shot('a','Red fox in snow',1400,900),shot('b','Red fox at dawn',4000,3000),shot('c','A fox',6000,4000),shot('d','Red fox resting',1500,950)]});
  return answer({});
},async()=>{
  const g=gallery({book:nowhere,count:false});
  try{
    const list=await g.search('red fox',AbortSignal.timeout(9000),1);
    assert.deepEqual(list.map(p=>p.id),['b','a','d','c'],'b is larger than a and d and fits as well; c is the largest but names only the fox');
    assert.deepEqual(list[0].px,{w:4000,h:3000},'the size the library told is kept for the choice');
    assert.equal(g.share(list[0]).px,undefined,'and not passed to the page');
  }finally{g.close()}
}));
test('a copy whose original size is unknown is asked for large first, and smaller only if there is no large one',()=>fetching(u=>{
  if(/media-list/.test(u))return answer({items:[{type:'image',title:'File:Fox.jpg',srcset:[{src:'//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Fox.jpg/640px-Fox.jpg',scale:'1x'}]}]});
  if(/1920px-Fox/.test(u))return new Response('no such size',{status:400,headers:{'content-type':'text/html'}});
  if(/1280px-Fox/.test(u))return new Response(Buffer.from([0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,17,8,0x02,0xd0,0x05,0x00,3,0,0,0,0,0,0,0,0,0,0]),{status:200,headers:{'content-type':'image/jpeg'}});
  return answer({});
},async seen=>{
  const g=gallery({book:nowhere,count:false});
  try{
    const [p]=await g.album('Fox',AbortSignal.timeout(9000),1);
    assert.match(p.url,/\/1920px-Fox\.jpg$/);assert.equal(g.share(p).less,undefined);
    const file=await g.file(p);assert.deepEqual(g.size(file),{w:1280,h:720});
    assert.deepEqual(seen.filter(([u])=>/upload/.test(u)).map(([u])=>/(\d+)px-/.exec(u)[1]),['1920','1280'],'the large one first, then the smaller');
  }finally{g.close()}
}));
// Live, the English page of The Persistence of Memory had a 368 px copy; the Russian edition keeps its own of 2000 px.
function editions({width=368,own={ru:{width:2000,height:1474}}}={}){
  return u=>{
    const url=new URL(u),q=url.searchParams,lang=url.host.split('.')[0];
    if(lang==='en'&&/extracts/.test(q.get('prop')||''))return answer({query:{pages:{1:{pageid:1,title:'The Persistence of Memory',description:'1931 painting by Salvador Dalí',extract:'The Persistence of Memory is a 1931 painting by Salvador Dalí.',
      original:{source:'https://upload.wikimedia.org/wikipedia/en/d/dd/The_Persistence_of_Memory.jpg',width,height:Math.round(width*.74)}}}}});
    if(lang==='en'&&q.get('prop')==='langlinks')return answer({query:{pages:{1:{pageid:1,title:'The Persistence of Memory',langlinks:['ru','de','fr','es','it','ja'].map(l=>({lang:l,'*':'Memory '+l}))}}}});
    const o=own[lang];
    return answer({query:{pages:{9:{pageid:70+lang.charCodeAt(0),title:q.get('titles'),...(o?{pageimage:'Memory.jpg',original:{source:'https://upload.wikimedia.org/wikipedia/'+lang+'/d/dd/The_Persistence_of_Memory.jpg',...o}}:{})}}}});
  };
}
const asked=seen=>seen.map(([u])=>new URL(u)).filter(u=>u.searchParams.get('prop')==='pageimages').map(u=>u.host.split('.')[0]);
test('a small copy of a work is replaced by a larger one of another edition, credited there, and asked for once',()=>fetching(editions(),async seen=>{
  const g=gallery({book:nowhere,reach:reachable('https://example.org/flow'),count:false});
  try{
    const a=await g.work('The Persistence of Memory\tSalvador Dalí',AbortSignal.timeout(9000),1,'en');
    assert.equal(a.image.url,'https://upload.wikimedia.org/wikipedia/ru/d/dd/The_Persistence_of_Memory.jpg');assert.equal(a.image.w,2000);
    assert.equal(a.image.href,'https://ru.wikipedia.org/?curid='+(70+'r'.charCodeAt(0)),'the picture is credited to the Russian article');assert.equal(a.href,'https://en.wikipedia.org/?curid=1','the text stays the English one');
    assert.deepEqual(asked(seen),['ru'],'it stops at the first edition with a large copy');
    const before=seen.length,again=await g.work('The Persistence of Memory\tSalvador Dalí',AbortSignal.timeout(9000),1,'en');
    assert.equal(seen.length,before,'a second step about the same work asks nothing');assert.equal(again.image.url,a.image.url);
  }finally{g.close()}
}));
test('editions without a larger copy change nothing, at most three are asked, the viewer\'s own first; a large copy asks none',async()=>{
  await fetching(editions({own:{de:{width:400,height:300},it:{width:3000,height:2200}}}),async seen=>{
    const g=gallery({book:nowhere,reach:reachable('https://example.org/flow'),count:false});
    try{
      const a=await g.work('The Persistence of Memory\tSalvador Dalí',AbortSignal.timeout(9000),1,'es');
      assert.match(a.image.url,/wikipedia\/en\//,'no image, or a smaller one, changes nothing');assert.equal(a.image.href,undefined);
      assert.deepEqual(asked(seen),['es','ru','de'],'the viewer\'s edition first, then the usual order, three at most');
    }finally{g.close()}
  });
  await fetching(editions({width:1800}),async seen=>{
    const g=gallery({book:nowhere,reach:reachable('https://example.org/flow'),count:false});
    try{
      const a=await g.work('The Persistence of Memory\tSalvador Dalí',AbortSignal.timeout(9000),1,'ru');
      assert.match(a.image.url,/wikipedia\/en\//);assert.ok(!seen.some(([u])=>/langlinks|pageimages&/.test(u)||!/en\.wikipedia/.test(u)),'a large copy asks no other edition: '+seen.map(([u])=>u).join(' '));
    }finally{g.close()}
  });
});
test('when the library rests, the encyclopedia shows its articles',()=>fetching(u=>{
  if(/openverse/.test(u))return answer({detail:'throttled'},429,{'retry-after':'50000'});
  if(/commons\.wikimedia/.test(u))return answer({error:{code:'cirrussearch-too-busy-error'}});
  if(/pageimages/.test(u))return answer({query:{pages:{1:{index:1,title:'Snowflake',pageimage:'Snowflake_(lumehelves).jpg',original:{source:'https://upload.wikimedia.org/a/b/Snowflake.jpg',width:1400,height:1000}},2:{index:2,title:'Map of snow',pageimage:'Snow_map.jpg',original:{source:'https://upload.wikimedia.org/a/b/Map.jpg',width:1400,height:1000}},3:{index:3,title:'Elsewhere',pageimage:'x.jpg',original:{source:'https://evil.example/x.jpg',width:1400,height:1000}}}}});
  return answer({results:[]});
},async seen=>{
  const g=gallery({book:nowhere,reach:reachable('https://example.org/flow'),count:false});
  try{const list=await g.search('snow crystal',AbortSignal.timeout(9000),1);assert.deepEqual(list.map(p=>p.title),['Snowflake: Snowflake (lumehelves)']);assert.ok(seen.filter(([u])=>/wiki/.test(u)).every(([,o])=>/example\.org\/flow/.test(o.headers['User-Agent'])),'the contact is named when the owner gave one');assert.ok(seen.filter(([u])=>!/wiki/.test(u)).every(([,o])=>!/example\.org/.test(o.headers['User-Agent']||'')),'and only to Wikimedia')}finally{g.close()}
}));
test('photographs found before are remembered by their titles',()=>{
  const p=(id,title)=>({id,title,url:'https://x.example/'+id}),book=new Map([['search7:a',[p('1','Sand dunes at dusk'),p('2','A harbour')]],['article3:b',{title:'dune'}]]);
  assert.deepEqual(shelf(book,'sand dune').map(x=>x.id),['1']);assert.deepEqual(shelf(book,'camel'),[]);
});
test('titles wanted together travel in one question',()=>fetching(u=>{
  const titles=new URL(u).searchParams.get('titles').split('|');assert.deepEqual(titles,['composition VIII','Several Circles','Mercury']);
  return answer({query:{normalized:[{from:'composition VIII',to:'Composition VIII'}],redirects:[{from:'Composition VIII',to:'Composition 8'}],pages:{
    1:{pageid:1,title:'Composition 8',description:'1923 painting by Wassily Kandinsky',extract:'A painting.',original:{source:'https://upload.wikimedia.org/a/k.jpg',width:4000,height:2800},thumbnail:{source:'https://upload.wikimedia.org/a/thumb/1280px-k.jpg'}},
    2:{pageid:2,title:'Several Circles',extract:'Another.'},3:{pageid:3,title:'Mercury',extract:'May refer to',pageprops:{disambiguation:''}}}}});
},async seen=>{
  const [a,b,c,again]=await Promise.all([article('composition VIII'),article('Several_Circles'),article('Mercury'),article('composition VIII')]);
  assert.equal(seen.length,1);assert.equal(a.title,'Composition 8');assert.equal(a.art,true);assert.match(a.image.url,/1280px/);assert.equal(again.title,a.title);assert.equal(b.image,undefined);assert.equal(c,null);
}));
test('a similar title is another work',()=>{
  const a=(title,what,text='')=>({title,what,text});
  assert.equal(about(a('Composition IX','Painting by Theo van Doesburg'),'Composition VIII','Wassily Kandinsky'),false);
  assert.equal(about(a("Who's Afraid of Red, Yellow and Blue",'Series of four paintings by Barnett Newman'),'Yellow-Red-Blue','Wassily Kandinsky'),false);
  assert.equal(about(a('Auf Weiss II (Sur blanc II)','1923 painting by Wassily Kandinsky','On White II (Auf Weiss II) is a painting by Wassily Kandinsky.'),'On White II','Wassily Kandinsky'),true);
  assert.equal(about(a('The Kiss (Klimt)','Painting by Gustav Klimt'),'The Kiss','Gustav Klimt'),true);assert.equal(about(a('The Kiss (Klimt)','Painting by Gustav Klimt'),'The Kiss','Edvard Munch'),false);
});
test('open museums are asked side by side, and one that fails costs nothing',()=>fetching(u=>{
  if(/clevelandart/.test(u))return answer({},500);
  if(/smk\.dk/.test(u))return answer({items:[{titles:[{title:'Kleine Welten',language:'engelsk'}],artist:['Wassily Kandinsky'],production_date:[{period:'1922'}],image_thumbnail:'https://api.smk.dk/api/v1/thumbnail/a.JPG',image_width:1000,image_height:800,frontend_url:'https://open.smk.dk/artwork/image/1'},{titles:[{title:'Elsewhere'}],image_thumbnail:'https://evil.example/b.jpg'}]});
  if(/vam\.ac\.uk/.test(u))return answer({records:[{_primaryTitle:'Abstract composition',_primaryMaker:{name:'Kandinsky, Wassily'},_primaryDate:'1925',systemNumber:'O1',_images:{_iiif_image_base_url:'https://framemark.vam.ac.uk/collections/2006AB1/'}}]});
  return answer({});
},async()=>{
  const g=gallery({book:nowhere,count:false});
  try{
    const list=await g.house('museum','Kandinsky');
    assert.deepEqual(list.map(p=>[new URL(p.url).host,p.license]),[['api.smk.dk','public domain'],['framemark.vam.ac.uk','© V&A, non-commercial']]);
    assert.equal(g.names(list[0],'Kleine Welten','Wassily Kandinsky'),true);assert.equal(g.names(list[1],'Composition VIII','Wassily Kandinsky'),false);
    assert.deepEqual(await g.house('nowhere','x'),[]);
  }finally{g.close()}
}));
test('the size of a picture is read from its first bytes',()=>{
  const png=Buffer.alloc(32);Buffer.from([0x89,0x50,0x4e,0x47]).copy(png);png.writeUInt32BE(1280,16);png.writeUInt32BE(720,20);
  const jpg=Buffer.from([0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,17,8,0x01,0x90,0x02,0x58,3,0,0,0,0,0,0,0,0,0,0]);
  assert.deepEqual(measure(png),{w:1280,h:720});assert.deepEqual(measure(jpg),{w:600,h:400});assert.equal(measure(Buffer.from('nothing')),null);
});
test('a file from outside is fetched once, also after a restart, and old ones make room',async()=>{
  const folder=fs.mkdtempSync(join(tmpdir(),'cache-test-')),{cache}=await import('../../main/js/core/cache.js');let asked=0;
  const bring=async u=>{asked++;if(u==='bad')throw Error('gone');return {type:'image/png',data:Buffer.from('1\n2'+u)}};
  const one=cache({folder}),[a,b]=await Promise.all([one.get('u1',bring),one.get('u1',bring)]);
  assert.equal(asked,1);assert.deepEqual(a.data,b.data);
  const later=await cache({folder}).get('u1',bring);assert.equal(asked,1,'a restart keeps it');assert.equal(later.type,'image/png');assert.equal(String(later.data),'1\n2u1');
  await assert.rejects(one.get('bad',bring));await assert.rejects(one.get('bad',bring));assert.equal(asked,3,'a failure is not remembered');
  cache({folder,most:1});assert.equal(fs.readdirSync(folder).length,0);fs.rmSync(folder,{recursive:true});
});
test('A close look is cut from the largest copy the archive makes, and falls back to the usual one',()=>fetching(u=>{
  const jpeg=(w,h)=>new Response(Buffer.from([0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,17,8,h>>8,h&255,w>>8,w&255,3,0,0,0,0,0,0,0,0,0,0]),{status:200,headers:{'content-type':'image/jpeg'}});
  return /3840px-Big/.test(u)?jpeg(3840,2580):/1920px-/.test(u)?jpeg(1920,1290):new Response('no such size',{status:400});
},async()=>{
  const g=gallery({book:nowhere,count:false}),of=n=>g.adopt({id:'sharp'+n,url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/'+n+'.jpg/1920px-'+n+'.jpg'});
  try{assert.deepEqual(await g.sharp(of('Big'+process.pid)),{w:3840,h:2580});assert.deepEqual(await g.sharp(of('Small'+process.pid)),{w:1920,h:1290});assert.equal(await g.sharp('unknown1'),null)}finally{g.close()}
}));
test('of a NASA picture the copy that is really there is fetched, and one that is too small is left out',()=>fetching(()=>{
  const of=(id,...copies)=>({data:[{title:id,nasa_id:id,center:'JPL'}],links:copies.map(([kind,w,h,size=9e5])=>({href:'https://images-assets.nasa.gov/image/'+id+'/'+id+'~'+kind+'.jpg',rel:kind==='thumb'?'preview':'canonical',width:w,height:h,size}))});
  return answer({collection:{items:[of('Rings',['thumb',640,400],['orig',2800,1700]),of('Small',['thumb',451,447],['orig',451,447]),of('Vast',['thumb',640,400],['large',1920,1200],['orig',12000,8000,4e7]),{data:[{title:'Old',nasa_id:'Old'}],links:[{rel:'preview',href:'https://images-assets.nasa.gov/image/Old/Old~thumb.jpg'}]}]}});
},async()=>{
  const g=gallery({book:nowhere,count:false});
  try{assert.deepEqual((await g.house('nasa','rings')).map(p=>p.url.split('/').at(-1)),['Rings~orig.jpg','Vast~large.jpg','Old~large.jpg'])}finally{g.close()}
}));
