// The NASA Image and Video Library.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='nasa',kind='api',declares=[
  {id:'nasa',provider:'nasa',collection:true,name:'NASA Image and Video Library',kind:'pictures',purpose:'Photographs of space, flight and the Earth from above.',
    entry:{search:'https://images-api.nasa.gov/search',file:'https://images-assets.nasa.gov/{path}'},links:{page:'https://images.nasa.gov/details/{id}'},sends:'search words'}
];
export const calls={search:library.houses.nasa};
