// Where Flow keeps what it learns between runs: the private address, the last
// steps, pictures and maps already fetched, machines already built. Never in
// the package itself, which may be read-only once installed.
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
let dir=null;const shut=new Set();
const fallback=()=>process.env.AIMMERSE_HOME||join(process.env.XDG_CACHE_HOME||join(homedir(),'.cache'),'aimmerse');
// What is kept tells what somebody watched and asked, so other accounts of this computer get none of it: folders are
// 0700 and files 0600 (a program built here keeps its x), also those that an earlier version made wider. Only names the
// flow uses are touched: the owner may point --data at a folder that holds more than this.
const OWN=/^(address|(last|look|library|words|language|interests)[\w-]*\.json(\..*)?|files|depth|tiles|transit|mechanisms|outline|journeys|asked|codex|data|cut.*|lift.*)$/;
function close(path){
  let s;try{s=fs.lstatSync(path)}catch{return}
  // A link leads to something that is not the flow's to change.
  if(s.isSymbolicLink()||!s.isDirectory()&&!s.isFile())return;
  if(s.isDirectory())try{for(const name of fs.readdirSync(path))close(join(path,name))}catch{}
  if(s.mode&0o077)try{fs.chmodSync(path,s.mode&0o700)}catch{}
}
// Windows has no modes: there the owner is told what that means instead (privacy in system.js).
function secure(folder){
  if(shut.has(folder)||process.platform==='win32')return;shut.add(folder);
  try{
    fs.mkdirSync(folder,{recursive:true,mode:0o700});const s=fs.statSync(folder),whole=resolve(folder),user=resolve(homedir());
    // A folder that is not the flow's alone stays as open as it is: the viewer's home, whatever holds it, a shared /tmp.
    if(s.mode&0o077&&s.uid===process.getuid()&&!(s.mode&0o1000)&&whole!==user&&!user.startsWith(whole==='/'?whole:whole+'/'))fs.chmodSync(folder,0o700);
    for(const name of fs.readdirSync(folder))if(OWN.test(name))close(join(folder,name));
  }catch{}
}
const home=(...parts)=>{dir??=fallback();secure(dir);return join(dir,...parts)};
home.use=folder=>{dir=folder||fallback()};
export {home};
