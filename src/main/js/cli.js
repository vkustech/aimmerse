#!/usr/bin/env node
// aimmerse: starts the channel on this computer and opens it in the browser.
import './core/node.js'; // first: it stops a Node.js that is too old
import fs from 'node:fs';
import net from 'node:net';
import {parseArgs} from 'node:util';
import {spawn} from 'node:child_process';
import {start} from './core/server.js';
import {anthropic,api,codex} from './extensions/writers/index.js';
const {models:claude,chosen}=anthropic,{models:router}=api;
import {split} from './core/args.js';
import {dirname,resolve} from 'node:path';
import {configure,tableWith} from './core/entrypoints.js';
import {extensionsOf,load} from './core/extensions.js';
import {home} from './core/home.js';
import {endings,opener,privacy,textOf} from './core/system.js';
import {contactOf} from './core/contact.js';

const usage=`Usage: aimmerse [options] [prompt]

Starts an AI guide on this computer and opens it in the browser. It leads
you through any subject, scene after scene, and adapts to what you do:
type a line to steer it; press, double-click, zoom and turn.
Whatever follows the options is a prompt, the first thing said to it:
  aimmerse --fresh how does a sextant work

Options:
  --llm <name>     who writes: codex (default), claude, or api: any endpoint
                   that speaks the OpenAI chat API (a router, a gateway, a
                   local server)
  --api <url>      that endpoint, up to "/v1": https://openrouter.ai/api/v1,
                   http://localhost:11434/v1 ... (implies --llm api; or set
                   AIMMERSE_API_URL). Its key is read from AIMMERSE_API_KEY,
                   never from the command line
  --model <id>     the model that writes and builds
                   (codex: gpt-6.2-sol, claude: claude-opus-5-5)
  --eye-model <id> the quick model that looks at pictures, searches and names
                   (codex: gpt-6.1-terra, claude: claude-haiku-5-5)
                   With api, --model is required and both are named as the
                   endpoint names them; the eye must take pictures as input
                   and is the writing model unless another is given
  --web-model <id> with api: a model of the endpoint that searches the web by
                   itself. Without one nothing is searched; pages, pictures
                   and sources are read directly all the same
  --open-codex-threads
                   with codex: write even if the installed Codex cannot close
                   its tools. The writers read the open web, and can then reach
                   your Codex tools and MCP servers and read your files; a page
                   may try to make them do so. Without this option the start
                   stops instead
  --port <n>       port on 127.0.0.1 (default 4319, or a free one if taken)
  --config <file>  JSON configuration: a live source, keys, references,
                   models: {"mind":id,"hand":id,"eye":id},
                   api: {"url":...,"key":...,"web":id,"headers":{...}},
                   sources: [{"url":"https://.../mcp","headers":{...}}] are
                   MCP sources prepared with their access; the viewer opens
                   one by naming its address ("private":true lets one lie in
                   your own network); entrypoints: see below
  --data <dir>     where it keeps what it learns
                   (default $AIMMERSE_HOME or ~/.cache/aimmerse)
  --downloads <dir>
                   where Download in the settings puts a saved journey
                   (default $AIMMERSE_DOWNLOADS or your downloads folder)
  --fresh          start from an empty screen instead of the scenes
                   kept from last time
  --no-open        print the address without opening the browser
  --no-depth       leave photographs flat: fetch no depth model (see below)
  --quiet          print only the address, not what the models, pictures
                   and sources are doing
  --sources        print every outside service it may ask, what for and
                   what is sent, and the extensions with their drivers and
                   settings (with --config, as the configuration has them)
  -v, --version    print the version
  -h, --help       print this text

"entrypoints" in the configuration changes the services it asks, by the ids
--sources prints: "pexels": false switches one off; {"entry":{"query":[...]}}
points one at other https addresses ({"purpose"} and {"key"}, the name of its
environment variable, may change too); a new id with "name", "purpose" and
"entry" adds a page of the open web of the owner's own, which the writer may
read. Anything malformed stops the start with the reason.

"extensions" in the configuration tunes the engine's abilities (pictures,
facts, places, pages, maps, transit, weather): {"pictures":{"prefer":[...],
"avoid":[...],"set":{"minLong":1400},"lock":true}} orders their drivers,
sets their knobs, and with "lock" keeps the writer from changing them; an
entry with "for" brings a declared driver of the owner's own; "bring":"off"
refuses drivers the writer would bring for a session ("session", the default).
A driver of the owner's own code: {"for":"<ability>","kind":"code" or
"library","module":"./my-driver.js"}, for any of these abilities (and data):
the module is a path from the configuration's folder, an absolute path or a
package name. It exports id, kind, declares and calls. The fetch it is handed
asks only the hosts it declares; it is a program of yours all the same, and
runs with your rights. A wrong one is left out.

Subjects are lifted off their backgrounds by macOS itself, if its command line
tools are installed (xcode-select --install). Otherwise, and on other systems,
a small open model does it in the browser; it is fetched once (20 MB) into the
data folder. AIMMERSE_CUT=off does without, AIMMERSE_CUT=model uses the model
on macOS too. GITHUB_TOKEN, if set, lifts GitHub's hourly reading limit; it is
sent only for a GitHub address you type yourself.

Photographs get their depth from a second small open model that runs in the
browser. It is fetched once (27 MB from huggingface.co, and its runtime, 15 MB
from cdn.jsdelivr.net) into the data folder, and each file is checked before
it is used. --no-depth or AIMMERSE_DEPTH=off does without.

Requires Node.js 22.12+ and a browser with WebGL 2. With codex: a signed-in
Codex CLI. With claude: ant auth login, or ANTHROPIC_API_KEY (ANTHROPIC_BASE_URL
points it at a gateway). With api: the endpoint's address and, if it wants
one, its key.`;

