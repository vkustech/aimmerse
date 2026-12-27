// Plays prepared chapters through the product itself: the real server, the real page in Chrome, real pictures, maps and
// numbers; only the writer is the stand-in with the prepared lines.
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {chapters} from './scenes.mjs';
import {standIn} from './stand-in.mjs';
import {lighter} from './light.mjs';
const here=import.meta.dirname,root=join(here,'../..'),pause=ms=>new Promise(r=>setTimeout(r,ms));
// The address of the page carries a private token: it is never printed.
const masked=t=>String(t).replace(/((?:127\.0\.0\.1|localhost):\d+\/)[^/\s"]+/g,'$1***');
// The product on the air, with the page open. home: the data folder (it keeps the pictures, so a second play asks for almost
// nothing); shots: where the logs go. settings.json lets a woodcut in that is a little smaller than a photograph may be.
export async function air({home,log=console.log,shots,chapters,first,solid,size={width:1440,height:900}}){
  const mechanisms=join(home,'mechanisms'),kept=join(mechanisms,'stationary-steam-engine.json');
  fs.mkdirSync(mechanisms,{recursive:true});if(!fs.existsSync(kept))fs.copyFileSync(join(here,'machine.json'),kept);
  const note=(name,text)=>{if(shots)fs.appendFileSync(join(shots,name),text)},writer=await standIn({chapters,first,solid,log:(...a)=>note('writer.log',a.join(' ')+'\n\n')});
  const env={...process.env,AIMMERSE_HOME:home};delete env.AIMMERSE_API_KEY;
  const app=spawn(process.execPath,[join(root,'src/main/js/cli.js'),'--api',writer.url,'--model','tour','--port','0','--debug','--no-open','--fresh','--config',join(here,'settings.json')],{env,stdio:['ignore','pipe','pipe']});
  let out='',browser;for(const s of [app.stdout,app.stderr])s.on('data',d=>{out+=d;note('server.log',masked(d))});
  const stop=async()=>{await Promise.race([browser?.close().catch(()=>{}),pause(5000)]);app.kill();writer.close()};
  try{
    let url;for(let i=0;i<120&&!url;i++){url=/On air (\S+)/.exec(out)?.[1];await pause(500)}
    if(!url)throw Error('the server did not start: '+masked(out).slice(-600));
    browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
    const page=await(await browser.newContext({viewport:size,deviceScaleFactor:1,locale:'en-GB'})).newPage();
    page.on('pageerror',e=>log('page error',e.message));
    await page.goto(url);await page.waitForFunction(()=>window.flowStage&&window.flowLog,null,{timeout:45000});await pause(3000);
    const now=()=>page.evaluate(()=>{const s=flowLog.steps.at(-1),t=flowStage.thing||{},leaf=[...document.querySelectorAll('#air .leaf:not(.gone)')].at(-1);
      return {n:flowLog.steps.length,focus:s?.focus,kind:t.kind,open:!!t.open,busy:flowStage.busy,photo:!!t.photo||t.kind==='photo',offers:document.querySelectorAll('#air .offers button').length,credit:leaf?.querySelector('.source')?.innerText||'',said:leaf?.innerText||''}});
    return {page,now,stop};
  }catch(e){await stop();throw e}
}
// The tour: every scene is held until it is whole; at the end the viewer's own Save writes the journey, and its text is
// given back. only: the numbers of the chapters to play, to look at some of them.
export async function play({home,log=console.log,shots,only,chapters:told=chapters}={}){
  const {page,now,stop}=await air({home,log,shots,chapters:told});
  try{
    let count=0,asked=0;
    for(const chapter of only?told.filter((_,i)=>only.includes(i)):told){
      // The free picture sources answer a few requests a minute: a chapter begins when the one before it is a minute old.
      await pause(Math.max(0,asked+60000-Date.now()));asked=Date.now();
      if(chapter.picture){
        // It comes as a viewer's own picture does: dropped on the page, with the words in the line. The logo is the project's
        // own file, see-through as it is, drawn at the largest size the page takes, so its letters stay sharp on any screen.
        const svg=fs.readFileSync(join(root,'src/main/resources/logo.svg')).toString('base64'),desk=await page.context().newPage(),logo=await desk.evaluate(async svg=>{
          const image=new Image();image.src='data:image/svg+xml;base64,'+svg;await image.decode();
          const c=document.createElement('canvas');c.width=2048;c.height=Math.round(2048*image.naturalHeight/image.naturalWidth);c.getContext('2d').drawImage(image,0,0,c.width,c.height);return c.toDataURL('image/png').split(',')[1];
        },svg);await desk.close();
        await page.fill('#line',chapter.line);
        await page.evaluate(logo=>{
          const box=new DataTransfer();box.items.add(new File([Uint8Array.from(atob(logo),c=>c.charCodeAt(0))],'logo.png',{type:'image/png'}));
          dispatchEvent(new DragEvent('drop',{dataTransfer:box,bubbles:true,cancelable:true}));
        },logo);
      }else{await page.fill('#line',chapter.line);await page.keyboard.press('Enter');}
      for(const scene of chapter.scenes){
        const {focus,see,work,mechanism,solid,model,transit,fig}=scene.step,since=Date.now(),built=mechanism||solid||model||transit||fig;let s,stood=0,was='';
        // Each scene is held until all that it shows is there; then the next one is asked for with the arrow, as a viewer would.
        for(;;){
          s=await now();
          if(s.focus===focus&&!s.busy){
            // Every change (the picture comes, the machine is built) begins its standing anew.
            const is=s.kind+' '+s.photo+' '+s.credit;if(is!==was){log('   ',Math.round((Date.now()-since)/1000)+' s',is.replace(/\s+/g,' '));was=is;stood=Date.now();await page.evaluate(()=>{const b=document.getElementById('pause');if(b.ariaPressed!=='true')b.click()})}
            const pictured=!(see||work)||String(scene.eye?.take)==='/$^/'||built||s.photo,whole=!s.open&&s.kind&&s.kind!=='none'&&pictured&&!(built&&s.kind==='photo'),links=!scene.links||s.offers>=Math.min(2,scene.links.length);
            if(whole&&links&&Date.now()-stood>7000)break;
          }
          // A source may be busy for a moment. A tour with a hole in it is worth nothing: this play ends, and the last good one stays.
          if(Date.now()-since>150000)throw Error('The scene "'+focus+'" did not come whole; nothing is written, play the tour again. It stood so: '+JSON.stringify(s));
          await pause(250);
        }
        count++;log(String(count).padStart(2),focus,'|',s.kind,'|',s.credit.replace(/\s+/g,' '),'|',Math.round((Date.now()-since)/1000)+' s');
        if(shots)await page.screenshot({path:join(shots,String(count).padStart(2,'0')+'.jpg'),type:'jpeg',quality:88});
        if(scene!==chapter.scenes.at(-1))await page.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'})));
      }
    }
    // The viewer's own way: three dots, This journey, Save.
    await page.click('#more');await pause(1500);
    const [answer]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/journey')&&r.request().method()==='POST',{timeout:120000}),page.getByRole('button',{name:'Save',exact:true}).click()]);
    if(!answer.ok())throw Error('Save was answered '+answer.status());
    const saved=await answer.json();if(saved.scenes!==count)throw Error('Saved '+saved.scenes+' scenes of '+count+'; nothing is written.');log('saved',saved.scenes,'scenes,',(saved.bytes/1e6).toFixed(1),'MB; lost:',saved.lost.join('; ')||'none');
    return {html:await lighter(fs.readFileSync(join(home,'journeys',saved.name),'utf8'),log),saved};
  }finally{await stop()}
}
