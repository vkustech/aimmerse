// Outlines without macOS. Where the system has no model of its own to lift a
// subject off its background, a small open one does it in the viewer's browser:
// U2-Net (the small version, Apache-2.0) on ONNX Runtime Web (MIT). Both are
// fetched once, on first need, into the data folder, and only as exactly the
// files named here: each is checked against its SHA-256 before it is kept or
// served. Nothing about the viewer is sent to get them.
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {home} from './home.js';

const runtime='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const parts={
  'ort.wasm.min.js':{from:runtime+'ort.wasm.min.js',sha:'b8a78c408c40da65fdc8ba0846f7b2948e92a4c6d6b23cc8e4165e428ad95443',type:'text/javascript'},
  'ort-wasm-simd-threaded.mjs':{from:runtime+'ort-wasm-simd-threaded.mjs',sha:'30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',type:'text/javascript'},
  'ort-wasm-simd-threaded.wasm':{from:runtime+'ort-wasm-simd-threaded.wasm',sha:'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',type:'application/wasm'},
  'u2netp.onnx':{from:'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',sha:'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',type:'application/octet-stream'}};
async function download(url){
  const res=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(180000)});
  if(!res.ok)throw Error(new URL(url).hostname+' answered '+res.status);
  return Buffer.from(await res.arrayBuffer());
}
function outliner({folder=home('outline'),fetcher=download,say=text=>console.log(text)}={}){
  let ready,failedAt=-Infinity;
  const right=(name,data)=>createHash('sha256').update(data).digest('hex')===parts[name].sha;
  // True once all four files are here and are the right ones. A failure is tried again later, not at once.
  function prepare(){
    if(ready)return ready;
    if(Date.now()-failedAt<600000)return Promise.resolve(false);
    return ready=(async()=>{
      fs.mkdirSync(folder,{recursive:true});let told=false;
      for(const [name,p] of Object.entries(parts)){
        const file=join(folder,name);
        try{if(right(name,fs.readFileSync(file)))continue}catch{}
        if(!told){told=true;say('Fetching the model that outlines subjects on this computer (20 MB, once)…')}
        const data=await fetcher(p.from);
        if(!right(name,data))throw Error(name+' is not the file that was expected');
        fs.writeFileSync(file+'.part',data);fs.renameSync(file+'.part',file);
      }
      return true;
    })().catch(error=>{ready=undefined;failedAt=Date.now();say('Subjects will not be outlined for now: '+error.message);return false});
  }
  return {prepare,names:Object.keys(parts),
    file(name){if(!Object.hasOwn(parts,name))return null;try{const data=fs.readFileSync(join(folder,name));return right(name,data)?{data,type:parts[name].type}:null}catch{return null}}};
}
export {outliner};
