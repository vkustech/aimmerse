// What is kept without anybody asking for it has an end: each folder here has a size and an age past which its files go,
// the oldest first, at the start and once an hour. Pictures and map tiles keep their own limits (cache.js, tiles.js).
import fs from 'node:fs';
import {join} from 'node:path';
import {home} from './home.js';
const DAY=864e5;
// A saved journey is the viewer's own, and the largest takes 120 MB: many of them, for half a year. A machine takes minutes
// of a model to build and a few dozen KB to keep, and its file is touched whenever it is shown: it goes a year after it was
// last seen. What it was built after (refs) is fetched again in a second. Numbers and lines are not read past their days.
const CAPS={
  journeys:{most:1000e6,days:180},
  mechanisms:{most:100e6,days:365},
  'mechanisms/refs':{most:100e6,days:30},
  data:{most:50e6,days:30},
  transit:{most:100e6,days:30}
};
const filesOf=folder=>{
  let names=[];try{names=fs.readdirSync(folder)}catch{}
  return names.flatMap(f=>{try{const path=join(folder,f),s=fs.lstatSync(path);return s.isFile()?[{path,size:s.size,at:s.mtimeMs}]:[]}catch{return []}});
};
// Deletes the files of one folder that are too old, then the oldest until the rest fits; its folders are left alone.
// Gives how many went.
function trim(folder,{most=Infinity,days=Infinity,now=Date.now()}={}){
  const all=filesOf(folder).sort((a,b)=>a.at-b.at);let size=all.reduce((n,f)=>n+f.size,0),gone=0;
  for(const f of all){
    if(now-f.at<=days*DAY&&size<=most)break;
    // One that is in use (Windows) goes the next time.
    try{fs.rmSync(f.path,{force:true});size-=f.size;gone++}catch{}
  }
  return gone;
}
// Every folder of the table; keep: the days numbers are kept, where the owner has set them. Gives what went, by folder.
function tidy({keep=CAPS.data.days,now}={}){
  return Object.fromEntries(Object.entries(CAPS).map(([name,cap])=>[name,trim(home(...name.split('/')),{...cap,...(name==='data'?{days:keep}:{}),...(now?{now}:{})})]));
}
// How much lies in folders and files, and how to empty them: their files only.
const sizeOf=(...paths)=>paths.map(p=>{try{const s=fs.statSync(p);return s.isFile()?[{size:s.size}]:filesOf(p)}catch{return []}}).flat().reduce((n,f)=>({files:n.files+1,bytes:n.bytes+f.size}),{files:0,bytes:0});
const emptied=(...folders)=>{for(const f of folders.flatMap(filesOf))try{fs.rmSync(f.path,{force:true})}catch{}};
export {CAPS,trim,tidy,sizeOf,emptied};
