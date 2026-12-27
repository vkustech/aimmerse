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
// It names one always, for the page to mark a line with; where a wrong one would change what is said, ask written().
// A line in a language that is told apart and not offered (see signs) is named by the reference, English: calling it by the
// offered language of its script would take one language for another, and the hint is no better a guess.
function tongue(text,hint='en'){
  const [n,own]=scriptOf(text);return !n?hint:foreign(text)?'en':own.includes(hint)&&known(hint)?hint:own.find(known);
}
// Whether a text may be in this offered language: its script is that of the language, and nothing shows it to be in another
// one that is not offered. A text without letters may be in any.
const fits=(text,language)=>known(language)&&tongue(text,language)===language&&!foreign(text);
// How many letters of its main script a text has, and which languages written in it are told apart.
function scriptOf(text){
  const count=re=>(String(text||'').match(re)||[]).length,kana=count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  return [[count(/\p{Script=Latin}/gu),Object.keys(table).filter(l=>!['ru','zh','ja','ko'].includes(l))],[count(/\p{Script=Cyrillic}/gu),['ru','uk']],[2*count(/\p{Script=Hangul}/gu),['ko']],[2*(kana+count(/\p{Script=Han}/gu)),kana?['ja']:['zh','ja']]].reduce((a,b)=>b[0]>a[0]?b:a);
}
// Small words by which languages of one script are told apart; in Cyrillic and Chinese single letters tell as well. Not in
// Latin: there they come with names (El Niño, São Paulo).
// Ukrainian (uk) is told apart and not offered: without its signs every line in it would pass for Russian, the page would
// switch to Russian and the models would be told to write it. So told, the line is in no offered language, and the models
// hear what they hear of any such line: to answer in the one the viewer wrote in.
const signs={
  en:'the of and is are was were how what why who when where which do does did to on with for from about my it this that has have can will work works',es:'el los las del y es son cómo qué por para con una un en su al más dónde quién cuándo cuál',
  pt:'o os as do da dos das e é como que por para com uma um em no na ao mais onde quem quando',fr:'le les des du de et est sont comment pourquoi que qui avec une un dans en sur pour où quand au aux ce cette',
  de:'der die das den dem des und ist sind wie was warum wer wo wann ein eine einen im in mit von zu für auf nicht zeig mir es hat kann gibt wird funktioniert',it:'il lo gli di del della dei e è sono come che perché chi con una un in per nel dove quando più',
  nl:'de het een en is zijn hoe wat waarom wie waar van in op met voor te niet dat die heeft kan wordt werkt',pl:'i w z na jest są jak co dlaczego kto gdzie kiedy się do nie to ze dla od pokaż działa',tr:'ve bir bu ne nasıl neden kim nerede için ile mi mı en çok var nasıl çalışır',
  ru:'и что как это из где кто почему или для они был была',uk:'і та що як це з де хто чому або вони був була',zh:'',ja:''};
const letters={ru:'ыэъё',uk:'їієґ',zh:'的了是吗么这那们哪怎个说'},told=Object.fromEntries(Object.entries(signs).map(([l,s])=>[l,{words:new Set(s.split(' ')),letters:[...letters[l]||'']}]));
// The language a text is written in, offered or only told apart, or undefined where that is not plain: languages of one
// script are told apart by their small words and letters only, never by a guess. likely: the one it is thought to be in; for
// that, less is proof enough.
function plainly(text,likely){
  const [n,own]=scriptOf(text);if(!n)return;if(own.length===1)return own[0];
  // 的, 是, 了 and 那 stand in Japanese words too (歴史的, 終了): where Japanese is the likely one, one of them alone says nothing.
  const signed=l=>{const has=told[l].letters.filter(c=>said.includes(c));return has.length>1||has.length&&!(likely==='ja'&&'的是了那'.includes(has[0]))?1:0};
  const said=String(text).toLowerCase(),words=new Set(said.match(/[\p{L}\p{M}]+/gu)),count=l=>[...words].filter(w=>told[l].words.has(w)).length+signed(l);
  const [first,second]=own.map(l=>[l,count(l)]).sort((a,b)=>b[1]-a[1]),lead=first[1]-second[1];
  return lead>=(own.length>2&&first[0]!==likely?2:1)?first[0]:undefined;
}
// The offered language a text is written in, or undefined where that is not plain or the language is not offered.
const written=(text,likely)=>{const l=plainly(text,likely);return known(l)?l:undefined};
// Whether a text is plainly in a language that is told apart and not offered.
const foreign=text=>{const l=plainly(text);return !!l&&!known(l)};
// The channel knows the language of its stream as a code, or by a line of the viewer (channel.js, say); page: the
// language of the page, the likely one. Undefined where the line does not tell: an English line on a German page is no German.
const streamed=(language,page)=>known(language)?language:written(/^the one the viewer wrote in: "([^]*)"$/.exec(language||'')?.[1],spoken(page));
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
export {say,credit,all,known,tongue,fits,foreign,written,streamed,nameOf,keeper};
