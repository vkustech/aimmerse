// The Wellcome Collection: medicine, anatomy, instruments, old engravings.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='wellcome',kind='api',declares=[
  {id:'wellcome',provider:'wellcome',collection:true,name:'Wellcome Collection',kind:'pictures',purpose:'Medicine, anatomy, instruments, machines and travels, mostly old engravings and photographs.',
    entry:{search:'https://api.wellcomecollection.org/catalogue/v2/images',file:'https://iiif.wellcomecollection.org/image/{path}'},links:{page:'https://wellcomecollection.org/works/{id}'},sends:'search words'}
];
export const calls={search:library.houses.wellcome};
