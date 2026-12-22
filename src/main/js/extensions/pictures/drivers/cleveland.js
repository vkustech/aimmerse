// The Cleveland Museum of Art, public-domain works.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='cleveland',kind='api',declares=[
  {id:'cleveland',provider:'cleveland',collection:true,name:'Cleveland Museum of Art',kind:'pictures',purpose:'Public-domain works of art, for a museum, art or a named work.',
    entry:{search:'https://openaccess-api.clevelandart.org/api/artworks/',file:'https://openaccess-cdn.clevelandart.org/{path}'},sends:'search words or the name of an artist'}
];
export const calls={search:library.houses.museum};
