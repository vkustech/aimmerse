import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {channel} from './closing.js';
import {describe,configure} from '../../main/js/core/entrypoints.js';
import {extensionsOf} from '../../main/js/core/extensions.js';

// The instructions the writing models get, and what is printed for the owner, pinned byte for byte: moving the code
// around must not change a word of them. A change of the words themselves updates these hashes on purpose.
const hash=t=>createHash('sha256').update(String(t)).digest('hex').slice(0,16);
function systems(){
  const seen={};
  const models={close(){},role:spec=>{const k=spec.name+(spec.web?'+web':'');(seen[k]??=[]).push(typeof spec.system==='function'?spec.system():spec.system);return {warm(){},ask:async()=>'',forget(){},retune(){}}}};
  const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish(){},brands:async()=>null});c.close();
  return Object.fromEntries(Object.entries(seen).sort().map(([k,v])=>[k,v.map(hash).join(',')]));
}
const golden={
  systems:{"build":"2cd552ca0ce7e6c6,ead54537cd7dde45","closer":"f83d7f3cb6ba2a90","eye":"c46ae9d73fde49f2","hand":"c774d0f295c2ce7d","judge":"2a16deeffdfa012a","look":"58e616dca8af4deb","mind":"e5ccc44a0efa886b","scout+web":"4807f43ced05548d","shape":"35c52c89df83ddcb","solid":"91a8c9f1763af2e8","study":"7b3d452f742dc26f","words":"ec310ba5245f0e9e"},
  printed:{"table":"b628edbac57c51aa","registry":"f246a30ca8438734","answer":"5c9f14cc269e4f37"}};
test('the instructions to every model are exactly as they were',()=>{
  const now=systems();
  if(process.env.GOLDEN_PRINT)console.log(JSON.stringify(now));
  assert.deepEqual(now,golden.systems);
});
test('what is printed for the owner is exactly as it was',()=>{
  const now={table:hash(describe()),registry:hash(extensionsOf(configure()).describe()),answer:hash(JSON.stringify(extensionsOf(configure()).answer()))};
  if(process.env.GOLDEN_PRINT)console.log(JSON.stringify(now));
  assert.deepEqual(now,golden.printed);
});
