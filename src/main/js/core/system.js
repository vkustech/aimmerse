// What differs from one operating system to another, in one place: how a program is found and started, how it is ended,
// how the browser is opened, how a file takes the place of another, which names a file may not have. Every function takes
// the platform (and what it reads of the computer) as a parameter, so that each system can be tested on any other.
import fs from 'node:fs';
import path from 'node:path';
import {homedir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';

// Windows' own programs are named by their whole path: it looks for a bare name in the current folder first.
const variable=(env,name)=>env[Object.keys(env).find(k=>k.toLowerCase()===name)??name];
const system32=(env,name)=>path.win32.join(variable(env,'systemroot')||'C:\\Windows','System32',name);
const isFile=f=>{try{return fs.statSync(f).isFile()}catch{return false}};
// How a command of the owner's PATH is started: {command,args,options} for spawn. Only Windows needs help: there npm
// installs a command as a small .cmd file, which spawn neither finds by its bare name nor starts without a shell. The
// script it names is started with this Node.js instead, so that no shell reads the line; another .cmd goes through cmd.exe.
// What is not found is handed on as it is, and spawn says ENOENT as on every system.
function launch(cli,args,{platform=process.platform,env=process.env,exists=isFile,read=f=>fs.readFileSync(f,'utf8')}={}){
  const plain={command:cli,args,options:{windowsHide:true}};if(platform!=='win32')return plain;
  const {join,dirname,extname}=path.win32,ends=['.com','.exe','.bat','.cmd'],own=ends.includes(extname(cli).toLowerCase());
  const places=/[\\/]/.test(cli)?[cli]:(variable(env,'path')||'').split(';').map(d=>d.replace(/^"|"$/g,'')).filter(Boolean).map(d=>join(d,cli));
  const file=places.flatMap(p=>own?[p]:ends.map(e=>p+e)).find(exists);if(!file)return plain;
  if(!/\.(cmd|bat)$/i.test(file))return {...plain,command:file};
  let script;try{script=/"%(?:~dp0|dp0%)\\?([^"%]+\.[cm]?js)"/i.exec(read(file))?.[1]}catch{}
  if(script&&exists(script=join(dirname(file),script)))return {...plain,command:process.execPath,args:[script,...args]};
  return {command:variable(env,'comspec')||system32(env,'cmd.exe'),args:['/d','/s','/c','"'+['"'+file+'"',...args.map(a=>/^[\w.:/=-]+$/.test(a)?a:'"'+a+'"')].join(' ')+'"'],options:{windowsHide:true,windowsVerbatimArguments:true}};
}
// Ends a program started by launch. Windows has no signals: kill() ends that one process and leaves what it has started
// (Codex behind its npm script), so the whole tree is ended by the system's own tool, before this program may be gone.
function stop(child,{platform=process.platform,env=process.env,run=spawnSync}={}){
  if(!child)return;
  if(platform==='win32'&&child.pid&&child.exitCode===null)run(system32(env,'taskkill.exe'),['/pid',String(child.pid),'/t','/f'],{stdio:'ignore',windowsHide:true,timeout:5000});
  child.kill();
}
// How an address is opened in the owner's browser. The address is the server's own: digits, letters, dashes and slashes.
const opener=(url,{platform=process.platform,env=process.env}={})=>platform==='darwin'?{command:'open',args:[url],options:{detached:true}}
  :platform==='win32'?{command:variable(env,'comspec')||system32(env,'cmd.exe'),args:['/d','/c','start','',url],options:{windowsHide:true}}
  :{command:'xdg-open',args:[url],options:{detached:true}};
// What ends the run in good order. Closing the console window is a SIGHUP on Windows and Ctrl+Break a SIGBREAK. Elsewhere
// SIGHUP is left as it is: whoever starts this with nohup wants it to go on.
const endings=(platform=process.platform)=>platform==='win32'?['SIGINT','SIGTERM','SIGBREAK','SIGHUP']:['SIGINT','SIGTERM'];

