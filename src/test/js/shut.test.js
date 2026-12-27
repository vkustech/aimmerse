// The guard that keeps the tests from the network (shut.js), and what a test may put over it.
import './home.js';
import {nobody,unanswered,expected} from './shut.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import http,{get as namedGet} from 'node:http';
import https,{request as namedRequest} from 'node:https';
import {once} from 'node:events';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
expected('a.example.org');
const told=/^Error: shut\.test\.js asked a\.example\.org: .*stand-in$/;
test('no request function reaches another computer, and each says which file asked for whom',async()=>{
  await assert.rejects(fetch('https://a.example.org/x'),told);await assert.rejects(fetch(new URL('http://a.example.org/x')),told);await assert.rejects(fetch(new Request('https://a.example.org/x')),told);
  for(const ask of [https.get,https.request,http.get,http.request,namedGet,namedRequest]){
    for(const target of ['https://a.example.org/x',new URL('https://a.example.org/x'),{host:'a.example.org:443',path:'/x'},{hostname:'a.example.org'}])assert.throws(()=>ask(target,()=>{}),told);
    assert.throws(()=>ask('https://localhost/',{hostname:'a.example.org'}),told,'the options win over the address, as in Node.js');
  }
});
test('this computer is reached as before',async t=>{
  const served=http.createServer((req,res)=>res.end('here')).listen(0,'127.0.0.1');await once(served,'listening');t.after(()=>{served.close();served.closeAllConnections()});
  const {port}=served.address();assert.equal(await (await fetch('http://127.0.0.1:'+port)).text(),'here');
  for(const target of ['http://127.0.0.1:'+port,{host:'127.0.0.1',port}]){const [res]=await once(http.get(target),'response');res.resume();assert.equal(res.statusCode,200)}
});
test('a stand-in goes over the guard, which is back when it is taken off',async()=>{
  const off=nobody();assert.deepEqual(await (await fetch('https://a.example.org/x')).json(),{});off();await assert.rejects(fetch('https://a.example.org/x'),told);
});
test('a page that does not answer is stood in for as well',async()=>{
  const off=unanswered();const [error]=await once(https.get('https://a.example.org/x'),'error').catch(e=>[e]);assert.equal(error.message,'no answer');off();assert.throws(()=>https.get('https://a.example.org/x'),told);
});
test('a refusal that a program swallowed fails the file it happened in, unless a test there expects it',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-shut-')),{NODE_TEST_CONTEXT,...env}=process.env;t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const run=more=>{const f=path.join(dir,'quiet.test.mjs');fs.writeFileSync(f,"import test from 'node:test';import {expected} from "+JSON.stringify(new URL('shut.js',import.meta.url).href)+';'+more+"test('x',async()=>{await fetch('https://b.example.org/').catch(()=>{})});");return spawnSync(process.execPath,[f],{env,encoding:'utf8'})};
  const bad=run('');assert.equal(bad.status,1);assert.match(bad.stderr,/quiet\.test\.mjs was kept from asking b\.example\.org/);
  const good=run("expected('b.example.org');");assert.equal(good.status,0);assert.doesNotMatch(good.stderr,/kept from/);
});
test('the guard also stands where all files run in one process, whatever was started',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-shut-')),{NODE_TEST_CONTEXT,...env}=process.env;t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'quiet.test.mjs'),"import test from 'node:test';import "+JSON.stringify(new URL('shut.js',import.meta.url).href)+";test('x',async()=>{await fetch('https://b.example.org/').catch(()=>{})});");
  const one=spawnSync(process.execPath,['--test','--test-isolation=none'],{env,cwd:dir,encoding:'utf8',timeout:20000});if(one.status===9)return t.skip('this Node.js has no such option');assert.match(one.stderr,/was kept from asking b\.example\.org/);
});
