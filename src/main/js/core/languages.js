// What the server itself says, in each language it speaks. English is the
// reference; the translations live in resources/languages.json, apart from the code.
import fs from 'node:fs';
import {dirname} from 'node:path';
const table=JSON.parse(fs.readFileSync(new URL('../../resources/languages.json',import.meta.url),'utf8'));
// A language the screen can speak.
const known=language=>typeof language==='string'&&/^[a-z]{2}$/.test(language)&&Object.hasOwn(table,language);
const spoken=language=>known(language)?language:'en';
// The offered language a text is written in, as far as its script tells: the one it is thought to be in (hint) if that
// is written so, otherwise the first that is. The page has the same rule (webapp/languages.js).
function tongue(text,hint='en'){
  const count=re=>(String(text||'').match(re)||[]).length,kana=count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  const [n,own]=[[count(/\p{Script=Latin}/gu),Object.keys(table).filter(l=>!['ru','uk','zh','ja','ko'].includes(l))],[count(/\p{Script=Cyrillic}/gu),['ru','uk']],[2*count(/\p{Script=Hangul}/gu),['ko']],[2*(kana+count(/\p{Script=Han}/gu)),kana?['ja']:['zh','ja']]].reduce((a,b)=>b[0]>a[0]?b:a);
  return !n||own.includes(hint)?hint:own[0];
}
// The channel knows the language of its stream as a code, or by a line of the viewer (channel.js, say); page: the
// language of the page, taken where the line is written as that one is.
const streamed=(language,page)=>known(language)?language:tongue(/^the one the viewer wrote in: "([^]*)"$/.exec(language||'')?.[1],spoken(page));
// A language as the models are told it.
const nameOf=language=>new Intl.DisplayNames(['en'],{type:'language'}).of(spoken(language).replace('zh','zh-Hans'));
// The language the viewer has chosen for the page, kept in a file of its own; without a file, for this run only.
function keeper(file){
  let chosen=null;try{const kept=file&&JSON.parse(fs.readFileSync(file,'utf8')).language;if(known(kept))chosen=kept}catch{}
  return {get:()=>chosen,set(language){if(!known(language))return;chosen=language;if(file)try{fs.mkdirSync(dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify({language}))}catch{}}};
}
// A sentence with a count has a form for each kind of number its language tells apart.
const say=(language,key,values={})=>{
  const own=spoken(language),found=table[own][key]??table.en[key],said=typeof found==='string'?found:found[new Intl.PluralRules(own).select(values.count)]??found.other;
  return said.replace(/\{(\w+)\}/g,(whole,name)=>name in values?String(values[name]):whole);
};
// What a machine was built after is kept on the disk in English (creditOf in mechanisms.js). Its fixed words are said
// in the viewer's language; names and licences stay as they are.
const kinds={'a diagram':'diagram','a photograph':'photograph'},whose={' by ':'by',', author not named':'unnamed'};
const credit=(text,language)=>text===say('en','unreferenced')?say(language,'unreferenced')
  :String(text||'').replace(/(^After |, )(a diagram|a photograph)( by |, author not named)/g,(whole,start,kind,who)=>say(language,start===', '?'next':'after')+say(language,kinds[kind])+say(language,whose[who])).replaceAll('(see Commons)',()=>'('+say(language,'seeCommons')+')');
// The same kind of word in every language, such as the names of total rows.
const all=key=>Object.values(table).flatMap(t=>t[key]||[]);
export {say,credit,all,known,tongue,streamed,nameOf,keeper};
