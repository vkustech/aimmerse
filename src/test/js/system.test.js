// What differs between macOS, Linux and Windows (core/system.js), each tested on whatever system this is: the platform is a
// parameter, and what the system would refuse is refused by a stand-in.
import {nowhere} from './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {launch,stop,opener,endings,replace,put,openOwn,reserved,textOf,tilde,privacy,downloadsOf} from '../../main/js/core/system.js';
import {keeper} from '../../main/js/core/interests.js';
import {slug as machine} from '../../main/js/extensions/builders/drivers/mechanisms.js';
import {start} from './closing.js';
import {links} from './program.js';

const folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'flow-system-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
const fault=code=>Object.assign(Error(code),{code});
// Puts a stand-in over one function of the file system for the time of a test.
const instead=(t,name,make)=>{const real=fs[name];fs[name]=make(real);const back=()=>{fs[name]=real};t.after(back);return back};

// As npm writes it (cmd-shim), shortened, and as pnpm does.
const npm='@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n) ELSE (\r\n  SET "_prog=node"\r\n  SET PATHEXT=%PATHEXT:;.JS;=;%\r\n)\r\n\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n';
const pnpm='@SETLOCAL\r\n@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\..\\store\\codex\\bin\\codex.js" %*\r\n)\r\n';
test('On Windows Codex is started however it was installed, and no shell reads the line where npm did it',()=>{
  const args=['app-server','--stdio'],env={Path:'C:\\Windows;"C:\\Users\\Ann Lee\\npm";C:\\tools',ComSpec:'C:\\Windows\\System32\\cmd.exe'};
  const on=(files,cli='codex')=>launch(cli,args,{platform:'win32',env,exists:f=>f in files,read:f=>files[f]});
  const at='C:\\Users\\Ann Lee\\npm\\',script=at+'node_modules\\@openai\\codex\\bin\\codex.js';
  // The file without an ending is the one npm writes for shells of Unix: it is no program here.
  assert.deepEqual(on({[at+'codex']:'#!/bin/sh',[at+'codex.cmd']:npm,[script]:''}),{command:process.execPath,args:[script,...args],options:{windowsHide:true}});
  assert.equal(on({[at+'codex.cmd']:pnpm,['C:\\Users\\Ann Lee\\store\\codex\\bin\\codex.js']:''}).args[0],'C:\\Users\\Ann Lee\\store\\codex\\bin\\codex.js');
  assert.deepEqual(on({'C:\\tools\\codex.exe':'',[at+'codex.exe']:'',[at+'codex.cmd']:npm}),{command:at+'codex.exe',args,options:{windowsHide:true}},'the first folder of the PATH wins, and a program goes before a script');
  for(const files of [{[at+'codex.cmd']:'@echo off\r\nother.exe %*'},{[at+'codex.cmd']:npm}])
    assert.deepEqual(on(files),{command:env.ComSpec,args:['/d','/s','/c','""'+at+'codex.cmd" app-server --stdio"'],options:{windowsHide:true,windowsVerbatimArguments:true}});
  assert.equal(on({'D:\\x\\codex.exe':''},'D:\\x\\codex').command,'D:\\x\\codex.exe');assert.equal(on({'D:\\x\\codex.exe':''},'D:\\x\\codex.exe').command,'D:\\x\\codex.exe');
  assert.equal(on({}).command,'codex','what is not there is left to spawn, which says ENOENT');assert.equal(launch('codex',args,{platform:'win32',env:{}}).command,'codex');
  for(const platform of ['linux','darwin'])assert.deepEqual(launch('codex',args,{platform,env}),{command:'codex',args,options:{windowsHide:true}});
});
test('On Windows a program is ended with everything it has started, elsewhere by a signal; one that is over is not looked for',()=>{
  const child=(more={})=>({pid:77,exitCode:null,killed:0,kill(){this.killed++},...more}),ran=[],run=(...a)=>ran.push(a),env={SystemRoot:'D:\\Win'};
  const one=child();stop(one,{platform:'win32',env,run});assert.deepEqual(ran.map(r=>r.slice(0,2)),[['D:\\Win\\System32\\taskkill.exe',['/pid','77','/t','/f']]]);assert.equal(one.killed,1);
  stop(child({exitCode:0}),{platform:'win32',env,run});stop(child({pid:undefined}),{platform:'win32',env,run});stop(undefined,{platform:'win32',env,run});assert.equal(ran.length,1);
  const two=child();stop(two,{platform:'linux',env,run});assert.equal(two.killed,1);assert.equal(ran.length,1);
});
test('The address is opened by what each system has for it, and each run ends by the signals its system has',()=>{
  const url='http://127.0.0.1:4319/abc_-1/';
  assert.deepEqual(opener(url,{platform:'darwin'}),{command:'open',args:[url],options:{detached:true}});assert.deepEqual(opener(url,{platform:'linux'}).command,'xdg-open');
  assert.deepEqual(opener(url,{platform:'win32',env:{}}),{command:'C:\\Windows\\System32\\cmd.exe',args:['/d','/c','start','',url],options:{windowsHide:true}},'never a cmd.exe that lies in the current folder');
  assert.deepEqual(endings('linux'),['SIGINT','SIGTERM'],'nohup keeps its meaning');assert.ok(endings('win32').includes('SIGHUP')&&endings('win32').includes('SIGBREAK'));
});
test('A file that is open for a moment is replaced on Windows a little later; what stays shut is told, and nothing is left behind',t=>{
  const dir=folder(t),file=path.join(dir,'deep','a.json');put(file,'one');let refusals=0,tries=0;
  const back=instead(t,'renameSync',real=>(...a)=>{tries++;if(refusals-->0)throw fault('EPERM');return real(...a)});
  refusals=2;put(file,'two',{platform:'win32'});assert.equal(fs.readFileSync(file,'utf8'),'two');assert.equal(tries,3);
  tries=0;refusals=1;assert.throws(()=>put(file,'three',{platform:'linux'}),{code:'EPERM'});assert.equal(tries,1,'elsewhere it is no matter of time');
  tries=0;refusals=99;assert.throws(()=>put(file,'three',{platform:'win32'}),{code:'EPERM'});assert.equal(tries,5);
  back();assert.equal(fs.readFileSync(file,'utf8'),'two');assert.deepEqual(fs.readdirSync(path.dirname(file)),['a.json']);
  assert.throws(()=>replace(path.join(dir,'none'),file,{platform:'win32'}),{code:'ENOENT'});assert.throws(()=>put(nowhere,'x'));
});
test('A link is not opened, also where the system has no flag for that',t=>{
  const dir=folder(t);if(!links(dir))return t.skip('this account may make no links');
  const theirs=path.join(dir,'theirs'),link=path.join(dir,'link');fs.writeFileSync(theirs,'x');fs.symlinkSync(theirs,link);
  assert.throws(()=>openOwn(link,fs.constants.O_RDONLY,{nofollow:0}),{code:'ELOOP'});fs.closeSync(openOwn(theirs,fs.constants.O_RDONLY,{nofollow:0}));
  const fresh=path.join(dir,'fresh');fs.closeSync(openOwn(fresh,fs.constants.O_WRONLY|fs.constants.O_CREAT,{nofollow:0}));assert.ok(fs.existsSync(fresh));
});
test('A lock that Windows calls "not permitted" is waited for, a folder that stays shut is not waited for again and again',async t=>{
  const file=path.join(folder(t),'interests.json');let refusals=2,tries=0;
  instead(t,'openSync',real=>(at,...a)=>{if(String(at).endsWith('.lock')){tries++;if(refusals-->0)throw fault('EPERM')}return real(at,...a)});
  const k=keeper({file,platform:'win32'});k.feed('Rye','typed');k.close();assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).subjects[0].subject,'Rye','written once the lock is free');assert.equal(tries,3);
  refusals=Infinity;tries=0;const shut=keeper({file,platform:'win32'});shut.feed('Oats','typed');shut.close();const most=tries;assert.ok(most<=22,String(most));
  shut.feed('Wheat','typed');assert.equal(tries,most+1);assert.ok(shut.told().includes('Oats'),'the changes stay with the run');
});
test('No file is named as Windows names its devices',()=>{
  for(const name of ['con','CON.html','nul.json','Com1.txt','lpt9','com¹','aux.tar.gz'])assert.ok(reserved(name),name);
  for(const name of ['console','com','com10','nullable.json','a-con'])assert.ok(!reserved(name),name);
  assert.equal(machine('Con'),'thing-con');assert.equal(machine('the pin tumbler lock'),'the-pin-tumbler-lock');
});
test('A text is read whichever way an editor of Windows wrote it',()=>{
  for(const b of [Buffer.from('ключ'),Buffer.from('\ufeffключ'),Buffer.from('\ufeffключ','utf16le'),Buffer.from('\ufeffключ','utf16le').swap16()])assert.equal(textOf(b),'ключ');
});
test('Paths are told with the home folder as "~", only where they lie in it',()=>{
  const mac={platform:'darwin',user:'/Users/ann'},win={platform:'win32',user:'C:\\Users\\Ann'};
  assert.equal(tilde('/Users/ann/Downloads/a.html',mac),'~/Downloads/a.html');assert.equal(tilde('/Users/anna/a.html',mac),'/Users/anna/a.html');assert.equal(tilde('/Users/ann',mac),'~');
  assert.equal(tilde('c:\\users\\ann\\.cache\\aimmerse',win),'~\\.cache\\aimmerse');assert.equal(tilde('D:\\kept',win),'D:\\kept');
});
test('On Windows the owner is told what the privacy of the data folder rests on; elsewhere the folder is closed and nothing is said',()=>{
  const win={platform:'win32',user:'C:\\Users\\Ann'};
  assert.match(privacy('C:\\Users\\Ann\\.cache\\aimmerse',win),/lies in ~\\\.cache\\aimmerse\. .*as private as your user profile folder/);
  assert.match(privacy('D:\\shared',win),/lies in D:\\shared, outside your user profile: .*--data/);
  for(const platform of ['linux','darwin'])assert.equal(privacy('/srv/x',{platform,user:'/home/ann'}),undefined);
});
test('A saved journey goes to the downloads folder a Linux desktop names in the owner\'s language',()=>{
  const said=(text,more={})=>downloadsOf({platform:'linux',env:{},user:'/home/ann',read:f=>{assert.equal(f,'/home/ann/.config/user-dirs.dirs');if(text===undefined)throw fault('ENOENT');return text},...more});
  assert.equal(said('# x\nXDG_DESKTOP_DIR="$HOME/Стол"\nXDG_DOWNLOAD_DIR="$HOME/Загрузки"\n'),'/home/ann/Загрузки');assert.equal(said('XDG_DOWNLOAD_DIR="/data/in"'),'/data/in');
  for(const none of [undefined,'','XDG_DOWNLOAD_DIR="$HOME/"','XDG_DOWNLOAD_DIR="$HOME"','XDG_DOWNLOAD_DIR="here"'])assert.equal(said(none),'/home/ann/Downloads',String(none));
  assert.equal(downloadsOf({platform:'win32',user:'C:\\Users\\Ann',read(){assert.fail('nothing is read')}}),'C:\\Users\\Ann\\Downloads');
});
test('The server listens on this computer alone: its other addresses answer nobody',async t=>{
  const app=await start({memory:null,depth:false,models:{close(){},role:()=>({warm(){},ask:async()=>'{}'})},pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)}});
  const {hostname,port}=new URL(app.url);assert.equal(hostname,'127.0.0.1');
  // Something else may take the connection (the tunnel of a VPN takes every one): what counts is who answers.
  const answers=host=>new Promise(done=>{let said='';const s=net.connect({host,port:+port,timeout:1000}),end=()=>{s.destroy();done(said)};s.on('connect',()=>s.write('GET / HTTP/1.1\r\nHost: '+hostname+':'+port+'\r\nConnection: close\r\n\r\n'));s.on('data',d=>said+=d);for(const e of ['error','timeout','close'])s.on(e,end)});
  assert.match(await answers('127.0.0.1'),/Use the address printed/);
  for(const {address} of Object.values(os.networkInterfaces()).flat().filter(a=>!a.internal&&a.family==='IPv4'))assert.doesNotMatch(await answers(address),/Use the address printed/);
  app.close();
});
