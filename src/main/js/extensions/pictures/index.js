// Pictures: real photographs and works of art for the words of a step or for a named work, each with its author,
// licence and link. Its drivers are asked in an order the owner and the writer may change; each asks only its own
// service through a polite line, and a picture is fetched only from a host a driver or the owner declared.
import * as openverse from './drivers/openverse.js';
import * as pexels from './drivers/pexels.js';
import * as wikimedia from './drivers/wikimedia.js';
import * as nasa from './drivers/nasa.js';
import * as inaturalist from './drivers/inaturalist.js';
import * as cleveland from './drivers/cleveland.js';
import * as smk from './drivers/smk.js';
import * as vam from './drivers/vam.js';
import * as wellcome from './drivers/wellcome.js';
import * as declared from './drivers/declared.js';
export {gallery,search,article,download,photo,service,wikimediaMost,shelf,about,measure,counting} from './library.js';
export {rangeOf} from './film.js';
const drivers=[openverse,pexels,wikimedia,nasa,inaturalist,cleveland,smk,vam,wellcome,declared];
export default {id:'pictures',purpose:'Pictures for the words of a step, or for a named work, with author, licence and link.',interface:{search:'words -> [{title,image,by,page,licence}]',work:'title, maker -> the work with its picture',films:'words -> pictures that have a few seconds of film besides: {seconds,width,height,bytes,kind}'},
  settings:{minLong:{type:'int',min:800,max:2400,default:1100,does:'the long side in px below which a found photograph is left out'},
    minShort:{type:'int',min:400,max:1600,default:600,does:'the short side in px below which a found photograph is left out'},
    seen:{type:'int',min:2,max:6,default:6,does:'how many candidates the picture judge looks at for one step'},
    larger:{type:'int',min:600,max:1600,default:900,does:'below this long side a work of art is looked for larger elsewhere'}},
  usage:{needs:{works:'an artist: works that can be shown'},steps:{see:'search words',or:'broader words',close:'a part up close',house:'a collection',work:'a work by its title',by:'its maker',wiki:'the article to check against'},text:['voices.hand: the "from" paragraph','voices.eye','voices.closer']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{order:true,api:['pexels','openverse','wikipedia','commons','inaturalist','cleveland','smk','vam','wellcome','nasa']}};
