import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {guard} from '../../main/js/core/net.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {service} from '../../main/js/extensions/pictures/index.js';
import {download} from '../../main/js/extensions/looks/index.js';
import {get} from '../../main/js/extensions/pages/index.js';
import {extensionsOf} from '../../main/js/core/extensions.js';

// A driver never reaches the network on its own: the fetch it is given refuses every host it did not declare.
const reach=configure(),ok=async()=>new Response('{}',{status:200,headers:{'content-type':'application/json'}});
test('the guarded fetch asks only the declared hosts, as the owner left them',async()=>{
  const asked=[],fetcher=async u=>{asked.push(String(u));return ok()};
  await guard(reach,['open-meteo'],fetcher)('https://api.open-meteo.com/v1/forecast?x=1');
  await assert.rejects(guard(reach,['open-meteo'],fetcher)('https://evil.example.org/'),/not declared by open-meteo/);
  await assert.rejects(guard(reach,['open-meteo'],fetcher)('https://tiles.openfreemap.org/planet'),/not declared/,'another driver\'s host is not this one\'s');
  const moved=configure({'open-meteo':{entry:{forecast:'https://meteo.example.org/v1/forecast'}}});
  await guard(moved,['open-meteo'],fetcher)('https://meteo.example.org/v1/forecast');
  await assert.rejects(guard(moved,['open-meteo'],fetcher)('https://api.open-meteo.com/v1/forecast'),/not declared/,'after the owner\'s change only the new host');
  await assert.rejects(guard(configure({'open-meteo':false}),['open-meteo'],fetcher)('https://api.open-meteo.com/v1/forecast'),/not declared/,'a source switched off has no hosts');
  assert.deepEqual(asked,['https://api.open-meteo.com/v1/forecast?x=1','https://meteo.example.org/v1/forecast']);
});
test('an api driver: a picture service\'s polite line refuses an undeclared host',async()=>{
  const real=globalThis.fetch,asked=[];globalThis.fetch=async u=>{asked.push(String(u));return ok()};
  try{
    const line=service('Guarded',0,undefined,undefined,{ids:['smk']});
    await line('https://api.smk.dk/api/v1/art/search/?keys=x');
    await assert.rejects(line('https://evil.example.org/search'),/not declared by smk/);
    assert.deepEqual(asked,['https://api.smk.dk/api/v1/art/search/?keys=x']);
  }finally{globalThis.fetch=real}
});
test('a library driver: the page\'s models come only from their declared hosts',async()=>{
  const asked=[],net=guard(reach,['onnx-runtime','u2net','depth-anything'],async u=>{asked.push(String(u));return new Response(new Uint8Array([1]))});
  await download('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.js',net);
  await assert.rejects(download('https://evil.example.org/model.onnx',net),/not declared/);
  assert.equal(asked.length,1);
});
test('a page driver: GitHub\'s reader refuses any host but its own, before anything is sent',async()=>{
  await assert.rejects(get('https://evil.example.org/repos/x',{allow:h=>reach.owns('github',h)}),/not declared by this driver/);
});
test('a declared driver: only the host of its own templates is ever asked',async()=>{
  const asked=[],x=extensionsOf(reach,{},{get:async u=>{asked.push(new URL(u).hostname);return {status:200,text:JSON.stringify({items:[{t:'a',i:'https://evil.example.org/a.jpg'}]})}}});
  x.line({for:'pictures',id:'one',name:'One',purpose:'Pictures of one kind.',entry:{search:'https://pictures.example-museum.org/s?q={words}'},read:{search:{items:'items',title:'t',image:'i'}}});
  const found=await x.pictures('one','w');
  assert.deepEqual(asked,['pictures.example-museum.org']);assert.equal(found[0].guest,true,'its picture is fetched by the open web\'s rules, not by its driver');
});

test('a declared host is asked over https and its usual port only, unless the owner wrote another scheme or port for it; every hop is judged so',async()=>{
  const hop=to=>new Response(null,{status:302,headers:{location:to}}),go=(table,url,script=()=>ok())=>{const asked=[];return guard(table,['open-meteo'],async u=>{asked.push(u);return script(u,asked.length)})(url).then(()=>asked,error=>{throw Object.assign(error,{asked})})};
  const only=/only https on its usual port/,at='https://api.open-meteo.com/v1/forecast';
  for(const bad of ['http://api.open-meteo.com/v1/forecast','https://api.open-meteo.com:8443/v1/forecast','http://api.open-meteo.com:443/','ftp://api.open-meteo.com/'])await assert.rejects(go(reach,bad),e=>only.test(e.message)&&!e.asked.length,bad);
  assert.equal((await go(reach,'https://api.open-meteo.com:443/v1/forecast')).length,1,'the usual port may be written out');
  const own=configure({'open-meteo':{entry:{forecast:'http://localhost:8080/v1/forecast',place:'https://meteo.example.org:8443/search'}}});
  await go(own,'http://localhost:8080/v1/forecast?x=1');await go(own,'https://meteo.example.org:8443/search?q=x');
  for(const bad of ['http://localhost:8081/','http://localhost/','https://localhost:8443/','http://meteo.example.org:8443/','https://meteo.example.org:8080/'])await assert.rejects(go(own,bad),only,bad);
  await assert.rejects(go(own,'http://192.168.1.1/'),/not declared/,'a private address nobody declared');await assert.rejects(go(reach,'http://localhost:8080/v1/forecast'),/not declared/);
  for(const to of ['http://api.open-meteo.com/x','https://api.open-meteo.com:8443/x'])await assert.rejects(go(reach,at,(u,n)=>n===1?hop(to):ok()),e=>only.test(e.message)&&e.asked.length===1,to);
  assert.deepEqual(await go(own,'https://meteo.example.org:8443/search',(u,n)=>n===1?hop('http://localhost:8080/v1/forecast'):ok()),['https://meteo.example.org:8443/search','http://localhost:8080/v1/forecast'],'a hop to what the owner wrote is allowed');
  // The hosts of the owner's live sources, named beside the table, are held to the same.
  await assert.rejects(guard(reach,[],async()=>ok(),h=>h==='img.shop.example.org')('http://img.shop.example.org/a.jpg'),only);
});
