// What the server itself says, in each language it speaks. English is the
// reference; the translations live in resources/tongues.json, apart from the code.
import fs from 'node:fs';
const table=JSON.parse(fs.readFileSync(new URL('../resources/tongues.json',import.meta.url),'utf8'));
const say=(tongue,key,values={})=>String((table[tongue]||table.en)[key]??table.en[key]).replace(/\{(\w+)\}/g,(whole,name)=>name in values?String(values[name]):whole);
// The same kind of word in every language, such as the names of total rows.
const all=key=>Object.values(table).flatMap(t=>t[key]||[]);
// A tongue the screen can speak.
const known=tongue=>typeof tongue==='string'&&/^[a-z]{2}$/.test(tongue)&&Object.hasOwn(table,tongue);
export {say,all,known};
