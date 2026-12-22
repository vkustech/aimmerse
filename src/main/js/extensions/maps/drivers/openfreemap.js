// OpenFreeMap: vector tiles of OpenStreetMap. Asked through tiles.js, which keeps every tile on disk once fetched.
import {tiles} from '../tiles.js';
export const id='openfreemap',kind='api',declares=[
  {id:'openfreemap',provider:'openfreemap',name:'OpenFreeMap',kind:'maps',purpose:'Vector tiles of everything people have drawn on the Earth in OpenStreetMap, for the maps on the screen.',
    entry:{style:'https://tiles.openfreemap.org/planet',tiles:'https://tiles.openfreemap.org/{path}'},sends:'the coordinates of a map tile',credit:{title:'OpenStreetMap',href:'https://www.openstreetmap.org/copyright'}}
];
export const calls={tile:(t,z,x,y)=>t.get('vector',z,x,y),tiles};
