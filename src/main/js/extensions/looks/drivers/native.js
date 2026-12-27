// Lifts subjects off their background with the model built into macOS. Nothing
// leaves the machine. Elsewhere, or without Swift, a small model in the page does it instead (models.js).
import {spawn,execFile} from 'node:child_process';
import fs from 'node:fs';
import {join} from 'node:path';
import readline from 'node:readline';
import {home} from '../../../core/home.js';
// The one place where this program has a picture decoded: the page and the writers open the others themselves. A small
// file may say it is a wall of pixels, at four bytes each, so its declared size is read first, and one above this bound,
// the same as for the originals of close views (pictures/closer.js), or one that states no size, is not opened.
const VAST=60e6;
function pixels(file){
  try{
    const b=fs.readFileSync(file);
    if(b[0]===0x89&&b.toString('latin1',1,4)==='PNG')return b.readUInt32BE(16)*b.readUInt32BE(20);
    if(b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'){
      const k=b.toString('latin1',12,16),n=k==='VP8L'?b.readUInt32LE(21):0;
      return k==='VP8X'?(1+b.readUIntLE(24,3))*(1+b.readUIntLE(27,3)):k==='VP8 '?(b.readUInt16LE(26)&0x3fff)*(b.readUInt16LE(28)&0x3fff):k==='VP8L'?(1+(n&0x3fff))*(1+(n>>14&0x3fff)):NaN;
    }
    if(b[0]===0xff&&b[1]===0xd8)for(let i=2;i+9<b.length;){if(b[i]!==0xff||b[i+1]===0xff){i++;continue}const m=b[i+1];if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m))return b.readUInt16BE(i+5)*b.readUInt16BE(i+7);i+=2+b.readUInt16BE(i+2)}
  }catch{}
  return NaN;
}
// platform, ask: the system and how one of its programs is run (tests give their own).
function lifter({platform=process.platform,ask=execFile,folder=home(),source=join(import.meta.dirname,'..','..','..','..','swift','lift.swift')}={}){
  const tool=join(folder,'lift');let child,ready,why;const waiting=[];
  function build(){
    return ready??=new Promise(resolve=>{
      if(platform!=='darwin')return resolve(false);
      const no=text=>{why=text+' A small model in the page lifts subjects off their backgrounds instead.';resolve(false)};
      try{if(fs.statSync(tool).mtimeMs>=fs.statSync(source).mtimeMs)return resolve(true)}catch{}
      try{fs.mkdirSync(folder,{recursive:true})}catch(error){return no('Nothing can be written to '+folder+' ('+error.code+').')}
      // Every Mac has a /usr/bin/swiftc; without the command line tools it only opens a window that offers to install them.
      ask('/usr/bin/xcode-select',['-p'],{timeout:10000},error=>{
        if(error)return no('This Mac has no Swift compiler; xcode-select --install brings one.');
        ask('/usr/bin/swiftc',['-O',source,'-o',tool],{timeout:120000},error=>error?no('The Swift compiler of this Mac could not build the tool that lifts subjects ('+(error.killed?'it took too long':'swiftc ended with '+error.code)+').'):resolve(true));
      });
    });
  }
  function start(){
    if(child)return;
    child=spawn(tool,[],{stdio:['pipe','pipe','ignore']});
    const stop=()=>{child=null;for(const w of waiting.splice(0))w(null)};
    child.on('error',stop);child.on('exit',stop);child.stdin.on('error',()=>{});
    readline.createInterface({input:child.stdout}).on('line',line=>waiting.shift()?.(line));
  }
  return {build,
    // Why this Mac cannot do it itself; undefined where it can, and on other systems, where nobody expects it to.
    get why(){return why},
    // Resolves to the share of the picture the subject takes, or null.
    async lift(input,output,part){
      if(!await build()||/[\t\n]/.test(input+output)||!(pixels(input)<=VAST))return null;
      start();
      const line=await new Promise(resolve=>{waiting.push(resolve);child.stdin.write(input+'\t'+output+(part?'\t'+part.join(','):'')+'\n')});
      const share=Number(/^ok\t([\d.e-]+)/.exec(line||'')?.[1]);
      return share>.02&&share<(part?.97:.9)?share:null;
    },
    close(){child?.kill()}};
}
export {lifter};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='native',kind='library',calls={lifter};
export const declares=[];
