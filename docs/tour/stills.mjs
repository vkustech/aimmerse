// The frames behind the list of journeys: node docs/tour/stills.mjs <name> <scene> [left]
// One moment of docs/journeys/<name>.html, the stage alone without its words, written to docs/assets/<name>.jpg and, upright
// for a phone, <name>-phone.jpg. The wide one is cut from a wider window, from "left" on, so the names have their place beside it.
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
const [name,scene='1',left='0']=process.argv.slice(2),docs=join(import.meta.dirname,'..');
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
try{
  for(const [end,viewport,deviceScaleFactor,clip] of [['',{width:2000,height:1000},1,{x:+left,y:0,width:1600,height:1000}],['-phone',{width:390,height:844},2]]){
    const page=await(await browser.newContext({viewport,deviceScaleFactor,locale:'en-GB'})).newPage();
    await page.goto(pathToFileURL(join(docs,'journeys',name+'.html')).href);await page.waitForFunction(()=>window.flowStage&&window.flowLog?.steps.length,null,{timeout:45000});
    // As a viewer goes on: with the arrow, until the scene is there.
    for(let i=1;i<+scene;i++){const was=await page.evaluate(()=>flowLog.steps.length);await page.waitForTimeout(1500);await page.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'})));await page.waitForFunction(n=>flowLog.steps.length>n,was,{timeout:30000})}
    await page.waitForTimeout(7000);await page.addStyleTag({content:'body>*:not(canvas){visibility:hidden!important}'});await page.waitForTimeout(200);
    await page.screenshot({path:join(docs,'assets',name+end+'.jpg'),type:'jpeg',quality:82,clip});console.log(name+end,await page.evaluate(()=>flowLog.steps.at(-1).focus));await page.close();
  }
}finally{await browser.close()}
