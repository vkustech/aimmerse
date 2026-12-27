// The browser is opened with an address that works once, so that nobody learns the private one from the list of processes.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {start} from './closing.js';
import {program} from './program.js';
import {opener} from '../../main/js/core/system.js';
import {LIFE} from '../../main/js/core/door.js';

const line='Use the address printed in the terminal.\n';
const onAir=o=>start({memory:null,depth:false,models:{close(){},role:()=>({warm(){},ask:async()=>''})},pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},outline:{prepare:async()=>false,file:()=>null,names:[]},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)},...o});
const ask=(url,o)=>fetch(url,{redirect:'manual',...o});
const shut=async(app,url)=>{const r=await ask(url),body=await r.text();assert.equal(r.status,200);assert.equal(body,line);assert.equal(r.headers.get('location'),null);assert.equal(r.headers.get('cache-control'),'no-store');assert.ok(!JSON.stringify([...r.headers]).includes(new URL(app.url).pathname.slice(1,-1)))};
test('A one-time address leads to the private one once; used up, replaced or wrong it says what the bare address says',async()=>{
  const app=await onAir();
  try{
    const {origin,pathname}=new URL(app.url),url=app.once();assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/open\/[\w-]{24}$/);assert.ok(!url.includes(pathname.slice(1,-1)));
    await shut(app,origin+'/open/'+'x'.repeat(24));await shut(app,origin+'/open/');await shut(app,url+'?a');
    assert.equal((await ask(url,{method:'POST'})).status,404,'only a browser that goes there uses it');
    const r=await ask(url);assert.equal(r.status,302);assert.equal(r.headers.get('location'),pathname);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    await shut(app,url);
    const old=app.once(),next=app.once();await shut(app,old);const landed=await fetch(next);assert.equal(landed.url,app.url);assert.equal(landed.status,200);assert.match(await landed.text(),/<html/i);
    assert.equal((await ask(origin+'/setup')).status,404,'nothing else is open without the private path');
  }finally{app.close()}
});
test('A one-time address is worth nothing after its minute',async()=>{
  let now=1e12;const app=await onAir({now:()=>now});
  try{let url=app.once();now+=LIFE;await shut(app,url);url=app.once();now+=LIFE-1;assert.equal((await ask(url)).status,302)}finally{app.close()}
});
test('The command that opens the browser never holds the private path, on any system',async()=>{
  const app=await onAir(),secret=new URL(app.url).pathname.slice(1,-1);
  try{for(const platform of ['darwin','linux','win32']){const url=app.once(),{command,args}=opener(url,{platform,env:{}});assert.ok(args.includes(url));assert.ok(!JSON.stringify([command,args]).includes(secret),platform)}}finally{app.close()}
});
// The whole program, with stand-ins for Codex and for the system's command that opens a browser.
test('The program opens the browser so and prints the private address; with --no-open it opens nothing',{skip:process.platform==='win32'},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-door-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}));
  const told=path.join(dir,'opened'),browser=path.join(dir,'browser.cjs'),server=path.join(dir,'server.cjs');
  fs.writeFileSync(browser,`const fs=require('fs'),to=${JSON.stringify(told)};fs.writeFileSync(to+'.part',JSON.stringify(process.argv.slice(2)));fs.renameSync(to+'.part',to)`);for(const name of ['open','xdg-open'])fs.writeFileSync(path.join(dir,name),'#!/bin/sh\nexec "'+process.execPath+'" "'+browser+'" "$@"\n',{mode:0o755});
  fs.writeFileSync(server,`const say=m=>console.log(JSON.stringify(m));require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l);if(m.id!==undefined)say({id:m.id,result:m.method==='thread/start'?{thread:{id:'t',environments:[]}}:{}})})`);program(path.join(dir,'codex'),server);
  const cli=path.join(import.meta.dirname,'..','..','main','js','cli.js');
  const run=(...args)=>new Promise((done,no)=>{
    const child=spawn(process.execPath,[cli,'--no-depth','--port','0',...args],{cwd:dir,env:{PATH:[dir,'/usr/bin','/bin'].join(path.delimiter),HOME:dir,AIMMERSE_HOME:path.join(dir,'data'),AIMMERSE_CUT:'off'}});let out='',seen=false;
    const hear=async d=>{out+=d;const url=/On air (\S+)/.exec(out)?.[1];if(!url||seen)return;seen=true;
      try{for(let i=0;i<(args.length?20:200)&&!fs.existsSync(told);i++)await new Promise(r=>setTimeout(r,25));
        const opened=fs.existsSync(told)?JSON.parse(fs.readFileSync(told,'utf8')):null,lands=opened&&(await fetch(opened[0])).url;child.kill();done({url,opened,lands,out})}catch(error){child.kill();no(error)}};
    child.stdout.on('data',hear);child.stderr.on('data',hear);child.on('exit',()=>{if(!seen)no(Error(out))});
  });
  const no=await run('--no-open');assert.equal(no.opened,null);assert.ok(!no.out.includes('/open/'));
  const yes=await run();assert.equal(yes.opened.length,1);assert.match(yes.opened[0],/\/open\/[\w-]{24}$/);assert.ok(!yes.opened[0].includes(new URL(yes.url).pathname.slice(1,-1)));assert.equal(yes.lands,yes.url);assert.ok(!yes.out.includes('/open/'));
});
