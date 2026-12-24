// What somebody sees who starts aimmerse for the first time and lacks something: one or two plain sentences that say
// what happened and what to do, an exit code, no stack trace and no usage text pages long.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {execFile} from 'node:child_process';
import {codex} from '../../main/js/extensions/writers/index.js';
import {tooOld,told} from '../../main/js/core/node.js';

const cli=path.join(import.meta.dirname,'..','..','main','js','cli.js'),posix={skip:process.platform==='win32'};
const folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'flow-first-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
// An environment of its own: an empty home, nothing on the PATH but what is given, no key of the owner's.
const run=(dir,args,{bin,env}={})=>new Promise(done=>execFile(process.execPath,[cli,'--no-open','--no-depth',...args],{cwd:dir,env:{PATH:[bin,'/usr/bin','/bin'].filter(Boolean).join(':'),HOME:dir,AIMMERSE_HOME:path.join(dir,'data'),AIMMERSE_CUT:'off',...env},timeout:15000},
  (error,stdout,stderr)=>done({code:error?.killed?'still running':error?.code??0,out:(stdout+stderr).trim()})));
const plain=({out})=>{assert.ok(!/\n\s+at |node:internal|Usage:/.test(out),out);assert.ok(out.split('\n').length<=2,out)};
// A stand-in for the Codex CLI. account: what it answers when asked who is signed in; turn: how its answers end.
function standIn(dir,{account,turn={status:'completed'}}={}){
  const file=path.join(dir,'codex'),script=path.join(dir,'server.cjs');
  fs.writeFileSync(file,'#!/bin/sh\nexec "'+process.execPath+'" "'+script+'"\n',{mode:0o755});
  fs.writeFileSync(script,`let n=0;const say=m=>console.log(JSON.stringify(m)),account=${JSON.stringify(account??null)};
require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l),threadId=m.params?.threadId;
  if(m.method==='account/read')return say(account?{id:m.id,result:account}:{id:m.id,error:{message:'unknown method'}});
  if(m.method==='thread/start')return say({id:m.id,result:{thread:{id:'t'+ ++n}}});
  if(m.method==='turn/start'){say({id:m.id,result:{turn:{id:'u'}}});return say({method:'turn/completed',params:{threadId,turn:${JSON.stringify(turn)}}})}
  if(m.id!==undefined)say({id:m.id,result:{}})})`);
  return file;
}
test('Without a Codex CLI, with one that is not signed in, or one that cannot serve, the start ends with what to do',posix,async t=>{
  const none=folder(t),none1=await run(none,[]);plain(none1);assert.equal(none1.code,1);assert.match(none1.out,/was not found\. Install it.*codex login.*start again/s);
  const out=folder(t);standIn(out,{account:{account:null,requiresOpenaiAuth:true}});
  const out1=await run(out,[],{bin:out});plain(out1);assert.equal(out1.code,1);assert.match(out1.out,/not signed in\. Sign in with: codex login/);
  const old=folder(t);fs.writeFileSync(path.join(old,'codex'),'#!/bin/sh\nexit 2\n',{mode:0o755});
  const old1=await run(old,[],{bin:old});plain(old1);assert.equal(old1.code,1);assert.match(old1.out,/does not run\. Update Codex/);
});
test('A Codex that is signed in, needs no sign-in, or cannot tell is let through',posix,async t=>{
  for(const account of [{account:{type:'chatgpt'},requiresOpenaiAuth:true},{account:null,requiresOpenaiAuth:false},undefined]){
    const m=codex.models({cli:standIn(folder(t),{account})});try{await m.check()}finally{m.close()}
  }
});
test('A sign-in refused while on air is told once, and is not taken for a fault of the threads',posix,async t=>{
  const m=codex.models({cli:standIn(folder(t),{turn:{status:'failed',error:{message:'unexpected status 401 Unauthorized: https://api.example/x'}}})}),said=[],real=console.error;console.error=(...a)=>said.push(a.join(' '));
  try{const eye=m.role({name:'eye',system:'s',model:'m'});for(let i=0;i<3;i++)await assert.rejects(eye.ask('look'),/401/)}finally{console.error=real;m.close()}
  assert.equal(said.length,1);assert.match(said[0],/does not accept the sign-in.*codex login/);
});
test('Claude without credentials, and an endpoint that is wrong, silent or locked, are told apart',posix,async t=>{
  const dir=folder(t),claude=await run(dir,['--llm','claude']);plain(claude);assert.equal(claude.code,1);assert.match(claude.out,/no sign-in and no key.*ant auth login.*ANTHROPIC_API_KEY/);
  const locked=http.createServer((q,r)=>r.writeHead(401).end()).listen(0,'127.0.0.1');await once(locked,'listening');
  const at='http://127.0.0.1:'+locked.address().port+'/v1';
  const wants=await run(dir,['--api',at,'--model','some']);plain(wants);assert.equal(wants.code,1);assert.match(wants.out,/wants a key \(401\)\. Set AIMMERSE_API_KEY/);
  const refuses=await run(dir,['--api',at,'--model','some'],{env:{AIMMERSE_API_KEY:'k-secret'}});assert.match(refuses.out,/refused the key \(401\)\. Check AIMMERSE_API_KEY/);assert.ok(!refuses.out.includes('k-secret'));
  locked.close();locked.closeAllConnections();
  const silent=await run(dir,['--api',at.replace('127.0.0.1','localhost'),'--model','some']);plain(silent);assert.equal(silent.code,1);assert.match(silent.out,/nothing listens there\. Start the server/);
  const wrong=await run(dir,['--api','localhost:11434','--model','some']);plain(wrong);assert.match(wrong.out,/must begin with http/);
});
test('A configuration that is missing, a folder or broken is named with what is wrong, and nothing in it is repeated',async t=>{
  const dir=folder(t),missing=await run(dir,['--config','nowhere.json']);plain(missing);assert.equal(missing.code,2);assert.match(missing.out,/no configuration at nowhere\.json\. Check the path/);
  const own=await run(dir,['--config','.']);plain(own);assert.match(own.out,/is a folder/);
  for(const [body,place] of [['{\n  "api": {"key": sk-very-secret-key-of-the-owner}\n}','line 2, column 18'],['{"a":1,}','line 1, column 8'],['{"api":{"key":"sk-very-secret"','line 1, column 31']]){
    fs.writeFileSync(path.join(dir,'c.json'),body);const broken=await run(dir,['--config','c.json']);plain(broken);assert.equal(broken.code,2);
    assert.match(broken.out,/not valid JSON/);assert.ok(broken.out.includes(place),broken.out);assert.ok(!/secret|sk-/.test(broken.out),broken.out);
  }
});
test('An unknown flag is answered in one line that leads to --help',async t=>{
  const r=await run(folder(t),['--frehs','how']);plain(r);assert.equal(r.code,2);assert.match(r.out,/Unknown option '--frehs'\. aimmerse --help/);
  const v=await run(folder(t),['--model']);plain(v);assert.equal(v.code,2);assert.match(v.out,/argument missing\. aimmerse --help/);
});
test('A Node.js older than package.json allows is told so',()=>{
  for(const v of ['18.20.4','20.11.0','22.11.0'])assert.ok(tooOld(v),v);for(const v of ['22.12.0','22.13.1','23.0.0','24.1.0'])assert.ok(!tooOld(v),v);
  assert.match(told('20.11.0'),/needs Node\.js 22\.12 or newer; this is 20\.11\.0/);
});
