// Transit: the real lines of a city (metro, light rail, tram, monorail) with their stations in order and their own
// colours. Its driver asks the places extension (through the core) where the city is, then the open map only about
// lines in a box around it; it never makes up a line or a colour.
import * as overpass from './drivers/overpass.js';
export * from './drivers/overpass.js';
const drivers=[{id:'overpass',kind:'api',declares:overpass.declares||[],calls:{network:overpass.network,known:overpass.known}}];
export default {id:'transit',purpose:'The metro, light rail, tram and monorail lines of a city, with stations and colours.',interface:{network:'place,mode -> {lines,stations}'},
  settings:{radius:{type:'int',min:10,max:80,default:45,does:'how far around the place lines are looked for, in km'},
    mode:{type:'enum',of:['subway','light_rail','tram','monorail'],default:'subway',does:'the kind of line asked for when none is named'}},
  usage:{needs:{transit:'a city name, with "mode" one of '+overpass.modes.join(', ')},steps:{transit:'transitOf in channel.js: place, mode, stress (3), names (12)'},text:['voices.hand: the transit paragraph']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['overpass']}};
