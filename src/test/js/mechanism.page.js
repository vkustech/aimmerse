import './home.js';
// Asks the real page for a coffee grinder with made-up models: the approved
// mechanism comes from the cache at once, without any model, and runs smoothly.
// Run: node src/test/js/mechanism.page.js [shot.png]
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {start} from '../../main/js/core/server.js';
const png=Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f0005000201ad3a3f450000000049454e44ae426082','hex');
const pictures={search:async()=>[],file:async()=>import.meta.filename,share:p=>p,article:async()=>null,close(){},trust(){},name:u=>Buffer.from(u).toString('hex').slice(-24),adopt:p=>p.id,address:()=>null,get:async()=>({data:png,type:'image/png'}),mask:async()=>null};
let n=0;
const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
  const r=(name==='hand'||name==='mind')&&typeof input==='string'&&input[0]==='{'?JSON.parse(input):{};
  if(name!=='hand'&&name!=='mind')return '{}';
  const list=r.viewerSays?[{see:'coffee grinder',focus:'Coffee grinder',say:'Two steel burrs crack the beans and grind them finer as the gap narrows.',color:'#6b4a2e',mechanism:'coffee grinder: beans falling between the burrs and leaving as powder, the housing cut open'}]
    :Array.from({length:r.writeNext||1},()=>({focus:'Step '+ ++n,say:'A made-up sentence number '+n+' for this check.',color:'#b06a30',fig:{kind:'bars',unit:'g',items:[['One',3],['Two',5]]}}));
  for(const row of list){await new Promise(x=>setTimeout(x,40));text(JSON.stringify(row)+'\n')}
  return '';
}})};
(async()=>{
  const app=await start({memory:null,models,pictures,atlas:{valid:()=>false,get:async()=>Buffer.alloc(0)},config:{}});
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const broken=[];
  try{
    const page=await browser.newPage({viewport:{width:800,height:838},deviceScaleFactor:2,locale:'en-GB'});
    page.on('pageerror',e=>broken.push(e.message));page.on('console',m=>{if(m.type()==='error')broken.push(m.text())});
    await page.goto(app.url);
    await page.waitForFunction(()=>window.flowLog?.steps.length>=1,null,{timeout:30000});
    const asked=Date.now();
    await page.fill('#line','how does a coffee grinder work');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>flowStage.thing.kind==='mech'&&!flowStage.busy,null,{timeout:30000}).catch(async e=>{throw Error(e.message+' '+JSON.stringify(app.flow.snapshot().steps.slice(-3).map(s=>[s.focus,s.mech,!!s.mechanism,s.done,s.photo===null]))+' '+JSON.stringify(await page.evaluate(()=>[flowStage.thing.kind,flowLog.steps.slice(-2)])))});
    const seen=Date.now()-asked;
    await page.waitForTimeout(4500);
    const stats=await page.evaluate(()=>flowStage.stats),fps=1/stats.median;
    await page.screenshot({path:process.argv[2]||join(import.meta.dirname,'mechanism.png')});
    assert.deepEqual(broken,[],'page errors');
    assert.ok(fps>=55,'frames per second: '+fps.toFixed(1));
    console.log('ok  a coffee grinder from the cache, on screen after '+seen+' ms, '+fps.toFixed(1)+' fps, no page errors');
  }finally{await browser.close();app.close()}
})().catch(error=>{console.error(error.message);process.exitCode=1});
