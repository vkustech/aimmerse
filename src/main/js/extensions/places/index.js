// Places: where something named is, as coordinates with its region and country. Other extensions (weather,
// transit) ask the core for a place and get it from here; a driver of places sends only the name it is given.
import * as openMeteo from './drivers/open-meteo.js';
const drivers=[{id:'open-meteo',kind:'api',declares:[],calls:{find:openMeteo.locate}}];
export const locate=openMeteo.locate;
export default {id:'places',purpose:'Where a named place is: its coordinates, region and country.',
  interface:{find:'name -> {name,lat,lon,country,region}'},settings:{},
  usage:{needs:{places:'a name, at most 80 characters; with "from" one driver only'},steps:[],text:['voices.hand: THE ENGINE IS MADE OF EXTENSIONS']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{order:true,api:['open-meteo']}};
