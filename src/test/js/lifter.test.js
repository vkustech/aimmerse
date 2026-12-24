// The one place where this program has a picture decoded (looks/drivers/native.js): what is handed to the tool of the
// system. The tool is a stand-in, a small program that writes down what it was given; no picture is decoded here.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {lifter} from '../../main/js/extensions/looks/drivers/native.js';
const png=(w,h)=>{const b=Buffer.alloc(33);b.set([0x89,0x50,0x4e,0x47,13,10,26,10]);b.write('IHDR',12,'latin1');b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b};
const jpeg=(w,h)=>{const b=Buffer.alloc(80000);b.set([0xff,0xd8]);const i=4+0xff00;b.set([0xff,0xe2,0xff,0x00],2);b.set([0xff,0xc2,0,17,8],i);b.writeUInt16BE(h,i+5);b.writeUInt16BE(w,i+7);return b};
const webp=(w,h)=>{const b=Buffer.alloc(40);b.write('RIFF',0,'latin1');b.write('WEBPVP8X',8,'latin1');b.writeUIntLE(w-1,24,3);b.writeUIntLE(h-1,27,3);return b};
test('a picture that declares more than sixty million pixels, or no size, is never handed to the tool',{skip:process.platform!=='darwin'},async t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'aimmerse-lifter-')),log=join(dir,'log'),source=join(dir,'lift.swift');fs.writeFileSync(source,'');fs.writeFileSync(log,'');
  fs.writeFileSync(join(dir,'lift'),'#!/bin/sh\nwhile read -r line; do echo "$line" >> "'+log+'"; printf "ok\\t0.5\\n"; done\n',{mode:0o700});
  const one=lifter({folder:dir,source});t.after(()=>{one.close();fs.rmSync(dir,{recursive:true,force:true})});
  const lift=async(name,bytes)=>{const file=join(dir,name);fs.writeFileSync(file,bytes);return [await one.lift(file,file+'.mask.png'),fs.readFileSync(log,'utf8').includes(name)]};
  for(const [kind,make] of [['png',png],['jpg',jpeg],['webp',webp]]){
    assert.deepEqual(await lift('usual.'+kind,make(3840,2160)),[.5,true],kind);assert.deepEqual(await lift('most.'+kind,make(10000,6000)),[.5,true],kind);
    assert.deepEqual(await lift('vast.'+kind,make(16000,16000)),[null,false],kind+' of 256 million pixels');
  }
  assert.deepEqual(await lift('none.jpg',Buffer.from('not a picture')),[null,false]);assert.deepEqual(await lift('cut.png',png(5,5).subarray(0,18)),[null,false]);
});
