// The moving picture of README.md: node docs/tour/gif.mjs [--home <data folder>] [--keep <folder for the frames>] [--frames-only]
// One take of the real page, driven by keys and by the hand. A print stands, in the hand of its maker; a short line is typed; the
// photograph it asks for stands whole in its frame, and at the press of "Scene" it comes apart into its layers while the view is
// swung; the arrow leads on to a painting of the same bird and back to the print, and with each the whole screen changes hands:
// letters, ground and threads. It ends on the scene it began with, so the picture closes on itself. Chrome's own screencast
// gives the frames; gif.py (Python with PIL and numpy) picks and shrinks them and writes docs/assets/aimmerse.gif. The computer
// must stay awake: caffeinate -i -s.
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {air} from './play.mjs';
const after=k=>{const i=process.argv.indexOf(k);return i<0?undefined:process.argv[i+1]},pause=ms=>new Promise(r=>setTimeout(r,ms));
// One subject led through three hands. The photograph is one whose subject has a clean edge, fills less than half of it and
// stands before a soft ground: only such a one comes apart and shows no seam where the subject stood. A work of art stays
// whole, and the screen takes its hand instead.
const cut={color:'#1f3f7a',frame:{text:'left'},look:{theme:'light',ground:'#e8dcc3',accent:'#1f3f7a',font:'serif',manner:'carved',mannerAmount:.62,river:'waves',density:.4,follow:1}};
const line='kingfisher',chapters=[
  // (The page shows no picture twice: it opens on one print of Hokusai's and closes on another, in the same hand.)
  {line:'red fuji',scenes:[{step:{...cut,work:'Fine Wind, Clear Morning',by:'Katsushika Hokusai',wiki:'Fine Wind, Clear Morning',focus:'Red Fuji',say:'Hokusai printed this mountain from cherry wood.',key:'from cherry wood'}}]},
  {line,scenes:[
    {step:{see:'common kingfisher on a branch',focus:'Kingfisher',say:'A kingfisher on its branch, waiting for a fish.',key:'waiting for a fish',color:'#7fdcc8',river:'silk',frame:{text:'left'},look:{density:.35,depth:1.5,river:'silk'}},
      eye:{take:/on a branch 01/,ground:'own',core:[590,400],part:[420,250,350,520]}},
    {step:{work:'The Kingfisher',by:'Vincent van Gogh',see:'Van Gogh kingfisher',focus:'Van Gogh',say:'Van Gogh painted one in Paris, in 1887.',key:'painted one',color:'#f2c230',frame:{text:'left'},
      look:{manner:'swirl',mannerAmount:.62,river:'vortex',accent:'#f2c230',density:.4,follow:1}},eye:{take:/Kingfisher/}},
    {step:{...cut,work:'The Great Wave off Kanagawa',by:'Katsushika Hokusai',wiki:'The Great Wave off Kanagawa',focus:'The Great Wave',say:'He had learned to see from prints like this one.',key:'learned to see'}}]}];
