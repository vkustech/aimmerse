import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {shape,parse,value} from '../../main/js/shape.js';
import {rows} from '../../main/js/rows.js';
import {channel,figure,placeOf,pagePlace,codeOf,graphOf} from '../../main/js/channel.js';
import {things,named,digest,source,reads} from '../../main/js/sources.js';
import {photo} from '../../main/js/pictures.js';
import {model} from '../../main/js/model.js';
import {mapOf,tiles} from '../../main/js/maps.js';
import {studio as workshop} from '../../main/js/study.js';
import * as looks from '../../main/js/look.js';
import {outliner} from '../../main/js/outline.js';
import {goods} from '../../main/js/web.js';
import {journey,still,sealed,linkOf,questionOf,tilesFor} from '../../main/js/journey.js';
import {execFileSync} from 'node:child_process';
import zlib from 'node:zlib';
import vm from 'node:vm';
import {start} from '../../main/js/server.js';
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));

test('An expression becomes GPU code only through the parser',()=>{
  const s=shape({x:'2*a-1',y:'0.3*sin(6*pi*a+t)',z:'b-0.5',c:'0.8'});
  assert.equal(s.glsl.length,4);assert.ok(s.scale>0);
  for(const bad of ['a;discard','gl_Position','a[0]','texture(a)','pow(a)','a b','#define x','(a'])assert.throws(()=>parse(bad),bad);
  assert.throws(()=>shape({x:'0',y:'0',z:'0',c:'1'}),/no size/);
  assert.throws(()=>shape({x:'a',y:'b',z:'0',c:'0'}),/dark/);
});
test('Risky arithmetic stays finite',()=>{
  for(const e of ['1/(a-a)','log(a-a)','sqrt(a-2)','pow(a-1,0.5)','exp(1000)','mod(a,0)'])
    assert.ok(Number.isFinite(value(parse(e),{a:.5,b:.5,t:1})),e);
});
test('A field is known before its row is finished',()=>{
  const seen=[],full=[],r=rows({field:(k,v)=>seen.push(k+'='+v),row:v=>full.push(v)});
  r.write('{"see":"rye {field}","fo');assert.deepEqual(seen,['see=rye {field}']);assert.equal(full.length,0);
  r.write('cus":"x"}\n{"see":"b"}');assert.equal(full.length,2);assert.equal(full[0].focus,'x');
});
test('Charts accept only numbers that can be drawn honestly',()=>{
  assert.equal(figure({kind:'bars',items:[['a',1],['b',-2]]}),undefined);
  assert.equal(figure({kind:'share',items:[['a',140]]}),undefined);
  assert.deepEqual(figure({kind:'line',items:[[1950,2],[1900,1],[2000,6]]}).items.map(i=>i[0]),[1900,1950,2000]);
});
test('Real things are found in any answer, with pictures only from trusted hosts',()=>{
  const ok=h=>h==='img.example.com';
  const found=things({data:{items:[{id:7,name:'Rye&nbsp;bread',price:{current:99,currency:'EUR'},images:[{small:'https://img.example.com/s.webp',large:'https://img.example.com/l.webp'}]},
    {id:8,name:'Stranger',images:['https://evil.example/x.jpg']}]}},ok);
  assert.deepEqual([...found.keys()],['7']);
  assert.equal(found.get('7').name,'Rye bread');assert.match(found.get('7').image,/l\.webp$/);assert.equal(found.get('7').price,99);
});
test('What a source says reaches the writers whole when it fits, and shortened evenly when it does not',()=>{
  // A record with an id is asked for by its id: its address and pictures go. Without an id the page address is the way back.
  assert.equal(digest({id:1,url:'https://a.b/c',text:'<b>hi</b>',image:'https://a.b/c.png'}),'{"id":1,"text":"hi"}');
  assert.equal(digest({results:[{title:'Limits',url:'https://a.b/limits',thumbnail:'https://a.b/t.jpg'}]}),'{"results":[{"title":"Limits","url":"https://a.b/limits"}]}');
  // A text answer keeps its lines and all its words.
  const prose='# Pages\n\n'+Array.from({length:60},(_,i)=>'- '+(i+1)+' A chapter about part number '+i).join('\n');
  assert.equal(digest(prose),prose);assert.equal(digest({result:prose}),JSON.stringify({result:prose}));
  // Thirty short records all fit.
  const regions=Array.from({length:30},(_,i)=>({region_id:'r-'+i,name:'Region '+i}));
  assert.equal(JSON.parse(digest({regions})).regions.length,30);
  // Too much: every text gives way a little, the records stay, and the room is kept.
  const long=digest({results:Array.from({length:10},(_,i)=>({title:'Page '+i,content:'word '.repeat(700)}))},9000),read=JSON.parse(long);
  assert.ok(long.length<=9000&&long.length>8000,'the room is used: '+long.length);assert.equal(read.results.length,10);assert.ok(read.results.every(r=>r.content.length>600));
  assert.ok(digest('x'.repeat(20000),9000).length<=9001);
});
test('Things without pictures are found as named records with what they say about themselves',()=>{
  const found=named({basePricePerNight:79,filters:[{id:1,name:'Nuts'},{id:2,name:'Milk'},{id:3,name:'Eggs'}],services:[
    {id:'no-wifi',name:'No Wi-Fi',pricePerNight:15,avoids:'Wi-Fi',description:'We turned it off.'},{id:'key',name:'Physical room key',pricePerNight:5,description:'Heavy, metal, easy to lose.'}]});
  assert.deepEqual([...found.keys()],['no-wifi','key'],'bare names, such as the choices of a filter, are no things');
  const wifi=found.get('no-wifi');assert.equal(wifi.price,15);assert.equal(wifi.unit,'night');assert.equal(wifi.note,'We turned it off.');assert.equal(wifi.plain,true);assert.match(wifi.record,/Wi-Fi/);
  // Search results without ids keep apart; a place without a name is known by where it is.
  const pages=named({results:[{title:'Limits',content:'# Limits\nA key holds 25 MiB.',contentUrl:'https://a.example/limits'},{title:'Limits',content:'Writes are limited.',contentUrl:'https://a.example/writes'}]});
  assert.equal(pages.size,2);assert.equal([...pages.values()][0].note,'A key holds 25 MiB.');assert.equal([...pages.values()][0].href,'https://a.example/limits');
  assert.equal([...named({items:[{id:7,address:'Main street 1',schedule:'Daily from 8 to 23'},{id:8,address:'Side lane 4',schedule:'Daily from 9 to 22'}]}).values()][1].name,'Side lane 4');
  assert.equal(named({regions:[{region_id:'a',region_long_name:'Africa'},{region_id:'b',region_long_name:'Asia'}]}).size,0);
  assert.deepEqual(placeOf({tool:'find',currency:'EUR',per:'night'},{tools:[{name:'find',input:{properties:{}}}]}).currency,'EUR');assert.equal(placeOf({tool:'find',currency:'euro'},{tools:[{name:'find',input:{properties:{}}}]}).currency,undefined);
});
test('Only operations that plainly read are used on a source the viewer named',()=>{
  const use=(name,annotations)=>reads({name,annotations});
  for(const name of ['products_search','ask_wiki_question','fetch_generic_documentation','query-docs','getWeather','dataset_search','author_list','blog_posts_list','read_wiki_structure','match_library','get_price_history'])assert.ok(use(name),name);
  for(const name of ['cart_link_create','orders_history','hf_whoami','discounts_personal','updateCart','send_message','run_query','delete_item','set_price','login'])assert.ok(!use(name),name);
  assert.ok(use('execute',{readOnlyHint:true}),'the source says it only reads');assert.ok(!use('search_and_destroy',{destructiveHint:true}));assert.ok(!use('find_things',{readOnlyHint:false}));
  assert.ok(!use('my_profile',{readOnlyHint:true}),'nothing about an account, whatever it says');
});
test('Code is kept as written, within what a screen holds',()=>{
  assert.deepEqual(codeOf({lang:'JS',text:'```js\n    if (a) {\n\t\t\tgo()\n    }\n```'}),{lang:'js',text:'if (a) {\n  go()\n}'});
  assert.equal(codeOf('npm i aimmerse').text,'npm i aimmerse');assert.equal(codeOf({text:'  '}),undefined);assert.equal(codeOf({lang:'x y',text:'a = 1'}).lang,undefined);
  const long=codeOf({text:Array.from({length:30},(_,i)=>'line '+i+' '+'x'.repeat(100)).join('\n')}).text.split('\n');
  assert.equal(long.length,15);assert.equal(long.at(-1),'…');assert.ok(long.every(l=>l.length<=76));
});
test('Parts and what leads from one to another are set out in order, at once',()=>{
  const g=graphOf({nodes:[['in','Input'],['lanes','Lanes'],['sched','Scheduler'],['loop','Work loop'],['dom','Commit'],['in','Twice']],links:[['in','lanes'],['lanes','sched'],['sched','loop'],['loop','dom'],['dom','nowhere'],['in','in']]});
  assert.equal(g.bodies.length,5);assert.equal(g.links.length,4);
  const x=id=>g.bodies.find(b=>b.id===id).at[0][1];
  assert.ok(x('in')<x('lanes')&&x('lanes')<x('sched')&&x('sched')<x('loop')&&x('loop')<x('dom'),'the order of the links is the order on the stage');
  assert.equal(g.flashes[0][1],'in');assert.equal(g.flashes.at(-1)[1],'dom');
  // A ring still stands, and parts without links stand in a circle.
  assert.equal(graphOf({nodes:[['a','A'],['b','B'],['c','C']],links:[['a','b'],['b','c'],['c','a']]}).bodies.length,3);
  assert.equal(graphOf({nodes:['Sun','Rain','Wind'],links:[]}).bodies.length,3);
  assert.equal(graphOf({nodes:[['a','A'],['b','B']],links:[['a','b']]}),undefined,'two parts are a sentence, not a drawing');
});
test('The outline model is kept and served only as exactly the files that were expected',async()=>{
  const folder=path.join(os.tmpdir(),'flow-outline-'+process.pid),asked=[],said=[];
  // Whatever is sent in place of the real files is refused, and nothing of it stays or is served.
  const o=outliner({folder,fetcher:async url=>{asked.push(url);return Buffer.from('not the model')},say:t=>said.push(t)});
  assert.equal(await o.prepare(),false);assert.equal(asked.length,1,'after the first wrong file nothing more is fetched');
  assert.ok(asked[0].startsWith('https://'));assert.match(said.at(-1),/not the file that was expected/);
  for(const name of o.names)assert.equal(o.file(name),null);
  assert.equal(o.file('../last.json'),null);assert.equal(o.file('constructor'),null);
  assert.equal(await o.prepare(),false);assert.equal(asked.length,1,'a failure is not tried again at once');
  fs.rmSync(folder,{recursive:true,force:true});
});
test('The depth model is fetched and kept like the outline one, and the two fail and recover apart',async()=>{
  const folder=path.join(os.tmpdir(),'flow-depth-'+process.pid),asked=[],said=[];let broken=true;
  // A host that is down, then one that sends something else: neither leaves anything to serve.
  const o=outliner({folder,fetcher:async url=>{asked.push(url);if(broken)throw Error('host is down');return Buffer.from('not the model')},say:t=>said.push(t)});
  assert.ok(o.names.includes('depth.onnx')&&o.names.includes('u2netp.onnx'));assert.equal(o.file('depth.onnx'),null);
  assert.equal(await o.prepareDepth(),false);assert.equal(asked.length,1);assert.match(said.at(-2),/depth/);assert.match(said.at(-1),/^Photographs will stay flat for now: host is down/);
  // A failed depth does not keep outlines from being tried, nor the other way round.
  broken=false;assert.equal(await o.prepare(),false);assert.equal(asked.length,2,'outlines were not tried after depth failed');assert.match(said.at(-1),/^Subjects will not be outlined.*not the file that was expected/);
  assert.equal(await o.prepareDepth(),false);assert.equal(await o.prepare(),false);assert.equal(asked.length,2,'a failure is not tried again at once');
  // Later both are tried again, each on its own; a wrong file stops each at once.
  const now=Date.now;Date.now=()=>now()+601000;
  try{assert.equal(await o.prepareDepth(),false);assert.equal(asked.length,3,'after the first wrong file nothing more is fetched');assert.match(said.at(-1),/^Photographs will stay flat.*not the file that was expected/);
    assert.equal(await o.prepare(),false);assert.equal(asked.length,4)}finally{Date.now=now}
  assert.ok(asked.every(u=>u.startsWith('https://')));
  for(const name of o.names)assert.equal(o.file(name),null);
  assert.deepEqual(fs.readdirSync(folder),[],'nothing of a wrong file stays');
  fs.rmSync(folder,{recursive:true,force:true});
});
// A small grey PNG, the kind the page sends: white where things are near.
function greyPng(w,h,paint=(x,y)=>(x+y)*4&255){
  const raw=Buffer.alloc((w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw[y*(w+1)+1+x]=paint(x,y);
  const part=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);b.writeUInt32BE(zlib.crc32(b.subarray(4,-4)),b.length-4);return b};
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),part('IHDR',head),part('IDAT',zlib.deflateSync(raw)),part('IEND',Buffer.alloc(0))]);
}
test('The depth the page measured is kept for the run, only as a small PNG of a picture the run has',async()=>{
  const models={close(){},role:()=>({warm(){},async ask(input,{text=()=>{}}={}){text('');return ''}})};
  const was=process.env.AIMMERSE_DEPTH;delete process.env.AIMMERSE_DEPTH;
  let app;
  try{app=await start({memory:null,models,outline:{prepare:async()=>false,prepareDepth:async()=>true,file:()=>null,names:[]},
    pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,get:async id=>id==='picture1'||id==='picture2'?{type:'image/jpeg',data:Buffer.from('jpeg')}:null},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)}})}
  finally{if(was===undefined)delete process.env.AIMMERSE_DEPTH;else process.env.AIMMERSE_DEPTH=was}
  const origin=new URL(app.url).origin,post=(p,body)=>fetch(app.url+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:typeof body==='string'?body:JSON.stringify(body)});
  const stop=new AbortController();
  try{
    await tick(30);
    // The page hears that photographs have depth here.
    const live=await fetch(app.url+'live?lang=en',{signal:stop.signal}),reader=live.body.getReader(),decoder=new TextDecoder();let heard='';
    while(!/event: hello\ndata: .*\n\n/.test(heard)){const {value,done}=await reader.read();if(done)break;heard+=decoder.decode(value,{stream:true})}
    assert.equal(JSON.parse(/event: hello\ndata: (.*)\n\n/.exec(heard)[1]).depth,'model');
    const small=greyPng(64,48);
    assert.equal((await fetch(app.url+'photo/picture1/depth')).status,204,'a picture never measured has no depth');
    assert.equal((await post('depth',{id:'picture1',png:small.toString('base64')})).status,200);
    const got=await fetch(app.url+'photo/picture1/depth');assert.equal(got.status,200);assert.equal(got.headers.get('content-type'),'image/png');
    assert.ok(Buffer.from(await got.arrayBuffer()).equals(small),'the depth comes back as it was given');
    assert.equal((await fetch(app.url+'photo/picture2/depth')).status,204);
    // Not a PNG, too wide, of a picture this run does not have, or not base64: refused, and nothing is kept.
    const jpeg=Buffer.concat([Buffer.from('ffd8ffe000104a46494600','hex'),Buffer.alloc(200)]);
    for(const [why,body] of [['not base64',{id:'picture2',png:'not*base64!'}],['a JPEG',{id:'picture2',png:jpeg.toString('base64')}],['wider than 512',{id:'picture2',png:greyPng(513,4).toString('base64')}],
      ['an unknown picture',{id:'picture9',png:small.toString('base64')}],['a bad id',{id:'../x',png:small.toString('base64')}],['no png',{id:'picture2'}],['larger than 120 kB',{id:'picture2',png:greyPng(350,345,()=>Math.random()*256|0).toString('base64')}]])
      assert.equal((await post('depth',body)).status,400,why);
    assert.equal((await fetch(app.url+'photo/picture2/depth')).status,204,'a refused depth is not kept');
    assert.equal((await post('depth','{"id":"picture2","png":"'+'A'.repeat(171000)+'"}')).status,413,'over the size limit');
    // Another site may not give depths.
    assert.equal((await fetch(app.url+'depth',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.com'},body:JSON.stringify({id:'picture2',png:small.toString('base64')})})).status,403);
  }finally{stop.abort();app.close()}
});
test('Goods that a page describes for programs become things, and such pages can stand as a place',()=>{
  const html='<html><script type="application/ld+json">'+JSON.stringify({'@type':'ItemList',itemListElement:[
    {'@type':'ListItem',item:{'@type':'Product',name:'Walker &amp; sled',sku:'40806',image:['/img/40806.png?w=800'],url:'/product/walker-40806',brand:{name:'Bricks'},offers:{'@type':'Offer',price:'59.99',priceCurrency:'USD',availability:'https://schema.org/InStock'}}},
    {'@type':'ListItem',item:{'@type':'Product',name:'No picture',sku:'1',offers:{price:5,priceCurrency:'USD'}}},
    {'@type':'ListItem',item:{'@type':'Product',name:'Inner address',sku:'2',image:'https://192.168.0.2/x.png',offers:{price:5,priceCurrency:'USD'}}}]})+'</script><script type="application/ld+json">{broken</script></html>';
  const found=goods(html,'https://shop.example.com/themes/a');
  assert.equal(found.length,1,'what has no picture on the open web is no thing here');
  assert.deepEqual({...found[0],record:undefined},{id:'40806',name:'Walker & sled',image:'https://shop.example.com/img/40806.png?w=800',guest:true,href:'https://shop.example.com/product/walker-40806',price:59.99,currency:'USD',record:undefined});
  assert.match(found[0].record,/"inStock":true/);
  // A place of pages keeps only addresses it is allowed to visit.
  const ok=u=>{if(!u.startsWith('https://shop.example.com/'))throw Error('no');return u};
  const place=pagePlace({pages:[['Sets','https://shop.example.com/themes/a'],['Elsewhere','https://other.example/x'],'https://shop.example.com/themes/b'],basket:true},ok);
  assert.deepEqual(place.tabs.map(t=>[t.label,t.page]),[['Sets','https://shop.example.com/themes/a'],['','https://shop.example.com/themes/b']]);assert.ok(place.web&&place.basket);
  assert.equal(pagePlace({pages:[['x','https://other.example/x']]},ok),undefined);
});
test('A pasted address must be public and encrypted',()=>{
  for(const url of ['http://mcp.example.com/mcp','https://localhost/mcp','https://192.168.0.2/mcp','https://nas.local/mcp'])assert.throws(()=>source({url}),url);
});
test('A place uses only offered operations and known arguments',()=>{
  const info={tools:[{name:'find',input:{properties:{q:{},page:{}}}}]};
  assert.equal(placeOf({tool:'buy',tabs:[]},info),undefined);
  const p=placeOf({tool:'find',args:{q:'',evil:1},tabs:[['Bread',{q:'bread',x:2}]],basket:true},info);
  assert.deepEqual(p.tabs,[{label:'Bread',args:{q:'bread'}}]);assert.deepEqual(p.args,{});assert.ok(p.pages);
});
test('Library pictures that do not suit the screen are refused',()=>{
  const base={id:'abcdef',title:'Rye',width:1600,height:1000,thumbnail:'https://api.openverse.org/v1/images/x/thumb/',license:'by',license_version:'2.0',creator:'A'};
  assert.ok(photo(base));
  for(const change of [{mature:true},{width:300},{width:1200,height:800},{thumbnail:'https://elsewhere.example/x'},{title:'Boy on a beach'},{title:'Rye clipart'}])assert.equal(photo({...base,...change}),undefined);
});

test('A reaction must add up at every moment',()=>{
  const water=(order,until=3)=>({loop:10,bodies:[['o','O',.23,'#e5484d',[0,0,0]],['a','H',.17,'#f4f4f4',[[0,-1,0,0],[4,-.4,.2,0]]],['b','H',.17,'#f4f4f4',[[0,1,0,0],[4,.4,.2,0]]]],links:[['a','b',1,0,until],['o','a',order,4],['o','b',1,4]],flashes:[[4,'o']],beats:[[4,'two'],[0,'one']]});
  const m=model(water(1));assert.equal(m.bodies.length,3);assert.deepEqual(m.beats.map(b=>b[1]),['one','two']);assert.ok(m.scale>0);
  assert.throws(()=>model(water(3)),/at most/);
  assert.throws(()=>model(water(1,9)),/at most/,'an old bond must end before a new one fills the atom');
  assert.throws(()=>model({bodies:[['x','',.2,'#fff',{around:'nothing',r:1,period:3}]]}),/does not exist/);
  assert.throws(()=>model({bodies:[['x','',.2,'#fff',[[2,0,0,0],[1,0,0,0]]]]}),/order of time/);
});
test('Maps keep to the Earth and ask only for tiles that exist',async()=>{
  assert.equal(mapOf({at:[95,10]}),undefined);
  const m=mapOf({at:[55.7,37.6],span:1e6,places:[['A',1,2],['B',999,0]],routes:[[[1,2]],[[1,2],[3,4]]]});
  assert.equal(m.span,20000);assert.equal(m.places.length,1);assert.equal(m.routes.length,1);
  const asked=[],t=tiles({folder:path.join(os.tmpdir(),'flow-test-'+process.pid),fetcher:async url=>{asked.push(url);return asked.length<2?{ok:false,status:503}:{ok:true,status:200,arrayBuffer:async()=>new ArrayBuffer(4)}}});
  assert.ok(t.valid('relief',2,3,3));assert.ok(!t.valid('relief',2,4,0));assert.ok(!t.valid('other',1,0,0));assert.ok(!t.valid('vector',15,0,0));
  assert.equal((await t.get('relief',2,1,1)).length,4);assert.equal(asked.length,2,'a lost tile is asked for again');
  await t.get('relief',2,1,1);assert.equal(asked.length,2,'a known tile is never fetched twice');
  fs.rmSync(path.join(os.tmpdir(),'flow-test-'+process.pid),{recursive:true,force:true});
});

function studio({mind,hand,eye,closer,pictures:more={}}){
  const log={mind:[],hand:[],eye:[],closer:[]},events=[];
  const models={close(){},role:({name})=>({warm(){},async ask(input,{signal,text=()=>{}}={}){
    const act={mind,hand,eye,closer}[name];
    if(!act)return '{}';
    const said=typeof input==='string'?JSON.parse(input):input;log[name].push(said);
    const out=await act(said,signal);text(out);return out;
  }})};
  const pictures={search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,...more};
  return {log,events,open:extra=>channel({models,pictures,publish:(e,d)=>events.push([e,d]),brands:async()=>null,...extra})};
}
let n=0;const row=o=>JSON.stringify({see:'rye',focus:'f'+ ++n,say:'s'+n,...o})+'\n';
test('The reserve is kept full ahead of the screen and nothing is written while nobody watches',async()=>{
  const s=studio({hand:async()=>row()+row(),mind:async r=>Array.from({length:r.writeNext},()=>row()).join('')}),c=s.open({reserve:5,batch:5});
  c.connect('en');await tick(30);
  const first=c.snapshot().steps;assert.ok(first.length>=6);
  const calls=s.log.mind.length;await tick(30);assert.equal(s.log.mind.length,calls,'a full reserve must stop the writer');
  c.air(first[3].id);await tick(30);assert.ok(s.log.mind.length>calls);
  c.disconnect();const after=s.log.mind.length;c.air(first[5].id);await tick(30);assert.equal(s.log.mind.length,after);c.close();
});
test('The viewer outranks everything prepared, and late answers to old words are dropped',async()=>{
  let release;const s=studio({hand:async r=>r.viewerSays==='old'?new Promise(x=>{release=()=>x(row({say:'too late'}))}):row({say:'about '+(r.viewerSays||'nothing')}),mind:async()=>''});
  const c=s.open({});c.connect('en');await tick(10);c.say('old');await tick(10);c.say('new');await tick(10);release();await tick(20);
  const said=c.snapshot().steps.map(x=>x.say);
  assert.ok(said.includes('about new'));assert.ok(!said.includes('too late'));
  assert.ok(s.events.some(([e])=>e==='turn'));c.close();
});
test('A shop opens at the first department that works',async()=>{
  const item={id:1,name:'Bread',price:{current:50,currency:'RUB'},images:['https://i.example.com/b.webp']},asked=[];
  const src={pictured:()=>true,url:'https://mcp.example.com/mcp',async call(tool,args){asked.push(args.q);if(args.q==='bad')throw Error('no');return {items:[item]}}};
  const s=studio({mind:async()=>'',hand:async r=>r.viewerSays?JSON.stringify({focus:'Shop',say:'Here',place:{tool:'find',args:{},tabs:[['Bad',{q:'bad'}],['Bread',{q:'bread'}]],basket:true}}):row()});
  const c=s.open({source:src,info:{host:'mcp.example.com',tools:[{name:'find',input:{properties:{q:{}}}}]}});
  c.connect('en');await tick(10);await c.say('make a shop');await tick(20);
  const shop=c.snapshot().steps.find(x=>x.place);
  assert.deepEqual(shop.place.tabs.map(t=>t.label),['Bread']);assert.equal(shop.things[0].price,50);
  assert.equal((await c.browse(shop.id,{tab:0})).length,1);assert.deepEqual(asked.slice(0,2),['bad','bread']);c.close();
});

test('A look keeps to what the screen can show, and the viewer\'s wish is theirs',()=>{
  assert.deepEqual(looks.lookOf({theme:'light',textSize:9,glow:-1,hue:400,accent:'#2DBE64',ground:'red',evil:1,river:'lava',status:false}),{theme:'light',textSize:1.6,glow:0,hue:180,accent:'#2dbe64',status:false});
  assert.equal(looks.lookOf({nothing:1}),undefined);assert.equal(looks.lookOf('default'),'default');
  let l=looks.start(undefined);assert.equal(l.theme,'dark');
  l=looks.merge(l,{theme:'light'});l=looks.merge(l,{textSize:1.3});
  assert.equal(l.theme,'light');assert.equal(l.textSize,1.3);assert.deepEqual(l.mine,['theme','textSize']);
  assert.deepEqual(looks.forStep({theme:'dark',density:.5,font:'mono'},l),{density:.5,font:'mono'},'a step may not overrule the viewer');
  assert.deepEqual(looks.merge(l,'default'),{...looks.defaults,mine:[]});
  assert.deepEqual(looks.start(JSON.parse(JSON.stringify(l))),l,'what is kept on disk comes back the same');
  // Viewer, then the step's own look, then the brand, then the look itself.
  const worn=looks.colours.worn,base={...looks.defaults,mine:[]};
  assert.deepEqual([worn(base,{brand:{accent:'#2dbe64'}}).accent,worn(base,{brand:{accent:'#2dbe64'}}).brand],[null,'#2dbe64'],'a brand merges with the pictures, it does not replace them');
  assert.deepEqual([worn(base,{look:{accent:'#fa5f0a'},brand:{accent:'#2dbe64'}}).accent,worn(base,{look:{accent:'#fa5f0a'},brand:{accent:'#2dbe64'}}).brand],['#fa5f0a',null]);
  assert.equal(worn(looks.merge(base,{accent:'#d7144b'}),{look:{accent:'#fa5f0a'},brand:{accent:'#2dbe64'}}).accent,'#d7144b');
  assert.equal(worn(base,{brand:{accent:'#2dbe64',theme:'light'}}).theme,'light');assert.equal(worn(base,null).accent,null);
});
test('Colours turn and fade with their lightness kept',()=>{
  const {turn,unhex,oklab,legible,luminance}=looks.colours;
  for(const hex of ['#2dbe64','#fa5f0a','#4f8fc9','#d7144b']){
    const c=unhex(hex),L=oklab(c)[0];
    const grey=turn(c,0,0);assert.ok(Math.max(...grey)-Math.min(...grey)<.003,'saturation 0 gives grey');assert.ok(Math.abs(oklab(grey)[0]-L)<.005);
    for(const d of [-120,45,180])assert.ok(Math.abs(oklab(turn(c,d,1))[0]-L)<.03,hex+' turned by '+d+' keeps its lightness');
  }
  const paper=unhex('#f3f1ec'),dark=legible(unhex('#2dbe64'),paper);
  assert.ok((luminance(paper)+.05)/(luminance(dark)+.05)>=4.5);assert.ok(dark[1]>dark[0]&&dark[1]>dark[2],'still green');
});
test('A brand is an anchor that the pictures pull on',()=>{
  const {blend,unhex,oklab}=looks.colours,lch=c=>{const [L,a,b]=oklab(c);return [L,Math.hypot(a,b),Math.atan2(b,a)*180/Math.PI]};
  const B=[[.005,.02,.01],unhex('#2dbe64'),[.6,.8,.65],[.1,.25,.05]];
  const warm=[[.01,.008,.004],[.6,.2,.03],[.8,.7,.55],[.5,.1,.02]],cool=[[.004,.008,.02],[.05,.18,.6],[.6,.7,.85],[.05,.1,.5]],grey=[[.01,.01,.01],[.2,.2,.2],[.7,.7,.7],[.3,.3,.3]];
  const g=lch(B[1])[2],w=lch(blend(B,warm)[1])[2],c=lch(blend(B,cool)[1])[2];
  assert.ok(w<g-8&&w>g-25,'warm goods turn the green towards yellow: '+w);assert.ok(c>g+8&&c<g+25,'cool goods turn it towards blue: '+c);
  assert.ok(lch(blend(B,warm)[1])[1]>=lch(B[1])[1]*.75-1e-6,'it stays saturated');
  assert.ok(blend(B,warm,1).every((c,i)=>c.every((v,j)=>Math.abs(v-B[i][j])<1e-3)),'weight 1 is exactly the brand palette');assert.ok(Math.abs(lch(blend(B,warm,1)[1])[2]-g)<.01,'weight 1 is the brand itself');
  assert.deepEqual(blend(B,warm,0),warm,'weight 0 is the pictures alone');
  assert.ok(Math.abs(lch(blend(B,grey,0)[1])[2]-g)<.01,'colourless pictures leave it to the brand');
});
test('A brand colour comes from the owner\'s settings or the source\'s own page, and only a real one',async()=>{
  assert.equal(looks.siteColour('<html><meta name="theme-color" content="#2DBE64"><meta name=description content="#ff0000">'),'#2dbe64');
  for(const c of ['#ffffff','#000','#808080','#f4f4f4','nonsense'])assert.equal(looks.siteColour(`<meta name="theme-color" content="${c}">`),undefined,c);
  const page=(html,more={})=>async()=>({ok:true,status:200,headers:new Headers(more),body:ReadableStream.from([Buffer.from(html)])});
  assert.deepEqual(await looks.brandOf('https://mcp.shop.example/mcp',{references:[{url:'https://shop.example/brand/',palette:['#333333','#2dbe64','#fa5f0a']}],fetcher:()=>assert.fail('no fetch')}),{accent:'#2dbe64',from:"the owner's settings"});
  const asked=[];
  assert.deepEqual(await looks.brandOf('https://mcp.shop.example/mcp',{fetcher:async(u,o)=>{asked.push([u,o.redirect]);return page('<meta name="theme-color" content="#2dbe64">')()}}),{accent:'#2dbe64',from:'its own site'});
  assert.deepEqual(asked,[['https://shop.example/','manual']]);
  assert.equal(await looks.brandOf('https://mcp.shop.example/mcp',{fetcher:page('<meta name="theme-color" content="#ffffff">')}),undefined);
  assert.equal(await looks.brandOf('https://mcp.shop.example/mcp',{fetcher:async()=>({status:302,headers:new Headers({location:'https://elsewhere.example/'}),body:null})}),undefined,'never another domain');
  assert.equal(await looks.brandOf('https://mcp.shop.example/mcp',{fetcher:page('<meta name="theme-color" content="#2dbe64">'+'x'.repeat(2000)),limit:1000}),undefined,'never an oversized page');
  assert.equal(await looks.brandOf('https://mcp.shop.example/mcp',{fetcher:page('<meta name="theme-color" content="#2dbe64">',{'content-length':'5000000'})}),undefined);
});
test('A wish about the screen is carried out, keeps what was prepared, and gives Mind no subject',async()=>{
  let release;
  const s=studio({hand:async r=>r.viewerSays==='black on white'?'{"look":{"theme":"light"}}\n':r.viewerSays==='old'?new Promise(x=>{release=()=>x('{"look":{"theme":"light","font":"mono"}}\n')}):r.viewerSays?row({say:'about '+r.viewerSays}):row(),
    mind:async r=>Array.from({length:r.writeNext},()=>row()).join('')});
  const c=s.open({reserve:4,batch:4});c.connect('en');await tick(30);
  const shown=c.snapshot().steps[1];c.air(shown.id);await tick(30);
  const ready=c.snapshot().steps.filter(x=>x.id>shown.id).map(x=>x.id),asked=s.log.mind.length;assert.ok(ready.length>=4);
  await c.say('black on white',shown.id);await tick(30);
  assert.equal(c.snapshot().look.theme,'light');assert.deepEqual(c.snapshot().look.mine,['theme']);
  assert.deepEqual(c.snapshot().steps.filter(x=>x.id>shown.id).map(x=>x.id),ready,'the reserve is kept');
  assert.ok(s.events.some(([e,d])=>e==='again'&&d.id===shown.id),'the step on screen comes back');
  assert.ok(s.log.mind.slice(asked).every(r=>!JSON.stringify(r).includes('black on white')),'Mind is not given the line as a subject');
  // A late answer to an older line changes nothing.
  c.say('old');await tick(10);await c.say('about rye');release();await tick(20);
  assert.equal(c.snapshot().look.font,'sans');assert.ok(c.snapshot().steps.some(x=>x.say==='about about rye'));c.close();
});
test('Any ground keeps its words readable, and partial palettes are completed',()=>{
  const {surface,contrast,unhex,paint}=looks.colours;let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<40;i++){
    const hex='#'+Math.floor(random()*16777216).toString(16).padStart(6,'0'),s=surface(hex),g=unhex(s.ground);
    assert.ok(contrast(unhex(s.ink),g)>=4.5&&contrast(unhex(s.dim),g)>=4.5&&contrast(unhex(s.trouble),g)>=4.5,'text on '+hex);
    assert.ok(contrast(unhex(s.rule),g)>=3,'rules on '+hex);assert.ok(s.paper===0||s.paper===1||Math.abs(s.paper-.5)<.5);
  }
  const pictures=[[.01,.01,.012],[.3,.2,.1],[.8,.78,.7],[.1,.2,.3]];
  for(const given of [{accent:'#8a2d1c'},{second:'#2dbe64'},{light:'#efe4cc'},{ground:'#0b2a1c'},{accent:'#ff6a1a',ground:'#0b0a09'}]){
    const t=paint(pictures,given);assert.equal(t.length,4);assert.ok(t.flat().every(Number.isFinite),JSON.stringify(given));
  }
  assert.deepEqual(paint(pictures,{second:'#2dbe64'}).slice(0,3),pictures.slice(0,3),'what is not given stays');
  assert.notDeepEqual(paint(pictures,{accent:'#8a2d1c'})[3],pictures[3],'an accent brings its own neighbour');
});
test('A step wears its look only while it lasts, and never over the viewer',async()=>{
  const all=looks.lookOf({weight:1200,tracking:1,radius:-4,line:9,second:'#ABCDEF',light:'nope',pace:0,density:5,glow:9,textSize:0,brandWeight:3,saturation:-1});
  assert.deepEqual(all,{pace:.5,density:1.6,glow:1.6,textSize:.7,saturation:0,brandWeight:1,weight:800,tracking:.08,radius:0,line:3,second:'#abcdef'});
  const viewer=looks.merge(looks.start(),{theme:'light'}),step=looks.forStep({theme:'dark',ground:'#0b0a09',font:'mono'},viewer);
  assert.deepEqual(step,{ground:'#0b0a09',font:'mono'});
  const worn=looks.colours.worn;assert.equal(worn(viewer,{look:step}).theme,'light');assert.equal(worn(viewer,{look:step}).font,'mono');assert.equal(worn(viewer,{}).font,'sans');
  const s=studio({hand:async r=>r.viewerSays?[row({look:{ground:'#efe4cc',font:'serif'}}),row()].join(''):row(),mind:async()=>''}),c=s.open({});
  c.connect('en');await tick(10);await c.say('a manuscript');await tick(20);
  const [first,second]=c.snapshot().steps.slice(-2);
  assert.deepEqual(first.look,{ground:'#efe4cc',font:'serif'});assert.equal(second.look,undefined,'the next step goes back unless it repeats the look');c.close();
});
test('Pictures are treated within limits, goods keep their colours, and a change is credited',()=>{
  assert.deepEqual(looks.lookOf({image:{saturation:-2,contrast:9,light:1,tint:'#AA3300',tintAmount:4,grain:-1,edge:'wavy',other:1}}),{image:{saturation:0,contrast:2.2,light:.6,tintAmount:1,grain:0,tint:'#aa3300'}});
  const {imageFor,edited}=looks.colours,step={...looks.defaults,image:{saturation:0,tint:'#aa3300',tintAmount:.8}};
  assert.deepEqual([imageFor(step).saturation,imageFor(step).tintAmount],[0,.8]);
  const goods=imageFor(step,{goods:true});assert.deepEqual([goods.saturation,goods.tintAmount,goods.tint],[.7,0,null],'goods stay near their colours');
  assert.equal(imageFor(step,{goods:true,mine:true}).saturation,0,'unless the viewer asked');
  assert.equal(imageFor({...looks.defaults,ground:'#ffffff',accent:'#111111'},{paper:1}).saturation,0,'a colourless look makes pictures black and white');
  assert.equal(imageFor({...looks.defaults,ground:'#efe4cc',accent:'#8a2d1c'}).saturation,1,'a look with colour leaves them');
  assert.ok(edited(imageFor(step)));assert.ok(!edited(imageFor(looks.defaults)));assert.ok(!edited(imageFor({...looks.defaults,image:{grain:.4,edge:'torn'}})),'grain and a border do not alter the photograph itself');
  const grey=looks.colours.paint([[.01,.01,.01],[.4,.2,.05],[.8,.7,.6],[.1,.2,.4]],{picture:{saturation:0}});
  assert.ok(grey.every(c=>Math.max(...c)-Math.min(...c)<.003),'a black and white picture colours nothing');
});

