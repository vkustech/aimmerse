#!/usr/bin/env node
// aimmerse: starts the channel on this computer and opens it in the browser.
import fs from 'node:fs';
import net from 'node:net';
import {parseArgs} from 'node:util';
import {spawn,spawnSync} from 'node:child_process';
import {start} from './server.js';
import {models as claude,chosen} from './claude.js';
import {split} from './args.js';

const usage=`Usage: aimmerse [options] [prompt]

Starts an endless, AI-written visual channel on this computer and opens it
in the browser. Type a line to steer it; press, double-click, zoom and turn.
Whatever follows the options is a prompt, the first thing said to it:
  aimmerse --fresh how does a sextant work

Options:
  --llm <name>     who writes: codex (default) or claude
  --model <id>     the model that writes and builds
                   (codex: gpt-6.2-sol, claude: claude-opus-5-5)
  --eye-model <id> the quick model that looks at pictures, searches and names
                   (codex: gpt-6.1-terra, claude: claude-haiku-5-5)
  --port <n>       port on 127.0.0.1 (default 4319, or a free one if taken)
  --config <file>  JSON configuration: a live source, keys, references,
                   models: {"mind":id,"hand":id,"eye":id},
                   sources: [{"url":"https://.../mcp","headers":{...}}] are
                   MCP sources prepared with their access; the viewer opens
                   one by naming its address
  --data <dir>     where it keeps what it learns
                   (default $AIMMERSE_HOME or ~/.cache/aimmerse)
  --downloads <dir>
                   where Download in the settings puts a saved journey
                   (default $AIMMERSE_DOWNLOADS or ~/Downloads)
  --fresh          start from an empty screen instead of the last steps
  --no-open        print the address without opening the browser
  --quiet          print only the address, not what the models, pictures
                   and sources are doing
  -v, --version    print the version
  -h, --help       print this text

Subjects are lifted off their backgrounds by macOS itself. On other systems a
small open model does it in the browser; it is fetched once (20 MB) into the
data folder. AIMMERSE_CUT=off does without, AIMMERSE_CUT=model uses the model
on macOS too. GITHUB_TOKEN, if set, lifts GitHub's hourly reading limit.

Requires Node.js 22.12+ and a browser with WebGL 2. With codex: a signed-in
Codex CLI. With claude: ant auth login, or ANTHROPIC_API_KEY.`;

// A port that is taken by something else is no reason not to start.
const free=port=>new Promise(resolve=>{
  const probe=net.createServer().once('error',()=>resolve(false)).once('listening',()=>probe.close(()=>resolve(true)));
  probe.listen(port,'127.0.0.1');
});
function browse(url){
  const [cmd,args]=process.platform==='darwin'?['open',[url]]:process.platform==='win32'?['cmd',['/c','start','',url]]:['xdg-open',[url]];
  const child=spawn(cmd,args,{stdio:'ignore',detached:true});
  child.on('error',()=>console.log('Open it in a browser: '+url));child.unref();
}
async function main(argv=process.argv.slice(2)){
  let values;
  const options={llm:{type:'string',default:'codex'},model:{type:'string'},'eye-model':{type:'string'},port:{type:'string'},config:{type:'string'},data:{type:'string'},downloads:{type:'string'},fresh:{type:'boolean'},quiet:{type:'boolean'},open:{type:'boolean',default:true},debug:{type:'boolean'},version:{type:'boolean',short:'v'},help:{type:'boolean',short:'h'}};
  // Options come first; what follows them is the first thing said to the channel.
  const {head,prompt}=split(argv,options);
  try{({values}=parseArgs({args:head,allowNegative:true,options}))}
  catch(error){console.error(error.message+'\n\n'+usage);return 2}
  if(values.help){console.log(usage);return 0}
  if(values.version){console.log(JSON.parse(fs.readFileSync(new URL('../../../package.json',import.meta.url),'utf8')).version);return 0}
  const wanted=values.port===undefined?4319:Number(values.port);
  if(!Number.isInteger(wanted)||wanted<0||wanted>65535){console.error('--port must be a number from 0 to 65535');return 2}
  let config={};
  if(values.config)try{config=JSON.parse(fs.readFileSync(values.config,'utf8'))}catch(error){console.error('Cannot read the configuration '+values.config+': '+error.message);return 2}
  // What happens is told here, line by line, unless asked to be quiet.
  const log=!values.quiet;
  if(log)for(const name of ['log','warn']){const say=console[name].bind(console);console[name]=(...a)=>say(new Date().toTimeString().slice(0,8),...a)}
  if(!['codex','claude'].includes(values.llm)){console.error('--llm must be codex or claude');return 2}
  // Which model plays which part: the configuration first, the command line over it.
  const id=v=>typeof v==='string'&&/^[\w.:/-]{2,80}$/.test(v)?v:undefined,names={};
  for(const part of ['mind','hand','eye'])if(id(config.models?.[part]))names[part]=config.models[part];
  if(values.model){if(!id(values.model)){console.error('--model needs a model id');return 2}names.mind=names.hand=values.model}
  if(values['eye-model']){if(!id(values['eye-model'])){console.error('--eye-model needs a model id');return 2}names.eye=values['eye-model']}
  // Without a writer nothing can be written: check it before going on air.
  let models;
  if(values.llm==='codex'&&spawnSync('codex',['--version'],{stdio:'ignore'}).error){console.error('The Codex CLI was not found. Install it and sign in (codex login), then start again.');return 1}
  if(values.llm==='claude'){
    models=claude({debug:log});
    try{await models.check()}
    catch(error){console.error('Claude cannot be reached: '+error.message+'\nSign in with: ant auth login   (or set ANTHROPIC_API_KEY)');return 1}
  }
  const port=wanted&&!await free(wanted)?0:wanted;
  if(port!==wanted)console.log('Port '+wanted+' is taken; using another one.');
  const app=await start({port,debug:log,llm:values.llm,names,...(models?{models}:{}),config,...(values.data?{data:values.data}:{}),...(values.downloads?{downloads:values.downloads}:{}),...(values.fresh?{memory:null}:{}),...(prompt?{say:prompt.slice(0,8000)}:{})});
  console.log('On air '+app.url);
  if(log){const writes=values.llm==='claude'?chosen('mind',names.mind):names.mind||'gpt-6.2-sol',looks=values.llm==='claude'?chosen('eye',names.eye):names.eye||'gpt-6.1-terra';console.log('Writes with '+values.llm+': '+writes+', looks with '+looks)}
  if(prompt&&log)console.log('Will ask: '+(prompt.length>90?prompt.slice(0,90)+'…':prompt));
  if(values.open)browse(app.url);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{app.close();process.exit(0)});
  // One failed request must never take the channel off air.
  process.on('unhandledRejection',error=>console.error('Unexpected: '+(error?.stack||error)));
  return null;
}
main().then(code=>{if(code!==null)process.exitCode=code},error=>{console.error(error.message);process.exitCode=1});
