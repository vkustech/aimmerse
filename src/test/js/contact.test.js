// Where the owner can be reached: set once in the configuration, sent only to the services that say they take it, and
// told nowhere else. Every request here goes to a stand-in.
import {nowhere} from './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import {PassThrough} from 'node:stream';
import {execFile} from 'node:child_process';
import {contactOf,clientName,takes,addressed} from '../../main/js/core/contact.js';
import {configure,tableOf,table,tableWith} from '../../main/js/core/entrypoints.js';
import {extensionsOf,load} from '../../main/js/core/extensions.js';
import {guard} from '../../main/js/core/net.js';
import {get} from '../../main/js/extensions/pages/index.js';
import {network} from '../../main/js/extensions/transit/index.js';
import {wikimediaMost} from '../../main/js/extensions/pictures/index.js';
import {gallery,start} from './closing.js';

const mail='owner@example.org',page='https://example.org/contact',main=path.join(import.meta.dirname,'..','..','main','js');
const version=JSON.parse(fs.readFileSync(path.join(main,'..','..','..','package.json'),'utf8')).version,node='node/'+process.versions.node.split('.')[0];
const plain='aimmerse/'+version+' '+node,named='aimmerse/'+version+' ('+mail+') '+node,TAKERS=['commons','overpass','wikidata','wikipedia'];
const answer=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
// An address of an entry with something in its places.
const filled=a=>a.replace(/\{lang\}/g,'en').replace(/\{\w+\}/g,'x');

