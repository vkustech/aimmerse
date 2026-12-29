// The frames behind the list of journeys: node docs/tour/stills.mjs <name> <scene> [left] [window]
// One moment of docs/journeys/<name>.html, the stage alone without its words, written to docs/assets/<name>.jpg and, upright
// for a phone, <name>-phone.jpg. The wide one is cut from a wider window, from "left" on, so the names have their place beside it;
// a shelf, which is laid out to fill its window, is shot in a window of its own width, enlarged to the frame (window 1440).
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
const [name,scene='1',left='0',wide='2000']=process.argv.slice(2),docs=join(import.meta.dirname,'..');
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
try{
  for(const [end,viewport,deviceScaleFactor,clip] of [['',{width:+wide,height:+wide>=1600?1000:Math.round(+wide/1.6)},+wide>=1600?1:1600/+wide,+wide>1600?{x:+left,y:0,width:1600,height:1000}:undefined],['-phone',{width:390,height:844},2]]){
    const page=await(await browser.newContext({viewport,deviceScaleFactor,locale:'en-GB'})).newPage();
    await page.goto(pathToFileURL(join(docs,'journeys',name+'.html')).href);await page.waitForFunction(()=>window.flowStage&&window.flowLog?.steps.length,null,{timeout:45000});
    // As a viewer goes on: with the arrow, until the scene is there.
    for(let i=1;i<+scene;i++){const was=await page.evaluate(()=>flowLog.steps.length);await page.waitForTimeout(1500);await page.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'})));await page.waitForFunction(n=>flowLog.steps.length>n,was,{timeout:30000})}
    // A journey plays on by itself: it is held at its scene with the space bar, as a viewer would hold it.
    await page.keyboard.press('Space');await page.waitForTimeout(7000);await page.addStyleTag({content:'body>*:not(canvas){visibility:hidden!important}'});await page.waitForTimeout(200);
    await page.screenshot({path:join(docs,'assets',name+end+'.jpg'),type:'jpeg',quality:82,clip});console.log(name+end,await page.evaluate(()=>flowLog.steps.at(-1).focus));await page.close();
  }
}finally{await browser.close()}