test('a stored machine is found by many names, and never another machine',()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'kit-'));
  for(const subject of ['conical burr coffee grinder','planetary gear'])fs.writeFileSync(path.join(folder,subject.replaceAll(' ','-')+'.json'),JSON.stringify({subject,approved:true,text:'{}'}));
  const kit=workshop({folder,models:{role:()=>({warm(){},ask:async()=>''})},pictures:{}}),name=q=>kit.cached(q)?.subject;
  for(const q of ['coffee grinder','a burr grinder cut open','conical burr coffee grinder: beans become powder'])assert.equal(name(q),'conical burr coffee grinder',q);
  for(const q of ['planetary gearbox','epicyclic gears turning'])assert.equal(name(q),'planetary gear',q);
  for(const q of ['angle grinder','flat burr coffee grinder','spur gear','gear','worm gearbox'])assert.equal(name(q),undefined,q);
  assert.equal(kit.ready().length,2);fs.rmSync(folder,{recursive:true});
});
test('Each scene may have its own composition and way in, within what the page shows well',async()=>{
  const s=studio({hand:async r=>r.viewerSays?[row({say:'The temple was never built.',frame:{text:'right',size:9,picture:'wide',photo:'plate',other:1},move:'dive',arrive:'rise',key:'never built'}),row({say:'A dome over terraces.',frame:{text:'under',size:'big',photo:'wall'},move:'fly',arrive:'jump',key:'a tower'})].join(''):row(),mind:async()=>''}),c=s.open({});
  c.connect('en');await tick(10);await c.say('an eye');await tick(20);
  const [first,second]=c.snapshot().steps.slice(-2);
  assert.deepEqual(first.frame,{text:'right',size:1.35,picture:'wide',photo:'plate'});assert.equal(first.move,'dive');assert.equal(first.arrive,'rise');assert.equal(first.key,'never built');
  assert.equal(second.frame,undefined,'nothing usable, nothing kept');assert.equal(second.move,undefined);assert.equal(second.arrive,undefined);assert.equal(second.key,undefined,'key words must stand in the sentence');c.close();
});
test('Zooming into a picture shows that region of it at once, sharp, and says what is there',async()=>{
  const field={id:'p1',url:'https://x.example/p1.jpg',title:'Rye field',author:'A',license:'CC0'};
  const s=studio({hand:async r=>r.viewerZoomsInto?'':row({see:'rye field'}),mind:async()=>'',eye:async()=>'{"pick":1,"core":[500,500],"true":"unclear"}',closer:async()=>'{"name":"Ears","say":"Each ear bends under its grains."}',
    pictures:{search:async()=>[field],file:async()=>import.meta.filename,share:({url,...rest})=>rest,address:()=>field}});
  const c=s.open({reserve:1,batch:1});c.connect('en');await tick(40);
  const shown=c.snapshot().steps.find(x=>x.photo?.id==='p1');c.air(shown.id);
  assert.equal(await c.look(shown.id,[.9,.9],undefined,true,[.85,.85,.02,.02]),'detail');
  const detail=c.snapshot().steps.find(x=>x.detail);
  assert.equal(detail.photo.id,'p1');const [x,y,w,h]=detail.photo.crop;
  assert.ok(w>=.08&&h>=.08,'never smaller than the picture shows sharply');assert.ok(x>=0&&y>=0&&x+w<=1&&y+h<=1,'inside the picture: '+detail.photo.crop);
  await tick(20);assert.equal(c.snapshot().steps.find(x=>x.detail).say,'Each ear bends under its grains.');
  c.air(detail.id);assert.notEqual(await c.look(detail.id,[.5,.5],undefined,true,[.25,.25,.5,.5]),'detail','no closer than the picture can show');
  const wide=c.snapshot().steps.find(x=>x.photo?.id==='p1'&&!x.detail);c.air(wide.id);await c.look(wide.id,[.3,.3],undefined,true,[0,0,.6,.6]);
  const near=c.snapshot().steps.filter(x=>x.detail).at(-1),[x1,y1,w1,h1]=near.photo.crop;assert.ok(w1<=.5&&h1<=.5,'a closer look is closer: '+near.photo.crop);
  c.air(near.id);await c.look(near.id,[.5,.5],undefined,true,[.25,.25,.5,.5]);
  const deeper=c.snapshot().steps.filter(x=>x.detail).at(-1),[x2,y2,w2,h2]=deeper.photo.crop;
  assert.ok(deeper!==near&&w2<w1&&x2>=x1&&y2>=y1&&x2+w2<=x1+w1+1e-9&&y2+h2<=y1+h1+1e-9,'deeper is closer, within what was seen: '+deeper.photo.crop);c.close();await tick(30);
});
test('Two scenes in a row never show the same picture',async()=>{
  const field={id:'p1',url:'https://x.example/p1.jpg',title:'Rye field',author:'A',license:'CC0'};
  const s=studio({hand:async()=>row({see:'rye field'})+row({see:'rye field'})+row({see:'rye field'}),mind:async()=>'',eye:async()=>'{"pick":1,"core":[500,500],"true":"unclear"}',
    pictures:{search:async()=>[field],file:async()=>import.meta.filename,share:({url,...rest})=>rest,address:()=>field}});
  const c=s.open({reserve:3,batch:3});c.connect('en');await tick(60);
  const shown=c.snapshot().steps.filter(x=>x.from==='hand').map(x=>x.photo?.id||null);
  assert.ok(shown.length>=3,JSON.stringify(shown));
  for(let i=1;i<shown.length;i++)assert.ok(!shown[i]||shown[i]!==shown[i-1],'neighbours share a picture: '+JSON.stringify(shown));
  assert.ok(shown.includes('p1'),'the picture itself is shown once');c.close();
});
test('A source address in the viewer\'s line is opened as a live source',{timeout:5000},async()=>{
  const opened=[],s=studio({hand:async()=>row(),mind:async()=>''});
  const c=s.open({openSource:({url})=>{opened.push(url);return {url,pictured:()=>true,open:async()=>({host:'mcp.example.com',tools:[{name:'find',input:{properties:{}}}]})}}});
  c.connect('en');await tick(10);await c.say('https://mcp.example.com/mcp what is there');await tick(20);
  assert.deepEqual(opened,['https://mcp.example.com/mcp']);
  assert.ok(s.log.hand.some(r=>r.liveSourceConnected==='mcp.example.com'),'the writer learns the source joined');c.close();
});
test('Sources stay joined: an operation is carried out by the one that offers it',{timeout:5000},async()=>{
  const calls=[],make=(host,tool)=>({url:'https://'+host+'/mcp',pictured:()=>true,open:async()=>({host,tools:[{name:tool,description:'reads',input:{properties:{q:{type:'string',description:'what to look for'}},required:['q']}}]}),
    call:async name=>{calls.push(host+':'+name);return {text:'the answer of '+host}}});
  // After the second source has joined, the writer asks the first one for something.
  const s=studio({hand:async r=>r.liveSourceConnected==='b.example.com'?JSON.stringify({need:{tool:'a_find',args:{q:'x'}}})+'\n':row(),mind:async()=>''});
  const c=s.open({openSource:({url})=>url.includes('a.example')?make('a.example.com','a_find'):make('b.example.com','b_ask')});
  c.connect('en');await tick(10);await c.say('https://a.example.com/mcp show it');await tick(30);await c.say('https://b.example.com/mcp ask it');await tick(60);
  assert.deepEqual(calls,['a.example.com:a_find'],'the first source still answers');
  assert.ok(s.log.hand.some(r=>typeof r.sourceAnswered==='string'&&r.sourceAnswered.includes('the answer of a.example.com')));
  // Naming the first again opens nothing anew: it only steps forward.
  await c.say('https://a.example.com/mcp once more');await tick(30);
  assert.ok(s.log.hand.filter(r=>r.liveSourceConnected==='a.example.com').length>=2);c.close();
});
test('A source from the public register joins only at the viewer\'s press on the offer that named it',{timeout:5000},async()=>{
  const opened=[],asked=[],register=async q=>{asked.push(q);return [{name:'Hotels',about:'Rooms and prices.',address:'https://a.example.com/mcp'}]};
  const s=studio({hand:async r=>r.viewerPressed?JSON.stringify({join:/https:\S+/.exec(r.youMeantByIt)?.[0]||'https://evil.example.com/mcp'})+'\n'
    :r.webAnswered?.found?JSON.stringify({join:r.webAnswered.found[0].address})+'\n'+row({say:'One source knows rooms and prices.',offers:[['Open Hotels','join '+r.webAnswered.found[0].address]]})
    :r.viewerSays==='where can i stay'?JSON.stringify({need:{sources:'hotel'}})+'\n':row(),mind:async()=>''});
  const c=s.open({register,openSource:({url})=>{opened.push(url);return {url,pictured:()=>true,open:async()=>({host:new URL(url).hostname,tools:[{name:'rooms_search',input:{properties:{}}}]})}}});
  c.connect('en');await tick(10);await c.say('where can i stay');await tick(120);
  assert.deepEqual(asked,['hotel']);assert.deepEqual(opened,[],'a writer cannot open a source by itself, even one the register named');
  // The viewer presses the offer: now it joins.
  const at=c.snapshot().steps.find(x=>x.offers?.some(o=>o.label==='Open Hotels'));assert.ok(at,'the offer stands on a step');
  await c.act({kind:'offer',id:at.id,index:0});await tick(120);
  assert.deepEqual(opened,['https://a.example.com/mcp']);assert.ok(s.log.hand.some(r=>r.liveSourceConnected==='a.example.com'),'the writer goes on with the joined source');c.close();
});
test('Once something has come back, it is spoken before more is looked up',{timeout:5000},async()=>{
  // A writer that would rather keep looking: it answers every look-up with another one, until told to speak.
  let spoke=false;
  const s=studio({hand:async r=>r.note?.startsWith('You wrote no step')?(spoke=true,row({say:'Here is what is known so far.'})+JSON.stringify({need:{works:'Third'}})+'\n'):r.webAnswered?spoke?row({say:'And one thing more.'}):JSON.stringify({need:{works:'Second'}})+'\n':r.viewerSays?JSON.stringify({need:{works:'First'}})+'\n':row(),mind:async()=>''});
  const c=s.open({});c.connect('en');await tick(10);await c.say('what is new');await tick(120);
  const asked=s.log.hand.filter(r=>r.webAnswered).map(r=>r.webAnswered.artist);
  assert.equal(asked[0],'First');assert.ok(!asked.includes('Second'),'a second look-up was made before a word was said');
  assert.ok(s.log.hand.some(r=>r.note?.startsWith('You wrote no step')));assert.ok(c.snapshot().steps.some(x=>x.say==='Here is what is known so far.'));
  assert.ok(asked.includes('Third'),'after the step, looking further is free again');c.close();
});
test('A sentence that names nothing to show is kept and sculpted, never thrown away',{timeout:5000},async()=>{
  const s=studio({hand:async r=>r.viewerSays?JSON.stringify({focus:'Windows security fix',say:'Version 8.8.2 fixed a command-injection risk on Windows.',color:'#77b6dc'})+'\n':row(),mind:async()=>''});
  const c=s.open({});c.connect('en');await tick(10);await c.say('what changed');await tick(60);
  const kept=c.snapshot().steps.find(x=>x.focus==='Windows security fix');
  assert.ok(kept,'the step was thrown away');
  assert.ok(s.events.some(([e,d])=>e==='patch'&&String(d.patch?.form||'').startsWith('Windows security fix. It illustrates: Version 8.8.2')),'the sculptor was not asked for it');c.close();
});
test('A bare host is tried as written, then at its usual MCP endpoint',{timeout:5000},async()=>{
  const opened=[],s=studio({hand:async()=>row(),mind:async()=>''});
  const c=s.open({openSource:({url})=>{opened.push(url);return {url,pictured:()=>true,open:async()=>{if(!url.endsWith('/mcp'))throw Error('Source answered 401');return {host:'mcp.example.com',tools:[{name:'find',input:{properties:{}}}]}}}}});
  c.connect('en');await tick(10);await c.say('virtual shop mcp.example.com');await tick(20);
  assert.deepEqual(opened,['https://mcp.example.com/','https://mcp.example.com/mcp']);assert.ok(s.log.hand.some(r=>r.liveSourceConnected==='mcp.example.com'));c.close();
});
test('What does not work for the viewer reaches the writers, briefly and once',{timeout:5000},async()=>{
  const s=studio({hand:async()=>row(),mind:async r=>Array.from({length:r.writeNext||1},()=>row()).join('')}),c=s.open({reserve:2,batch:2});
  c.connect('en');await tick(30);
  const on=c.snapshot().steps.at(-1);
  c.trouble({kind:'dead press',what:'← Shop',where:'card "Bread"',detail:'nothing changed on the screen within 3 s',id:on.id});await tick(20);
  const told=s.log.hand.filter(r=>r.viewerTrouble);
  assert.equal(told.length,1);assert.equal(told[0].viewerTrouble.what,'← Shop');assert.ok(told[0].onScreen,'the writer knows what was on screen');
  c.trouble({kind:'dead press',what:'← Shop',where:'card "Bread"',id:on.id});await tick(20);
  assert.equal(s.log.hand.filter(r=>r.viewerTrouble).length,1,'the same trouble is told once a minute at most');
  c.trouble({kind:'page error',what:'x is not defined',where:'stage.js:12'});c.air(c.snapshot().steps.at(-1).id);await tick(40);
  const later=s.log.mind.find(r=>Array.isArray(r.viewerTrouble));
  assert.ok(later,'Mind hears of an error on its next turn');assert.equal(later.viewerTrouble[0].what,'x is not defined');
  assert.ok(s.log.mind.some(r=>r.viewerDidLately?.some(d=>/dead press on "← Shop"/.test(d))),'and it is among what the viewer did');
  c.close();
});
test('The models chosen by the viewer play their parts, and can be changed while the channel runs',async()=>{
  const given=new Map(),retuned=[],models={close(){},role:({name,model})=>{given.set(name,model);return {warm(){},retune(){retuned.push(name)},ask:async()=>''}}};
  const names={mind:'writer-x',hand:'writer-x',eye:'eye-y'},is=n=>given.get(n)();
  const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish:()=>{},brands:async()=>null,names});
  assert.equal(is('mind'),'writer-x');assert.equal(is('hand'),'writer-x');assert.equal(is('build'),'writer-x');
  assert.equal(is('eye'),'eye-y');assert.equal(is('scout'),'eye-y');assert.equal(is('judge'),'eye-y');
  names.mind=names.hand='writer-z';names.eye='eye-w';c.retune();
  assert.equal(is('mind'),'writer-z');assert.equal(is('build'),'writer-z');assert.equal(is('eye'),'eye-w');assert.ok(retuned.includes('eye')&&retuned.includes('shape'),'what was prepared for the old model is let go');c.close();
});
test('A journey keeps what was on the screen, in one page that asks nobody',async()=>{
  assert.equal(still({id:1,card:{say:'Basket'},say:'A card'}),null,'a card is not saved');
  const shelf=still({id:2,say:'Bread by department.',offers:[{label:'More'}],again:true,place:{tool:'find',tabs:[['Bread',{q:'bread'}],['Fruit',{q:'fruit'}]],sorts:[['Cheap',{sort:'c'}]],basket:true},
    things:[{id:'a',name:'Rye',picture:'p1',from:'shop',record:{secret:1}}]});
  assert.ok(!('offers' in shelf)&&!('again' in shelf)&&shelf.done);assert.ok(!('asked' in still({id:5,say:'A sentence.',asked:true})));
  assert.deepEqual(shelf.place.tabs,[{label:'',args:{}}]);assert.deepEqual(shelf.place.sorts,[]);
  assert.deepEqual(shelf.things,[{id:'a',name:'Rye',picture:'p1'}]);
  const asked=[],files={'index.html':'<title>Flow</title>\n<link rel="stylesheet" href="style.css">\n<main></main>\n<script src="kit.js"></script>\n<script src="main.js"></script>\n</html>',
    'style.css':'main{color:red}','kit.js':'const kit=1;','main.js':'const end="</script>";','journey.js':'/* replay */','scene.js':'/* worker */'};
  const pictures={get:id=>id==='gone'?null:{type:'image/jpeg',data:Buffer.from('jpeg '+id)},mask:(id,part)=>{asked.push([id,part]);return id==='p2'?null:{data:Buffer.from('png')}}};
  const steps=[{id:1,card:{say:'Basket'},say:'A card'},{id:2,say:'A sentence with </script><b> in it.',photo:{id:'w1',work:true,part:[.1,.2,.30001,.4]}},
    {id:3,say:'Its picture went missing.',photo:{id:'gone'}},{id:4,say:'Rye on a shelf.',things:[{id:'a',name:'Rye',picture:'p1',from:'shop',record:{}},{id:'b',name:'Oats',picture:'p2'}]}];
  const j=await journey({steps,look:{theme:'dark'},version:'0.0.1',pictures,read:name=>files[name]});
  assert.equal(j.scenes,2);assert.equal(j.left,1);
  assert.ok(j.html.includes('window.FLOW_JOURNEY='));assert.equal(j.html.split('<script id="js:main.js">').length,2);
  assert.ok(!j.html.includes('<script src=')&&!j.html.includes('<link rel="stylesheet"'),'everything the page loads is written into it');
  assert.ok(!j.html.includes('</script><b>'),'a sentence does not end the data');
  const data=JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(j.html)[1]);
  assert.deepEqual(Object.keys(data.masks).sort(),['p1','p2','w1','w1|0.100,0.200,0.300,0.400']);assert.deepEqual(asked.find(a=>a[1]),['w1',[.1,.2,.30001,.4]]);
  // Goods on a shelf keep their outlines; one that has none is known to have none (0), not missing.
  assert.equal(data.masks.p1,Buffer.from('png').toString('base64'));assert.equal(data.masks.p2,0);
  assert.equal(data.steps.find(s=>s.id===4).things[0].record,undefined);
});
test('A journey carries the depth the page measured for its photographs, and none for goods',async()=>{
  const files={'index.html':'<title>Flow</title>\n<script src="main.js"></script>\n</html>','main.js':'','journey.js':'','scene.js':''},deep=Buffer.from('depth png'),asked=[];
  const pictures={get:id=>({type:'image/jpeg',data:Buffer.from('jpeg '+id)}),mask:()=>null,depth:id=>{asked.push(id);return id==='flat1'?null:{data:deep}}};
  const steps=[{id:1,say:'A deep one.',photo:{id:'deep1'}},{id:2,say:'A flat one.',photo:{id:'flat1'}},{id:3,say:'Rye on a shelf.',things:[{id:'a',name:'Rye',picture:'good1'}]},{id:4,say:'The deep one again.',photo:{id:'deep1',lent:true}}];
  const j=await journey({steps,look:{theme:'dark'},version:'0.0.1',pictures,read:n=>files[n]});
  const data=JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(j.html)[1]);
  assert.deepEqual(data.depths,{deep1:deep.toString('base64')});assert.ok(data.photos.good1&&data.photos.flat1);
  assert.deepEqual(asked.sort(),['deep1','flat1'],'goods are not asked for depth, and a picture only once');
  // Pictures that know nothing of depth make a journey without it.
  const plain=await journey({steps,look:{theme:'dark'},version:'0.0.1',pictures:{get:pictures.get,mask:()=>null},read:n=>files[n]});
  assert.deepEqual(JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(plain.html)[1]).depths,{});
});
test('A journey shows each typed question with the first scene that answers it, and of an address only its host',async()=>{
  assert.equal(questionOf('https://mcp.vkusvill.ru/mcp?key=1 покажи сыр'),'mcp.vkusvill.ru покажи сыр');
  assert.equal(questionOf('x'.repeat(200)).length,160);
  const s=studio({hand:async r=>r.viewerSays?row({say:'about '+r.viewerSays})+row({say:'more on '+r.viewerSays}):'',mind:async()=>''}),c=s.open({});
  c.connect('en');await tick(10);
  // Each scene keeps the language it was seen in; a tongue the screen cannot speak is not kept.
  const tongue={'who was ada lovelace':'en','where is lisbon':'ru'};
  for(const line of ['who was ada lovelace','where is lisbon']){await c.say(line);await tick(20);for(const step of c.snapshot().steps.filter(x=>x.say.includes(line)))c.air(step.id,step.say.startsWith('more')?'xx':tongue[line])}
  c.air(-1);
  const kept=c.journey().filter(x=>x.question);
  assert.deepEqual(kept.map(x=>[x.say,x.question,x.tongue]),[['about who was ada lovelace','who was ada lovelace','en'],['about where is lisbon','where is lisbon','ru']]);
  assert.ok(c.journey().filter(x=>x.say.startsWith('more')).every(x=>!('tongue' in x)));c.close();
});
test('A journey carries the map tiles of its own map scenes, and packs the vectors',async()=>{
  const scenes=[{id:1,say:'A map.',map:{}},{id:2,say:'Another map.',map:{}},{id:3,say:'No map.'}],valid=(kind,z,x,y)=>y<2**z;
  const many=Array.from({length:450},(_,i)=>'tile/vector/14/'+i+'/1');
  const page={1:['tile/vector/5/1/1','tile/relief/5/1/2','tile/../../etc/passwd','tile/vector/1/0/9',...many],3:['tile/vector/6/1/1'],9:['tile/vector/7/1/1']};
  const kept=tilesFor(scenes,page,['tile/relief/3/1/1','bad'],valid);
  assert.ok(kept.includes('tile/vector/5/1/1')&&kept.includes('tile/relief/5/1/2'));
  assert.ok(!kept.some(p=>/passwd|\/1\/0\/9|\/6\/1\/1|\/7\/1\/1/.test(p)),'a bad address, a missing tile, a scene without a map and a scene not saved are left out');
  assert.equal(kept.filter(p=>p.startsWith('tile/vector/14/')).length,398,'at most 400 for one scene');
  assert.ok(kept.includes('tile/relief/3/1/1')&&!kept.includes('bad'),'a map scene the page has nothing for takes what the run has shown');
  const data=Buffer.from('roads '.repeat(400)),files={'index.html':'<link rel="stylesheet" href="style.css">\n<script src="main.js"></script>\n</html>','style.css':'','main.js':'','journey.js':'','scene.js':''};
  const j=await journey({steps:[scenes[0]],pictures:{get:()=>null},tiles:{1:['tile/vector/5/1/1','tile/relief/5/1/2']},valid,tile:async()=>data,read:n=>files[n]});
  const t=JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(j.html)[1]).tiles;
  assert.equal(t['tile/vector/5/1/1'].z,1);assert.equal(zlib.gunzipSync(Buffer.from(t['tile/vector/5/1/1'].data,'base64')).toString(),data.toString());
  assert.equal(t['tile/relief/5/1/2'].z,undefined);assert.equal(t['tile/relief/5/1/2'].type,'image/png');
});
// The darkroom of the page, run here as the page's own script.
const darkroom=(()=>{const box={};vm.runInNewContext(fs.readFileSync(new URL('../../main/webapp/things.js',import.meta.url),'utf8')+'\n;Object.assign(box,{gradeOf,tone,crisp})',{box});return box})();
const plate=(w,h,paint)=>{const d=new Uint8ClampedArray(w*h*4);for(let r=0;r<h;r++)for(let q=0;q<w;q++)d.set(paint(q,r),(r*w+q)*4);return d};
test('The darkroom prints a picture well, within narrow limits',()=>{
  const {gradeOf,tone,crisp}=darkroom;
  // Grey fog: black and white points come in, but by no more than about a third more contrast.
  const fog=gradeOf(plate(200,200,q=>{const v=90+Math.round(q*70/199);return [v,v,v,255]}),200,200);
  assert.ok(fog.black>0&&fog.top<255,'no levels on a grey picture: '+JSON.stringify(fog));assert.ok(255/(fog.top-fog.black)<=1.36,'too much contrast: '+JSON.stringify(fog));
  // A thing on a warm white ground: the ground is taken for white, blue comes up and red goes down, a little.
  const warm=gradeOf(plate(200,200,(q,r)=>q<80&&r<80?[120,110,100,255]:[250,245,236,255]),200,200);
  assert.ok(warm.gain[2]>1&&warm.gain[0]<1&&warm.gain.every(k=>k>=.93&&k<=1.07),'white balance: '+JSON.stringify(warm.gain));
  const art=gradeOf(plate(200,200,(q,r)=>[180,120+r%40,60,255]),200,200,{work:true});
  assert.equal(JSON.stringify([art.gain,art.gamma,art.vivid]),'[[1,1,1],1,0]','a work of art keeps its colours and light');
  assert.equal(gradeOf(plate(30,30,(q,r)=>[100,100,100,q<19&&r<19?255:0]),30,30),null,'too few points to measure');
  const d=new Uint8ClampedArray([20,20,20,255, 9,200,90,0]);tone(d,{black:20,top:220,gamma:1,gain:[1,1,1],vivid:0});
  assert.deepEqual([...d],[0,0,0,255, 9,200,90,0],'the black point goes to black; a see-through point is left alone');
  // A soft edge is made steeper; a flat area and a half see-through point are not touched.
  const soft=plate(32,32,(q,r)=>{const v=q<12?80:q>19?180:80+(q-12)*12.5;return [v,v,v,r<4?200:255]}),before=Uint8ClampedArray.from(soft);crisp(soft,32,32,.5);
  const at=(d,q,r)=>d[(r*32+q)*4],row=16;
  assert.ok(at(soft,19,row)-at(soft,12,row)>at(before,19,row)-at(before,12,row),'the edge is no crisper');
  assert.equal(at(soft,3,row),at(before,3,row));assert.equal(at(soft,28,row),at(before,28,row));
  for(let q=0;q<32;q++)assert.equal(at(soft,q,1),at(before,q,1),'a point that is partly see-through was changed');
});

