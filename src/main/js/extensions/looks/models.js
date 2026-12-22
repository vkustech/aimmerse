// Outlines without macOS. Where the system has no model of its own to lift a
// subject off its background, a small open one does it in the viewer's browser:
// U2-Net (the small version, Apache-2.0) on ONNX Runtime Web (MIT). Both are
// fetched once, on first need, into the data folder, and only as exactly the
// files named here: each is checked against its SHA-256 before it is kept or
// served. Nothing about the viewer is sent to get them.
//
// Depth, on every computer. A second small open model, Depth Anything V2 Small
// (Apache-2.0, the 8-bit build published by onnx-community, at one fixed
// revision), tells how far each part of a photograph is from the camera. It
// runs in the page the same way, on the same runtime, and is fetched and
// checked the same way.
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {home} from '../../core/home.js';
import {defaults} from '../../core/entrypoints.js';

// Where each file comes from is in the table of entry points (entrypoints.js): `from` names the source there.
const runtime={id:'onnx-runtime'};
const parts={
  'ort.wasm.min.js':{from:runtime,sha:'b8a78c408c40da65fdc8ba0846f7b2948e92a4c6d6b23cc8e4165e428ad95443',type:'text/javascript'},
  'ort-wasm-simd-threaded.mjs':{from:runtime,sha:'30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',type:'text/javascript'},
  'ort-wasm-simd-threaded.wasm':{from:runtime,sha:'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',type:'application/wasm'},
  'u2netp.onnx':{from:{id:'u2net'},sha:'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',type:'application/octet-stream'},
  'depth.onnx':{from:{id:'depth-anything'},sha:'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d',type:'application/octet-stream'}};
// What each ability needs: the runtime is shared.
const runs=['ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'];
const needs={outline:{files:[...runs,'u2netp.onnx'],telling:'Fetching the model that outlines subjects on this computer (20 MB, once)…',sorry:'Subjects will not be outlined for now: '},
  depth:{files:[...runs,'depth.onnx'],telling:'Fetching the model that gives photographs their depth, once: 27 MB from huggingface.co and its runtime from cdn.jsdelivr.net (--no-depth does without)…',sorry:'Photographs will stay flat for now: '}};
// fetcher: the guarded fetch the core gives, which knows only the hosts these models declared.
async function download(url,fetcher=fetch){
  const res=await fetcher(url,{redirect:'follow',signal:AbortSignal.timeout(180000)});
  if(!res.ok)throw Error(new URL(url).hostname+' answered '+res.status);
  return Buffer.from(await res.arrayBuffer());
}
// reach: the table of entry points with the owner's changes. A file whose source is switched off is not fetched:
// the ability then stays off, as after a failed download.
function outliner({folder=home('outline'),fetcher=download,say=text=>console.log(text),reach=defaults()}={}){
  const state={outline:{failedAt:-Infinity},depth:{failedAt:-Infinity}};
  const right=(name,data)=>createHash('sha256').update(data).digest('hex')===parts[name].sha;
  // True once all the files of an ability are here and are the right ones. A failure is tried again later, not at once.
  function gather(what){
    const s=state[what],need=needs[what];
    if(s.ready)return s.ready;
    if(Date.now()-s.failedAt<600000)return Promise.resolve(false);
    return s.ready=(async()=>{
      fs.mkdirSync(folder,{recursive:true});let told=false;
      // Nothing is fetched for an ability one of whose missing files comes from a source the owner switched off.
      const missing=need.files.filter(name=>{try{return !right(name,fs.readFileSync(join(folder,name)))}catch{return true}}),off=missing.map(name=>parts[name].from.id).find(id=>!reach.on(id));
      if(off)throw Error(reach.get(off).name+' is switched off by the owner');
      for(const name of missing){
        const p=parts[name],file=join(folder,name);
        if(!told){told=true;say(need.telling)}
        const data=await fetcher(reach.entry(p.from.id,'file',{file:name}));
        if(!right(name,data))throw Error(name+' is not the file that was expected');
        fs.writeFileSync(file+'.part',data);fs.renameSync(file+'.part',file);
      }
      return true;
    })().catch(error=>{s.ready=undefined;s.failedAt=Date.now();say(need.sorry+error.message);return false});
  }
  const prepare=()=>gather('outline'),prepareDepth=()=>gather('depth');
  return {prepare,prepareDepth,names:Object.keys(parts),
    file(name){if(!Object.hasOwn(parts,name))return null;try{const data=fs.readFileSync(join(folder,name));return right(name,data)?{data,type:parts[name].type}:null}catch{return null}}};
}
export {outliner,download};
