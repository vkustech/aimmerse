// Maps: relief and everything people have drawn on the Earth, as tiles for the maps on the screen, and the map a
// step may carry. Its drivers fetch tiles only by their coordinates and keep them on disk; nothing about the viewer goes.
import * as openfreemap from './drivers/openfreemap.js';
import * as terrain from './drivers/terrain.js';
import {tiles as builtIn} from './tiles.js';
import {registryOf} from '../../core/contract.js';
export {mapOf,label} from './tiles.js';
const drivers=[openfreemap,terrain],LARGEST=6e6,HELD=64e6;
// Tiles from the drivers in the owner's order where the owner has one of their own code, else from the built-in ones.
// What a driver of code drew is kept for this run only, never among the built-in tiles on disk: its code may change.
export function tiles(o={}){
  const base=builtIn(o),held=new Map(),pending=new Map();let size=0;
  async function ask(own,key,kind,z,x,y){
    let blank=false,found;
    const usual=async()=>{const data=await base.get(kind,z,x,y);blank=!data.length;return data};
    try{found=await own.serve('maps',{kind,z,x,y},{},{[kind==='relief'?'terrain':'openfreemap']:usual})}
    // Nothing is drawn there by the built-in source: that stands, whatever befell the other driver.
    catch(error){if(!blank)throw error}
    if(!found)return Buffer.alloc(0);
    if(found.by){held.set(key,found.value);size+=found.value.length;for(const [k,v] of held){if(size<=HELD)break;held.delete(k);size-=v.length}}
    return found.value;
  }
  return {valid:base.valid,get(kind,z,x,y){
    const own=registryOf(o.reach);if(!own?.guests('maps').length)return base.get(kind,z,x,y);
    const key=[kind,z,x,y].join('/');if(held.has(key))return Promise.resolve(held.get(key));
    if(!pending.has(key))pending.set(key,ask(own,key,kind,z,x,y).finally(()=>pending.delete(key)));
    return pending.get(key);
  }};
}
// A vector tile is a list of layers (field 3) and nothing else: walked to its end without reading what is in them.
function layered(d){
  const varint=at=>{let v=0,shift=1;for(let i=0;i<5&&at<d.length;i++){const b=d[at++];v+=(b&127)*shift;if(b<128)return [v,at];shift*=128}return [-1,at]};
  for(let at=0;at<d.length;){if(d[at++]!==0x1a)return false;const [length,next]=varint(at);if(length<0||next+length>d.length)return false;at=next+length}
  return true;
}
function check(answer,{kind}){
  if(answer===null||answer===undefined)return null;
  const d=Buffer.isBuffer(answer)?answer:ArrayBuffer.isView(answer)?Buffer.from(answer.buffer,answer.byteOffset,answer.byteLength):answer instanceof ArrayBuffer?Buffer.from(answer):null;
  if(!d)throw Error('a tile must be bytes: a Buffer, a Uint8Array or an ArrayBuffer');
  if(!d.length)return null;
  if(d.length>LARGEST)throw Error('a tile must have at most '+LARGEST/1e6+' MB; it has '+(d.length/1e6).toFixed(1));
  if(kind==='relief'){
    if(d.length<33||d.subarray(0,8).toString('latin1')!=='\x89PNG\r\n\x1a\n'||d.toString('latin1',12,16)!=='IHDR')throw Error('a relief tile must be a PNG');
    if(d.readUInt32BE(16)!==256||d.readUInt32BE(20)!==256)throw Error('a relief tile must be 256 by 256 pixels; it is '+d.readUInt32BE(16)+' by '+d.readUInt32BE(20));
  }else{
    if(d[0]===0x1f&&d[1]===0x8b)throw Error('a vector tile must be unpacked; it is still gzip');
    if(!layered(d))throw Error('a vector tile must be a Mapbox Vector Tile (layers in protobuf)');
  }
  return d;
}
export default {id:'maps',purpose:'Relief and everything drawn on the Earth, as tiles for the maps on the screen.',interface:{tile:'kind,z,x,y -> bytes'},settings:{},
  usage:{needs:{},steps:{map:'mapOf in tiles.js: at, span (0.6-20000 km), places (10), routes (4)'},text:['voices.hand: the map paragraph']},drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['openfreemap','terrain'],library:[]},
  // What an owner's driver of code answers (core/contract.js). One view of a map takes dozens of tiles.
  code:{call:'tile',takes:'`{kind,z,x,y}`: kind is `"relief"` (z 0-13) or `"vector"` (z 0-14)',
    gives:'bytes, at most 6 MB: for relief a PNG of 256 by 256 pixels in the Terrarium encoding, for vector an unpacked Mapbox Vector Tile in the OpenMapTiles schema',check,most:20000}};