test('The command line: options first, then a prompt, word for word',async()=>{
  const {split}=await import('../../main/js/args.js');
  const options={llm:{type:'string'},port:{type:'string'},fresh:{type:'boolean'},open:{type:'boolean'},help:{type:'boolean',short:'h'}};
  assert.deepEqual(split(['--llm=claude','--fresh','how','does','quicksort','work'],options),{head:['--llm=claude','--fresh'],prompt:'how does quicksort work'});
  // A value written apart from its option is not the prompt.
  assert.deepEqual(split(['--llm','claude','--no-open','why -5 is less than --3'],options),{head:['--llm','claude','--no-open'],prompt:'why -5 is less than --3'});
  // After the first word nothing is an option; a bare `--` starts the prompt too.
  assert.equal(split(['tell','me','--fresh','news'],options).prompt,'tell me --fresh news');
  assert.deepEqual(split(['--fresh','--','-5 squared'],options),{head:['--fresh'],prompt:'-5 squared'});
  assert.deepEqual(split(['-h'],options),{head:['-h'],prompt:''});
  assert.deepEqual(split([],options),{head:[],prompt:''});
  // An option nobody knows stays with the options, so that it is refused, not asked.
  assert.deepEqual(split(['--flag=flag','hello'],options),{head:['--flag=flag'],prompt:'hello'});
});
test('A prompt from the command line is said once, when the first viewer is there, as a typed line',async()=>{
  const heard=[],models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
    const r=(name==='hand'||name==='mind')&&input[0]==='{'?JSON.parse(input):{};if(r.viewerSays)heard.push([name,r.viewerSays]);
    const out=name==='hand'&&r.viewerSays?row({say:'about '+r.viewerSays})+row({say:'more on '+r.viewerSays}):'';text(out);return out;
  }})};
  const app=await start({memory:null,models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)},say:'what is a sextant'});
  const watch=()=>{const stop=new AbortController();fetch(app.url+'live?lang=en',{signal:stop.signal}).then(r=>r.body.getReader().read()).catch(()=>{});return stop};
  try{
    await tick(60);assert.deepEqual(heard,[],'nothing is asked before anyone watches');
    const one=watch();await tick(120);
    assert.deepEqual(heard.filter(([w])=>w==='hand'),[['hand','what is a sextant']]);
    const two=watch();await tick(120);assert.equal(heard.filter(([who,said])=>who==='hand'&&said==='what is a sextant').length,1,'a second viewer does not hear it again');
    const steps=app.flow.snapshot().steps.filter(x=>x.say.includes('sextant'));for(const x of steps)app.flow.air(x.id);app.flow.air(-1);
    assert.equal(app.flow.journey().find(x=>x.say.includes('sextant'))?.question,'what is a sextant','it counts as a line the viewer typed');
    one.abort();two.abort();
  }finally{app.close()}
});

