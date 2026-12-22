// Real geography. Relief comes from the open Terrain Tiles, everything people
// have drawn on the Earth from OpenStreetMap through OpenFreeMap. The page asks
// for tiles here; they are remembered on disk and never fetched twice.
import fs from 'node:fs';
import {join} from 'node:path';
import {home} from '../../core/home.js';
import {defaults} from '../../core/entrypoints.js';
import {headers,label} from '../../core/plain.js';
const spot=v=>Array.isArray(v)&&v.length>=2&&Number.isFinite(v[0])&&Number.isFinite(v[1])&&Math.abs(v[0])<=84&&Math.abs(v[1])<=180?[v[0],v[1]]:undefined;
function mapOf(raw){
  const at=spot(raw?.at);
  if(!at)return;
  const places=(Array.isArray(raw.places)?raw.places:[]).map(p=>({label:label(p?.[0]),at:spot([p?.[1],p?.[2]])})).filter(p=>p.label&&p.at).slice(0,10);
  const routes=(Array.isArray(raw.routes)?raw.routes:[]).map(r=>(Array.isArray(r)?r:[]).map(spot).filter(Boolean).slice(0,24)).filter(r=>r.length>1).slice(0,4);
  return {at,span:Number.isFinite(raw.span)?Math.min(20000,Math.max(.6,raw.span)):1000,places,routes};
}
// reach: the table of entry points with the owner's changes (entrypoints.js). A source switched off draws nothing, as a missing tile.
function tiles({folder=home('tiles'),fetcher=fetch,reach=defaults()}={}){
  const pending=new Map();let vector,kept=0;
  const planet=()=>vector??=fetcher(reach.entry('openfreemap','style'),{headers,signal:AbortSignal.timeout(9000)}).then(async r=>{
    // The style names where its tiles are; they must be on the tile server the table names.
    const url=(await r.json()).tiles?.[0],at=/^https:\/\/([^/]+)\/([\w/.-]+\{z\}\/\{x\}\/\{y\}\.pbf)$/.exec(url||'');
    if(!at||!reach.owns('openfreemap',at[1],'tiles'))throw Error('Unexpected tile address');
    return url;
  }).catch(error=>{vector=undefined;throw error});
  async function load(kind,z,x,y){
    const name=join(folder,kind+'-'+z+'-'+x+'-'+y);
    try{return fs.readFileSync(name)}catch{}
    if(!reach.on(kind==='relief'?'terrain':'openfreemap'))return Buffer.alloc(0);
    const url=kind==='relief'?reach.entry('terrain','tiles',{z,x,y}):(await planet()).replace('{z}',z).replace('{x}',x).replace('{y}',y);
    // A single lost tile would tear a hole in the land, so it is asked for again.
    let res;
    for(let attempt=0;;attempt++){
      res=await fetcher(url,{headers,signal:AbortSignal.timeout(9000),redirect:'error'}).catch(error=>attempt<2?null:Promise.reject(error));
      if(res&&(res.ok||res.status===404||res.status===204)||attempt===2)break;
      await res?.body?.cancel();await new Promise(r=>setTimeout(r,200+400*attempt));
    }
    if(res.status===404||res.status===204)return Buffer.alloc(0);
    if(!res.ok)throw Error('Map answered '+res.status);
    const data=Buffer.from(await res.arrayBuffer());
    if(data.length>6e6)throw Error('Map tile too large');
    try{
      fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(name,data);
      // Keep the shelf to a reasonable size: the oldest tiles leave first.
      if(++kept%60===0){const all=fs.readdirSync(folder).map(f=>({f,t:fs.statSync(join(folder,f)).mtimeMs})).sort((a,b)=>a.t-b.t);for(const {f} of all.slice(0,Math.max(0,all.length-900)))fs.unlinkSync(join(folder,f))}
    }catch{}
    return data;
  }
  return {
    valid:(kind,z,x,y)=>(kind==='relief'?z>=0&&z<=13:kind==='vector'&&z>=0&&z<=14)&&x>=0&&y>=0&&x<2**z&&y<2**z,
    get(kind,z,x,y){
      const key=[kind,z,x,y].join('/');
      if(!pending.has(key))pending.set(key,load(kind,z,x,y).finally(()=>pending.delete(key)));
      return pending.get(key);
    }
  };
}
export {mapOf,tiles,headers,label};
