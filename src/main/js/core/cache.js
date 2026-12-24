// Files from outside, kept on disk by their address, so that nothing is fetched
// twice, not even after a restart. The whole policy is here: what is used is
// kept, and when the folder grows over its limit, what was not used longest goes.
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {home} from './home.js';

function cache({folder=home('files'),most=500e6}={}){
  const under=new Map();let written=0;
  const nameOf=url=>join(folder,createHash('sha1').update(url).digest('hex'));
  function trim(){
    let all=[];try{all=fs.readdirSync(folder).map(f=>{const s=fs.statSync(join(folder,f));return {f,size:s.size,at:s.mtimeMs}})}catch{return}
    let size=all.reduce((n,x)=>n+x.size,0);if(size<=most)return;
    for(const x of all.sort((a,b)=>a.at-b.at)){if(size<=most*.8)break;try{fs.rmSync(join(folder,x.f));size-=x.size}catch{}}
  }
  // fetcher brings {data,type}. Two who want the same file at once share one download;
  // a failure is not remembered.
  function get(url,fetcher){
    if(under.has(url))return under.get(url);
    const work=(async()=>{
      const file=nameOf(url);
      try{const raw=fs.readFileSync(file),cut=raw.indexOf(10);if(cut>0){fs.utimes(file,new Date(),new Date(),()=>{});return {type:raw.toString('latin1',0,cut),data:raw.subarray(cut+1)}}}catch{}
      const got=await fetcher(url);
      try{
        fs.mkdirSync(folder,{recursive:true,mode:0o700});const part=file+'.'+process.pid+'.part';
        fs.writeFileSync(part,Buffer.concat([Buffer.from(got.type+'\n','latin1'),got.data]),{mode:0o600});fs.renameSync(part,file);
        if(++written%40===0)trim();
      }catch{}
      return got;
    })().finally(()=>under.delete(url));
    under.set(url,work);return work;
  }
  trim();
  // Whether it is here already; asking fetches nothing.
  const has=url=>fs.existsSync(nameOf(url));
  return {get,has,trim};
}
export {cache};
