// Weather: the weather of a named place now and for a week, as plain facts in physical measures. Its driver asks
// the places extension (through the core) where the place is, and sends the forecast service only coordinates.
import * as openMeteo from './drivers/open-meteo.js';
const drivers=[{id:'open-meteo',kind:'api',declares:openMeteo.declares||[],calls:{forecast:openMeteo.forecast}}];
export const {forecast,sunAt}=openMeteo;
export default {id:'weather',purpose:'The weather of a named place now and for a week.',interface:{forecast:'place -> {now,hours,days}'},
  settings:{keep:{type:'int',min:1,max:60,default:10,does:'minutes a forecast is kept before the same place is asked again'}},
  usage:{needs:{weather:'a place name, at most 80 characters (channel.js look4)'},steps:['sky of a step, composed from the facts'],text:['voices.hand: the weather paragraph ("The weather is the other way round")']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['open-meteo']}};
