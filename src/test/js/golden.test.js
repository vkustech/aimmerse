import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {channel} from '../../main/js/core/channel.js';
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
  systems:{"build":"094dbb41373237a6,dd6269c90c86b7c2","closer":"c38395f3b29b0e7c","eye":"59f3af7e4bd82771","fix":"dd6269c90c86b7c2","hand":"5190ce9a1f65bf59","judge":"2a16deeffdfa012a","look":"58e616dca8af4deb","mind":"d561c813083bf5cb","scout+web":"29f29caa68a0ac98","shape":"8bbbcdf4ae50e282","solid":"b5633dc2d889b43d","study":"7b3d452f742dc26f","words":"ec310ba5245f0e9e"},
  printed:{"table":"2542d4021c46048d","registry":"54510335d3702eb9","answer":"31280bb294341a8d"}};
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
