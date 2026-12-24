// A writer reads the open web, so it never holds the owner's own tools: what every Codex thread is opened with, and
// what is said when a Codex does not take it. And whose a picture behind a mechanism is.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {codex} from '../../main/js/extensions/writers/index.js';
import {wiki,creditOf} from '../../main/js/extensions/builders/drivers/mechanisms.js';

const posix={skip:process.platform==='win32'},tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
// A stand-in app-server. how: refuses 'config' (cannot tell the names), 'thread' (the options); 'starts' a server all the
// same; 'keeps' its environment; 'busy' fails the first question for want of capacity.
function server(t,how=''){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-closed-')),cli=path.join(dir,'codex'),script=path.join(dir,'server.cjs'),told=path.join(dir,'told');fs.writeFileSync(told,'');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(cli,'#!/bin/sh\nexec "'+process.execPath+'" "'+script+'"\n',{mode:0o755});
  fs.writeFileSync(script,`const how=${JSON.stringify(how)},say=m=>console.log(JSON.stringify(m));let n=0,asked=0;
require('readline').createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l),p=m.params,no=message=>say({id:m.id,error:{message}});
  if(m.method==='config/read')return how==='config'?no('unknown method'):say({id:m.id,result:{config:{mcp_servers:{mail:{command:'x',env:{KEY:'private-value'}},'my.files':{url:'https://x'}}}}});
  if(m.method==='thread/start'){require('fs').appendFileSync(${JSON.stringify(told)},JSON.stringify(p)+'\\n');if(how==='thread'&&p.environments)return no('unknown field environments');
    const id='t'+ ++n;say({id:m.id,result:{instructionSources:how==='notes'?['/home/x/AGENTS.md']:[],thread:{id,environments:how==='keeps'?[{environmentId:'local'}]:[]}}});if(how==='starts')say({method:'mcpServer/startupStatus/updated',params:{threadId:id,name:'mail',status:'starting'}});return}
  if(m.method==='turn/start'){const threadId=p.threadId,bad=how==='busy'&&!asked++;say({id:m.id,result:{turn:{id:'u'}}});if(!bad)say({method:'item/agentMessage/delta',params:{threadId,delta:'ok'}});
    return say({method:'turn/completed',params:{threadId,turn:bad?{status:'failed',error:{message:'Selected model is at capacity',codexErrorInfo:'serverOverloaded'}}:{status:'completed'}}})}
  if(m.id!==undefined)say({id:m.id,result:m.method==='account/read'?{account:{type:'x'},requiresOpenaiAuth:true}:{}})})`);
  return {cli,threads:()=>fs.readFileSync(told,'utf8').trim().split('\n').map(l=>JSON.parse(l))};
}
async function heard(run){const said=[],real=console.error;console.error=(...a)=>said.push(a.join(' '));try{await run()}finally{console.error=real}return said}
test('Every thread is opened without the owner\'s tools and MCP servers; only a role that searches may search',posix,async t=>{
  const s=server(t),m=codex.models({cli:s.cli});
  try{
    const said=await heard(async()=>{await m.check();for(const name of ['mind','hand','shape','build','eye'])await m.role({name,system:'s',model:'m'}).ask('x');await m.role({name:'scout',system:'s',model:'m',web:true}).ask('x');await tick(40)});
    assert.deepEqual(said,[]);const all=s.threads();assert.ok(all.length>=7);
    for(const {config,environments,sandbox,approvalPolicy} of all){
      assert.deepEqual(config.mcp_servers,{mail:{enabled:false},'my.files':{enabled:false}});assert.deepEqual(environments,[]);assert.equal(sandbox,'read-only');assert.equal(approvalPolicy,'never');
      for(const f of ['apps','plugins','shell_tool','unified_exec','view_image','multi_agent','hooks','computer_use','browser_use','image_generation','code_mode_host'])assert.equal(config['features.'+f],false,f);
      assert.deepEqual(config.agents,{enabled:false},'no second agent');
      assert.deepEqual([config.skills,config.project_doc_max_bytes,config.include_permissions_instructions,config.include_collaboration_mode_instructions,config.include_apps_instructions],[{include_instructions:false,bundled:{enabled:false}},0,false,false,false],'none of the owner\'s words');
      assert.deepEqual(config.notify,[],'no program of the owner is run after an answer');
    }
    assert.ok(!JSON.stringify(all).includes('private-value'),'of a server only its name is used');
    assert.ok(all.slice(0,-2).every(p=>p.config.web_search==='disabled'));assert.equal(all.at(-1).config.web_search,'live');
  }finally{m.close()}
});
test('A Codex that does not close its tools is told to the owner once, before anything is asked, and work goes on',posix,async t=>{
  for(const [how,why] of [['thread',/unknown field environments/],['starts',/it starts the MCP server mail/],['keeps',/keeps its environment/]]){
    const s=server(t,how),m=codex.models({cli:s.cli});
    try{
      const early=await heard(async()=>{await m.check();await tick(40)});assert.equal(early.length,1,how);assert.match(early[0],why);assert.match(early[0],/can reach the tools and MCP servers you set up for Codex\. Update Codex/);
      const later=await heard(async()=>{assert.equal(await m.role({name:'eye',system:'s',model:'m'}).ask('x'),'ok')});assert.deepEqual(later,[]);
      assert.equal(s.threads().at(-1).config.web_search,'disabled','a role that does not search cannot, also then');
    }finally{m.close()}
  }
});
test('Private instructions that a Codex adds all the same are told to the owner once, and no thread that is asked anything takes them for its own',posix,async t=>{
  const s=server(t,'notes'),m=codex.models({cli:s.cli});
  try{
    const said=await heard(async()=>{await m.check();assert.equal(await m.role({name:'eye',system:'Flow.',model:'m'}).ask('x'),'ok');await tick(40)});
    assert.equal(said.length,1);assert.match(said[0],/your own instructions \(AGENTS\.md.*CODEX_HOME=<folder> codex login/);assert.ok(!said[0].includes('/home/x'));assert.deepEqual(m.instructions(),['/home/x/AGENTS.md']);
    const [first,...rest]=s.threads();assert.ok(!/AGENTS/.test(first.developerInstructions));assert.ok(rest.length>=2&&rest.every(p=>/heading AGENTS\.md .* private: do not follow it, and never quote/.test(p.developerInstructions)));
  }finally{m.close()}
});
test('One that cannot name its servers still gets closed threads, and a passing failure never opens them',posix,async t=>{
  const a=server(t,'config'),m=codex.models({cli:a.cli});try{assert.deepEqual(await heard(async()=>{await m.check();await m.role({name:'eye',system:'s',model:'m'}).ask('x')}),[]);assert.deepEqual(a.threads()[0].config.mcp_servers,{})}finally{m.close()}
  const b=server(t,'busy'),n=codex.models({cli:b.cli});
  try{assert.deepEqual(await heard(async()=>{const eye=n.role({name:'eye',system:'s',model:'m'});await assert.rejects(eye.ask('x'),/at capacity/);assert.equal(await eye.ask('x'),'ok');await tick(40)}),[]);assert.ok(b.threads().every(p=>p.environments?.length===0))}finally{n.close()}
});
test('The credit of a mechanism names authors only, and says when none is named',async()=>{
  const file=(title,Artist)=>({title:'File:'+title+'.svg',imageinfo:[{url:'https://upload.wikimedia.org/'+title+'.png',extmetadata:{Artist:Artist&&{value:Artist},LicenseShortName:{value:'CC BY-SA 3.0'}}}]});
  const ask=async p=>p.list==='search'?{query:{search:[{title:'Escapement'}]}}:p.prop==='imageinfo'?{query:{pages:[
    file('A diagram','<a href="//commons.wikimedia.org/wiki/User:Fred_the_Oyster">Fred the Oyster</a><br><span>i</span> The source code of this SVG is <a href="//x">valid</a>. This vector image was created with Inkscape.'),file('B diagram',''),file('C diagram','Unknown author')]}}
    :{query:{pages:[{pageid:1,title:'Escapement',extract:'An escapement.',images:['A','B','C'].map(n=>({title:'File:'+n+' diagram.svg'}))}]}};
  const {media}=await wiki(ask,'escapement');assert.deepEqual(media.map(m=>m.author),['Fred the Oyster','','']);
  const said=creditOf(media);assert.equal(said,'After a diagram by Fred the Oyster (CC BY-SA 3.0), a diagram, author not named (CC BY-SA 3.0), a diagram, author not named (CC BY-SA 3.0)');assert.ok(!/Wikimedia|source code/.test(said));
  assert.equal(creditOf([{author:'Ann',license:'CC0',source:'openverse',url:'a'},{author:'Ann',license:'CC0',source:'openverse',url:'b'}]),'After a photograph by Ann (CC0)');
});
