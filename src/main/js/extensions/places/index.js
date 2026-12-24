// Places: where something named is, as coordinates with its region and country. Other extensions (weather,
// transit) ask the core for a place and get it from here; a driver of places sends only the name it is given.
import * as openMeteo from './drivers/open-meteo.js';
import {several,words,number,maybe,registryOf} from '../../core/contract.js';
const drivers=[{id:'open-meteo',kind:'api',declares:[],calls:{find:openMeteo.locate}}];
// The place of a name, from the drivers in the owner's order where the owner has one of their own code, else from the
// built-in one. builtIn: only the built-in one, for a caller that goes through the drivers itself (extensions.js need).
export async function locate(place,{builtIn=false,...o}={}){
  const own=!builtIn&&registryOf(o.reach),name=String(place||'').replace(/\s+/g,' ').trim().slice(0,80);
  if(!own||!own.guests('places').length||name.length<2)return openMeteo.locate(place,o);
  const found=await own.serve('places',name,{signal:o.signal,language:o.language},{'open-meteo':()=>openMeteo.locate(place,o)});
  if(!found?.by)return found?found.value:null;
  const [p]=found.value;return {name:p.name,latitude:p.lat,longitude:p.lon,admin1:p.region,country:p.country};
}
export default {id:'places',purpose:'Where a named place is: its coordinates, region and country.',
  interface:{find:'name -> {name,lat,lon,country,region}'},settings:{},
  usage:{needs:{places:'a name, at most 80 characters; with "from" one driver only'},steps:[],text:['voices.hand: THE ENGINE IS MADE OF EXTENSIONS']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{order:true,api:['open-meteo']},
  // What an owner's driver of code answers (core/contract.js). The weather and the transit lines ask for places too.
  code:{call:'find',takes:'the name, at most 80 characters',gives:'`{name,lat,lon}` and maybe `country`, `region`, or a list of up to six, the best first',most:200,
    check:answer=>several(answer,'places',6,(x,at)=>({name:words(x.name,at+'.name',80),lat:number(x.lat,at+'.lat',-90,90),lon:number(x.lon,at+'.lon',-180,180),
      ...maybe('country',x.country,v=>words(v,at+'.country',60)),...maybe('region',x.region,v=>words(v,at+'.region',60))}))}};
