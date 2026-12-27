// A saved journey is sent to other people, so it may not repeat the owner's private instructions, which some writers
// are given along with every question (Codex adds the AGENTS.md of its home folder). Their files are read when a
// journey is being saved, compared in memory and forgotten: nothing of them is kept, printed or put into an error.
import {promises as fs} from 'node:fs';
import {fileURLToPath} from 'node:url';
import * as voices from './voices.js';
import * as mechanisms from '../extensions/builders/drivers/mechanisms.voices.js';
import {builderPrompt} from '../extensions/builders/drivers/solids.js';
const RUN=8;
// Languages written without spaces have no words to count: of them, SIGNS characters in a row are compared.
const SIGNS=24,unspaced=/[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Bopo}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}\p{scx=Tibt}]/u;
// Words alone: no case, no punctuation, no spaces. What is written as an escape inside a stored program is read as meant.
const words=text=>String(text).replace(/\\u([\da-f]{4})/gi,(m,h)=>String.fromCharCode(parseInt(h,16))).replace(/\\[nrt]/g,' ').normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[];
// The same words as one row of characters, where a space stands only between two words that need one. A stretch counts when
// at least half of it is such a script: a name or a number in another one belongs to the sentence round it.
function signsOf(w){
  const row=[];for(const one of w){const c=[...one];if(row.length&&!unspaced.test(row.at(-1))&&!unspaced.test(c[0]))row.push(' ');row.push(...c)}
  const out=[],own=row.map(c=>unspaced.test(c)?1:0);let n=0;
  for(let i=0;i<row.length;i++){n+=own[i]-(own[i-SIGNS]||0);if(i>=SIGNS-1&&n*2>=SIGNS)out.push(row.slice(i-SIGNS+1,i+1).join(''))}
  return out;
}
const runs=text=>{const w=words(text),out=new Set(signsOf(w));for(let i=0;i+RUN<=w.length;i++)out.add(w.slice(i,i+RUN).join(' '));return out};
// Everything a scene says, in order, as one text: a quotation may go on from one row or label to the next. What the
// viewer typed themselves is theirs to send.
function told(scene){
  const out=[],walk=v=>{if(typeof v==='string')out.push(v);else if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')Object.values(v).forEach(walk)};
  const {question,...rest}=scene;walk(rest);return out.join('\n');
}
// What the flow itself tells its writers: a sentence that the owner's file shares with it is no quotation.
const own=()=>[voices,mechanisms].flatMap(m=>Object.values(m)).concat(builderPrompt).filter(v=>typeof v==='string'||typeof v==='function').map(String);
// files: where the writer said such instructions lie. Gives a check of one scene, or null when there is nothing to compare.
async function quoting(files=[]){
  const secret=new Set();
  for(const file of files)try{
    const path=/^file:/.test(file)?fileURLToPath(file):file;
    if((await fs.stat(path)).isFile())for(const run of runs(await fs.readFile(path,'utf8')))secret.add(run);
  }catch{}
  if(!secret.size)return null;
  for(const text of own())for(const run of runs(text))secret.delete(run);
  return scene=>{for(const run of runs(told(scene)))if(secret.has(run))return true;return false};
}
export {quoting};
