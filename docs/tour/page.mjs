// The page's own files as the server gives them to a saved journey (served() in src/main/js/core/server.js), read from
// the working copy: with them a journey that was saved once is written anew, without a server, a writer or a picture source.
import fs from 'node:fs';
import {helpers} from '../../src/main/js/extensions/builders/drivers/shape.js';
import {library} from '../../src/main/js/extensions/builders/drivers/solids.js';
import {coloursSource} from '../../src/main/js/core/look.js';
const main=new URL('../../src/main/',import.meta.url),file=(path,as='utf8')=>fs.readFileSync(new URL(path,main),as);
export function read(name){
  const body=file(name==='kit.js'?'js/extensions/builders/drivers/mechanism.cjs':'webapp/'+name);
  if(name==='index.html')return body.replace('../resources/icon.svg','data:image/svg+xml;base64,'+file('resources/icon.svg',null).toString('base64'));
  if(name==='solid.js')return body+'\nself.SOLID_LIBRARY='+JSON.stringify(library)+';\n';
  if(name==='stage.js')return body+'\nwindow.SHAPE_HELPERS='+JSON.stringify(helpers)+';\nwindow.LOOK_COLOURS='+coloursSource+';\n';
  return body;
}
