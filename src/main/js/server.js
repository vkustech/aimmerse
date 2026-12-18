import http from 'node:http';
import fs from 'node:fs';
import {join,extname,dirname} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {once} from 'node:events';
import {home} from './home.js';
import {tiles} from './maps.js';
import {models as codex} from './models.js';
import {models as claude} from './claude.js';
import {gallery} from './pictures.js';
import {source as openSource} from './sources.js';
import {channel} from './channel.js';
import {helpers} from './shape.js';
import {coloursSource} from './look.js';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const shared=['index.html','style.css','tongues.js','kit.js','mechanism.js','stage.js','things.js','atlas.js','qr.js','sheet.js','words.js','line.js','scene.js','melt.js','figures.js','lines.js','main.js'];

// The page is served from the webapp folder; what Flow remembers lives in its data folder.
const webapp=join(import.meta.dirname,'..','webapp');
// llm: who writes, "codex" or "claude". connect opens a live source from the
// configuration; tests give their own.
async function start({port=0,debug=false,data,llm='codex',models,pictures,atlas,names,config={},memory,connect=openSource}={}){
  if(data!==undefined)home.use(data);
  if(memory===undefined)memory=home('last.json');
  atlas??=tiles();
  models??=(llm==='claude'?claude:codex)({debug});
  pictures??=gallery({also:config.mcp?.imageHosts,keys:config.keys});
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
  const prefix='/'+secret+'/',clients=new Set();
  // kit.js is mechanism.cjs itself: one definition for the server, the page and its worker.
  const fileOf=f=>f==='kit.js'?join(import.meta.dirname,'mechanism.cjs'):join(webapp,f);
  const build=createHash('sha1').update(shared.map(f=>fs.readFileSync(fileOf(f))).join()).digest('hex').slice(0,12);
  let pulses=new Map(),flushing;
  // A viewer who has left is written to no more: a closed connection must never stop the channel.
  const write=(res,event,data)=>{if(res.writableEnded||res.destroyed){clients.delete(res);return}try{res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')}catch{clients.delete(res)}};
  function publish(event,data){
    if(event!=='pulse'){
      for(const c of clients)write(c,event,data);
      if(event==='patch'&&data.patch.done)save();
      if(event==='look'&&looks)try{fs.mkdirSync(dirname(looks),{recursive:true});fs.writeFileSync(looks,JSON.stringify(data))}catch{}
      return;
    }
    // Byte counts are real but frequent. Send their sum ten times a second.
    const key=data.role+data.phase,prior=pulses.get(key);
    pulses.set(key,{...data,bytes:(prior?.bytes||0)+data.bytes});
    flushing??=setTimeout(()=>{flushing=null;for(const p of pulses.values())for(const c of clients)write(c,'pulse',p);pulses=new Map()},90);
  }
  // How the screen looks is the viewer's, and is kept beside the last steps.
  const looks=memory&&join(dirname(memory),'look.json');let look;
  try{look=looks&&JSON.parse(fs.readFileSync(looks,'utf8'))}catch{}
  const flow=channel({models,pictures,publish,source,info,debug,names,look,references:config.references,openSource:opened});
  // The next visit opens inside the last one instead of on an empty screen.
  function save(){
    if(!memory)return;
    const steps=flow.snapshot().steps.filter(s=>s.done&&!s.place&&!s.card&&(s.photo||s.shape||s.model||s.map||s.fig||s.things?.length)).slice(-9)
      .map(s=>({...s,addresses:[s.photo?.id,...(s.things||[]).map(t=>t.picture)].filter(Boolean).map(id=>pictures.address(id)).filter(Boolean)}));
    if(steps.length<3)return;
    try{fs.mkdirSync(join(memory,'..'),{recursive:true});fs.writeFileSync(memory,JSON.stringify(steps))}catch{}
  }
  if(memory)try{
    const saved=JSON.parse(fs.readFileSync(memory,'utf8'));
    const ready=saved.filter(s=>{try{s.addresses.forEach(a=>pictures.adopt(a));delete s.addresses;return true}catch{return false}});
    flow.restore(ready);
  }catch{}
  let origin;
  async function handle(req,res){
    const end=status=>res.writeHead(status).end();
    if(req.headers.host!==origin.slice(7))return end(404);
    // Typing the bare address opens the channel. Other sites get nothing.
    if(req.url==='/'&&req.method==='GET'&&req.headers['sec-fetch-dest']==='document'&&['none','same-origin'].includes(req.headers['sec-fetch-site']))
      return res.writeHead(302,{Location:prefix,'Cache-Control':'no-store'}).end();
    if(!req.url.startsWith(prefix))return end(404);
    const url=new URL(req.url,origin),path=url.pathname.slice(prefix.length);
    // Dots in an address may lead out of the private path: nothing is there.
    if(!url.pathname.startsWith(prefix))return end(404);
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    if(req.method==='GET'){
      if(path==='live'){
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8'});
        clients.add(res);res.on('error',()=>{});
        res.on('close',()=>{clients.delete(res);if(!clients.size)flow.disconnect()});
        write(res,'hello',{...flow.snapshot(),build});
        if(clients.size===1)flow.connect(/^[a-z]{2}(-[A-Z]{2})?$/.test(url.searchParams.get('lang')||'')?url.searchParams.get('lang'):undefined);
        return;
      }
      const tile=/^tile\/(relief|vector)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/.exec(path);
      if(tile){
        const [,kind,...zxy]=tile,[z,x,y]=zxy.map(Number);
        if(!atlas.valid(kind,z,x,y))return end(404);
        const data=await atlas.get(kind,z,x,y);
        return res.writeHead(200,{'Content-Type':kind==='relief'?'image/png':'application/octet-stream','Content-Length':data.length,'Cache-Control':'private, max-age=86400'}).end(data);
      }
      const photo=/^photo\/([\w-]{6,60})(\/mask|\/large)?$/.exec(path);
      if(photo){
        const v=(url.searchParams.get('part')||'').split(',').map(Number),area=v.length===4&&v.every(n=>n>=0&&n<=1)&&v[2]>.02&&v[3]>.02?v:undefined;
        const file=await (photo[2]==='/mask'?pictures.mask(photo[1],area):photo[2]==='/large'?pictures.large(photo[1]):pictures.get(photo[1]));
        // A picture without an outline of its own is an ordinary answer, not a failure.
        if(!file)return end(photo[2]==='/mask'?204:404);
        return res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.data.length,'Cache-Control':'private, max-age=3600'}).end(file.data);
      }
      const name=path||'index.html';
      if(!shared.includes(name))return end(404);
      let body=fs.readFileSync(fileOf(name),'utf8');
      // The safe maths functions have one definition, shared with the validator.
      if(name==='stage.js')body+='\nwindow.SHAPE_HELPERS='+JSON.stringify(helpers)+';\n';
      // Colour arithmetic has one definition too: the page and the tests use the same.
      if(name==='stage.js')body+='window.LOOK_COLOURS='+coloursSource+';\n';
      return res.writeHead(200,{'Content-Type':types[extname(name)]+'; charset=utf-8'}).end(body);
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return end(403);
    let raw='';req.setEncoding('utf8');
    for await(const part of req){raw+=part;if(raw.length>40000)return end(413)}
    const body=JSON.parse(raw);
    if(path==='say'){
      if(typeof body.input!=='string'||!body.input.trim()||body.input.length>8000)return end(400);
      flow.say(body.input.trim(),body.at);return end(204);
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
    if(path==='air'){flow.air(body.id);return end(204)}
    // Something did not work for the viewer: the writers hear of it, in a few words.
    if(path==='trouble'){const words=v=>typeof v==='string'?v.slice(0,200):undefined;flow.trouble({kind:words(body.kind),what:words(body.what),where:words(body.where),detail:words(body.detail),id:body.id});return end(204)}
    if(path==='look'){
      if(!Array.isArray(body.point)||!Number.isSafeInteger(body.id))return end(400);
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
  return {url:origin+prefix,flow,close(){
    clearInterval(beat);flow.close();pictures.close?.();for(const c of clients)c.end();server.close();server.closeAllConnections();
  }};
}
export {start};
