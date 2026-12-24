// What was looked up, kept on disk by what was asked, so that the same numbers are not asked for twice: statistics
// change slowly. "Nothing known" and an answer that is not whole (partial) are remembered for ten minutes, a failure for one: the
// writer is told that the same need may be answered a minute later (channel.js, look4).
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {home} from '../../core/home.js';
const memory=new Map(),pending=new Map(),DAY=864e5,BRIEFLY=6e5,FAILED=6e4,MOST=60;
// make() brings the value. Two who ask for the same at once share one question. wait: how long this asker stands in
// line; the question itself goes on, and what it brings is there for the next one. failed: how long a failure is remembered.
async function kept(key,make,{days=30,folder=home('data'),memory:memo=memory,signal,wait=20000,failed=FAILED}={}){
  const file=join(folder,createHash('sha1').update(key).digest('hex').slice(0,20)+'.json'),job=folder+'|'+key;
  const put=(value,until,error)=>{memo.delete(key);memo.set(key,{value,until,error});if(memo.size>MOST)memo.delete(memo.keys().next().value)};
  const had=memo.get(key);if(had&&Date.now()<had.until){if(had.error)throw Error(had.error);return had.value}
  try{const {at,value}=JSON.parse(fs.readFileSync(file,'utf8'));if(value&&Date.now()-at<days*DAY){put(value,at+days*DAY);return value}}catch{}
  if(!pending.has(job)){
    const work=(async()=>{
      try{
        const value=await make()??null;put(value,Date.now()+(value&&!value.partial?days*DAY:BRIEFLY));
        if(value&&!value.partial)try{fs.mkdirSync(folder,{recursive:true});const part=file+'.'+process.pid+'.part';fs.writeFileSync(part,JSON.stringify({at:Date.now(),value}));fs.renameSync(part,file)}catch{}
        return value;
      }catch(error){
        // Whoever asked may simply have left: that says nothing about the service.
        if(!signal?.aborted)put(null,Date.now()+failed,error.message);throw error;
      }
    })().finally(()=>pending.delete(job));
    work.catch(()=>{});pending.set(job,work);
  }
  signal?.throwIfAborted();
  let done;const late=new Promise((_,no)=>{const t=setTimeout(()=>no(Error('no answer in time')),wait),left=()=>no(Error('No longer needed'));signal?.addEventListener('abort',left,{once:true});done=()=>{clearTimeout(t);signal?.removeEventListener('abort',left)}});
  try{return await Promise.race([pending.get(job),late])}finally{done()}
}
// One spelling of a name for comparing: case, accents and punctuation do not count.
const fold=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export {kept,fold};
