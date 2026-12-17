import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {service,shelf,gallery,article,about,counting,measure} from '../../main/js/pictures.js';
const answer=(body,status=200,head={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json',...head}});
async function fetching(reply,run){const real=globalThis.fetch,seen=[];globalThis.fetch=async(u,o)=>{seen.push([String(u),o]);return reply(String(u),seen.length)};try{return await run(seen)}finally{globalThis.fetch=real}}
test('an overloaded service is not an empty one',()=>fetching(()=>answer({error:{code:'cirrussearch-too-busy-error'}}),async seen=>{
  const ask=service('Busy',0);await assert.rejects(ask('https://a.example/1'),/busy/);
  // The next question waits for the end of the pause, as long as its asker still has the time.
  let settled=false;const patient=ask('https://a.example/3');patient.then(()=>settled=true,()=>settled=true);
  await assert.rejects(ask('https://a.example/2',AbortSignal.timeout(200)),/No longer needed|abort/i);
  assert.equal(seen.length,1,'it is left alone for a while');assert.equal(settled,false,'and nobody is sent away early');
}));
test('every Flow on this computer keeps one count, on disk',()=>fetching(()=>answer({ok:1}),async seen=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'flow-count-'));counting(dir);
  try{
    const a=service('Twin',0,undefined,()=>2,{shared:true}),b=service('Twin',0,undefined,()=>2,{shared:true});
    await a('https://a.example/1');await a('https://a.example/2');
    const late=b('https://a.example/3',AbortSignal.timeout(400));await assert.rejects(late,/No longer needed|abort/i);
    assert.equal(seen.length,2,'a second Flow, or the same one restarted, knows the minute is used up');
    assert.equal(fs.readFileSync(join(dir,'twin.log'),'utf8').trim().split('\n').length,2);
  }finally{counting(null);fs.rmSync(dir,{recursive:true,force:true})}
}));
test('a naturalist\'s photograph only for the very creature asked for',()=>fetching(()=>answer({results:[
  {taxon:{preferred_common_name:'Painted Oil-digger-Cuckoo',name:'Oil cuckoo'},uri:'https://www.inaturalist.org/observations/1',photos:[{url:'https://inaturalist-open-data.s3.amazonaws.com/photos/1/square.jpg',license_code:'cc-by',attribution:'(c) A'}]},
  {taxon:{preferred_common_name:'Snowy Owl',name:'Bubo scandiacus'},uri:'https://www.inaturalist.org/observations/2',photos:[{url:'https://inaturalist-open-data.s3.amazonaws.com/photos/2/square.jpg',license_code:'cc-by',attribution:'(c) B'}]}]}),async()=>{
  const g=gallery({book:'/nonexistent/never.json',count:false});
  try{assert.deepEqual(await g.house('nature','oil paint'),[]);assert.deepEqual((await g.house('nature','snowy owls')).map(p=>p.title),['Snowy Owl'])}finally{g.close()}
}));
test('no more questions a minute than a service allows',()=>fetching(()=>answer({ok:1}),async seen=>{
  const ask=service('Narrow',0,undefined,()=>3),all=Array.from({length:5},(_,i)=>ask('https://a.example/'+i));all.forEach(p=>p.catch(()=>{}));
  await new Promise(r=>setTimeout(r,300));assert.equal(seen.length,3);
}));
test('when the library rests, the encyclopedia shows its articles',()=>fetching(u=>{
  if(/openverse/.test(u))return answer({detail:'throttled'},429,{'retry-after':'50000'});
  if(/commons\.wikimedia/.test(u))return answer({error:{code:'cirrussearch-too-busy-error'}});
  if(/pageimages/.test(u))return answer({query:{pages:{1:{index:1,title:'Snowflake',pageimage:'Snowflake_(lumehelves).jpg',original:{source:'https://upload.wikimedia.org/a/b/Snowflake.jpg',width:1400,height:1000}},2:{index:2,title:'Map of snow',pageimage:'Snow_map.jpg',original:{source:'https://upload.wikimedia.org/a/b/Map.jpg',width:1400,height:1000}},3:{index:3,title:'Elsewhere',pageimage:'x.jpg',original:{source:'https://evil.example/x.jpg',width:1400,height:1000}}}}});
  return answer({results:[]});
},async seen=>{
  const g=gallery({book:'/nonexistent/never.json',keys:{contact:'https://example.org/flow'},count:false});
  try{const list=await g.search('snow crystal',AbortSignal.timeout(9000),1);assert.deepEqual(list.map(p=>p.title),['Snowflake: Snowflake (lumehelves)']);assert.ok(seen.filter(([u])=>/wiki/.test(u)).every(([,o])=>/example\.org\/flow/.test(o.headers['User-Agent'])),'the contact is named when the owner gave one');assert.ok(seen.filter(([u])=>!/wiki/.test(u)).every(([,o])=>!/example\.org/.test(o.headers['User-Agent']||'')),'and only to Wikimedia')}finally{g.close()}
}));
test('photographs found before are remembered by their titles',()=>{
  const p=(id,title)=>({id,title,url:'https://x.example/'+id}),book=new Map([['search6:a',[p('1','Sand dunes at dusk'),p('2','A harbour')]],['article3:b',{title:'dune'}]]);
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
  const g=gallery({book:'/nonexistent/never.json',count:false});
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
  const folder=fs.mkdtempSync(join(tmpdir(),'cache-test-')),{cache}=await import('../../main/js/cache.js');let asked=0;
  const bring=async u=>{asked++;if(u==='bad')throw Error('gone');return {type:'image/png',data:Buffer.from('1\n2'+u)}};
  const one=cache({folder}),[a,b]=await Promise.all([one.get('u1',bring),one.get('u1',bring)]);
  assert.equal(asked,1);assert.deepEqual(a.data,b.data);
  const later=await cache({folder}).get('u1',bring);assert.equal(asked,1,'a restart keeps it');assert.equal(later.type,'image/png');assert.equal(String(later.data),'1\n2u1');
  await assert.rejects(one.get('bad',bring));await assert.rejects(one.get('bad',bring));assert.equal(asked,3,'a failure is not remembered');
  cache({folder,most:1});assert.equal(fs.readdirSync(folder).length,0);fs.rmSync(folder,{recursive:true});
});
