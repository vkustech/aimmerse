// The Victoria and Albert Museum: design, costume, posters, ceramics, furniture.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='vam',kind='api',declares=[
  {id:'vam',provider:'vam',collection:true,name:'Victoria and Albert Museum',kind:'pictures',purpose:'Design, costume, posters, ceramics and furniture, for non-commercial use with credit.',
    entry:{search:'https://api.vam.ac.uk/v2/objects/search',file:'https://framemark.vam.ac.uk/collections/{path}'},links:{page:'https://collections.vam.ac.uk/item/{id}'},sends:'search words'}
];
export const calls={search:library.houses.vam};