const home=after('--home')||fs.mkdtempSync(join(os.tmpdir(),'aimmerse-gif-')),folder=after('--keep')||fs.mkdtempSync(join(os.tmpdir(),'aimmerse-frames-'));
fs.mkdirSync(folder,{recursive:true});for(const f of fs.readdirSync(folder))if(/^\d{5}\.jpg$|^times\.json$/.test(f))fs.unlinkSync(join(folder,f));
const {page,now,stop}=await air({home,chapters,first:{look:{density:.35,depth:1.5}},shots:folder,size:{width:1280,height:800}}),times=[],marks={};
const at=name=>{marks[name]??=Date.now()/1000},still=[880,330];
const until=async(what,test,most=90000)=>{for(const since=Date.now();;await pause(30)){const s=await now();if(test(s))return s;if(Date.now()-since>most)throw Error('Waited in vain for '+what+'; nothing is written, record it again. It stood so: '+JSON.stringify(s))}};
// The hand: down, there, across, and back to where it began, so the view ends as it was.
async function swung(wide,high,lasts){
  await page.mouse.down();for(const from=Date.now();;await pause(12)){const u=Math.min(1,(Date.now()-from)/lasts),turn=(1-Math.cos(u*Math.PI*2))/2,ease=(u-Math.sin(u*Math.PI*2)/Math.PI/2)*Math.PI*2;await page.mouse.move(still[0]+wide*Math.sin(ease),still[1]+high*turn);if(u===1)break}
  await page.mouse.up();
}
const layered=()=>page.evaluate(()=>[flowStage.thing.rise||0,!!flowStage.thing.part,!!flowStage.thing.plain]);
// A scene stands when its picture is in and the words of its sentence are clear.
const stands=async(what,focus)=>{await until(what,s=>s.focus===focus&&s.photo&&!s.open&&!s.busy);await pause(300);await page.waitForFunction(()=>!window.dim.length||window.dim.at(-1).length===2,null,{timeout:12000});await pause(200)};
// One of the page's own buttons under the sentence, pressed where it stands.
async function press(name){
  const spot=await page.waitForFunction(name=>{const b=[...document.querySelectorAll('#air .leaf:not(.gone) button')].find(b=>b.textContent.trim()===name)?.getBoundingClientRect();return b?.width&&[b.x+b.width/2,b.y+b.height/2]},name,{timeout:9000});
  await page.mouse.click(...await spot.jsonValue());await page.mouse.move(...still,{steps:4});
}
let blurred;
try{
  // Kept in the page: when words of a sentence were still blurred on their way in: the encoder takes no frame of that time.
  await page.evaluate(()=>{
    let on=false;window.dim=[];
    const look=()=>{
      const is=[...document.querySelectorAll('#air .leaf:not(.gone) .w')].some(w=>{const c=getComputedStyle(w);return c.filter!=='none'&&c.filter!=='blur(0px)'||+c.opacity<.97});
      if(is!==on){on=is;if(is)window.dim.push([Date.now()/1000]);else window.dim.at(-1).push(Date.now()/1000)}
      requestAnimationFrame(look)};look()});
  await page.mouse.move(...still);await page.keyboard.type('red fuji');await page.keyboard.press('Enter');await page.keyboard.press('Escape');
  await stands('the mountain','Red Fuji');await pause(2500);
  const chrome=await page.context().newCDPSession(page);
  chrome.on('Page.screencastFrame',({data,metadata,sessionId})=>{chrome.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});fs.writeFileSync(join(folder,String(times.length).padStart(5,'0')+'.jpg'),Buffer.from(data,'base64'));times.push(metadata.timestamp)});
  await chrome.send('Page.startScreencast',{format:'jpeg',quality:94,maxWidth:1280,maxHeight:800,everyNthFrame:2});await pause(1200);
  at('typed');await page.keyboard.type(line,{delay:48});await pause(220);at('sent');await page.keyboard.press('Enter');await page.keyboard.press('Escape');
  // The frame stands woven before the picture is in it; the picture stands whole until its layers are asked for.
  await until('the frame',s=>s.focus==='Kingfisher'&&(s.open||s.photo));at('framed');
  await until('the photograph',s=>s.focus==='Kingfisher'&&s.photo&&!s.open&&!s.busy);await press('Photograph');
  await page.waitForFunction(()=>window.dim.length&&window.dim.at(-1).length===2&&!flowStage.thing.rise,null,{timeout:12000});at('whole');
  await pause(1300);
  at('parts');await press('Scene');for(const since=Date.now();(await layered())[0]<.05;await pause(20))if(Date.now()-since>9000)throw Error('The photograph did not come apart: '+JSON.stringify(await layered())+'; nothing is written.');
  await pause(500);await swung(140,-36,4200);at('parted');if((await layered())[2])throw Error('What was behind the subject is gone; nothing is written.');
  await pause(250);at('on');await page.keyboard.press('ArrowRight');
  await stands('the painting','Van Gogh');at('gogh');await pause(2400);
  at('on2');await page.keyboard.press('ArrowRight');
  await stands('the wave','The Great Wave');at('wave');await pause(2600);at('end');await chrome.send('Page.stopScreencast');
  blurred=await page.evaluate(()=>window.dim.map(d=>[d[0],d[1]??Date.now()/1000]));
}finally{await stop()}
fs.writeFileSync(join(folder,'times.json'),JSON.stringify({times,marks,blurred}));
console.log(times.length+' frames',Object.fromEntries(Object.entries(marks).map(([k,v])=>[k,+(v-marks.typed).toFixed(2)])),'words blurred',blurred.map(b=>b.map(v=>+(v-marks.typed).toFixed(2)).join('-')).join(' '));
if(!process.argv.includes('--frames-only'))console.log(execFileSync('python3',[join(import.meta.dirname,'gif.py'),folder,join(import.meta.dirname,'../assets/aimmerse.gif')],{encoding:'utf8'}));