test('A journey keeps what each kind of scene needs to be shown again',()=>{
  const kinds={photo:{id:'p',title:'T',author:'A',license:'CC0',href:'https://commons.wikimedia.org/wiki/File:A.jpg',core:[.5,.5],door:[.4,.4],marks:[],part:[.1,.1,.8,.8],plain:true,tour:[{part:[.1,.1,.2,.2],say:'There.'}],work:true,crop:[0,0,.5,.5],lent:true,logo:false,guest:true},
    shape:{gain:1,glsl:['a','b','c','d'],centre:[0,0,0],scale:1,aspect:1,tempo:1},model:{loop:12,bodies:[{label:'a'}],links:[],flashes:[[1,'a']],graph:true},
    mechanism:{text:'{"id":"x"}',beats:[[0,'b']],loop:12,credit:'Wikipedia: Hookah',status:'approved',lead:'x'},map:{at:[1,2],span:40,places:[{label:'L',at:[1,2]}],routes:[]},
    fig:{kind:'amounts',form:'bars',unit:'',title:'F',items:[{n:'a',v:1},{n:'b',v:2}]},list:{title:'L',ordered:false,rows:[['a','b']]},code:{lang:'js',text:'x=1'},
    source:{title:'computerhistory.org',href:'https://www.computerhistory.org/babbage/adalovelace',live:true}};
  for(const [k,v] of Object.entries(kinds))assert.deepEqual(sealed(still({id:1,say:'A sentence.',[k]:v})),{id:1,say:'A sentence.',[k]:v,done:true},k);
  const shelf=still({id:2,say:'Cheese.',place:{tool:'find',args:{q:'cheese'},from:'https://mcp.vkusvill.ru/mcp',currency:'RUB',tabs:[{label:'All',args:{q:'x'}}],sorts:[],basket:true,pages:true},
    things:[{id:'43778',name:'Сыр',price:241,currency:'RUB',unit:'kg',picture:'p1',href:'https://vkusvill.ru/goods/43778.html',plain:false,note:'n',from:'https://mcp.vkusvill.ru/mcp',record:'{}'}]});
  assert.deepEqual(shelf.place,{tabs:[{label:'',args:{}}],sorts:[],basket:false,pages:false});
  assert.deepEqual(shelf.things,[{id:'43778',name:'Сыр',price:241,currency:'RUB',unit:'kg',picture:'p1',href:'https://vkusvill.ru/goods/43778.html',plain:false,note:'n'}]);
  // What the page only waits for is kept as a yes, without the words.
  assert.deepEqual([still({id:3,say:'s',form:'FORM',mech:'MECH',build:'BUILD'})].map(s=>[s.form,s.mech,s.build]),[[true,true,true]]);
});
test('A link goes out only if it is fit to be sent: public, without secrets and without tracking',()=>{
  const table=[
    ['https://commons.wikimedia.org/wiki/File%3AAda_Lovelace_portrait.jpg','https://commons.wikimedia.org/wiki/File%3AAda_Lovelace_portrait.jpg'],
    ['https://shop.example.com/goods?id=12&page=2','https://shop.example.com/goods?id=12&page=2'],
    ['https://a.org/p?utm_source=x&id=1&access_token=S&apiKey=k&key=k&sig=1&code=2&sid=3&fbclid=4&gclid=5&yclid=6&mc_eid=7&my_session=8&Auth=9#part','https://a.org/p?id=1'],
    ['https://a.org/p?token=1','https://a.org/p'],['http://a.org:8080/x#y','http://a.org:8080/x'],
    ...['http://localhost:5173/','http://127.0.0.1/','http://127.9.9.9/','http://10.0.0.1/','http://172.16.0.1/','http://172.31.255.1/','http://192.168.1.1/','http://169.254.0.1/','http://100.64.0.1/',
      'http://[::1]/','http://[fc00::1]/','http://[fd12::1]/','http://[fe80::1]/','http://[::ffff:10.0.0.1]/','http://intranet/','http://a.local/','http://a.localhost/','http://a.internal/','http://a.lan/',
      'http://a.home/','http://a.corp/','http://a.intranet/','http://a.test/','http://a.example/','http://a.invalid/','http://a.onion/','https://user:pw@a.org/','https://user@a.org/','ftp://a.org/',
      'file:///Users/someone/x','javascript:alert(1)','not a link',''].map(u=>[u,null])];
  for(const [given,wanted] of table)assert.equal(linkOf(given),wanted,given);
  assert.equal(linkOf('http://172.32.0.1/'),'http://172.32.0.1/');assert.equal(linkOf('http://100.128.0.1/'),'http://100.128.0.1/');
});
test('The viewer\'s own sources stay private: a scene from one keeps its sentence and things, not their addresses',async()=>{
  const files={'index.html':'<title>Flow</title>\n<script src="main.js"></script>\n</html>','main.js':'','journey.js':'','scene.js':''};
  const pictures={get:()=>({type:'image/jpeg',data:Buffer.from('jpeg')}),mask:()=>null};
  const steps=[{id:1,say:'Our own shelf.',focus:'Shelf',source:{title:'shop.mine.com',live:true},things:[{id:'a',name:'Rye',picture:'p1',href:'https://shop.mine.com/rye?id=1'}],question:'show shop.mine.com/catalog?key=1 bread'},
    {id:2,say:'A public page.',focus:'Page',source:{title:'Wikipedia: Rye',href:'https://en.wikipedia.org/wiki/Rye'},photo:{id:'p2',title:'Rye',author:'Wikimedia Commons',license:'CC0',href:'http://wiki.shop.mine.com/rye.jpg'},question:'shop.mine.com'}];
  const j=await journey({steps,own:['www.shop.mine.com'],pictures,read:n=>files[n]});
  const data=JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(j.html)[1]);
  const [a,b]=data.steps;
  assert.equal(a.say,'Our own shelf.');assert.equal(a.source,undefined);assert.deepEqual(a.things,[{id:'a',name:'Rye',picture:'p1'}]);assert.equal(a.question,'show bread');
  assert.deepEqual(b.source,{title:'Wikipedia: Rye',href:'https://en.wikipedia.org/wiki/Rye'});
  assert.deepEqual(b.photo,{id:'p2',title:'Rye',author:'Wikimedia Commons',license:'CC0'},'a credit whose link is private keeps its words');
  assert.ok(!('question' in b),'a question that named only a private host is no question');
  assert.ok(!j.html.includes('mine.com'));
  // A source shown by a private host's name goes, the scene stays.
  assert.equal(sealed({id:3,say:'s',source:{title:'192.168.0.7:8080',live:true}}).source,undefined);
  assert.equal(sealed({id:3,say:'s',source:{title:'Lisbon',href:'http://localhost:4319/x'}}).source,undefined);
  assert.equal(questionOf('look at http://127.0.0.1:5173/x?token=1 and localhost:3000 and [::1]:80 and wiki.org/a?b=1'),'look at and and and wiki.org');
});
test('A journey carries nothing of how it was made: no notes, times, tools, records, private addresses',async()=>{
  const files={'index.html':'<title>Flow</title>\n<script src="main.js"></script>\n</html>','main.js':'','journey.js':'','scene.js':''};
  const pictures={get:()=>({type:'image/jpeg',data:Buffer.from('jpeg')}),mask:()=>null};
  const full={id:7,era:3,from:'hand',see:'SEE-SENTINEL',focus:'Ada Lovelace',say:'She wrote the first program.',door:'DOOR-SENTINEL',work:'Portrait',artist:'ARTIST-SENTINEL',wiki:'WIKI-SENTINEL',
    color:'#123456',river:'silk',build:'BUILD-SENTINEL',form:'FORM-SENTINEL',or:'OR-SENTINEL',made:1797794242267,house:'HOUSE-SENTINEL',web:'https://WEB-SENTINEL.org/x',guest:'GUEST-SENTINEL',abstract:true,
    offers:[{label:'OFFER-SENTINEL',means:'MEANS-SENTINEL'}],mech:'MECH-SENTINEL',part:'PART-SENTINEL',lead:'LEAD-SENTINEL',machine:'MACHINE-SENTINEL',insured:'INSURED-SENTINEL',dodged:'DODGED-SENTINEL',
    offered:[{id:'OFFERED-SENTINEL'}],retried:'RETRIED-SENTINEL',second:'SECOND-SENTINEL',broad:'BROAD-SENTINEL',webbed:'WEBBED-SENTINEL',seenTab:'SEENTAB-SENTINEL',near:'NEAR-SENTINEL',asked:'ASKED-SENTINEL',again:'AGAIN-SENTINEL',
    world:{air:'#203040',light:'above'},frame:{text:'left'},move:'dive',arrive:'rise',key:'first program',look:{glow:.5},
    photo:{id:'p0',title:'Portrait of Ada',author:'Credit Author',license:'CC BY 4.0',href:'https://commons.wikimedia.org/wiki/File:Ada.jpg?utm_source=UTM-SENTINEL',opens:'https://OPENS-SENTINEL.org/'},
    model:{loop:12,bodies:[{label:'a'}],links:[],deep:{deeper:{link:'http://127.0.0.1:5173/x?token=SECRET-SENTINEL',file:'file:///Users/SOMEONE-SENTINEL/x'}}},
    source:{title:'mcp.PRIVATE-SENTINEL.corp',href:'https://mcp.PRIVATE-SENTINEL.corp/mcp',live:true},question:'who was ada lovelace http://localhost:3000/LOCAL-SENTINEL'};
  const shelf={id:8,era:4,from:'hand',focus:'Cheese',say:'Cheese of the shop.',made:1797794242999,seenTab:0,
    place:{tool:'TOOL-SENTINEL',args:{q:'ARG-SENTINEL'},from:'https://mcp.PLACE-SENTINEL.org/mcp',tabs:[{label:'TAB-SENTINEL',args:{q:'TABARG-SENTINEL'}}],sorts:[{label:'SORT-SENTINEL',args:{}}],basket:true,pages:true,currency:'RUB'},
    things:[{id:'a',name:'Rye',picture:'p1',href:'https://shop.example.org/rye?id=1&sid=SID-SENTINEL',from:'FROM-SENTINEL',record:{x:'RECORD-SENTINEL'}}],source:{title:'vkusvill.ru',live:true}};
  const j=await journey({steps:[full,shelf],own:['own.example.org'],look:{theme:'dark'},version:'0.0.1',pictures,read:n=>files[n]});
  const html=j.html;
  for(const sentinel of html.match(/[A-Z]+-SENTINEL/g)||[])assert.fail('the journey carries '+sentinel);
  assert.ok(!/\d{13}/.test(html),'a time in milliseconds');assert.ok(!html.includes('"made"'));assert.ok(!html.includes('127.0.0.1')&&!html.includes('file:'));
  const data=JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(html)[1]),[a,b]=data.steps;
  assert.equal(a.say,'She wrote the first program.');assert.equal(a.focus,'Ada Lovelace');assert.equal(a.question,'who was ada lovelace');
  assert.deepEqual(a.photo,{id:'p0',title:'Portrait of Ada',author:'Credit Author',license:'CC BY 4.0',href:'https://commons.wikimedia.org/wiki/File:Ada.jpg'});
  assert.equal(a.source,undefined);assert.deepEqual(a.model.deep,{deeper:{}});
  assert.deepEqual(b.source,{title:'vkusvill.ru',live:true});assert.deepEqual(b.things,[{id:'a',name:'Rye',picture:'p1',href:'https://shop.example.org/rye?id=1'}]);
  assert.deepEqual(Object.keys(data).sort(),['depths','language','look','masks','photos','steps','tiles','title','version']);
});
test('A saved journey is named by what it is about, and Download puts it into the downloads folder from the server',async()=>{
  const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
    const r=(name==='hand'||name==='mind')&&input[0]==='{'?JSON.parse(input):{};const out=name==='hand'&&r.viewerSays?row({focus:'Sextant',say:'about '+r.viewerSays}):'';text(out);return out;
  }})};
  const into=fs.mkdtempSync(path.join(os.tmpdir(),'aimmerse-kept-'));
  const app=await start({memory:null,models,downloads:into,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)},say:'what is a sextant'});
  const origin=new URL(app.url).origin,post=(p,body)=>fetch(app.url+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
  const stop=new AbortController();fetch(app.url+'live?lang=en',{signal:stop.signal}).then(r=>r.body.getReader().read()).catch(()=>{});
  try{
    await tick(150);for(const x of app.flow.snapshot().steps)app.flow.air(x.id);app.flow.air(-1);
    const one=await (await post('journey',{language:'en'})).json(),two=await (await post('journey',{language:'en'})).json();
    assert.equal(one.name,'sextant.html');assert.equal(two.name,'sextant-2.html','a name that is taken gets a number, not a time');
    // The plain page opens; no address makes the browser download it.
    const got=await fetch(app.url+'journey/sextant.html?download');assert.equal(got.status,200);assert.equal(got.headers.get('content-disposition'),null);
    const kept=await (await post('journey/keep',{name:'sextant.html'})).json();
    assert.equal(kept.file,path.join(into,'sextant.html').replace(os.homedir(),'~'));
    const saved=fs.readFileSync(path.join(process.env.AIMMERSE_HOME,'journeys','sextant.html'));
    assert.ok(fs.readFileSync(path.join(into,'sextant.html')).equals(saved),'the kept file is the saved one');
    assert.equal((await (await post('journey/keep',{name:'sextant.html'})).json()).file.endsWith('sextant-2.html'),true,'a file there already is not overwritten');
    // macOS may mark any file a program writes (com.apple.provenance); what must not be there is where it came from.
    if(process.platform==='darwin'){const marks=execFileSync('xattr',[path.join(into,'sextant.html')],{encoding:'utf8'});assert.ok(!/quarantine|WhereFroms/.test(marks),'the kept file says where it came from: '+marks)}
    for(const name of ['../x.html','x.js','',5])assert.equal((await post('journey/keep',{name})).status,400,String(name));
    assert.equal((await post('journey/keep',{name:'nothing.html'})).status,404);
    fs.rmSync(into,{recursive:true});
    assert.equal((await post('journey/keep',{name:'sextant.html'})).status,409,'no downloads folder, nothing written');
    assert.ok(!fs.existsSync(into));
  }finally{stop.abort();app.close();fs.rmSync(into,{recursive:true,force:true})}
});
