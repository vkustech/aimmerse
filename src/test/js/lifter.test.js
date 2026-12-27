// The one place where this program has a picture decoded (looks/drivers/native.js): what is handed to the tool of the
// system. The tool is a stand-in, a small program that writes down what it was given; no picture is decoded here. And who is chosen to lift.
import {nowhere} from './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {lifter} from '../../main/js/extensions/looks/drivers/native.js';
const png=(w,h)=>{const b=Buffer.alloc(33);b.set([0x89,0x50,0x4e,0x47,13,10,26,10]);b.write('IHDR',12,'latin1');b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b};
const jpeg=(w,h)=>{const b=Buffer.alloc(80000);b.set([0xff,0xd8]);const i=4+0xff00;b.set([0xff,0xe2,0xff,0x00],2);b.set([0xff,0xc2,0,17,8],i);b.writeUInt16BE(h,i+5);b.writeUInt16BE(w,i+7);return b};
const webp=(w,h)=>{const b=Buffer.alloc(40);b.write('RIFF',0,'latin1');b.write('WEBPVP8X',8,'latin1');b.writeUIntLE(w-1,24,3);b.writeUIntLE(h-1,27,3);return b};
test('a picture that declares more than sixty million pixels, or no size, is never handed to the tool',{skip:process.platform==='win32'&&'the stand-in for the tool is a shell script'},async t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'aimmerse-lifter-')),log=join(dir,'log'),source=join(dir,'lift.swift');fs.writeFileSync(source,'');fs.writeFileSync(log,'');
  fs.writeFileSync(join(dir,'lift'),'#!/bin/sh\nwhile read -r line; do echo "$line" >> "'+log+'"; printf "ok\\t0.5\\n"; done\n',{mode:0o700});
  const one=lifter({platform:'darwin',folder:dir,source});t.after(()=>{one.close();fs.rmSync(dir,{recursive:true,force:true})});
  const lift=async(name,bytes)=>{const file=join(dir,name);fs.writeFileSync(file,bytes);return [await one.lift(file,file+'.mask.png'),fs.readFileSync(log,'utf8').includes(name)]};
  for(const [kind,make] of [['png',png],['jpg',jpeg],['webp',webp]]){
    assert.deepEqual(await lift('usual.'+kind,make(3840,2160)),[.5,true],kind);assert.deepEqual(await lift('most.'+kind,make(10000,6000)),[.5,true],kind);
    assert.deepEqual(await lift('vast.'+kind,make(16000,16000)),[null,false],kind+' of 256 million pixels');
  }
  assert.deepEqual(await lift('none.jpg',Buffer.from('not a picture')),[null,false]);assert.deepEqual(await lift('cut.png',png(5,5).subarray(0,18)),[null,false]);
});
test('only a Mac with a Swift compiler lifts by itself; another Mac says why not and what brings it, other systems say nothing',async t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'aimmerse-lifter-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const on=async(platform,answers,folder=join(dir,'data'))=>{const asked=[],one=lifter({platform,folder,ask:(program,args,o,done)=>{asked.push(program);queueMicrotask(()=>done(answers[asked.length-1]))}});return [await one.build(),asked,one.why]};
  for(const platform of ['linux','win32'])assert.deepEqual(await on(platform,[]),[false,[],undefined]);
  assert.deepEqual(await on('darwin',[null,null]),[true,['/usr/bin/xcode-select','/usr/bin/swiftc'],undefined]);
  const [no,asked,why]=await on('darwin',[Object.assign(Error('x'),{code:2})]);
  assert.equal(no,false);assert.deepEqual(asked,['/usr/bin/xcode-select'],'swiftc would open a window');assert.match(why,/no Swift compiler; xcode-select --install brings one\. A small model in the page/);
  assert.match((await on('darwin',[null,Object.assign(Error('x'),{code:1})]))[2],/swiftc ended with 1/);assert.match((await on('darwin',[null,Object.assign(Error('x'),{killed:true})]))[2],/took too long/);
  const shut=await on('darwin',[],nowhere);assert.deepEqual(shut.slice(0,2),[false,[]]);assert.match(shut[2],/Nothing can be written to/);
});
