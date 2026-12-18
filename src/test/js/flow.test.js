import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {shape,parse,value} from '../../main/js/shape.js';
import {rows} from '../../main/js/rows.js';
import {channel,figure,placeOf,codeOf,graphOf} from '../../main/js/channel.js';
import {things,digest,source,reads} from '../../main/js/sources.js';
import {photo} from '../../main/js/pictures.js';
import {model} from '../../main/js/model.js';
import {mapOf,tiles} from '../../main/js/maps.js';
import {studio as workshop} from '../../main/js/study.js';
import * as looks from '../../main/js/look.js';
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
test('The models chosen by the viewer play their parts',async()=>{
  const given=new Map(),models={close(){},role:({name,model})=>{given.set(name,model);return {warm(){},ask:async()=>''}}};
  const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish:()=>{},brands:async()=>null,names:{mind:'writer-x',hand:'writer-x',eye:'eye-y'}});
  assert.equal(given.get('mind'),'writer-x');assert.equal(given.get('hand'),'writer-x');assert.equal(given.get('build'),'writer-x');
  assert.equal(given.get('eye'),'eye-y');assert.equal(given.get('scout'),'eye-y');assert.equal(given.get('judge'),'eye-y');c.close();
});