// A port that is taken by something else is no reason not to start.
const free=port=>new Promise(resolve=>{
  const probe=net.createServer().once('error',()=>resolve(false)).once('listening',()=>probe.close(()=>resolve(true)));
  probe.listen(port,'127.0.0.1');
});
// The command is given a one-time address (core/door.js): others may read what a command is called with. This terminal is
// the owner's own, so what is said here is the private one.
function browse({url,once}){
  const {command,args,options}=opener(once()),child=spawn(command,args,{stdio:'ignore',...options}),told=()=>console.log('Open it in a browser: '+url);
  // Not there at all, or there and without a browser to open (xdg-open on a server).
  child.on('error',told);child.on('exit',code=>{if(code)told()});child.unref();
}
// Why a configuration cannot be read, in plain words. What stands in it is never repeated: it may hold keys.
function unread(file,error,source){
  if(error.code==='ENOENT')return 'There is no configuration at '+file+'. Check the path given with --config.';
  if(error.code==='EISDIR')return 'The configuration '+file+' is a folder. Give the JSON file in it with --config.';
  if(error.code)return 'The configuration '+file+' cannot be read ('+error.code+'). Check its permissions.';
  const near=/\.{3}"([^]{20})"\.{3} is not valid JSON$/.exec(error.message),at=+(/at position (\d+)/.exec(error.message)?.[1]??(near?source.indexOf(near[1])+10:NaN)),before=source.slice(0,at).split('\n');
  return 'The configuration '+file+' is not valid JSON'+(Number.isNaN(at)?'':': the fault is at line '+before.length+', column '+(before.at(-1).length+1))+'. Correct it and start again.';
}
async function main(argv=process.argv.slice(2)){
  let values;
  const options={llm:{type:'string',default:'codex'},model:{type:'string'},'eye-model':{type:'string'},port:{type:'string'},config:{type:'string'},data:{type:'string'},downloads:{type:'string'},fresh:{type:'boolean'},quiet:{type:'boolean'},depth:{type:'boolean',default:true},api:{type:'string'},'open-codex-threads':{type:'boolean'},'web-model':{type:'string'},open:{type:'boolean',default:true},debug:{type:'boolean'},sources:{type:'boolean'},version:{type:'boolean',short:'v'},help:{type:'boolean',short:'h'}};
  // Options come first; what follows them is the first thing said to the channel.
  const {head,prompt}=split(argv,options);
  try{({values}=parseArgs({args:head,allowNegative:true,options}))}
  catch(error){console.error(error.message.split(/\n|\. /)[0].replace(/\.$/,'')+'. aimmerse --help lists the options; a prompt that begins with a dash goes after --');return 2}
  if(values.help){console.log(usage);return 0}
  if(values.version){console.log(JSON.parse(fs.readFileSync(new URL('../../../package.json',import.meta.url),'utf8')).version);return 0}
  // Whatever is written from here on, by any part or program started here, is the owner's alone (see core/home.js).
  process.umask(0o077);if(values.data)home.use(values.data);
  const wanted=values.port===undefined?4319:Number(values.port);
  if(!Number.isInteger(wanted)||wanted<0||wanted>65535){console.error('--port must be a number from 0 to 65535');return 2}
  let config={};
  if(values.config){let source;try{source=textOf(fs.readFileSync(values.config));config=JSON.parse(source)}catch(error){console.error(unread(values.config,error,source));return 2}}
  if(!config||typeof config!=='object'||Array.isArray(config)){console.error('The configuration '+values.config+' must be a JSON object: {...}');return 2}
  // The outside services, with the owner's changes: made once here, refused at once if anything is wrong.
  // The owner's drivers of code load first: one that is wrong is refused with its reason, and the rest go on.
  const loaded=await load(config.extensions,{from:values.config?dirname(resolve(values.config)):process.cwd()});
  for(const why of loaded.refused)console.error('A driver is left out: '+why);
  let reach,extensions;try{reach=configure(config.entrypoints,tableWith(loaded.declares),{contact:contactOf(config)});extensions=extensionsOf(reach,config.extensions,{loaded})}catch(error){console.error('The configuration '+values.config+': '+error.message);return 2}
  if(values.sources){console.log(reach.describe()+'\n\n'+extensions.describe()+'\n\n'+reach.contacting());return 0}
  // What happens is told here, line by line, unless asked to be quiet.
  const log=!values.quiet;
  if(log)for(const name of ['log','warn']){const say=console[name].bind(console);console[name]=(...a)=>say(new Date().toTimeString().slice(0,8),...a)}
  // An address given is the wish to use it.
  if(values.api)values.llm='api';
  if(!['codex','claude','api'].includes(values.llm)){console.error('--llm must be codex, claude or api');return 2}
  // Which model plays which part: the configuration first, the command line over it.
  const id=v=>typeof v==='string'&&/^[\w.:/-]{2,80}$/.test(v)?v:undefined,names={};
  for(const part of ['mind','hand','eye'])if(id(config.models?.[part]))names[part]=config.models[part];
  if(values.model){if(!id(values.model)){console.error('--model needs a model id');return 2}names.mind=names.hand=values.model}
  if(values['eye-model']){if(!id(values['eye-model'])){console.error('--eye-model needs a model id');return 2}names.eye=values['eye-model']}
  // Without a writer nothing can be written: check it before going on air.
  let models;
  const refused=error=>{console.error(error.message);models.close();return 1};
  if(values.llm==='codex'){models=codex.models({debug:log,open:values['open-codex-threads']===true});try{await models.check()}catch(error){return refused(error)}}
  if(values.llm==='api'){
    const api=config.api&&typeof config.api==='object'?config.api:{},url=values.api||api.url||process.env.AIMMERSE_API_URL;
    if(!url){console.error('--llm api needs the address of the endpoint: --api <url>, or AIMMERSE_API_URL');return 2}
    if(!names.mind&&!names.hand){console.error('--llm api needs --model: the writing model, as the endpoint names it');return 2}
    names.mind??=names.hand;names.hand??=names.mind;names.eye??=names.mind;
    const named=values['web-model']||api.web;if(named&&!id(named)){console.error('--web-model needs a model id');return 2}
    // Switched off by the owner, the web search has no model either.
    const web=reach.on('web-search')?named:undefined;
    models=router({url,key:process.env.AIMMERSE_API_KEY||api.key,writer:names.mind,eye:names.eye,web,headers:api.headers&&typeof api.headers==='object'?api.headers:{},effort:api.effort===true,insecure:api.insecure===true,debug:log});
    try{await models.check()}catch(error){return refused(error)}
    if(log)console.log('The endpoint is '+new URL(url).host+(web?'; searches with '+web:'; no model searches the web'));
  }
  if(values.llm==='claude'){
    models=claude({debug:log});
    try{await models.check()}catch(error){return refused(error)}
  }
  const port=wanted&&!await free(wanted)?0:wanted;
  if(port!==wanted)console.log('Port '+wanted+' is taken; using another one.');
  const app=await start({port,debug:log,depth:values.depth,llm:values.llm,names,...(models?{models}:{}),config,reach,extensions,...(values.data?{data:values.data}:{}),...(values.downloads?{downloads:values.downloads}:{}),...(values.fresh?{memory:null}:{}),...(prompt?{say:prompt.slice(0,8000)}:{})});
  console.log('On air '+app.url);
  if(log){const writes=values.llm==='claude'?chosen('mind',names.mind):names.mind||'gpt-6.2-sol',looks=values.llm==='claude'?chosen('eye',names.eye):names.eye||'gpt-6.1-terra';console.log('Writes with '+values.llm+': '+writes+', looks with '+looks);const lies=privacy(home());if(lies)console.log(lies)}
  if(prompt&&log)console.log('Will ask: '+(prompt.length>90?prompt.slice(0,90)+'…':prompt));
  if(values.open)browse(app);
  for(const signal of endings())process.once(signal,()=>{app.close();process.exit(0)});
  // One failed request must never take the channel off air.
  process.on('unhandledRejection',error=>console.error('Unexpected: '+(values.debug&&error?.stack||error?.message||error)));
  return null;
}
main().then(code=>{if(code!==null)process.exitCode=code},error=>{console.error(error.message);process.exitCode=1});
