// Pages: reads a public page, a feed, a table, a picture or a repository that the viewer, a page or a writer names,
// for reading only. Its drivers send nothing but the address: no cookies, no account, never an address inside this
// computer or its network; GitHub's driver asks only GitHub's declared hosts.
import * as openWeb from './drivers/open-web.js';
import * as github from './drivers/github.js';
import * as webSearch from './drivers/web-search.js';
import * as homepage from './drivers/homepage.js';
export {web,address,page,amount,open,goods,get} from './drivers/open-web.js';
const drivers=[webSearch,{id:'open-web',kind:'api',declares:openWeb.declares,calls:{read:openWeb.web,reader:openWeb.web,address:openWeb.address}},homepage,{id:'github',kind:'api',declares:github.declares,calls:{read:github.github}}];
export default {id:'pages',purpose:'Reads a public page, a feed, a table or a repository the viewer, a page or a writer names.',interface:{read:'address -> {title,text,links,numbers,pictures}'},
  settings:{most:{type:'number',min:.5,max:6,default:2.5,does:'how large a page may be, in MB'}},
  usage:{needs:{read:'a public https address (channel.js allowed())',search:'words to find on the open web, by the model\'s own search'},steps:{web:'a step\'s "from":"web"'},text:['voices.hand: the {"need":{"read":...}} paragraph','voices.scout']},
  drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{api:['open-web','github'],model:['web-search']}};
