import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {rows} from '../../main/js/core/rows.js';

// What a writer sends is read as it comes. A broken row costs itself and nothing after it.
const read=(text,piece=text.length)=>{
  const got=[],lost=[],r=rows({row:v=>got.push(v.n),bad:e=>lost.push(e.message)});
  for(let i=0;i<text.length;i+=piece)r.write(text.slice(i,i+piece));
  r.end();return {got,lost:lost.length};
};
const broken={
  'a line that ends inside a string':['{"n":1,"say":"Broken\n{"n":2}\n{"n":3}\n',[2,3]],
  'a quotation mark in the words between rows':['Here is a 5" screen:\n{"n":2}\n{"n":3}\n',[2,3]],
  'a quotation mark inside a sentence':['{"n":1,"say":"He said "hi","b":"x"}\n{"n":2}\n',[2]],
  'no closing brace':['{"n":1\n{"n":2}\n{"n":3}\n',[2,3]],
  'no closing brace, after a comma':['{"n":1,\n{"n":2}\n{"n":3}\n',[2,3]],
  'a name without its value':['{"n":1,"fig":\n{"n":2}\n{"n":3}\n',[2,3]],
  'an open list':['{"n":1,"items":[\n{"n":2}\n{"n":3}\n{"n":4}',[2,3,4]],
  'several open objects':['{"n":1,"a":{"b":{\n{"n":2}\n{"n":3}\n',[2,3]],
  'a word that is no value':['{"n":1,"a":tru}\n{"n":2}\n',[2]],
  'a list closed by a brace':['{"n":1,"l":[1,2}\n{"n":2}\n',[2]],
  'braces and brackets too many':['{"n":1}}}\n]{"n":2}{"n":3}\n',[1,2,3]],
  'a backslash at the very end':['{"n":1}\n{"n":2,"a":"x\\',[1]],
  'a broken row that is the last but one':['{"n":1,"a":\n{"n":2}',[2]]
};
for(const [what,[text,want]] of Object.entries(broken))test('The rows after a broken one are read: '+what,()=>{
  for(const piece of [1,3,text.length])assert.deepEqual(read(text,piece).got,want,'in pieces of '+piece);
  if(!/too many|between rows/.test(what))assert.equal(read(text).lost,1,'and the lost one is told, once');
});
test('A row may be written over several lines, with objects inside it',()=>{
  const laid=JSON.stringify({n:1,l:[{n:5},{n:6}],o:{n:7}},null,2);
  assert.deepEqual(read(laid+'\n{"n":2}').got,[1,2]);assert.deepEqual(read(laid.replace(/\n +/g,'\n')+'\n{"n":2}').got,[1,2]);
});
test('What one text left open does not spoil the next one',()=>{
  const got=[],r=rows({row:v=>got.push(v.n)});
  r.write('{"n":1,"say":"cut sho');r.end();r.write('{"n":2}\n');r.end();assert.deepEqual(got,[2]);
});
test('A row that its reader cannot take is told with what it was, and the next ones are read',()=>{
  const got=[],told=[],r=rows({row(v){if(v.n===1)throw Error('no');got.push(v.n)},bad:(error,source,value)=>told.push([error.message,value?.n])});
  r.write('{"n":1}\n{"n":2}\n');assert.deepEqual(got,[2]);assert.deepEqual(told,[['no',1]]);
});
test('Neither a long row nor a heap of open braces keeps the program busy',()=>{
  const time=(text)=>{const t=performance.now();read(text);return performance.now()-t};
  const long=JSON.stringify({n:1,...Object.fromEntries(Array.from({length:6000},(_,i)=>['k'+i,'v'.repeat(20)]))});
  assert.ok(time(long)<500);assert.ok(time('{"a":\n'.repeat(20000))<1500);assert.ok(time('{"a":[\n'+'{"b":1},\n'.repeat(20000))<1500);
});
