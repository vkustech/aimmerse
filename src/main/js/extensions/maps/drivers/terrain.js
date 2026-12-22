// Terrain Tiles: the relief of the land, as elevation encoded in pictures. Asked through tiles.js like the map.
import {tiles} from '../tiles.js';
export const id='terrain',kind='api',declares=[
  {id:'terrain',provider:'terrain-tiles',name:'Terrain Tiles',kind:'maps',purpose:'The relief of the land under the maps.',
    entry:{tiles:'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'},sends:'the coordinates of a map tile'}
];
export const calls={tile:(t,z,x,y)=>t.get('relief',z,x,y),tiles};
