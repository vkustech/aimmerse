// Openverse, the main library of openly licensed photographs.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='openverse',kind='api',declares=[
  {id:'openverse',provider:'openverse',searched:2,name:'Openverse',kind:'pictures',purpose:'Openly licensed photographs for the words of a step, each with its author and licence; the main library of pictures.',
    entry:{search:'https://api.openverse.org/v1/images/',token:'https://api.openverse.org/v1/auth_tokens/token/',file:'https://api.openverse.org/{path}'},
    sends:'search words; with the owner\'s Openverse key, its client id and secret to get a token',key:'keys.openverse in the configuration'}
];
export const calls={search:library.library};
