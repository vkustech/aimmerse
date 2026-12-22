// Facts: text about a subject, to check sentences against and to answer from. Its built-in driver is Wikipedia's
// article by its title (asked through the pictures' polite Wikimedia line, which the core passes); a declared driver
// answers through the host. Facts never come from a model's memory here.
import * as wikipedia from './drivers/wikipedia.js';
const drivers=[wikipedia,{id:'web-search',kind:'model',declares:[],calls:{}}];
export default {id:'facts',purpose:'Text about a subject to check sentences against and answer from.',interface:{ask:'words -> {title,text,page}'},settings:{},
  usage:{needs:{facts:'words, at most 80 characters; with "from" one driver only'},steps:{wiki:'the article a step is checked against'},text:['voices.hand: THE ENGINE IS MADE OF EXTENSIONS']},drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{order:true,api:['wikipedia'],model:['web-search']}};
