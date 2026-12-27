// What somebody sees who starts aimmerse for the first time and lacks something: one or two plain sentences that say
// what happened and what to do, an exit code, no stack trace and no usage text pages long.
import './home.js';
import {program} from './program.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {execFile,spawn} from 'node:child_process';
import {codex,closing} from './closing.js';
import {tooOld,told} from '../../main/js/core/node.js';

const cli=path.join(import.meta.dirname,'..','..','main','js','cli.js');
const folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'flow-first-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true,maxRetries:5,retryDelay:100}));return d};
// An environment of its own: an empty home (Windows has another name for it), nothing on the PATH but what is given, no key
// of the owner's.
const around=(dir,bin)=>({PATH:[bin,...(process.platform==='win32'?[]:['/usr/bin','/bin'])].filter(Boolean).join(path.delimiter),HOME:dir,USERPROFILE:dir,AIMMERSE_CUT:'off'});
const run=(dir,args,{bin,env}={})=>new Promise(done=>execFile(process.execPath,[cli,'--no-open','--no-depth',...args],{cwd:dir,env:{...around(dir,bin),AIMMERSE_HOME:path.join(dir,'data'),...env},timeout:15000},
  (error,stdout,stderr)=>done({code:error?.killed?'still running':error?.code??0,out:(stdout+stderr).trim()})));
