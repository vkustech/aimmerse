// Where a named place is, from Open-Meteo's register of places (open data, no key). Only the name of the place is
// sent, never where the viewer is.
import {defaults} from '../../../core/entrypoints.js';
import {json as get} from '../../../core/net.js';
// place: a name as a person would say it ("Lisbon", "Oslo, Norway"). Answers the register's entry for it (name,
// latitude, longitude, admin1, country), or null if no such place is known. Only the name is sent.
// reach: the table of entry points with the owner's changes (entrypoints.js); with Open-Meteo switched off no place is known.
async function locate(place,{fetcher=fetch,signal,language='en',reach=defaults()}={}){
  const name=String(place||'').replace(/\s+/g,' ').trim().slice(0,80);if(name.length<2||!reach.on('open-meteo'))return null;
  // "Oslo, Norway": the register knows names, so the first part is asked for and the rest picks among the answers.
  const [first,...rest]=name.split(',').map(s=>s.trim()).filter(Boolean),more=rest.join(' ').toLowerCase();
  // A name is found in the language it is written in: "Лиссабон" asked in English is not known. So when the given
  // language finds nothing and the name is in another script, it is asked once more in the language of that script.
  const told=/^[a-z]{2}$/.test(language)?language:'en',written=/[\u0400-\u04ff]/.test(first)?'ru':/[\u0370-\u03ff]/.test(first)?'el':/[\u3040-\u30ff]/.test(first)?'ja':/[\uac00-\ud7af]/.test(first)?'ko':/[\u4e00-\u9fff]/.test(first)?'zh':/[\u0600-\u06ff]/.test(first)?'ar':/[\u0590-\u05ff]/.test(first)?'he':null;
  const ask=async lang=>(await get(reach.entry('open-meteo','place')+'?'+new URLSearchParams({name:first,count:'5',language:lang,format:'json'}),fetcher,signal)).results||[];
  let found=await ask(told);if(!found.length&&written&&written!==told)found=await ask(written);
  const spot=found.find(r=>more&&[r.country,r.admin1,r.country_code].some(v=>v&&more.includes(String(v).toLowerCase())))||found[0];
  return spot&&Number.isFinite(spot.latitude)&&Number.isFinite(spot.longitude)?spot:null;
}
export {locate};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='open-meteo',kind='api',calls={find:locate};
export const declares=[];
