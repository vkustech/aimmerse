// Lifts subjects off their background with the model built into macOS. Nothing
// leaves the machine. Elsewhere, or without Swift, pictures simply stay whole.
import {spawn,execFile} from 'node:child_process';
import fs from 'node:fs';
import {join} from 'node:path';
import readline from 'node:readline';
import {home} from '../../../core/home.js';
function lifter({folder=home(),source=join(import.meta.dirname,'..','..','..','..','swift','lift.swift')}={}){
  const tool=join(folder,'lift');let child,ready;const waiting=[];
  function build(){
    return ready??=new Promise(resolve=>{
      if(process.platform!=='darwin')return resolve(false);
      try{if(fs.statSync(tool).mtimeMs>=fs.statSync(source).mtimeMs)return resolve(true)}catch{}
      fs.mkdirSync(folder,{recursive:true});
      execFile('/usr/bin/swiftc',['-O',source,'-o',tool],{timeout:120000},error=>resolve(!error));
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
    // Resolves to the share of the picture the subject takes, or null.
    async lift(input,output,part){
      if(!await build()||/[\t\n]/.test(input+output))return null;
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