const plain=({out})=>{assert.ok(!/\n\s+at |node:internal|Usage:/.test(out),out);assert.ok(out.split('\n').length<=2,out)};
// A stand-in for the Codex CLI. account: what it answers when asked who is signed in; turn: how its answers end.
// closed: whether it tells that a thread has no environment, as Codex does.
function standIn(dir,{account,turn={status:'completed'},closed=true}={}){
  const file=path.join(dir,'codex'),script=path.join(dir,'server.cjs');
  program(file,script);
  fs.writeFileSync(script,`let n=0;const say=m=>console.log(JSON.stringify(m)),account=${JSON.stringify(account??null)};
require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l),threadId=m.params?.threadId;
  if(m.method==='account/read')return say(account?{id:m.id,result:account}:{id:m.id,error:{message:'unknown method'}});
  if(m.method==='thread/start')return say({id:m.id,result:{thread:{id:'t'+ ++n${closed?',environments:[]':''}}}});
  if(m.method==='turn/start'){say({id:m.id,result:{turn:{id:'u'}}});return say({method:'turn/completed',params:{threadId,turn:${JSON.stringify(turn)}}})}
  if(m.id!==undefined)say({id:m.id,result:{}})})`);
  return file;
}
test('Without a Codex CLI, with one that is not signed in, or one that cannot serve, the start ends with what to do',async t=>{
  const none=folder(t),none1=await run(none,[]);plain(none1);assert.equal(none1.code,1);assert.match(none1.out,/was not found\. Install it.*codex login.*start again/s);
  const out=folder(t);standIn(out,{account:{account:null,requiresOpenaiAuth:true}});
  const out1=await run(out,[],{bin:out});plain(out1);assert.equal(out1.code,1);assert.match(out1.out,/not signed in\. Sign in with: codex login/);
  const old=folder(t);fs.writeFileSync(path.join(old,'server.cjs'),'process.exit(2)');program(path.join(old,'codex'),path.join(old,'server.cjs'));
  const old1=await run(old,[],{bin:old});plain(old1);assert.equal(old1.code,1);assert.match(old1.out,/does not run\. Update Codex/);
});
test('A Codex that is signed in, needs no sign-in, or cannot tell is let through',async t=>{
  for(const account of [{account:{type:'chatgpt'},requiresOpenaiAuth:true},{account:null,requiresOpenaiAuth:false},undefined]){
    const m=codex.models({cli:standIn(folder(t),{account})});try{await m.check()}finally{m.close()}
  }
});
// The whole program with a stand-in Codex: it goes on air, or ends by itself. Nobody looks at the page, so nothing is asked.
const aired=(dir,args)=>new Promise(done=>{
  const child=spawn(process.execPath,[cli,'--no-open','--no-depth','--port','0',...args],{cwd:dir,env:around(dir,dir)});let out='',onAir=false;
  const hear=d=>{out+=d;if(/On air/.test(out)&&!onAir){onAir=true;setTimeout(()=>child.kill(),150)}};child.stdout.on('data',hear);child.stderr.on('data',hear);child.on('exit',code=>done({code,out:out.trim(),onAir}));
});
test('A Codex that cannot be held to closed threads stops the start and names the option; with it the channel goes on air, and what it keeps is private',async t=>{
  const dir=folder(t),account={account:{type:'chatgpt'},requiresOpenaiAuth:true};standIn(dir,{account,closed:false});
  const no=await aired(dir,['--data','kept']);plain(no);assert.ok(!no.onAir);assert.equal(no.code,1);assert.match(no.out,/does not let aimmerse close its tools \(.+\).*--llm.*--open-codex-threads/);
  const yes=await aired(dir,['--data','kept','--open-codex-threads']);assert.ok(yes.onAir,yes.out);assert.match(yes.out,/You allowed it with --open-codex-threads/);
  standIn(dir,{account});const good=await aired(dir,['--data','kept']);assert.ok(good.onAir,good.out);assert.ok(!/close its tools/.test(good.out));
  const help=await run(dir,['--help']);assert.match(help.out,/"extensions" in the configuration tunes the engine's abilities \(pictures,\nfacts, places, pages, maps, transit, weather\)/);assert.match(help.out,/"for":"<ability>","kind":"code" or\n"library".* for any of these abilities \(and data\)/);assert.ok(!/pictures\|facts\|places/.test(help.out));assert.ok(help.out.split('\n').every(l=>l.length<=80));assert.match(help.out,/--open-codex-threads\n[^-]*can then reach\s+your Codex tools/);
  const all=[path.join(dir,'kept'),...fs.readdirSync(path.join(dir,'kept'),{recursive:true}).map(f=>path.join(dir,'kept',f))];assert.ok(all.length>1);
  if(process.platform!=='win32')for(const f of all)assert.equal(fs.statSync(f).mode&0o077,0,f);assert.ok(!fs.existsSync(path.join(dir,'.cache')),'and all of it lies where --data says');
});
test('A sign-in refused while on air is told once, and is not taken for a fault of the threads',async t=>{
  const m=codex.models({cli:standIn(folder(t),{turn:{status:'failed',error:{message:'unexpected status 401 Unauthorized: https://api.example/x'}}})}),said=[],real=console.error;console.error=(...a)=>said.push(a.join(' '));
  try{const eye=m.role({name:'eye',system:'s',model:'m'});for(let i=0;i<3;i++)await assert.rejects(eye.ask('look'),/401/)}finally{console.error=real;m.close()}
  assert.equal(said.length,1);assert.match(said[0],/does not accept the sign-in.*codex login/);
});
test('Claude without credentials, and an endpoint that is wrong, silent or locked, are told apart',async t=>{
  const dir=folder(t),claude=await run(dir,['--llm','claude']);plain(claude);assert.equal(claude.code,1);assert.match(claude.out,/no sign-in and no key.*ant auth login.*ANTHROPIC_API_KEY/);
  const locked=closing(http.createServer((q,r)=>r.writeHead(401).end()).listen(0,'127.0.0.1'));await once(locked,'listening');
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
test('A configuration written by an editor of Windows is read: a byte-order mark, UTF-16 and its line ends',async t=>{
  const dir=folder(t),text='{\r\n  "entrypoints": {"pexels": false}\r\n}\r\n',file=path.join(dir,'c.json');
  for(const bytes of [Buffer.from('\ufeff'+text),Buffer.from('\ufeff'+text,'utf16le'),Buffer.from('\ufeff'+text,'utf16le').swap16()]){
    fs.writeFileSync(file,bytes);const r=await run(dir,['--config','c.json','--sources']);assert.equal(r.code,0,r.out);assert.match(r.out,/\(pexels\) \[switched off by the owner\]/);
  }
  fs.writeFileSync(file,'\ufeff{\r\n  "api": {"key": sk-very-secret-key-of-the-owner}\r\n}');const broken=await run(dir,['--config','c.json']);plain(broken);assert.match(broken.out,/line 2, column 18/);
});
test('An unknown flag is answered in one line that leads to --help',async t=>{
  const r=await run(folder(t),['--frehs','how']);plain(r);assert.equal(r.code,2);assert.match(r.out,/Unknown option '--frehs'\. aimmerse --help/);
  const v=await run(folder(t),['--model']);plain(v);assert.equal(v.code,2);assert.match(v.out,/argument missing\. aimmerse --help/);
});
test('A Node.js older than package.json allows is told so',()=>{
  for(const v of ['18.20.4','20.11.0','22.11.0'])assert.ok(tooOld(v),v);for(const v of ['22.12.0','22.13.1','23.0.0','24.1.0'])assert.ok(!tooOld(v),v);
  assert.match(told('20.11.0'),/needs Node\.js 22\.12 or newer; this is 20\.11\.0/);
});