const nap=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);
const busy=(error,platform=process.platform)=>platform==='win32'&&/^(EPERM|EACCES|EBUSY)$/.test(error?.code);
// One file takes the place of another in one step. Windows refuses that while anybody has the old one open, a virus
// scanner or another run for some milliseconds; it is tried again, for 150 ms at the most.
function replace(from,to,{platform=process.platform}={}){
  for(let i=0;;i++)try{return fs.renameSync(from,to)}catch(error){if(i>3||!busy(error,platform))throw error;nap(10*2**i)}
}
// A file is written aside and put in place whole: who reads it at that moment gets the old one or the new one, never a
// part, and a link that stood there is replaced, not followed. Throws when it cannot be written, and leaves nothing behind.
function put(file,data,o){
  const part=file+'.'+process.pid+'.'+randomBytes(6).toString('hex')+'.part';
  try{fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});fs.writeFileSync(part,data,{flag:'wx',mode:0o600});replace(part,file,o)}
  catch(error){try{fs.rmSync(part,{force:true})}catch{}throw error}
}
// Removes what may be in use at this moment: on Windows an open file stays, and that is no reason to stop.
const drop=file=>{try{fs.rmSync(file,{recursive:true,force:true,maxRetries:3,retryDelay:30})}catch{}};
// Opens a file, never through a link. Where the system has no flag for it (Windows), it is looked at first.
function openOwn(file,flags,{nofollow=fs.constants.O_NOFOLLOW||0}={}){
  if(!nofollow&&fs.lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink())throw Object.assign(Error('ELOOP: a link: '+file),{code:'ELOOP'});
  return fs.openSync(file,flags|nofollow,0o600);
}
// Windows keeps these few names for its devices, in any folder and whatever stands after the dot.
const reserved=name=>/^(con|prn|aux|nul|(com|lpt)[\d¹²³])(\.|$)/i.test(name);
// A text the owner wrote with an editor of their own: Windows' put a byte-order mark before it, or write it in UTF-16.
const textOf=b=>new TextDecoder(b[0]===0xff&&b[1]===0xfe?'utf-16le':b[0]===0xfe&&b[1]===0xff?'utf-16be':'utf-8').decode(b);

const pathOf=platform=>platform==='win32'?path.win32:path.posix;
// The way from one folder to a path inside it ('' for itself), or undefined when the path lies elsewhere.
function inside(folder,file,platform){
  const p=pathOf(platform),way=p.relative(folder,file);return p.isAbsolute(way)||way==='..'||way.startsWith('..'+p.sep)?undefined:way;
}
// A path as it is shown to the owner: their home folder is "~".
function tilde(file,{platform=process.platform,user=homedir()}={}){
  const way=user?inside(user,file,platform):undefined;return way===undefined?file:way?'~'+pathOf(platform).sep+way:'~';
}
// Windows has no modes: a file there is as private as the folder it lies in. What the owner is told of it at the start;
// nothing on the other systems, where home.js closes the folder itself.
function privacy(folder,{platform=process.platform,user=homedir()}={}){
  if(platform!=='win32')return;
  const at=path.win32.resolve(folder);
  return inside(user,at,platform)===undefined?'What aimmerse keeps lies in '+at+', outside your user profile: on Windows it cannot close that folder to other accounts. Choose one inside your profile with --data, or set its permissions yourself.'
    :'What aimmerse keeps lies in '+tilde(at,{platform,user})+'. On Windows it is as private as your user profile folder, which other ordinary accounts cannot open.';
}
// The owner's folder for downloads. On a Linux desktop it is named in the owner's language, and a file of settings says how.
function downloadsOf({platform=process.platform,env=process.env,user=homedir(),read=f=>fs.readFileSync(f,'utf8')}={}){
  const p=pathOf(platform),usual=p.join(user,'Downloads');if(platform==='win32'||platform==='darwin')return usual;
  try{
    const said=/^\s*XDG_DOWNLOAD_DIR="(.*)"\s*$/m.exec(read(p.join(env.XDG_CONFIG_HOME||p.join(user,'.config'),'user-dirs.dirs')))?.[1].replace(/^\$HOME(?=\/|$)/,()=>user).replace(/\\(.)/g,'$1');
    // The home folder itself is how that file says that there is none.
    if(said&&p.isAbsolute(said)&&p.resolve(said)!==p.resolve(user))return p.resolve(said);
  }catch{}
  return usual;
}
export {launch,stop,opener,endings,busy,replace,put,drop,openOwn,reserved,textOf,tilde,privacy,downloadsOf};
