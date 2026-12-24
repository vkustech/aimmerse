// SMK, the National Gallery of Denmark, public-domain paintings and prints.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='smk',kind='api',declares=[
  {id:'smk',provider:'smk',collection:true,name:'SMK, the National Gallery of Denmark',kind:'pictures',purpose:'Public-domain paintings and prints, for a museum, art or a named work.',
    entry:{search:'https://api.smk.dk/api/v1/art/search/',file:['https://api.smk.dk/{path}','https://iip.smk.dk/iiif/{path}','https://iip-thumb.smk.dk/iiif/{path}']},sends:'search words or the name of an artist'}
];
export const calls={search:library.houses.smk};
