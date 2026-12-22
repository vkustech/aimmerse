// Maps: relief and everything people have drawn on the Earth, as tiles for the maps on the screen, and the map a
// step may carry. Its drivers fetch tiles only by their coordinates and keep them on disk; nothing about the viewer goes.
import * as openfreemap from './drivers/openfreemap.js';
import * as terrain from './drivers/terrain.js';
export {mapOf,tiles,headers,label} from './tiles.js';
const drivers=[openfreemap,terrain];
export default {id:'maps',purpose:'Relief and everything drawn on the Earth, as tiles for the maps on the screen.',interface:{tile:'kind,z,x,y -> bytes'},settings:{},
  usage:{needs:{},steps:{map:'mapOf in tiles.js: at, span (0.6-20000 km), places (10), routes (4)'},text:['voices.hand: the map paragraph']},drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['openfreemap','terrain'],library:[]}};
