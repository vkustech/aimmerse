// Pexels, stock photographs, asked first when the owner has a key.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='pexels',kind='api',declares=[
  {id:'pexels',provider:'pexels',searched:1,name:'Pexels',kind:'pictures',purpose:'Stock photographs for the words of a step, asked first when the owner has a Pexels key.',
    entry:{search:'https://api.pexels.com/v1/search',file:'https://images.pexels.com/{path}'},sends:'search words and the owner\'s key',key:'keys.pexels in the configuration'}
];
export const calls={search:library.stock};
