// Facts: text about a subject, to check sentences against and to answer from. Its built-in driver is Wikipedia's
// article by its title (asked through the pictures' polite Wikimedia line, which the core passes); a declared driver
// or one of the owner's own code answers through the host. Facts never come from a model's memory here.
import * as wikipedia from './drivers/wikipedia.js';
import {several,words,link,maybe} from '../../core/contract.js';
const drivers=[wikipedia,{id:'web-search',kind:'model',declares:[],calls:{}}];
export default {id:'facts',purpose:'Text about a subject to check sentences against and answer from.',interface:{ask:'words -> {title,text,page}'},settings:{},
  usage:{needs:{facts:'words, at most 80 characters; with "from" one driver only'},steps:{wiki:'the article a step is checked against'},text:['voices.hand: THE ENGINE IS MADE OF EXTENSIONS']},drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{order:true,api:['wikipedia'],model:['web-search']},
  // What an owner's driver of code answers (core/contract.js).
  code:{call:'ask',takes:'the words, at most 80 characters',gives:'`{title,text}` and maybe `page`, or a list of up to six',
    check:answer=>several(answer,'facts',6,(x,at)=>({title:words(x.title,at+'.title',200),text:words(x.text,at+'.text',1400),...maybe('page',x.page,v=>link(v,at+'.page'))}))}};
