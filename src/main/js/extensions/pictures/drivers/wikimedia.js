// Wikimedia: Commons, the open archive behind Wikipedia, and the lead pictures and works of art of Wikipedia.
// Its integration lives in the shared library.js (one polite line per service), which this file points at.
import * as library from '../library.js';
export const id='wikimedia',kind='api',declares=[
  {id:'commons',provider:'wikimedia',searched:4,name:'Wikimedia Commons',kind:'pictures',purpose:'The open archive behind Wikipedia: photographs, logos and diagrams where the libraries have none.',
    entry:{api:'https://commons.wikimedia.org/w/api.php',file:['https://upload.wikimedia.org/{path}','https://thumb.wikimedia.org/{path}']},
    links:{page:'https://commons.wikimedia.org/wiki/{title}',filePage:'https://commons.wikimedia.org/wiki/File:{name}'},
    sends:'search words or names of files; the owner\'s contact, if given, so that Wikimedia lets it ask more'},
  {id:'wikipedia',provider:'wikimedia',searched:3,name:'Wikipedia',kind:'knowledge',purpose:'Short articles to check sentences against, the lead pictures of articles, works of art by their title, and the study of how a device works.',
    entry:{api:'https://en.wikipedia.org/w/api.php',media:'https://en.wikipedia.org/api/rest_v1/page/media-list/{title}',search:'https://en.wikipedia.org/w/rest.php/v1/search/page',edition:'https://{lang}.wikipedia.org/w/api.php'},
    links:{page:'https://en.wikipedia.org/?curid={id}',editionPage:'https://{lang}.wikipedia.org/?curid={id}'},
    sends:'titles of articles and search words; the owner\'s contact, if given'}
];
// line: the one polite line to Wikimedia, with its count per minute and its pauses, for other extensions to ask through.
export const calls={search:library.commons,leads:library.leads,album:library.album,logos:library.logos,article:library.article,line:(...a)=>library.wikimedia(...a)};
