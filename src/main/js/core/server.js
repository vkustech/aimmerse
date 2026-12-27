import http from 'node:http';
import fs from 'node:fs';
import {join,extname,dirname} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {once} from 'node:events';
import {pipeline} from 'node:stream/promises';
import {home} from './home.js';
import {outliner,download as fetchModel} from '../extensions/looks/index.js';
import {journey,slug,policy} from './journey.js';
import {downloadsOf,drop,reserved,tilde} from './system.js';
import {CAPS,tidy,sizeOf,emptied} from './shelves.js';
import {quoting} from './quoted.js';
import {door} from './door.js';
import {tiles} from '../extensions/maps/index.js';
import {guard} from './net.js';
import {codex as codexWriter,anthropic} from '../extensions/writers/index.js';
const {models:codex}=codexWriter,{models:claude}=anthropic;
import {gallery,measure,rangeOf} from '../extensions/pictures/index.js';
import {source as openSource} from '../extensions/live/index.js';
import {configure,tableWith} from './entrypoints.js';
import {extensionsOf,load} from './extensions.js';
import {channel} from './channel.js';
import * as reserve from './reserve.js';
import {contactOf} from './contact.js';
import * as languages from './languages.js';
import {keeper} from './interests.js';
import {helpers} from '../extensions/builders/drivers/shape.js';
import {coloursSource} from './look.js';
import {library as solidLibrary} from '../extensions/builders/drivers/solids.js';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const shared=['index.html','style.css','languages.js','phrases.js','kit.js','mechanism.js','solid.js','stage.js','things.js','atlas.js','transit.js','qr.js','sheet.js','thread.js','words.js','line.js','scene.js','melt.js','figures.js','lines.js','setup.js','cut.js','depth.js','main.js'];

