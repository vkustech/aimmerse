// What the server itself says, in each language it speaks. English is the
// reference; the translations live in resources/languages.json, apart from the code.
import fs from 'node:fs';
const table=JSON.parse(fs.readFileSync(new URL('../../resources/languages.json',import.meta.url),'utf8'));
const say=(language,key,values={})=>String((table[language]||table.en)[key]??table.en[key]).replace(/\{(\w+)\}/g,(whole,name)=>name in values?String(values[name]):whole);
// The same kind of word in every language, such as the names of total rows.
const all=key=>Object.values(table).flatMap(t=>t[key]||[]);
// A language the screen can speak.
const known=language=>typeof language==='string'&&/^[a-z]{2}$/.test(language)&&Object.hasOwn(table,language);
export {say,all,known};
