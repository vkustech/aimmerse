import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {load,extensionsOf,contracts} from '../../main/js/core/extensions.js';
import {configure,tableWith} from '../../main/js/core/entrypoints.js';
import {contactOf} from '../../main/js/core/contact.js';
import {catalogue} from '../../main/js/extensions/index.js';
import {forecast} from '../../main/js/extensions/weather/index.js';

// The examples of docs/ are run here, so that the pages cannot drift from the code.
const root=path.join(import.meta.dirname,'..','..','..'),samples=path.join(import.meta.dirname,'..','resources','drivers');
const page=name=>fs.readFileSync(path.join(root,'docs',name),'utf8'),pages=['config.md','extensions.md'];
const blocks=(text,kind)=>[...text.matchAll(/^```(\w+)\n([^]*?)^```$/gm)].filter(m=>m[1]===kind).map(m=>m[2]);
async function applied(config,from=samples){
  const loaded=await load(config.extensions,{from}),reach=configure(config.entrypoints,tableWith(loaded.declares),{contact:contactOf(config)});
  return {loaded,reach,x:extensionsOf(reach,config.extensions,{loaded})};
}
for(const name of pages)test('every JSON example of docs/'+name+' is a configuration that is taken as it stands',async()=>{
  const all=blocks(page(name),'json'),keys=[...page('config.md').matchAll(/^\| `(\w+)` \|/gm)].map(m=>m[1]);assert.ok(all.length);
  for(const json of all){
    const config=JSON.parse(json);assert.ok(Object.keys(config).every(k=>keys.includes(k)),'a key the page lists: '+json);
    assert.deepEqual((await applied(config)).loaded.refused,[],json);
  }
});
test('what docs/config.md says is refused is refused, for the reason it gives',async()=>{
  const rows=[...page('config.md').matchAll(/^\| `(\{.*\})` \| (.*) \|$/gm)];assert.ok(rows.length>5);
  for(const [,json,why] of rows)await assert.rejects(applied(JSON.parse(json)),error=>error.message.includes(why)||assert.fail(json+': '+error.message));
});
test('the table and the limits of docs/extensions.md are those of every ability that takes a driver of code',()=>{
  const text=page('extensions.md'),all=Object.entries(contracts()),most=(id,c)=>c.most??30;
  for(const [id,c] of all)assert.ok(text.includes('| '+id+' | `'+c.call+'` | '+c.takes+' | '+c.gives+' |'),'docs/extensions.md needs this row: | '+id+' | `'+c.call+'` | '+c.takes+' | '+c.gives+' |');
  const told=/A driver is asked at most (.*)\.$/m.exec(text)[1];
  for(const [id,c] of all){const part=told.split(/, | and (?=\d)/).find(p=>new RegExp('\\b'+id+'\\b').test(p));assert.equal(parseInt(part),most(id,c),id+' in "'+told+'"')}
  for(const [id,c] of all)assert.equal(c.seconds??15,id==='transit'?60:15,id);assert.match(text,/60 seconds for transit, 15 for the rest/);
});
test('the driver in docs/extensions.md is the sample, loads from a folder of its own and answers',async()=>{
  const [code]=blocks(page('extensions.md'),'js'),[json]=blocks(page('extensions.md'),'json');
  assert.equal(code.trim(),fs.readFileSync(path.join(samples,'sample-weather.js'),'utf8').trim());
  const from=fs.mkdtempSync(path.join(process.env.AIMMERSE_HOME,'docs-')),real=globalThis.fetch;fs.writeFileSync(path.join(from,'sample-weather.js'),code);
  globalThis.fetch=async()=>new Response('{"time":"2026-03-01 14:00","celsius":4.5,"sky":"overcast","metresPerSecond":9,"degrees":270}');
  try{
    const {loaded,reach}=await applied(JSON.parse(json),from);assert.deepEqual(loaded.refused,[]);
    assert.equal((await forecast('The harbour',{reach})).now.temp,4.5);
  }finally{globalThis.fetch=real}
});
test('the docs name every ability whose drivers may be put in another order',()=>{
  const ids=catalogue().filter(e=>e.asks?.order).map(e=>e.id),said=ids.slice(0,-1).join(', ')+' and '+ids.at(-1);
  assert.ok(page('config.md').includes('`prefer` and `avoid` work for '+said+'.'),said);assert.ok(page('extensions.md').includes('- prefer or avoid drivers of '+said+'\n'),said);
});