// The page is served from the webapp folder; what Flow remembers lives in its data folder.
const webapp=join(import.meta.dirname,'..','..','webapp');
// A name not yet taken in a folder: the stem itself, then stem-2, stem-3, …
const free=(folder,stem)=>{for(let n=1;;n++){const name=stem+(n>1?'-'+n:'')+'.html';if(!fs.existsSync(join(folder,name)))return name}};
// llm: who writes, "codex", "claude" or "api" (an endpoint of the owner's choice: then models and names come along). connect opens a live source from the
// configuration; tests give their own.
async function start({now,port=0,debug=false,depth=true,data,downloads:given,llm='codex',models,pictures,atlas,names,config={},memory,connect=openSource,outline,say,transit,reach,extensions,configDir}={}){
  names??={};const since=Date.now();
  // reach: the outside services with the owner's changes ("entrypoints" of the configuration); every part asks through it.
  // The owner's drivers of code, when nobody loaded them yet (aimmerse loads them before it starts this); configDir: where the configuration lies.
  const loaded=reach&&extensions?{drivers:[],declares:[]}:await load(config.extensions,{from:configDir??process.cwd()});
  for(const why of loaded.refused||[])console.error('A driver is left out: '+why);
  reach??=configure(config.entrypoints,tableWith(loaded.declares),{contact:contactOf(config)});
  // The abilities of the engine and their drivers, with the owner's "extensions"; the writer may tweak them per run.
  extensions??=extensionsOf(reach,config.extensions,{loaded});
  // Where a kept journey goes: the folder given, $AIMMERSE_DOWNLOADS, or the system's own (system.js).
  const downloads=()=>given||process.env.AIMMERSE_DOWNLOADS||downloadsOf();
  if(data!==undefined)home.use(data);
  if(memory===undefined)memory=home('last.json');
  // The map's tiles come only from the hosts the map's drivers declared.
  atlas??=tiles({reach,fetcher:guard(reach,['openfreemap','terrain'])});
  // The writers' process starts now, while the browser is still opening. Nothing is asked and nothing is spent by it.
  if(!models){models=(llm==='claude'?claude:codex)({debug});Promise.resolve(models.boot?.()).catch(()=>{})}
  // A start from an empty screen (--fresh) neither reads nor adds to the past searches.
  pictures??=gallery({also:config.mcp?.imageHosts,keys:config.keys,reach,extensions,fresh:!memory});
  // What is kept has a size and an age (shelves.js). A journey is the viewer's own: that one went is said.
  const sweep=()=>{const gone=tidy({keep:extensions.value('data','keep')}).journeys;pictures.tidy?.();
    if(gone)console.error((gone>1?gone+' saved journeys were':'A saved journey was')+' deleted from the data folder: it keeps them for '+CAPS.journeys.days+' days and up to '+CAPS.journeys.most/1e6+' MB. Copies made with Download stay.')};
  sweep();const sweeping=setInterval(sweep,36e5);sweeping.unref();
  // A source that does not answer in time is left out; the flow goes on air without it.
  // Sources the owner has prepared, with whatever access they need. When the
  // viewer names one of them, it is opened as the owner set it up.
  const prepared=[config.mcp,...(Array.isArray(config.sources)?config.sources:[])].filter(s=>s&&typeof s.url==='string');
  const opened=asked=>{
    let at;try{at=new URL(asked.url)}catch{return connect(asked)}
    const own=prepared.find(k=>{try{const u=new URL(k.url);return u.href===at.href||u.hostname===at.hostname&&(at.pathname==='/'||at.pathname==='/mcp'&&u.pathname!=='/mcp')}catch{return false}});
    return connect(own||asked);
  };
  let source=config.mcp&&connect(config.mcp),info;
  if(source)info=await Promise.race([source.open(),new Promise(r=>setTimeout(r,6000).unref())]).catch(error=>{if(debug)console.log('source:',error.message)});
  if(!info?.tools.length)source=info=undefined;
  // With a fixed port the private address is kept too, so that an open page
  // finds its channel again after a restart.
  const key=home('address');
  let secret;
  if(port)try{secret=fs.readFileSync(key,'utf8')}catch{}
  if(!/^[\w-]{24}$/.test(secret||'')){
    secret=randomBytes(18).toString('base64url');
    if(port){fs.mkdirSync(join(key,'..'),{recursive:true});fs.writeFileSync(key,secret,{mode:0o600})}
  }
  const prefix='/'+secret+'/',clients=new Set(),entrance=door({now});
  // kit.js is mechanism.cjs itself: one definition for the server, the page and its worker.
  const fileOf=f=>f==='kit.js'?join(import.meta.dirname,'..','extensions','builders','drivers','mechanism.cjs'):join(webapp,f);
  // Both the live page and offline journeys carry the same favicon.
  const icon='data:image/svg+xml;base64,'+fs.readFileSync(join(webapp,'../resources/icon.svg')).toString('base64');
  // One of the page's own files, as the page gets it.
  const served=name=>{
    let body=fs.readFileSync(fileOf(name),'utf8');
    if(name==='index.html')body=body.replace('../resources/icon.svg',icon);
    // The safe maths functions have one definition, shared with the validator; colour arithmetic has one too.
    // The shapes a solid thing's program may call have one definition, shared with the validator and the builder's prompt.
    if(name==='solid.js')body+='\nself.SOLID_LIBRARY='+JSON.stringify(solidLibrary)+';\n';
    if(name==='stage.js')body+='\nwindow.SHAPE_HELPERS='+JSON.stringify(helpers)+';\nwindow.LOOK_COLOURS='+coloursSource+';\n';
    return body;
  };
  const asked=new Set(); // map tiles this run has shown
  let first=typeof say==='string'&&say.trim()?say.trim():null;
  const build=createHash('sha1').update(shared.map(served).join()).digest('hex').slice(0,12);
  let pulses=new Map(),flushing;
  // A viewer who has left is written to no more: a closed connection must never stop the channel.
  const write=(res,event,data)=>{if(res.writableEnded||res.destroyed){clients.delete(res);return}try{res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')}catch{clients.delete(res)}};
  function publish(event,data){
    if(event!=='pulse'){
      for(const c of clients)write(c,event,data);
      if(event==='patch'&&['done','shape','model','solidScene','mechanism'].some(k=>data.patch[k])||['turn','again','drop'].includes(event))save();
      if(event==='look'&&looks)try{fs.mkdirSync(dirname(looks),{recursive:true});fs.writeFileSync(looks,JSON.stringify(data))}catch{}
      return;
    }
    // Byte counts are real but frequent. Send their sum ten times a second.
    const key=data.role+data.phase,prior=pulses.get(key);
    pulses.set(key,{...data,bytes:(prior?.bytes||0)+data.bytes});
    flushing??=setTimeout(()=>{flushing=null;for(const p of pulses.values())for(const c of clients)write(c,'pulse',p);pulses=new Map()},90);
  }
  // What the settings screen shows: who writes, what it has cost so far, what is kept on disk.
  const version=(()=>{try{return JSON.parse(fs.readFileSync(new URL('../../../../package.json',import.meta.url),'utf8')).version}catch{return ''}})();
  // With an endpoint of the owner's choice only the models they named are known.
  const known=llm==='api'?{writer:names?.mind,eye:names?.eye,writers:[...new Set([names?.mind,names?.eye,...(Array.isArray(config.api?.writers)?config.api.writers:[])].filter(Boolean))],eyes:[...new Set([names?.eye,names?.mind,...(Array.isArray(config.api?.eyes)?config.api.eyes:[])].filter(Boolean))]}
    :llm==='claude'?{writer:'claude-opus-5-5',eye:'claude-haiku-5-5',writers:['claude-opus-5-5','claude-sonnet-5-5','claude-fable-5-2','claude-haiku-5-5'],eyes:['claude-haiku-5-5','claude-sonnet-5-5']}
    :{writer:'gpt-6.2-sol',eye:'gpt-6.1-terra',writers:['gpt-6.2-sol','gpt-6.1-terra'],eyes:['gpt-6.1-terra','gpt-6.2-sol']};
  // What each act of the settings empties. Pictures: all that was looked up, the words that were searched for among it.
  // Maps: the tiles and the lines of cities. What cannot simply be fetched again goes only by an act of its own name:
  // the saved journeys, and the machines, which take minutes of a model to build.
  const shelves={pictures:['files','depth','data','library.json'],maps:['tiles','transit'],journeys:['journeys'],mechanisms:['mechanisms','mechanisms/refs','words.json']};
  const placed=name=>shelves[name].map(p=>home(...p.split('/')));
  const setup=()=>{
    const now=flow.snapshot().look,spent=models.usage?.()||null;
    return {version,llm,language:tongue.get(),models:{writer:names.mind||names.hand||known.writer,eye:names.eye||known.eye,writers:known.writers,eyes:known.eyes},look:{theme:now.theme==='light'?'light':'dark',textSize:now.textSize||1},
      usage:spent&&{since,calls:spent.calls,input:spent.input,output:spent.output,writers:['mind','hand','shape','build','fix'].reduce((s,k)=>{const r=spent.roles[k];return r?{calls:s.calls+r.calls,input:s.input+r.input,output:s.output+r.output}:s},{calls:0,input:0,output:0})},
      cache:{...Object.fromEntries(Object.keys(shelves).map(k=>[k,sizeOf(...placed(k))])),folder:tilde(home())},interests:interests.shown()};
  };
  // Who lifts subjects off their backgrounds: the computer itself where it can
  // ("native", macOS), otherwise a small model in the viewer's page ("model"),
  // fetched once; "none" if neither is to be had. AIMMERSE_CUT=model|off decides it by hand.
  // The page's small models come only from the hosts their drivers declared.
  const models4page=guard(reach,['onnx-runtime','u2net','depth-anything']);
  outline??=outliner({...(debug?{}:{say(){}}),reach,fetcher:url=>fetchModel(url,models4page)});
  let cut='none';
  (async()=>{
    const asked=process.env.AIMMERSE_CUT;
    if(asked==='off')return 'none';
    // Whoever brings their own pictures brings their outlines too.
    if(typeof pictures.cuts!=='function')return 'native';
    if(asked!=='model'&&await Promise.resolve(pictures.cuts()).catch(()=>false))return 'native';
    return await outline.prepare()?'model':'none';
  })().then(mode=>{cut=mode;if(debug)console.log('outlines:',mode);const why=mode!=='native'&&!process.env.AIMMERSE_CUT&&pictures.uncut?.();if(why&&debug)console.log(why);publish('cut',mode)},()=>{});
  // Depth: a second small model in the page tells how far each part of a photograph is, on every computer. What it
  // measures comes back here and is kept for this run, so a picture is measured once and a saved journey can carry it.
  // --no-depth or AIMMERSE_DEPTH=off leaves photographs flat, and nothing is fetched for it.
  let relief='none';const depths=new Map();
  if(depth!==false&&process.env.AIMMERSE_DEPTH!=='off'&&typeof outline.prepareDepth==='function')Promise.resolve(outline.prepareDepth()).then(ok=>{relief=ok?'model':'none';if(debug)console.log('depth:',relief);if(ok)publish('depth',relief)},()=>{});
  const png=data=>data.length>60&&data.length<=120000&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&data.toString('latin1',12,16)==='IHDR'&&data.readUInt32BE(16)<=512&&data.readUInt32BE(20)<=512;
  // What was measured is kept on disk too, a small file beside the pictures, so a picture met again in a later run
  // has its depth at once. Not for a picture the viewer brought: nothing of theirs outlives the run.
  const deep=id=>join(home('depth'),id+'.png'),lasting=id=>!id.startsWith('own');
  const depthOf=id=>{
    if(depths.has(id))return depths.get(id);
    if(lasting(id))try{const data=fs.readFileSync(deep(id));if(png(data)){depths.set(id,data);if(depths.size>300)depths.delete(depths.keys().next().value);return data}}catch{}
    return null;
  };
  // The folder does not grow without end: past 4000 files the oldest thousand go.
  try{const all=fs.readdirSync(home('depth'));if(all.length>4000)for(const f of all.map(f=>[f,fs.statSync(join(home('depth'),f)).mtimeMs]).sort((a,b)=>a[1]-b[1]).slice(0,1000))fs.rmSync(join(home('depth'),f[0]),{force:true})}catch{}
  // How the screen looks is the viewer's, and is kept beside the last steps.
  const looks=memory&&join(dirname(memory),'look.json');let look;
  try{look=looks&&JSON.parse(fs.readFileSync(looks,'utf8'))}catch{}
  // So is the language of the page, once the viewer has chosen one.
  const tongue=languages.keeper(memory&&join(dirname(memory),'language.json'));
  // And what they care about, learned from what they do. A start from an empty screen (--fresh) neither reads nor feeds the
  // list; "remember" in the configuration switches it off for good, and so does anything there that is not plainly a yes.
  const interests=keeper({file:memory?join(dirname(memory),'interests.json'):home('interests.json'),fresh:!memory,allowed:config.remember===undefined||config.remember===true});
  const flow=channel({models,pictures,publish,source,info,interests,debug,names,look,references:config.references,openSource:opened,transit,reach,extensions});
  // The next visit opens with what was ready and never seen, instead of on an empty screen (reserve.js).
  // Which of them come back is known when the first page says its language; until then the file is left as it is.
  let over=false,rest=null;
  function save(){
    if(!memory||over||!rest)return;
    const {last,brief,...now}=flow.reserve(),kept=reserve.pack({...now,rest},{version,brief,address:id=>pictures.address?.(id)});
    // Until something of this run has been seen, the end of the last one is still the end.
    if(!now.seen.length)kept.seen=last;
    reserve.write(memory,kept);
  }
  function reopen(language){
    if(!memory||rest)return;
    const kept=reserve.unpack(reserve.read(memory),{version,language:languages.known(language?.slice(0,2))?language.slice(0,2):'en',adopt:a=>pictures.adopt(a),stored:a=>pictures.stored?.(a)??true});rest=kept.rest;
    // With a first line given, that line is the start: what was kept gives way to it, as to any line.
    if(!first)flow.restore(kept);
  }
  // Made anew at every start: scenes are numbered from 1 again, and a page left open tells by it that it must begin anew too.
  const run=randomBytes(9).toString('base64url');
  let origin;
  async function handle(req,res){
    const end=status=>res.writeHead(status).end();
    res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
    if(req.headers.host!==origin.slice(7))return end(404);
    // The bare address never tells the private one: any program of any account here can ask, with whatever headers.
    // Beside it only the one-time address of door.js is known without the private path: used up, late or wrong, it says the same.
    if(req.method==='GET'&&entrance.opens(req.url))return res.writeHead(302,{Location:prefix,'Cache-Control':'no-store'}).end();
    if((req.url==='/'||req.url.startsWith('/open/'))&&req.method==='GET')return res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}).end('Use the address printed in the terminal.\n');
    if(!req.url.startsWith(prefix))return end(404);
    const url=new URL(req.url,origin),path=url.pathname.slice(prefix.length);
    // Dots in an address may lead out of the private path: nothing is there.
    if(!url.pathname.startsWith(prefix))return end(404);
    res.setHeader('Cache-Control','no-store');
    // The page compiles one thing itself, the outline model's runtime, and only from this server.
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    // Everything the page loads comes from here, so it may be kept apart from other sites: that lets the model use several threads.
    res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    if(req.method==='GET'){
      if(path==='setup'){flow.covered?.();return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(setup()))}
      // The outline model and what runs it, for the page's own worker.
      if(path.startsWith('cut/')){const part=outline.file(path.slice(4));return part?res.writeHead(200,{'Content-Type':part.type,'Content-Length':part.data.length,'Cache-Control':'private, max-age=86400'}).end(part.data):end(404)}
      if(path==='live'){
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8'});
        const lang=tongue.get()||(/^[a-z]{2}(-[A-Z]{2})?$/.test(url.searchParams.get('lang')||'')?url.searchParams.get('lang'):undefined);reopen(lang);
        clients.add(res);res.on('error',()=>{});
        res.on('close',()=>{clients.delete(res);if(!clients.size)flow.disconnect()});
        write(res,'hello',{...flow.snapshot(),run,build,cut,depth:relief,language:tongue.get()});
        if(clients.size===1)flow.connect(lang,{quiet:!!first});
        // A prompt given on the command line is said once, when the first viewer is there to see the answer.
        if(first){const text=first;first=null;flow.say(text)}
        return;
      }
      const tile=/^tile\/(relief|vector)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/.exec(path);
      if(tile){
        const [,kind,...zxy]=tile,[z,x,y]=zxy.map(Number);
        if(!atlas.valid(kind,z,x,y))return end(404);
        const data=await atlas.get(kind,z,x,y);asked.add(path);if(asked.size>900)asked.delete(asked.values().next().value);
        return res.writeHead(200,{'Content-Type':kind==='relief'?'image/png':'application/octet-stream','Content-Length':data.length,'Cache-Control':'private, max-age=86400'}).end(data);
      }
      // The film of a picture that has one, by the ranges a video element asks for, straight from the disk. One that cannot be
      // had is told with the reason: 404 there is none, 503 its host asked for a pause (Retry-After), 502 it did not come.
      const film=/^photo\/([\w-]{6,60})\/film$/.exec(path)?.[1];
      if(film){
        const plain=(status,why,head={})=>res.writeHead(status,{'Content-Type':'application/json',...head}).end(JSON.stringify({film:null,why}));
        let got,from;try{if(typeof pictures.film!=='function')return plain(404,'There are no films');got=await pictures.film(film);from=await fs.promises.open(got.file)}
        catch(error){return plain(error.status||502,error.status?error.message:'The film cannot be read',error.seconds?{'Retry-After':String(error.seconds)}:{})}
        const range=rangeOf(req.headers.range,got.bytes);
        if(range===false){await from.close();return res.writeHead(416,{'Content-Range':'bytes */'+got.bytes}).end()}
        const {start,end}=range||{start:0,end:got.bytes-1};
        res.writeHead(range?206:200,{'Content-Type':got.type,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'private, max-age=3600',...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+got.bytes}:{})});
        // The viewer may leave in the middle of it: the file is closed all the same.
        return pipeline(from.createReadStream({start,end}),res).catch(()=>{});
      }
      const photo=/^photo\/([\w-]{6,60})(\/mask|\/large|\/close|\/depth)?$/.exec(path);
      // A picture the viewer brought is theirs: the browser is told to keep no copy of it, nor of anything made from it.
      const hold=photo&&lasting(photo[1])?'private, max-age=3600':'no-store';
      if(photo?.[2]==='/depth'){const data=pictures.flat?.(photo[1])?null:depthOf(photo[1]);return data?res.writeHead(200,{'Content-Type':'image/png','Content-Length':data.length,'Cache-Control':hold}).end(data):end(204)}
      if(photo){
        const v=(url.searchParams.get('part')||'').split(',').map(Number),area=v.length===4&&v.every(n=>n>=0&&n<=1)&&v[2]>.02&&v[3]>.02?v:undefined;
        // A close view: ?part=x,y,w,h in shares of the picture, &long= the pixels its long side takes on the screen. The file is
        // that part itself or a larger copy that holds it: x-part says where in the file it lies, x-long its real pixels.
        if(photo[2]==='/close'){
          if(!area||area[0]+area[2]>1.001||area[1]+area[3]>1.001||typeof pictures.view!=='function')return end(400);
          const view=await pictures.view(photo[1],area,Number(url.searchParams.get('long'))||undefined);if(!view)return end(404);
          return res.writeHead(200,{'Content-Type':view.type,'Content-Length':view.data.length,'X-Part':view.part.join(','),'X-Long':view.long,'Cache-Control':hold}).end(view.data);
        }
        const file=await (photo[2]==='/mask'?pictures.mask(photo[1],area):pictures.clear?.(photo[1])||(photo[2]==='/large'?pictures.large(photo[1]):pictures.get(photo[1])));
        // A picture without an outline of its own is an ordinary answer, not a failure.
        if(!file)return end(photo[2]==='/mask'?204:404);
        return res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.data.length,'Cache-Control':hold}).end(file.data);
      }
      // A saved journey, to look at: a page that carries its own scripts, so it gets rules of its own and may reach nothing.
      // A name in another alphabet arrives encoded in the address; it is read as written.
      const journeyed=/^journey\//.test(path)&&(()=>{try{return decodeURIComponent(path)}catch{return ''}})();
      if(journeyed&&/^journey\/[\p{L}\p{N}\p{M}-]{1,80}\.html$/u.test(journeyed)&&!reserved(journeyed.slice(8))){
        let saved;try{saved=fs.readFileSync(join(home('journeys'),journeyed.slice(8)))}catch{return end(404)}
        // Sandboxed, it has an origin of its own that is nobody's: a script in it could neither read the channel nor speak as
        // the viewer, though it came from this very address. Its links open as ordinary pages. A sandboxed page may not ask
        // to be kept apart from others (Cross-Origin-Opener-Policy): a browser refuses to open one that does.
        res.setHeader('Content-Security-Policy',policy("'unsafe-inline'")+"; frame-ancestors 'none'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox");
        res.removeHeader('Cross-Origin-Opener-Policy');res.removeHeader('Cross-Origin-Embedder-Policy');
        return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(saved);
      }
      const name=path||'index.html';
      if(!shared.includes(name))return end(404);
      return res.writeHead(200,{'Content-Type':types[extname(name)]+'; charset=utf-8'}).end(served(name));
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return end(403);
    let raw='';req.setEncoding('utf8');
    // A saved journey brings the map tiles of its scenes along, so it may say more; a picture the viewer brings, more still.
    for await(const part of req){raw+=part;if(raw.length>(path==='picture'?8400000:path==='journey'?400000:path==='depth'?170000:40000))return end(413)}
    const body=JSON.parse(raw);
    // The owner changes a setting: how the screen looks, who writes, what is kept.
    if(path==='setup'){
      const id=v=>typeof v==='string'&&/^[\w.:/-]{2,80}$/.test(v)?v:undefined;
      if(body.theme==='dark'||body.theme==='light'||Number.isFinite(body.textSize))flow.relook({...(body.theme?{theme:body.theme}:{}),...(Number.isFinite(body.textSize)?{textSize:body.textSize}:{})});
      tongue.set(body.language);if(languages.known(body.language))flow.speak(body.language);
      if(id(body.writer)||id(body.eye)){if(id(body.writer))names.mind=names.hand=body.writer;if(id(body.eye))names.eye=body.eye;flow.retune()}
      if(typeof body.clear==='string'&&Object.hasOwn(shelves,body.clear))for(const at of placed(body.clear))/\.json$/.test(at)?drop(at):emptied(at);
      // What this run holds in memory of them goes too, or it would be written again.
      if(body.clear==='pictures'){depths.clear();pictures.forget?.()}
      if(body.clear==='mechanisms')flow.unlearn?.();
      // What the viewer cares about is under their hand: one subject forgotten, all of them, or the remembering itself on or off.
      if(body.clear==='interests')interests.clear();
      if(typeof body.forget==='string')interests.forget(body.forget);
      if(typeof body.remember==='boolean')interests.remember(body.remember);
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(setup()));
    }
    // The page has measured a picture's depth: a small grey PNG of a picture this run really has. It is kept as it came.
    if(path==='depth'){
      if(typeof body.id!=='string'||!/^[\w-]{6,60}$/.test(body.id)||typeof body.png!=='string'||!/^[A-Za-z0-9+/]+=*$/.test(body.png))return end(400);
      const data=Buffer.from(body.png,'base64');
      if(!png(data)||!await Promise.resolve(pictures.get(body.id)).catch(()=>null))return end(400);
      depths.set(body.id,data);if(depths.size>300)depths.delete(depths.keys().next().value);
      if(lasting(body.id))try{fs.mkdirSync(home('depth'),{recursive:true});fs.writeFileSync(deep(body.id),data)}catch{}
      return res.writeHead(200,{'Content-Type':'application/json'}).end('{}');
    }
    // The viewer saves what they have seen as a page that plays by itself.
    if(path==='journey'){
      const steps=flow.journey();
      if(!steps.length)return end(409);
      // The owner's private instructions, where the writer was given any, are read now, compared, and forgotten.
      const files=models.instructions?.()||[],quotes=files.length?await quoting(files):null;
      const made=await journey({steps,...(quotes?{quotes}:{}),look:flow.snapshot().look,pictures:{get:id=>pictures.clear?.(id)||pictures.get(id),mask:(id,part)=>pictures.mask?.(id,part),depth:id=>{const data=depthOf(id);return data?{data}:null}},own:prepared.map(k=>{try{return new URL(k.url).host}catch{return ''}}).filter(Boolean),language:/^[a-z]{2}$/.test(body.language||'')?body.language:'en',version,tiles:body.tiles&&typeof body.tiles==='object'?body.tiles:{},asked:[...asked],valid:(kind,z,x,y)=>atlas.valid(kind,z,x,y),
        tile:p=>{const [,kind,z,x,y]=p.split('/');return atlas.get(kind,+z,+x,+y)},read:name=>name==='journey.js'||name==='scene.js'?fs.readFileSync(join(webapp,name),'utf8'):served(name)});
      if(made.quoted)console.error((made.quoted>1?made.quoted+' scenes were':'A scene was')+' left out of the saved journey: '+(made.quoted>1?'they':'it')+' quoted your private Codex instructions.');
      if(made.lost.length)console.error((made.lost.length>1?made.lost.length+' scenes were':'A scene was')+' left out of the saved journey: '+(made.lost.length>1?'their pictures are':'its picture is')+' no longer kept. '+made.lost.join('; '));
      if(made.unstripped)console.error((made.unstripped>1?made.unstripped+' pictures went':'A picture went')+' into the saved journey as delivered: '+(made.unstripped>1?'their files':'its file')+' could not be read, so what their source wrote into them, such as a place or a name, may still be there.');
      if(!made.scenes)return end(409);
      // The name says what it is about, not when it was saved: the file travels to other people.
      const folder=home('journeys');fs.mkdirSync(folder,{recursive:true});
      const name=free(folder,slug(made.title));fs.writeFileSync(join(folder,name),made.html,{flag:'wx'});
      sweep();
      if(debug)console.log('journey saved:',name,made.scenes,'scenes,',Math.round(made.html.length/1e5)/10,'MB');
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({name,file:tilde(join(folder,name)),scenes:made.scenes,left:made.left,lost:made.lost,bytes:Buffer.byteLength(made.html)}));
    }
    // A saved journey put into the viewer's downloads folder by the server itself: a browser download would write the
    // address it came from (this server's private prefix and port) into the file's metadata.
    if(path==='journey/keep'){
      const name=typeof body.name==='string'?body.name:'';
      if(!/^[\p{L}\p{N}\p{M}-]+\.html$/u.test(name)||name.length>90||reserved(name))return end(400);
      const from=join(home('journeys'),name);if(!fs.existsSync(from))return end(404);
      const into=downloads();
      try{if(!fs.statSync(into).isDirectory())return end(409);fs.accessSync(into,fs.constants.W_OK)}catch{return end(409)}
      let kept;try{kept=free(into,name.slice(0,-5));fs.copyFileSync(from,join(into,kept),fs.constants.COPYFILE_EXCL)}catch{return end(409)}
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({file:tilde(join(into,kept))}));
    }
    if(path==='say'){
      if(typeof body.input!=='string'||!body.input.trim()||body.input.length>8000)return end(400);
      flow.say(body.input.trim(),body.at);return end(204);
    }
    // A picture the viewer brought, dropped or pasted. The page has drawn it again as a JPEG, so only its pixels come,
    // nothing else the file carried; one that is see-through comes once more as a PNG of the same size (clear), for the page. It
    // is kept for this run; a store that cannot keep one says so.
    if(path==='picture'){
      if(typeof pictures.bring!=='function')return end(409);
      if(typeof body.image!=='string'||!/^[A-Za-z0-9+/]+=*$/.test(body.image))return end(400);
      const data=Buffer.from(body.image,'base64'),size=measure(data);
      if(data.length>3*2**20)return end(413);
      if(data.length<4||data[0]!==0xff||data[1]!==0xd8||data[2]!==0xff||!size||[size.w,size.h].some(v=>!(v>=16&&v<=4096)))return end(400);
      const clear=body.clear===undefined?undefined:typeof body.clear==='string'&&/^[A-Za-z0-9+/]+=*$/.test(body.clear)?Buffer.from(body.clear,'base64'):null,own=clear&&measure(clear);
      if(clear===null||clear&&(clear.length>3*2**20||clear.length<33||clear.readUInt32BE(0)!==0x89504e47||own?.w!==size.w||own?.h!==size.h))return end(400);
      const id=pictures.bring({type:'image/jpeg',data,...(clear?{clear}:{})});
      flow.show({picture:id,words:typeof body.words==='string'?body.words.trim().slice(0,8000):'',at:body.at});
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({id}));
    }
    if(path==='browse'){
      const whole=v=>Number.isSafeInteger(v)&&v>=0&&v<1000?v:undefined;
      const found=await flow.browse(body.id,{tab:whole(body.tab),sort:whole(body.sort),page:whole(body.page)}).catch(()=>null);
      return found?res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({things:found})):end(502);
    }
    if(path==='act'){
      const words=v=>typeof v==='string'?v.slice(0,600):undefined;
      const did=await flow.act({kind:String(body.kind||''),id:body.id,thing:typeof body.thing==='string'?body.thing:undefined,index:body.index,basket:body.basket,what:words(body.what),around:words(body.around),where:words(body.where),point:Array.isArray(body.point)&&body.point.length===2&&body.point.every(Number.isFinite)?body.point:undefined});
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(did||{}));
    }
    if(path==='air'){flow.air(body.id,body.language);save();return end(204)}
    // The page's screen, measured coarsely: its shape, touch or pointer, how many words and names fit, less motion.
    // Only known values pass (viewer.js); it is told to the writers and never kept.
    if(path==='viewer'){flow.viewer?.(body);return end(204)}
    // The page's graphics card could not compile a solid thing: its builder mends it once.
    if(path==='solid'){flow.unbuilt(body.id,typeof body.error==='string'?body.error:'');return end(204)}
    // Something did not work for the viewer: the writers hear of it, in a few words.
    if(path==='trouble'){const words=v=>typeof v==='string'?v.slice(0,200):undefined;flow.trouble({kind:words(body.kind),what:words(body.what),where:words(body.where),detail:words(body.detail),id:body.id});return end(204)}
    if(path==='look'){
      if(!Array.isArray(body.point)||!Number.isFinite(body.id))return end(400);
      const crop=Array.isArray(body.crop)&&body.crop.length===4&&body.crop.every(n=>Number.isFinite(n)&&n>=0&&n<=1)?body.crop:undefined;
      if(body.ahead===true){if(crop)flow.foresee(body.id,body.point,crop);return res.writeHead(200,{'Content-Type':'application/json'}).end('{}')}
      const name=await flow.look(body.id,body.point,typeof body.thing==='string'?body.thing:undefined,body.into===true,crop);
      const detail=body.into===true&&flow.detailed?.(body.id);
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({name:name||null,detail:!!detail}));
    }
    end(404);
  }
  const server=http.createServer((req,res)=>handle(req,res).catch(error=>{
    if(debug)console.log(req.url.slice(prefix.length),error.message);
    if(!res.headersSent)res.writeHead(500);res.end();
  }));
  server.listen(port,'127.0.0.1');await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;
  const beat=setInterval(()=>{for(const c of clients)c.write(': on air\n\n')},12000);
  // once: a one-time address for the command that opens the browser.
  return {url:origin+prefix,once:()=>origin+entrance.make(),flow,close(){
    clearInterval(beat);clearInterval(sweeping);save();over=true;flow.close();interests.close();pictures.close?.();for(const c of clients)c.end();server.close();server.closeAllConnections();
  }};
}
export {start};
