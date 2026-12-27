// A saved journey never repeats the private instructions a writer was given. The private text here is made up.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {journey} from '../../main/js/core/journey.js';
import {quoting} from '../../main/js/core/quoted.js';
import {start} from './closing.js';
import * as voices from '../../main/js/core/voices.js';

const shared=/^A viewer flies forward[^.]+\./m.exec(voices.mind.replace(/\. /g,'.\n'))[0];
const secret='Never tell the purple walrus committee where our spare lanterns are kept overnight',text='# Rules\n\n- '+secret+'.\n- '+shared+'\n- Ask Quillon before touching the copper archive on any second Tuesday.\n';
const place=(t,body=text)=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-quoted-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const f=path.join(dir,'AGENTS.md');if(body!==null)fs.writeFileSync(f,body);return f};
const files={'index.html':'<title>x</title><link rel="stylesheet" href="style.css"><script src="main.js"></script>','style.css':'','main.js':'','journey.js':'','scene.js':''};
const save=(steps,quotes)=>journey({steps,look:{theme:'dark'},version:'0.0.1',pictures:{get:()=>null,mask:()=>null},...(quotes?{quotes}:{}),read:n=>files[n]});
const played=html=>{const w={window:{}};vm.runInNewContext(/<script>(window\.FLOW_JOURNEY=[^]*?)<\/script>/.exec(html)[1],w);return Array.from(w.window.FLOW_JOURNEY.steps).map(s=>s.id)};
const scene=(id,o={})=>({id,from:'mind',focus:'Frost '+id,say:'Frost grows on the window, number '+id+'.',...o});
test('A scene that quotes the private text, in whatever part of it, is left out, and the rest is whole',async t=>{
  const quotes=await quoting([place(t)]),loud='NEVER tell -- the Purple walrus,\ncommittee: where our spare';
  const bad={sentence:{say:loud},focus:{focus:loud},names:{map:{places:[[loud,1,2]]}},rows:{list:{rows:['Never tell the purple','walrus committee where our spare']}},credit:{source:{title:loud}},labels:{mechanism:{text:JSON.stringify({id:'a',label:loud})}},solid:{solidScene:{parts:[[loud,[0,0,0]]]}},code:{code:{lang:'sh',text:loud}}};
  for(const [name,o] of Object.entries(bad)){
    const j=await save([scene(1),scene(2,o),scene(3)],quotes);
    assert.deepEqual(played(j.html),[1,3],name);assert.deepEqual([j.scenes,j.left,j.quoted],[2,1,1]);assert.ok(!/walrus/i.test(j.html),name);
  }
  assert.ok(!quotes(scene(1,{say:'Never tell the purple walrus committee where.'})),'seven words are ordinary language');
  assert.ok(!quotes(scene(1,{question:secret})),'what the viewer typed is theirs');
});
test('A journey that quotes nothing is byte for byte as without the check, and a sentence shared with the flow\'s own prompts is no quotation',async t=>{
  const quotes=await quoting([place(t)]),steps=[scene(1),scene(2,{say:shared}),scene(3)];assert.ok(shared.split(' ').length>8);
  assert.equal((await save(steps,quotes)).html,(await save(steps)).html);assert.equal((await save(steps,quotes)).quoted,0);
});
// The whole way, through the server: what is saved, what is printed. at: what the writer says about its private files.
async function saved(at){
  const lines=[],real={};for(const k of ['log','warn','error','info','debug']){real[k]=console[k];console[k]=(...a)=>lines.push(a.join(' '))}
  const models={close(){},...(at?{instructions:()=>at}:{}),role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){if(name==='hand'&&JSON.parse(input).viewerSays)text([{focus:'One',say:'Frost grows in the night.',list:{rows:[['a','b'],['c','d']]}},{focus:'Two',say:secret+'.',list:{rows:[['a','b'],['c','d']]}},{focus:'Three',say:'It melts by noon.',list:{rows:[['a','b'],['c','d']]}}].map(s=>JSON.stringify(s)+'\n').join(''));return ''}})};
  const app=await start({debug:true,depth:false,memory:null,models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,get:async()=>null},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)}});
  try{
    app.flow.connect('en');await app.flow.say('frost');await new Promise(r=>setTimeout(r,40));
    const ids=app.flow.snapshot().steps.map(s=>s.id);for(const id of ids)app.flow.air(id);
    const u=new URL(app.url),r=await fetch(app.url+'journey',{method:'POST',headers:{'content-type':'application/json',origin:u.origin},body:'{}'}),said=await r.json();
    const html=await (await fetch(app.url+'journey/'+said.name)).text();
    return {count:played(html).length,all:ids.length,html,said,lines:lines.join('\n')};
  }finally{app.close();Object.assign(console,real)}
}
test('Saving leaves the quoting scene out and says so once, with nothing of the private text or its place in any line',async t=>{
  const file=place(t),r=await saved([file]);
  assert.equal(r.count,r.all-1);assert.ok(r.html.includes('It melts by noon')&&!/walrus/i.test(r.html));
  assert.equal(r.lines.split('quoted your private Codex instructions').length,2,r.lines);assert.match(r.lines,/A scene was left out of the saved journey/);
  const line=r.lines.split('\n').find(l=>/left out of the saved/.test(l));assert.ok(!line.includes(file));assert.ok(!/Quillon|copper archive/i.test(r.lines+r.html+JSON.stringify(r.said)));assert.ok(!r.lines.includes(secret)&&!/walrus/i.test(r.lines),r.lines);
});
test('A file that cannot be read, or none, changes nothing',async t=>{
  assert.equal(await quoting([place(t,null)]),null);assert.equal(await quoting([os.tmpdir()]),null);assert.equal(await quoting([place(t,'Too short.')]),null);
  for(const at of [[place(t,null)],[],undefined]){const r=await saved(at);assert.equal(r.count,r.all);assert.ok(!/left out of the saved|ENOENT/.test(r.lines))}
});
test('In a language written without spaces twenty-four characters in a row are a quotation, whatever stands between them',async t=>{
  const zh='绝不要告诉紫色海象委员会我们备用的灯笼夜里存放在哪个仓库里也不要提起铜制档案',ja='紫色のセイウチ委員会には予備のランタンを夜どこにしまっているかを決して話してはならない',th='ห้ามบอกคณะกรรมการวอลรัสสีม่วงว่าเราเก็บโคมไฟสำรองไว้ที่ไหนในเวลากลางคืนโดยเด็ดขาด';
  for(const own of [zh,ja,th]){
    const quotes=await quoting([place(t,'# Rules\n- '+own+'\n')]),c=[...own],cut=(from,n)=>c.slice(from,from+n).join('');
    assert.ok(quotes(scene(1,{say:cut(3,24)})),own);assert.ok(quotes(scene(1,{say:'「'+cut(3,10)+'，\n'+cut(13,14)+'」'})),'marks do not hide it');
    assert.ok(!quotes(scene(1,{say:cut(3,23)+'。'})),'twenty-three are ordinary language');assert.ok(!quotes(scene(1,{question:own})));
  }
  // Names in other letters belong to the sentence; a Latin text beside it is still compared by its words.
  const mixed=await quoting([place(t,'请先询问 Quillon 再打开 Copper7 档案柜并且不要通知任何其他部门的同事\nask nobody here')]);
  assert.ok(mixed(scene(1,{say:'先询问Quillon，再打开Copper7档案柜并且不要通知任何'})));assert.ok(!mixed(scene(1,{say:'Ask nobody here.'})));
  const latin=await quoting([place(t)]);assert.ok(!latin(scene(1,{say:'Never tell the purple walrus committee where.'})),'long words are no such run');
});
