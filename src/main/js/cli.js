#!/usr/bin/env node
// aimmerse: starts the channel on this computer and opens it in the browser.
import fs from 'node:fs';
import net from 'node:net';
import {parseArgs} from 'node:util';
import {spawn,spawnSync} from 'node:child_process';
import {start} from './server.js';

const usage=`Usage: aimmerse [options]

Starts an endless, AI-written visual channel on this computer and opens it
in the browser. Type a line to steer it; press, double-click, zoom and turn.

Options:
  --port <n>       port on 127.0.0.1 (default 4319, or a free one if taken)
  --config <file>  JSON configuration: a live source, keys, references
  --data <dir>     where it keeps what it learns
                   (default $AIMMERSE_HOME or ~/.cache/aimmerse)
  --fresh          start from an empty screen instead of the last steps
  --no-open        print the address without opening the browser
  --debug          log what the models, pictures and sources do
  -v, --version    print the version
  -h, --help       print this text

Requires Node.js 22.12+, a signed-in Codex CLI (codex) and a browser with WebGL 2.`;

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
  try{({values}=parseArgs({args:argv,allowNegative:true,options:{port:{type:'string'},config:{type:'string'},data:{type:'string'},fresh:{type:'boolean'},open:{type:'boolean',default:true},debug:{type:'boolean'},version:{type:'boolean',short:'v'},help:{type:'boolean',short:'h'}}}))}
  catch(error){console.error(error.message+'\n\n'+usage);return 2}
  if(values.help){console.log(usage);return 0}
  if(values.version){console.log(JSON.parse(fs.readFileSync(new URL('../../../package.json',import.meta.url),'utf8')).version);return 0}
  const wanted=values.port===undefined?4319:Number(values.port);
  if(!Number.isInteger(wanted)||wanted<0||wanted>65535){console.error('--port must be a number from 0 to 65535');return 2}
  let config={};
  if(values.config)try{config=JSON.parse(fs.readFileSync(values.config,'utf8'))}catch(error){console.error('Cannot read the configuration '+values.config+': '+error.message);return 2}
  // The models write through the Codex CLI; without it nothing can be written.
  if(spawnSync('codex',['--version'],{stdio:'ignore'}).error){console.error('The Codex CLI was not found. Install it and sign in (codex login), then start again.');return 1}
  const port=wanted&&!await free(wanted)?0:wanted;
  if(port!==wanted)console.log('Port '+wanted+' is taken; using another one.');
  const app=await start({port,debug:values.debug,config,...(values.data?{data:values.data}:{}),...(values.fresh?{memory:null}:{})});
  console.log('On air '+app.url);
  if(values.open)browse(app.url);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{app.close();process.exit(0)});
  return null;
}
main().then(code=>{if(code!==null)process.exitCode=code},error=>{console.error(error.message);process.exitCode=1});
