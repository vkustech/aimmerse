// The tests ask nobody outside this computer. Every test file loads this through home.js: the global fetch and the request
// functions of http and https refuse any other host, naming the file and the host. A test whose subject asks somebody puts
// its own stand-in over them (nobody() and unanswered() below are the plainest) and takes it off again, which brings the
// refusal back. A refusal that is no test's subject (expected() below) fails the file, also where the program lived with it.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import {EventEmitter} from 'node:events';
import {basename} from 'node:path';
import {syncBuiltinESMExports} from 'node:module';
const file=basename(process.argv[1]||''),near=host=>/^(localhost|.+\.localhost|127(\.\d+){3}|\[?::1\]?)$/i.test(host);
// What asks is often meant to live without an answer and says nothing of the refusal: so the file tells of it when it ends,
// and has failed.
const refused=new Set(),awaited=new Set();
// Hosts whose refusal is the subject of a test.
export const expected=(...hosts)=>{for(const h of hosts)awaited.add(h)};
function refuse(host){refused.add(host);return Error(file+' asked '+host+': a test reaches nothing but this computer; give it a stand-in')}
function hostOf(target,options){
  const from=typeof target==='string'?new URL(target):target||{},o=options&&typeof options==='object'?options:{};
  if(o.socketPath||from.socketPath)return 'localhost';
  return String(o.hostname||o.host||from.hostname||from.host||'localhost').replace(/^([^:[\]]+):\d+$/,'$1');
}
// Only the tests themselves are shut in: the page's runs and other programs that use home.js go on as they are.
// Run in one process (--test-isolation=none), the files are not what was started; the runner's own switch tells then.
if(/\.test\.m?js$/.test(file)||process.execArgv.some(a=>/^--test(=|$)/.test(a))){
  const real=globalThis.fetch,look=dns.lookup;
  globalThis.fetch=async(target,options)=>{const u=new URL(target?.url??target);if(/^https?:$/.test(u.protocol)&&!near(u.hostname))throw refuse(u.hostname);return real(target,options)};
  // A test that has put its own dns.lookup in place says itself where a name leads: what is done with that is its subject.
  for(const lib of [http,https])for(const name of ['request','get']){const ask=lib[name];lib[name]=(target,options,...more)=>{const host=hostOf(target,options);if(!near(host)&&dns.lookup===look)throw refuse(host);return ask.call(lib,target,options,...more)}}
  syncBuiltinESMExports();
  process.on('exit',()=>{const list=[...refused].filter(h=>!awaited.has(h));if(!list.length)return;process.exitCode||=1;console.error(file+' was kept from asking '+list.join(', ')+': give it a stand-in (src/test/js/shut.js)')});
}
// Services that all answer, and know nothing: for tests whose subject asks one on the way and does not care what it says.
export const nobody=()=>{const was=globalThis.fetch;globalThis.fetch=async()=>new Response('{}',{headers:{'content-type':'application/json'}});return ()=>{globalThis.fetch=was}};
// Pages of the open web that do not answer (they are read through https.get, not fetch).
export const unanswered=()=>{const was=https.get;https.get=()=>{const req=new EventEmitter();req.destroy=()=>req;req.setTimeout=()=>req;queueMicrotask(()=>req.emit('error',Error('no answer')));return req};syncBuiltinESMExports();return ()=>{https.get=was;syncBuiltinESMExports()}};