test('the contact is "contact" of the configuration, or "keys.contact", its older spelling; the first wins',()=>{
  assert.equal(contactOf({contact:mail}),mail);assert.equal(contactOf({keys:{contact:page}}),page);
  assert.equal(contactOf({contact:mail,keys:{contact:page}}),mail);assert.equal(contactOf({contact:null,keys:{contact:page}}),page);
  for(const none of [undefined,null,{},{keys:{}},{keys:null}])assert.equal(contactOf(none),null);
});
test('anything but an e-mail address or an https address is refused, by its place, without repeating it',()=>{
  const bad=['','a@b','me','owner at example.org','http://example.org/contact','ftp://example.org/','https://example','https://u:p@example.org/','https://example.org/a b','https://example.org/(a)','owner@example.org) evil/1 (',
    'owner@example.org\r\nX-Evil: 1','öwner@example.org','a@b@example.org','one@example.org,two@example.org','mailto:owner@example.org','x'.repeat(200)+'@example.org',7,true,[mail],{mail}];
  for(const v of bad){
    assert.throws(()=>contactOf({contact:v}),e=>/^"contact" is where you can be reached: an e-mail address or an https address/.test(e.message)&&!e.message.includes('\n')&&!(String(v).length>4&&e.message.includes(String(v))),JSON.stringify(v));
    assert.throws(()=>contactOf({keys:{contact:v}}),/^Error: "keys\.contact" is where/,JSON.stringify(v));
  }
});
test('every service of the table hears one name, and only those that declare it hear the contact',async()=>{
  assert.deepEqual(table().filter(e=>e.contact).map(e=>e.id).sort(),TAKERS);
  for(const contact of [null,mail]){
    const reach=configure(undefined,undefined,{contact}),heard=[];
    for(const e of reach.table){
      const at=Object.values(e.entry||{}).flat().map(filled).concat(e.hosts.filter(h=>h!=='*').map(h=>'https://'+h.replace('*','x')+'/'));
      for(const a of at){
        await guard(reach,[e.id],async(u,o)=>{heard.push(e.id);assert.equal(u,a);
          assert.equal(o.headers['User-Agent'],contact&&TAKERS.includes(e.id)?named:plain,e.id+' '+a);assert.equal(JSON.stringify([u,o]).includes(mail),!!contact&&TAKERS.includes(e.id));return answer({})})(a);
      }
      assert.equal(reach.named(e.id),!!contact&&TAKERS.includes(e.id),e.id);
    }
    assert.ok(TAKERS.every(id=>heard.includes(id))&&new Set(heard).size>15);
  }
});
test('a request on behalf of several services names the contact by the host it goes to, at every hop',async()=>{
  const reach=configure(undefined,undefined,{contact:mail}),heard=[],hop=to=>new Response(null,{status:302,headers:{location:to}});
  await guard(reach,['commons','nasa'],async(u,o)=>{heard.push([new URL(u).hostname,o.headers['User-Agent']]);return heard.length===1?hop('https://images-api.nasa.gov/search'):answer({})})('https://commons.wikimedia.org/w/api.php');
  assert.deepEqual(heard,[['commons.wikimedia.org',named],['images-api.nasa.gov',plain]]);
  heard.length=0;await guard(reach,['nasa'],async(u,o)=>{heard.push(o.headers['User-Agent']);return answer({})},h=>h==='upload.wikimedia.org')('https://upload.wikimedia.org/x.jpg');
  assert.deepEqual(heard,[plain],'a host allowed beside the table is no service that takes it');
  for(const own of [{'User-Agent':'mine/1'},{'user-agent':'mine/1'},new Headers({'User-Agent':'mine/1'}),[['User-Agent','mine/1']]])
    await guard(reach,['commons'],async(u,o)=>{const h=new Headers(o.headers);assert.equal(h.get('user-agent'),'mine/1');return answer({})})('https://commons.wikimedia.org/',{headers:own});
});
test('the open map gets it with its question, the register of places does not',async()=>{
  const reach=configure(undefined,undefined,{contact:mail}),heard=[];
  const fetcher=ids=>guard(reach,ids,async(u,o)=>{heard.push([new URL(u).hostname,o.headers['User-Agent']]);return answer(/geocoding/.test(u)?{results:[{name:'Testville',latitude:1,longitude:1}]}:{elements:[]})});
  const {locate}=await import('../../main/js/extensions/places/index.js');
  await network('Testville',{fetcher:fetcher(['overpass']),reach,folder:null,memory:new Map(),locate:(q,o)=>locate(q,{...o,fetcher:fetcher(['open-meteo']),reach})});
  assert.equal(heard.length,2);assert.equal(heard[0][1],plain);assert.equal(heard[1][1],named);
});
test('what follows from a contact follows from the declaration: Wikimedia is asked more',()=>{
  const open=o=>{const g=gallery({book:nowhere,count:false,...o});try{return wikimediaMost()}finally{g.close()}};
  assert.equal(open({}),9);assert.equal(open({reach:configure(undefined,undefined,{contact:page})}),150);
  assert.equal(open({keys:{contact:page}}),9,'only the table hands it on');
});
test('a declaration is true or names a parameter; the open web can never take the contact',()=>{
  const entry={id:'mine',provider:'mine',name:'Mine',kind:'pictures',purpose:'Something to look at.',sends:'words',entry:{search:'https://museum.example.org/s'}};
  assert.equal(tableOf([{...entry,contact:true}])[0].contact,true);assert.equal(tableOf([{...entry,contact:false}])[0].contact,null);
  for(const bad of ['yes',1,[],{},{query:''},{query:'a&b'},{query:'a',header:'b'}])assert.throws(()=>takes(bad,'mine.contact'),/mine\.contact is true, or/,JSON.stringify(bad));
  assert.throws(()=>tableOf([{...entry,kind:'open web',contact:true}]),/never to the open web/);assert.throws(()=>tableOf([{...entry,also:['*'],contact:true}]),/never to the open web/);
  assert.throws(()=>configure({mine:{name:'Mine',purpose:'mine',entry:'https://a.example.org/{w}',contact:true}}),/entrypoints\.mine\.contact/,'a page of the open web of the owner\'s own');
  const by={contact:{query:'mailto'}};assert.equal(addressed('https://a.example.org/s',by,mail),'https://a.example.org/s?mailto=owner%40example.org');
  assert.equal(addressed('https://a.example.org/s?q=1#x',by,mail),'https://a.example.org/s?q=1&mailto=owner%40example.org#x');assert.equal(addressed('https://a.example.org/s',by,null),'https://a.example.org/s');
  assert.equal(clientName(by,mail),plain,'one that takes it in the address does not get it twice');
  const wide=configure({overpass:{entry:{query:'https://{domain}/api'}}},undefined,{contact:mail});assert.equal(wide.dress(['overpass'],'https://any.example.org/api').agent,plain,'nor one the owner opened to any host');
});
test('an owner\'s driver of code gets it by its declaration, one without gets the plain name',async()=>{
  const real=globalThis.fetch,heard=[];globalThis.fetch=async(u,o)=>{heard.push([u,o.headers['User-Agent']]);return answer({})};
  const module=(id,contact)=>({id,kind:'code',declares:[{id:id+'-site',provider:'mine',name:'Mine '+id,kind:'pictures',purpose:'Something of mine to show.',sends:'words',entry:{search:'https://'+id+'.example.org/s'},...(contact?{contact}:{})}],
    calls:{async search(w,{fetch}){await fetch('https://'+id+'.example.org/s?q='+w);return []}}});
  const all={one:module('one',true),two:module('two',{query:'mailto'}),three:module('three')};
  const config=Object.fromEntries(Object.keys(all).map(id=>[id,{for:'pictures',kind:'code',module:'./'+id+'.js'}]));
  try{
    const loaded=await load(config,{from:os.tmpdir(),importer:async s=>all[path.basename(s,'.js')]});assert.deepEqual(loaded.refused,[]);
    const x=extensionsOf(configure(undefined,tableWith(loaded.declares),{contact:mail}),config,{loaded});
    for(const id of Object.keys(all))await x.pictures(id,'w');
    assert.deepEqual(heard,[['https://one.example.org/s?q=w',named],['https://two.example.org/s?q=w&mailto=owner%40example.org',plain],['https://three.example.org/s?q=w',plain]]);
  }finally{globalThis.fetch=real}
});
test('a declared driver of the owner\'s gets it if it says so; one the writer brings never does, and may not ask',async()=>{
  const driver={for:'pictures',name:'Mine',purpose:'Pictures of one kind.',entry:{search:'https://museum.example.org/s?q={words}'},read:{search:{items:'items',image:'i'}}};
  const ask=async(config,contact,id='mine',bring)=>{const asked=[],x=extensionsOf(configure(undefined,undefined,{contact}),config,{get:async(u,o)=>{asked.push([u,o.headers]);return {status:200,text:'{"items":[]}'}}});if(bring)x.line(bring);await x.pictures(id,'w');return {asked:asked[0],x}};
  const at='https://museum.example.org/s?q=w';
  const own=await ask({mine:{...driver,contact:true}},mail);assert.deepEqual(own.asked,[at,{'User-Agent':named}]);assert.match(own.x.describe(),/mine \(declared, by owner, gets your contact, if you give one\)/);assert.ok(!own.x.describe().includes(mail));
  assert.deepEqual((await ask({mine:{...driver,contact:true}},null)).asked,[at,undefined]);assert.deepEqual((await ask({mine:driver},mail)).asked,[at,undefined]);
  assert.deepEqual((await ask({mine:{...driver,contact:{query:'mailto'}}},mail)).asked,[at+'&mailto=owner%40example.org',undefined]);
  assert.throws(()=>extensionsOf(configure(),{mine:{...driver,contact:'yes'}}),/contact is true, or/);
  const brought={...driver,id:'guest'};assert.deepEqual((await ask({},mail,'guest',brought)).asked,[at,undefined]);
  for(const contact of [true,false,{query:'mailto'}])assert.throws(()=>extensionsOf(configure(undefined,undefined,{contact:mail})).line({...brought,contact}),/"contact" is not part of a driver/);
});
test('the reader of the open web says the plain name, whoever is read',async t=>{
  const heard=[];t.mock.method(https,'get',(u,o,cb)=>{heard.push(o.headers['User-Agent']);const res=Object.assign(new PassThrough(),{statusCode:200,headers:{}});queueMicrotask(()=>{cb(res);res.end('x')});return {on(){},destroy(){}}});
  configure(undefined,undefined,{contact:mail});await get('https://en.wikipedia.org/wiki/Rye');await get('https://page.example.org/');
  assert.deepEqual(heard,[plain,plain]);
});
test('no file but contact.js names this program to a service',()=>{
  for(const f of fs.readdirSync(main,{recursive:true}).filter(f=>/\.(c|m)?js$/.test(f)))assert.ok(!/FlowChannel|User-Agent'\s*:\s*'/.test(fs.readFileSync(path.join(main,f),'utf8')),f);
});
const cli=(...args)=>new Promise(done=>execFile(process.execPath,[path.join(main,'cli.js'),...args],{env:{...process.env,AIMMERSE_HOME:fs.mkdtempSync(path.join(process.env.AIMMERSE_HOME,'cli-'))},timeout:20000},(error,stdout,stderr)=>done({code:error?.code??0,stdout,stderr})));
test('--sources marks who gets it and says whether it is set, never which; a bad one stops the start in one line',async()=>{
  const dir=fs.mkdtempSync(path.join(process.env.AIMMERSE_HOME,'contact-')),file=path.join(dir,'config.json'),run=config=>{fs.writeFileSync(file,JSON.stringify(config));return cli('--config',file,'--sources')};
  const none=await cli('--sources'),last=s=>s.trimEnd().split('\n').at(-1);
  assert.match(last(none.stdout),/^ {2}not set/);assert.equal(none.stdout.split('gets your contact, if you give one').length-1,TAKERS.length);
  for(const id of TAKERS)assert.match(none.stdout.split('('+id+')')[1].split('\n\n')[0],/gets your contact, if you give one/,id);
  for(const config of [{contact:mail},{keys:{contact:mail}}]){const set=await run(config);assert.equal(set.code,0);assert.match(last(set.stdout),/^ {2}set in the configuration/);assert.ok(!(set.stdout+set.stderr).includes(mail))}
  const bad=await run({contact:'call me maybe'});assert.equal(bad.code,2);assert.equal(bad.stderr.trim().split('\n').length,1);assert.match(bad.stderr,/"contact" is where you can be reached/);assert.ok(!bad.stderr.includes('call me maybe'));
});
test('nothing of it is in a saved journey, in what the page receives or in any line printed',async()=>{
  const lines=[],real={};for(const k of ['log','warn','error','info','debug']){real[k]=console[k];console[k]=(...a)=>lines.push(a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '))}
  const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){if(name==='hand'&&JSON.parse(input).viewerSays)text(JSON.stringify({focus:'One',say:'Frost grows in the night.',list:{rows:[['a','b'],['c','d']]}})+'\n');return ''}})};
  let app;
  try{
    app=await start({debug:true,depth:false,memory:null,models,config:{contact:mail,keys:{contact:page}},pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,get:async()=>null},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)}});
    app.flow.connect('en');await app.flow.say('frost');await new Promise(r=>setTimeout(r,40));
    const steps=app.flow.snapshot().steps;assert.ok(steps.length);for(const s of steps)app.flow.air(s.id);
    const origin=new URL(app.url).origin,said=await (await fetch(app.url+'journey',{method:'POST',headers:{'content-type':'application/json',origin},body:'{}'})).json();
    const html=await (await fetch(app.url+'journey/'+said.name)).text();assert.ok(html.includes('Frost grows'));
    const all=[html,JSON.stringify(said),JSON.stringify(app.flow.snapshot()),await (await fetch(app.url)).text(),await (await fetch(app.url+'setup')).text(),lines.join('\n')];
    for(const text of all)assert.ok(!text.includes(mail)&&!text.includes(page));
  }finally{app?.close();Object.assign(console,real)}
  await assert.rejects(start({config:{contact:'me'},memory:null}),/"contact" is where you can be reached/);
});
