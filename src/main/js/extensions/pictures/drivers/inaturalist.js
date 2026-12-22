// iNaturalist, research-grade photographs of living things by their name.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='inaturalist',kind='api',declares=[
  {id:'inaturalist',provider:'inaturalist',searched:5,collection:true,name:'iNaturalist',kind:'pictures',purpose:'Research-grade photographs of living things, by the name of a species.',
    entry:{search:'https://api.inaturalist.org/v1/observations',file:'https://inaturalist-open-data.s3.amazonaws.com/{path}'},sends:'the name of a living thing'}
];
export const calls={search:library.houses.nature};
