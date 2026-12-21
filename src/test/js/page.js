import './home.js';
// The real page in Chrome with made-up models, pictures and source. No network
// and no tokens. Run: node src/test/js/page.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {deflateSync,crc32} from 'node:zlib';
import {chromium} from 'playwright-core';
import {start} from '../../main/js/server.js';
function png(w,h,paint){
  const raw=Buffer.alloc((w*4+1)*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.set(paint(x/w,y/h),y*(w*4+1)+1+x*4);
  const part=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);return b};
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head.set([8,6],8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),part('IHDR',head),part('IDAT',deflateSync(raw)),part('IEND',Buffer.alloc(0))]);
}
// A made-up Earth: hills everywhere, no names.
const hills=png(256,256,(x,y)=>{const h=32768+400+Math.round(300*Math.sin(x*12)*Math.cos(y*9));return [h>>8,h&255,0,255]}),atlas={valid:()=>true,get:async kind=>kind==='relief'?hills:Buffer.alloc(0)};
const round=(x,y)=>Math.hypot(x-.5,y-.5)<.36;
const picture={data:png(360,240,(x,y)=>round(x,y)?[200,90+y*90,40,255]:[245,245,245,255]),type:'image/png'},fish={data:png(360,240,(x,y)=>round(x,y)?[60,110,190,255]:[245,245,245,255]),type:'image/png'},mask={data:png(360,240,(x,y)=>round(x,y)?[255,255,255,255]:[0,0,0,255]),type:'image/png'};
// A photograph of large tiles and a made-up depth for it: a soft dome, near in the middle. Tiles show any bending.
const tiles={data:png(1200,800,(x,y)=>(Math.floor(x*12)+Math.floor(y*8))%2?[230,150,60,255]:[60,110,190,255]),type:'image/png'};
const domeDepth=png(128,96,(x,y)=>{const g=Math.round(255*(.05+.9*(.5+.5*Math.cos(Math.min(1,Math.hypot((x-.5)*1.3,(y-.5)*1.6)/.42)*Math.PI))));return [g,g,g,255]});
const domeUrl='https://i.example.com/dome.png',isDome=id=>Buffer.from(id,'hex').includes('dome');
const known=new Set();
const pictures={search:async q=>q==='dome'?[{id:Buffer.from(domeUrl).toString('hex').slice(-24),url:domeUrl,title:'A dome of tiles',author:'A',license:'CC0'}]:[],file:async()=>'/nowhere.png',share:({url,...rest})=>rest,
  article:async()=>null,close(){},trust(){},name:u=>Buffer.from(u).toString('hex').slice(-24),adopt:p=>{known.add(p.id);return p.id},address:id=>known.has(id)?{}:null,get:async id=>isDome(id)?tiles:Buffer.from(id,'hex').includes('fish')?fish:picture,mask:async id=>isDome(id)?null:mask};
let n=0;const heard=[],ordered=[];
const thought=()=>({see:'rye',focus:'Step '+ ++n,say:'A made-up sentence number '+n+' for this check.',color:'#b06a30',door:'x',fig:{kind:'bars',unit:'g',items:[['One',n%7+2],['Two',5]]}});
// A sentence of 120 characters with eight rows under it: together taller than some windows.
const long={see:'rye',focus:'A long list',color:'#b06a30',say:'Eight steps take a loaf from a jar of starter to a crust that sings as it cools on the rack overnight.',
  list:{ordered:true,rows:['Feed the starter','Mix the dough','Rest and salt','Stretch and fold','Shape the loaf','Proof it overnight','Heat the pot','Bake and cool'].map(name=>[name,'Give it time and keep the kitchen warm enough.'])}};
// A star of eight parts with long names, as a joined source draws itself: names that must give way to each other.
const eight={focus:'Eight parts',color:'#4080c0',say:'One source and seven ways to ask it.',graph:{nodes:[['s','vkusvill.ru'],['a','products search'],['b','product details'],['c','product barcode'],['d','product analogs'],['e','products discount'],['f','recipes'],['g','shops']],
  links:[['s','a'],['s','b'],['s','c'],['s','d'],['s','e'],['s','f'],['s','g'],['a','b']]}};
const shop={focus:'Shop',say:'Everything by department.',color:'#5d9a4a',place:{tool:'find',args:{},tabs:[['Bread',{q:'bread'}],['Fruit',{q:'fruit'}],['Fish',{q:'fish'}]],sorts:[['Popular',{sort:'p'}],['Cheap',{sort:'c'}]],basket:true}};
const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
  // Eye takes the photograph of tiles, whole, without a part to lift.
  if(name==='eye')return JSON.stringify(input).includes('A dome of tiles')?'{"pick":1,"core":[500,500],"part":null,"true":"unclear"}':'';
  const r=(name==='hand'||name==='mind')&&input[0]==='{'?JSON.parse(input):{};heard.push([name,r]);
  // A list keeps no chart beside it: its picture is a sculpted cloud.
  if(name==='shape'&&String(input).includes('A long list'))return '{"x":"2*a-1","y":"0.3*sin(6*pi*a+t)","z":"b-0.5","c":"0.8"}';
  if(name==='build')return '{"loop":8,"bodies":[["o","O",0.23,"#e5484d",[0,0,0]],["a","H",0.17,"#f4f4f4",[[0,-1.2,0,0],[3,-0.4,0.2,0]]],["b","H",0.17,"#f4f4f4",[[0,1.2,0,0],[3,0.4,0.2,0]]]],"links":[["o","a",1,3],["o","b",1,3]],"flashes":[[3,"o"]],"beats":[[0,"They meet."],[3,"They join."]]}';
  const list=r.viewerSays==='a dome'?[{see:'dome',focus:'Dome',say:'A dome rises out of the picture.',color:'#8060a0'}]:r.viewerSays==='a graph of eight'?[eight]:r.viewerSays==='a long list'?[long]:r.viewerSays==='in black and white'?[{look:{image:{saturation:0}}}]:r.viewerSays==='more contrast'?[{look:{image:{contrast:2}}}]:r.viewerSays==='make a grey shop'?[{...shop,say:'Everything in grey.',look:{image:{saturation:0,tint:'#3355ff',tintAmount:1}}}]:r.viewerSays==='strictly their colours'?[{look:{brandWeight:1}}]:r.viewerSays==='more from the photos'?[{look:{brandWeight:0}}]:r.viewerSays==='black on white'?[{look:{theme:'light'}}]:r.viewerSays==='as it was'?[{look:'default'}]:r.viewerSays==='make a shop'?[shop]:r.viewerSays==='make a board'?[{focus:'Extras',say:'What can be added.',color:'#8a7a4a',place:{tool:'find',args:{q:'plain'},basket:true,currency:'EUR',per:'night'}}]:r.viewerSays==='where is it'?[{focus:'Here',say:'It is here.',map:{at:[50,10],span:400,places:[['Here',50,10]]}}]:r.viewerSays==='burn it'?[{focus:'Burning',say:'Two become one.',see:'x',color:'#4080c0',model:'water molecule'}]:r.fillCardFirst?[{card:{say:r.viewerOpened?'Known about it: '+JSON.parse(r.fullRecord).secret+'.':'These make a soup.',facts:r.viewerOpened?[['Weight','90 g']]:[],actions:[['Similar','Build a place of similar things']]}},thought()]:r.viewerPressed&&/^Show /.test(r.youMeantByIt)?[{...thought(),focus:'Closer: '+r.youMeantByIt.slice(5)}]:r.viewerPressed?[{...shop,focus:'Similar things',say:'Near to it.'}]:name==='mind'&&r.viewerMarked?[{offer:{label:'Into '+r.viewerMarked[0].what,means:'Show '+r.viewerMarked[0].what}},...Array.from({length:r.writeNext},thought)]:name==='hand'||name==='mind'?Array.from({length:r.writeNext},thought):[];
  for(const row of list){await new Promise(x=>setTimeout(x,60));text(JSON.stringify(row)+'\n')}
  return '';
}})};
// Real pixels of the page: the average colour of a box, and its darkest point.
async function pixels(page,clip){
  const b64=(await page.screenshot({clip})).toString('base64');
  return page.evaluate(async b64=>{
    const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();
    const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);
    const d=x.getImageData(0,0,i.width,i.height).data;let r=0,g=0,b=0,low=1;
    for(let k=0;k<d.length;k+=4){r+=d[k];g+=d[k+1];b+=d[k+2];low=Math.min(low,(d[k]*.3+d[k+1]*.55+d[k+2]*.15)/255)}
    const n=d.length/4*255;return {r:r/n,g:g/n,b:b/n,light:(r*.3+g*.55+b*.15)/n,low};
  },b64);
}
const green=c=>c.g>c.r*1.3&&c.g>c.b*1.15,rgb=s=>{const [r,g,b]=s.match(/[\d.]+/g).map(Number);return {r,g,b}};
const items=q=>Array.from({length:10},(_,i)=>({id:q+i,name:q+' number '+i,price:{current:100+i,currency:'EUR'},images:['https://i.example.com/'+q+i+'.png']}));
(async()=>{
  // A live source of its own, given to the server instead of the real one.
  const connect=()=>({pictured:()=>true,url:'https://mcp.example.com/mcp',open:async()=>({host:'mcp.example.com',orders:true,tools:[{name:'find',description:'',input:{properties:{q:{},sort:{},page:{}}}},{name:'item_details',input:{properties:{id:{type:'string'}},required:['id']}}]}),
    order:async list=>{ordered.push(list);return 'https://shop.example.com/b/'+list.map(i=>i.id+'x'+i.count).join('-')},
    call:async(tool,a)=>tool==='item_details'?{id:a.id,name:'Record of '+a.id,images:['https://i.example.com/again'+a.id+'.png'],secret:'baked at four for '+a.id}:a.q==='plain'?{services:Array.from({length:8},(_,i)=>({id:'s'+i,name:'Extra number '+i,pricePerNight:5+i,description:'A line about extra number '+i+'.'}))}:{items:items(a.sort==='c'?'cheap':a.q)}});
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  let asked=0;const ok=text=>console.log('ok  '+text);
  try{
    for(const [name,width,height] of [['desktop',1440,900],['phone',390,844]]){
      const app=await start({memory:null,models,pictures,atlas,connect,config:{mcp:{url:'x',allow:[]},references:[{url:'https://example.com/',palette:['#2dbe64','#fa5f0a']}]}});
      const page=await browser.newPage({viewport:{width,height},locale:'en-GB'}),broken=[];
      page.on('pageerror',e=>broken.push(e.message));
      await page.goto(app.url);
      await page.waitForFunction(()=>flowLog.steps.length>=2&&!flowStage.busy,null,{timeout:45000}).catch(async()=>{
        throw Error(name+': the flow did not go on. '+JSON.stringify(await page.evaluate(()=>({steps:flowLog.steps.map(s=>[s.id,s.focus,s.kind]),busy:flowStage.busy,rest:flowStage.rest,kind:flowStage.thing.kind,state:document.getElementById('state').textContent})))+' server '+JSON.stringify(app.flow.snapshot().steps.slice(-4).map(s=>[s.id,s.focus,s.from,s.done]))+' air '+app.flow.snapshot().air+' '+broken);
      });
      const gaps=await page.evaluate(()=>flowLog.gaps);
      assert.ok(gaps.every(g=>g<16000) /* a figure is read for 11 s, and the way to it takes up to 4 */,'a step stayed too long: '+gaps);ok(name+': the flow goes on by itself, '+gaps[0]+' ms between steps');
      // Stay here: the scene is not replaced until the mark is pressed again; the view still answers the hand.
      await page.waitForFunction(()=>!flowStage.busy);await page.locator('#pause').click();
      const stayed=await page.evaluate(()=>({n:flowLog.steps.length,zoom:flowStage.zoom}));
      await page.mouse.move(width/2,height*.4);await page.mouse.wheel(0,-240);await page.waitForTimeout(Math.max(9000,gaps[0]*2+2500));
      const during=await page.evaluate(()=>({n:flowLog.steps.length,zoom:flowStage.zoom,paused:flowLog.state().paused,label:document.getElementById('pause').ariaPressed}));
      assert.equal(during.n,stayed.n,'the scene was replaced while the viewer stayed');assert.ok(during.paused&&during.label==='true');assert.notEqual(during.zoom,stayed.zoom,'the view did not answer the hand while staying');
      await page.mouse.wheel(0,240);await page.locator('#pause').click();
      await page.waitForFunction(n=>flowLog.steps.length>n,stayed.n,{timeout:20000}).catch(()=>{throw Error('the flow did not go on after staying')});ok(name+': the flow stays on a scene at a press, lets it be zoomed, and goes on at the next');
      // Nothing on the fixed line may flicker.
      const flips=await page.evaluate(()=>new Promise(done=>{let n=0;const seen=new MutationObserver(l=>{n+=l.length});seen.observe(document.getElementById('state'),{attributes:true,subtree:true,childList:true,characterData:true});setTimeout(()=>{seen.disconnect();done(n)},4000)}));
      assert.ok(flips<=14,'the status line changed '+flips+' times in 4 s');ok(name+': the status line is calm, '+flips+' changes in 4 s');
      // A double-click on a word is a pointer for the writer; it may answer with a button, and the button is carried out.
      await page.waitForSelector('.leaf:not(.gone) .w:nth-child(3)',{timeout:16000});
      const word=(await page.locator('.leaf:not(.gone) .w').nth(2).textContent()).trim();
      await page.locator('.leaf:not(.gone) .w').nth(2).dblclick();
      const marked=await (async()=>{for(let t=0;t<80;t++){const m=heard.findLast(([w,r])=>w==='mind'&&r.viewerMarked);if(m)return m[1];await page.waitForTimeout(100)}})();
      assert.ok(marked,'the writer never heard of the double-click');
      assert.equal(marked.viewerMarked[0].what.replace(/[.,]$/,''),word.replace(/[.,]$/,''));assert.match(marked.viewerMarked[0].around,/made-up sentence/);
      await page.waitForSelector('.leaf:not(.gone) .offers button',{timeout:9000}).catch(()=>{throw Error('the offer did not appear on the screen')});
      await page.locator('.leaf:not(.gone) .offers button').first().click();
      await page.waitForFunction(w=>flowLog.steps.some(s=>s.focus==='Closer: '+w),word.replace(/[.,]$/,''),{timeout:20000}).catch(()=>{throw Error('the offer was not carried out')});
      ok(name+': a double-click points the writer at a word, and its offer is carried out');
      // What does not work for the viewer reaches the writers: a press that changes nothing, an error on the page.
      await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press(' ');
      // Staying keeps the scene, which may still be completing itself: the press comes when it has.
      await page.waitForFunction(()=>!flowStage.busy&&flowStage.rest>6,null,{timeout:20000});
      await page.evaluate(()=>{const b=document.createElement('button');b.id='dead';b.textContent='Nothing happens';b.style.cssText='position:fixed;left:40%;top:40%;z-index:9';document.body.append(b)});
      await page.click('#dead');
      const mended=await (async()=>{for(let t=0;t<90;t++){const h=heard.findLast(([w,r])=>w==='hand'&&r.viewerTrouble?.what==='Nothing happens');if(h)return h[1];await page.waitForTimeout(100)}})();
      assert.ok(mended,'a dead press was not told to the writer');assert.equal(mended.viewerTrouble.kind,'dead press');assert.equal(mended.viewerTrouble.what,'Nothing happens');
      const sofar=heard.length;
      await page.evaluate(()=>{document.getElementById('dead').remove();setTimeout(()=>{throw Error('made-up failure '+Date.now())})});await page.keyboard.press(' ');
      const told=await (async()=>{for(let t=0;t<200;t++){const m=heard.slice(sofar).findLast(([w,r])=>w==='mind'&&Array.isArray(r.viewerTrouble));if(m)return m[1];await page.waitForTimeout(100)}})();
      assert.ok(told&&/made-up failure/.test(told.viewerTrouble[0].what),'a page error did not reach the writer');broken.length=0;
      ok(name+': a press that does nothing and an error on the page reach the writers');
      heard.falseAlarmsFrom=heard.length;
      await page.fill('#line','make a shop');await page.keyboard.press('Enter');
      await page.waitForSelector('.thing.on .take',{timeout:20000}).catch(async error=>{
        if(process.env.FLOW_SHOT)await page.screenshot({path:process.env.FLOW_SHOT});
        throw Error(error.message.split('\n')[0]+' '+JSON.stringify(await page.evaluate(()=>({said:flowLog.said,last:flowLog.steps.slice(-2),kind:flowStage.thing.kind,busy:flowStage.busy,board:!!document.querySelector('.board')})))+JSON.stringify(app.flow.snapshot().steps.slice(-3).map(s=>[s.id,s.focus,!!s.place,s.things?.length,s.done]))+' air '+app.flow.snapshot().air+' page errors '+broken);
      });
      await page.waitForTimeout(2200);
      const boxes=await page.$$eval('.thing.on',l=>l.map(e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]}));
      for(const [i,a] of boxes.entries()){
        assert.ok(a[0]>=0&&a[2]<=width+1&&a[3]<height-90,'a label leaves the screen');
        for(const b of boxes.slice(i+1))assert.ok(a[2]<=b[0]+2||b[2]<=a[0]+2||a[3]<=b[1]+2||b[3]<=a[1]+2,'labels overlap');
      }
      ok(name+': a shop opens with '+boxes.length+' things, labels apart');
      // The source's own colours dress its place; its goods keep theirs.
      await page.waitForFunction(()=>{const [r,g]=getComputedStyle(document.documentElement).getPropertyValue('--accent').match(/[\d.]+/g).map(Number);return g>r*1.3},null,{timeout:5000}).catch(()=>{});
      const worn=await page.evaluate(()=>({tab:getComputedStyle(document.querySelector('.board [aria-pressed=true]')).color,price:getComputedStyle(document.querySelector('.thing.on .buy b')).color,tint:flowStage.tint[1]}));
      assert.ok(green(rgb(worn.tab))&&green(rgb(worn.price)),'the place does not wear its green brand: '+JSON.stringify(worn));
      assert.ok(green({r:worn.tint[0],g:worn.tint[1],b:worn.tint[2]}),'the river is not green: '+worn.tint);
      const goods=await page.locator('.thing .name').first().boundingBox(),own=await pixels(page,{x:goods.x+goods.width/2-6,y:goods.y-50,width:12,height:12});
      assert.ok(own.r>own.g*1.1&&own.g>own.b,'a made-up orange product changed its colour: '+JSON.stringify(own));
      // The brand is an anchor; the goods on screen pull on it, warm towards yellow, cool towards blue.
      const hue=async()=>{await page.waitForSelector('.board.on [aria-pressed=true]',{timeout:9000});return page.evaluate(()=>{const C=LOOK_COLOURS,v=getComputedStyle(document.querySelector('.board.on [aria-pressed=true]')).color.match(/[\d.]+/g).slice(0,3).map(Number),[,a,b]=C.oklab(C.unhex('#'+v.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('')));return Math.atan2(b,a)*180/Math.PI})};
      const tab=async label=>{await page.getByRole('button',{name:label}).click();await page.waitForFunction(q=>document.querySelector('.thing.on .name')?.textContent.startsWith(q),label.toLowerCase(),{timeout:12000});await page.waitForTimeout(2600)};
      const warm=await hue();await tab('Fish');const cool=await hue();
      assert.ok(warm>115&&cool<185&&cool-warm>12,'green should lean to yellow beside warm goods and to blue beside cool ones: '+warm.toFixed(1)+' / '+cool.toFixed(1));
      const fishy=await pixels(page,{x:goods.x+goods.width/2-6,y:goods.y-50,width:12,height:12});assert.ok(fishy.b>fishy.r*1.5,'a made-up blue fish changed its colour: '+JSON.stringify(fishy));
      await tab('Bread');
      // A wish about the screen brings the same place back: wait for that return.
      const wish=async text=>{const n=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line',text);await page.keyboard.press('Enter');await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='Shop'&&document.querySelector('.board.on')&&document.querySelector('.thing.on')&&!flowStage.busy&&flowStage.rest>1,n,{timeout:15000});await page.waitForTimeout(2600);return hue()};
      const strict=await wish('strictly their colours'),loose=await wish('more from the photos');
      assert.ok(Math.abs(strict-150.9)<2.5,'brandWeight 1 is not the brand hue: '+strict.toFixed(1));assert.ok(Math.abs(loose-150.9)>40,'brandWeight 0 still looks like the brand: '+loose.toFixed(1));
      const still=await pixels(page,{x:goods.x+goods.width/2-6,y:goods.y-50,width:12,height:12});assert.ok(still.r>still.g*1.1&&still.g>still.b,'the goods changed with the brand: '+JSON.stringify(still));
      await wish('as it was');
      // Pictures follow the look: the viewer may turn even goods grey; a model alone may not.
      const at=(dy,h=10)=>pixels(page,{x:goods.x+goods.width/2-5,y:goods.y-45+dy-h/2,width:10,height:h});
      const step=async()=>{const [a,b]=[await at(-12,6),await at(12,6)];return {a,b,span:Math.abs(a.light-b.light),top:Math.max(a.r,a.g,a.b,b.r,b.g,b.b)}};
      const plain=await step();
      await wish('in black and white');const grey=await at(0);
      assert.ok(Math.abs(grey.r-grey.g)<.025&&Math.abs(grey.g-grey.b)<.025,'black and white goods still have colour: '+JSON.stringify(grey));
      await wish('as it was');await wish('more contrast');const steep=await step();
      assert.ok(steep.span>plain.span*1.3&&steep.top<.995,'contrast does not widen the range without clipping: '+JSON.stringify([plain,steep]));
      await wish('as it was');await wish('make a grey shop');const kept=await at(0);
      assert.ok(kept.r>kept.g*1.1&&kept.g>kept.b,'a model alone turned the goods grey: '+JSON.stringify(kept));
      await wish('as it was');
      ok(name+': pictures turn black and white and steeper on the viewer\'s wish, while a model alone leaves goods their colour');
      ok(name+': the place wears the green of its source, leaning '+warm.toFixed(0)+'° beside warm goods and '+cool.toFixed(0)+'° beside cool ones, and the goods keep their colours');
      const steps=await page.evaluate(()=>flowLog.steps.length);
      await page.locator('.take').nth(0).click();await page.locator('.take').nth(0).click();await page.locator('.take').nth(1).click();
      assert.match(await page.locator('#basket').textContent(),/3 · €301/);ok(name+': the basket counts and adds up');
      await page.getByRole('button',{name:'Cheap'}).click();
      await page.waitForFunction(()=>/^cheap/.test(document.querySelector('.thing.on .name')?.textContent||''),null,{timeout:12000});ok(name+': sorting brings other things');
      await page.waitForTimeout(9000);
      assert.equal(await page.evaluate(()=>flowLog.steps.length),steps,'a place must stay until the viewer leaves it');ok(name+': the place stays while it is being used');
      // Zooming is travelling: in through a thing, out to where one came from.
      const calm=()=>page.waitForFunction(()=>!flowStage.busy&&flowStage.rest>.4,null,{timeout:9000});
      await calm();
      const count=await page.evaluate(()=>flowLog.steps.length);
      await page.mouse.move(width*.5,height*.8);await page.mouse.down();for(let i=1;i<=10;i++){await page.mouse.move(width*.5+i*14,height*.8-i*6);await page.waitForTimeout(16)}
      const turned=await page.evaluate(()=>flowStage.orbit);await page.mouse.up();
      assert.ok(Math.abs(turned[0])>.2&&Math.abs(turned[1])>.05,'dragging does not turn the view: '+turned);assert.equal(await page.evaluate(()=>flowLog.steps.length),count,'a drag must not open anything');ok(name+': dragging turns and tilts the view');
      await page.waitForTimeout(700);
      // Only a label on screen now: one of a shop that is leaving may still fade out elsewhere.
      await page.waitForSelector('.thing.on .name',{timeout:8000});
      // The picture just above a label is the way in; a label at the very top leaves no room above it.
      const labels=page.locator('.thing.on .name'),spots=await labels.evaluateAll(l=>l.map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width]}));
      const pick=Math.max(0,spots.findIndex(([,top])=>top-45>40&&top<height-120)),[left,top,wide]=spots[pick],first=await labels.nth(pick).textContent(),x=left+wide/2,y=top-45;
      const open=page.waitForFunction(t=>document.querySelector('.sheet:not(.gone) h2')?.textContent===t,first,{timeout:12000}),rounds=[];
      if(name==='phone')await page.evaluate(async([x,y])=>{
        const c=document.getElementById('stage'),send=(t,id,x,y)=>c.dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:'touch',isPrimary:id===11,button:0,clientX:x,clientY:y,bubbles:true}));
        for(let round=0;round<3&&flowStage.zoom<1;round++){
          send('pointerdown',11,x-20,y);send('pointerdown',12,x+20,y);
          for(let i=1;i<=24;i++){send('pointermove',11,x-20-i*3,y);send('pointermove',12,x+20+i*3,y);await new Promise(r=>setTimeout(r,16))}
          send('pointerup',11,x,y);send('pointerup',12,x,y);
        }
      },[x,y]);
      else{
        // A scene that arrives right then keeps the stage busy for a moment; a viewer would simply scroll again.
        await page.mouse.move(x,y);
        for(let round=0;round<3&&!await page.evaluate(()=>!!document.querySelector('.sheet:not(.gone) h2'));round++){
          await page.waitForFunction(()=>!flowStage.busy,null,{timeout:8000}).catch(()=>{});
          rounds.push(await page.evaluate(([x,y])=>({busy:flowStage.busy,zoom:flowStage.zoom,under:(e=>e&&e.tagName+'.'+e.className)(document.elementFromPoint(x,y))}),[x,y]));
          for(let i=0;i<14;i++){await page.mouse.wheel(0,-60);await page.waitForTimeout(30);if(i===7&&process.env.FLOW_SHOT)await page.screenshot({path:process.env.FLOW_SHOT+'zoom.png'})}
          await page.waitForTimeout(1800);
        }
      }
      await open.catch(async()=>{throw Error('zoom did not enter '+JSON.stringify(await page.evaluate(()=>({zoom:flowStage.zoom,orbit:flowStage.orbit,kind:flowStage.thing.kind,last:flowLog.steps.at(-1).focus})))+' at '+[x,y].map(Math.round)+' rounds '+JSON.stringify(rounds))});ok(name+': '+(name==='phone'?'a pinch':'zooming')+' goes through the picture into the thing');
      await calm();await page.waitForTimeout(1700);await page.mouse.move(width*.8,20);
      for(let i=0;i<12;i++){await page.mouse.wheel(0,80);await page.waitForTimeout(30)}
      await page.waitForFunction(()=>document.querySelector('.board.on')&&document.querySelector('.thing.on'),null,{timeout:9000});ok(name+': zooming out comes back to the shop');
      await calm();await page.waitForTimeout(1200);
      // In and out of the same shop many times, sometimes before the view has settled.
      for(let k=0;k<6;k++){
        const tag=page.locator('.thing.on .name').nth(k%await page.locator('.thing.on .name').count()),spot=await tag.boundingBox(),want=await tag.textContent();await page.mouse.click(spot.x+spot.width/2,spot.y-45);
        await page.waitForFunction(x=>document.querySelector('.sheet:not(.gone) h2')?.textContent===x,want,{timeout:6000}).catch(()=>{throw Error('press '+k+' on '+want+' opened nothing')});
        await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('.board.on')&&document.querySelectorAll('.thing.on').length>=4&&!document.querySelector('.sheet:not(.gone)'),null,{timeout:9000});
        await page.waitForTimeout(k%2?120:700);
      }
      ok(name+': things open one after another, and the shop stays alive');await calm();await page.waitForTimeout(900);
      // A click on the picture itself opens the thing, at once and then in full.
      const label=await page.locator('.thing .name').first().boundingBox(),named=await page.locator('.thing .name').first().textContent();
      const t0=Date.now();await page.mouse.click(label.x+label.width/2,label.y-45);
      await page.waitForFunction(x=>document.querySelector('.sheet:not(.gone) h2')?.textContent===x,named,{timeout:8000});const opened=Date.now()-t0;
      await page.waitForFunction(()=>/baked at four/.test(document.querySelector('.sheet:not(.gone) .says')?.textContent||''),null,{timeout:8000});
      assert.equal(await page.locator('.sheet dd').first().textContent(),'90 g');assert.ok(opened<1300,'a click took '+opened+' ms');ok(name+': a click opens the card in '+opened+' ms and the model fills it in');
      await page.locator('.sheet:not(.gone) .add').click();
      await page.waitForFunction(()=>/4 · /.test(document.getElementById('basket').textContent));
      await page.locator('#basket').click();
      await page.waitForFunction(()=>document.querySelector('.sheet:not(.gone) .held li'),null,{timeout:8000});
      assert.equal(await page.locator('.sheet:not(.gone) .held li').count(),3);assert.equal(await page.evaluate(()=>flowStage.thing.kind),'cut','the basket has no pictures');assert.equal(ordered.length,asked,'nothing is ordered without a press');
      await page.locator('.sheet:not(.gone) .main').click();await page.waitForSelector('.qr',{timeout:8000});
      assert.equal(ordered.length,++asked);assert.match(await page.locator('.order a').getAttribute('href'),/^https:\/\/shop\.example\.com\/b\//);ok(name+': the basket opens, and a press gives an order code');
      const inside=await page.locator('.sheet:not(.gone)').evaluate(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight});assert.ok(inside,'the sheet leaves the screen');
      if(process.env.FLOW_SHOT){await page.waitForTimeout(1500);await page.screenshot({path:process.env.FLOW_SHOT+name+'.png'})}
      // Closing returns to the very place, and opening again loses nothing.
      for(const [how,close] of [['the button',()=>page.locator('.sheet:not(.gone) .back').click()],['Esc',()=>page.keyboard.press('Escape')],['a click on the river',()=>page.mouse.click(width/2,12)]]){
        await page.waitForFunction(()=>!flowStage.busy);await close();
        await page.waitForFunction(()=>document.querySelector('.board.on')&&!document.querySelector('.sheet:not(.gone)')&&document.querySelector('.thing.on'),null,{timeout:8000}).catch(()=>{throw Error(how+' does not close the basket')});
        assert.match(await page.locator('#basket').textContent(),/4 · /);
        await page.waitForFunction(()=>!flowStage.busy);known.clear();await page.locator('#basket').click();await page.waitForFunction(()=>document.querySelector('.sheet:not(.gone) .held li'),null,{timeout:8000});
        await page.waitForFunction(()=>!flowStage.busy&&flowStage.thing.kind==='cut',null,{timeout:9000}).catch(()=>{throw Error('lost pictures did not come back')});
      }
      await page.locator('.sheet:not(.gone) .clear').click();await page.waitForFunction(()=>!document.querySelector('.sheet:not(.gone) .held'));
      await page.locator('.sheet:not(.gone) .actions button').click();assert.equal(await page.locator('.sheet:not(.gone) .held li').count(),3);ok(name+': the basket closes three ways, and emptying can be undone');
      await page.waitForSelector('.sheet:not(.gone) .actions button',{timeout:8000});
      await page.locator('.sheet:not(.gone) .actions button').first().click();
      await page.waitForFunction(()=>flowLog.steps.at(-1).focus==='Similar things',null,{timeout:20000});
      const pressed=heard.findLast(([w,r])=>w==='hand'&&r.viewerPressed)[1];
      assert.equal(pressed.youMeantByIt,'Build a place of similar things');assert.ok(pressed.viewerDidLately.some(x=>/opened the basket/.test(x)));assert.ok(pressed.viewerHasGathered.length);ok(name+": a model's own button comes back to it, with what the viewer did");
      await page.waitForTimeout(3500);const alarms=heard.slice(heard.falseAlarmsFrom).filter(([w,r])=>w==='hand'&&r.viewerTrouble).map(([,r])=>r.viewerTrouble.what);
      assert.deepEqual(alarms,[],'presses that worked were told as trouble');ok(name+': presses in a shop that work raise no alarm');
      // Things without pictures of their own stand as tokens with a line about each, and are gathered the same way.
      {
        const n=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line','make a board');await page.keyboard.press('Enter');
        await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='Extras'&&document.querySelectorAll('.thing.on .about').length>=4&&!flowStage.busy&&flowStage.rest>1,n,{timeout:15000}).catch(async()=>{throw Error('no board of named things: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1)?.focus,things:document.querySelectorAll('.thing.on').length,about:document.querySelectorAll('.thing.on .about').length,kind:flowStage.thing.kind})))+JSON.stringify(app.flow.snapshot().steps.slice(-2).map(s=>[s.focus,!!s.place,s.things?.length,s.done])))});
        const tags=await page.$$eval('.thing.on',l=>l.map(e=>({about:e.querySelector('.about')?.textContent,buy:e.querySelector('.buy')?.textContent||'',box:(b=>[b.left,b.top,b.right,b.bottom])(e.getBoundingClientRect())})));
        assert.equal(await page.evaluate(()=>flowStage.thing.kind),'cut');assert.ok(tags.every(t=>/A line about extra/.test(t.about)&&/€/.test(t.buy)&&/night/.test(t.buy)),'a token lacks its line or its price: '+JSON.stringify(tags[0]));
        for(const [i,a] of tags.entries())for(const b of tags.slice(i+1))assert.ok(a.box[2]<=b.box[0]+2||b.box[2]<=a.box[0]+2||a.box[3]<=b.box[1]+2||b.box[3]<=a.box[1]+2,'labels of tokens overlap');
        const corner=await page.textContent('#basket');await page.locator('.thing.on .take').first().click();
        await page.waitForFunction(was=>document.getElementById('basket').textContent!==was,corner,{timeout:5000}).catch(()=>{throw Error('taking a token did not reach the basket')});
        ok(name+': '+tags.length+' things without pictures stand as tokens with a line and a price each, and are gathered');
      }
      // A real map answers where; the wheel takes the viewer closer and back.
      await page.fill('#line','where is it');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>flowStage.thing.kind==='map'&&!flowStage.busy&&document.querySelector('.mark.here.on'),null,{timeout:20000});
      const on=await page.evaluate(()=>{for(let y=80;y<innerHeight-160;y+=10)for(let x=innerWidth*(innerWidth<innerHeight?.25:.5);x<innerWidth-30;x+=10){const {o,d}=flowStage.ray(x,y),h=flowStage.thing.atlas.hit(o,d);if(h&&Math.hypot(h[0]-50,h[1]-10)<.25)return [x,y]}});
      assert.ok(on,'the middle of the map is not on the page');await page.mouse.move(...on);
      for(let i=0;i<16;i++){await page.mouse.wheel(0,-70);await page.waitForTimeout(30)}
      await page.waitForFunction(()=>flowStage.thing.atlas.span<200&&!flowStage.busy,null,{timeout:12000});
      assert.ok(!green(rgb(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent')))),'the brand stays after leaving its place');
      const near=await page.evaluate(()=>flowStage.thing.atlas.at);assert.ok(Math.hypot(near[0]-50,near[1]-10)<.6,'the closer map is elsewhere: '+near);
      await page.waitForTimeout(1500);for(let i=0;i<14;i++){await page.mouse.wheel(0,80);await page.waitForTimeout(30)}
      await page.waitForFunction(()=>flowStage.thing.atlas?.span>300&&!flowStage.busy,null,{timeout:12000});ok(name+': a map opens, and the wheel goes closer and back');
      await page.fill('#line','burn it');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>flowStage.thing.kind==='model'&&!flowStage.busy,null,{timeout:20000});
      await page.waitForFunction(()=>document.querySelector('.beat')?.textContent==='They join.',null,{timeout:9000});assert.equal(await page.locator('.tag.body.on').count(),3);ok(name+': bodies move on a timeline, with names and captions');
      // The names of a graph give way to each other: none on another, none past the edge of the window.
      {
        await page.mouse.move(2,2);await page.fill('#line','a graph of eight');await page.keyboard.press('Enter');
        await page.waitForFunction(()=>flowStage.thing.kind==='model'&&flowLog.steps.at(-1)?.focus==='Eight parts'&&!flowStage.busy,null,{timeout:20000});await page.waitForTimeout(2500);
        const names=await page.evaluate(()=>[...document.querySelectorAll('.tag.body.under.on')].map(n=>{const b=n.getBoundingClientRect();return {text:n.textContent,left:b.left,right:b.right,top:b.top,bottom:b.bottom}}));
        const on=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
        assert.ok(names.length>=3,'too few names of the graph are shown: '+JSON.stringify(names));
        assert.ok(names.every(n=>n.left>=0&&n.top>=0&&n.right<=width&&n.bottom<=height),'a name leaves the window: '+JSON.stringify(names));
        assert.ok(names.every((n,i)=>names.every((m,j)=>i===j||!on(n,m))),'names of the graph lie on each other: '+JSON.stringify(names));
        ok(name+': the names of a graph of eight give way to each other ('+names.length+' shown), none past the window');
      }
      // A wish about the screen changes the screen, and the step on it comes back.
      const was=await page.evaluate(()=>flowLog.steps.at(-1).id),since=heard.length;
      await page.fill('#line','black on white');await page.keyboard.press('Enter');
      await page.waitForFunction(id=>document.documentElement.dataset.theme==='light'&&flowLog.steps.at(-1).id===id&&!flowStage.busy&&flowStage.paper>.99,was,{timeout:15000})
        .catch(async()=>{throw Error('the light look did not come with the same step: '+JSON.stringify(await page.evaluate(()=>({theme:document.documentElement.dataset.theme,last:flowLog.steps.slice(-3)}))))});
      await page.waitForTimeout(1200);
      // The emptiest of a few places on the page is measured, in both looks.
      let empty,paper={light:-1};
      const places=[[.5,.07],[.12,.3],[.88,.3],[.12,.55],[.88,.55],[.5,.45],[.1,.05],[.9,.05],[.3,.15],[.7,.15]].map(([x,y])=>({x:width*x-24,y:height*y-12,width:48,height:24}));
      for(const box of places){const p=await pixels(page,box);if(p.light>paper.light){paper=p;empty=box}}
      const leaf=await page.locator('.leaf:not(.gone)').boundingBox(),ink=await pixels(page,leaf);
      assert.ok(paper.light>.8,'the page is not bright: '+JSON.stringify(paper));assert.ok(ink.low<.25,'the sentence is not dark: '+JSON.stringify(ink));
      assert.ok(heard.slice(since).every(([w,r])=>w!=='mind'||!JSON.stringify(r).includes('black on white')),'Mind got the wish as a subject');
      await page.waitForFunction(n=>flowLog.steps.length>n,await page.evaluate(()=>flowLog.steps.length),{timeout:30000});await page.waitForFunction(()=>!flowStage.busy,null,{timeout:9000});
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'light');// A figure may cover any one spot: the ground is what most spots show.
      const ground=async()=>{const l=[];for(const b of places)l.push((await pixels(page,b)).light);return l.sort((a,b)=>a-b)[5]};
      assert.ok(await ground()>.7,'the next step is not light');
      await page.fill('#line','as it was');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark'&&flowStage.paper<.01,null,{timeout:15000});await page.waitForTimeout(600);
      assert.ok(await ground()<.3,'the default look is not dark again');
      ok(name+': "black on white" turns the screen light with the same step on it, and "as it was" turns it back');
      // A sentence with a long list under it stays inside the window, whole, at any text size.
      {
        const n=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line','a long list');await page.keyboard.press('Enter');
        await page.waitForFunction(n=>flowLog.steps.length>n&&document.querySelector('.leaf.listed:not(.gone)')&&!flowStage.busy,n,{timeout:20000});
        const inside=async size=>{
          await page.waitForTimeout(1600);
          const seen=await page.evaluate(()=>{const leaf=document.querySelector('.leaf.listed:not(.gone)'),box=n=>(b=>[Math.round(b.top),Math.round(b.bottom)])(n.getBoundingClientRect()),li=leaf.querySelectorAll('li');
            return {leaf:box(leaf),words:[...leaf.querySelectorAll('.w')].map(box),first:box(li[0]),last:box(li[li.length-1]),fit:leaf.className,height:innerHeight}});
          const out=[seen.leaf,...seen.words,seen.first,seen.last].some(([t,b])=>t<0||b>seen.height);
          assert.ok(seen.leaf[0]>=8&&seen.leaf[1]<=seen.height&&!out,'the long list leaves the window at text size '+size+': '+JSON.stringify(seen));
        };
        await inside(1);
        const look=size=>page.evaluate(size=>fetch('setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({textSize:size})}),size);
        await look(1.4);await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--scale').trim()==='1.4',null,{timeout:5000});
        await inside(1.4);await look(1);await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--scale').trim()==='1',null,{timeout:5000});
        ok(name+': a sentence with a long list stays whole inside the window, at 100 % and at 140 %');
      }
      // A photograph whose depth the server already has stands as a relief from its first frame: it bends as the view swings
      // round it, and a flat one does not. The depth is given before the picture is ever loaded, so both come together.
      if(name==='desktop'){
        const id=Buffer.from(domeUrl).toString('hex').slice(-24);
        assert.equal((await fetch(app.url+'photo/'+id+'/depth')).status,204);
        const given=await fetch(app.url+'depth',{method:'POST',headers:{'Content-Type':'application/json',Origin:new URL(app.url).origin},body:JSON.stringify({id,png:domeDepth.toString('base64')})});assert.equal(given.status,200);
        const n=await page.evaluate(()=>flowLog.steps.length);await page.mouse.move(2,2);await page.fill('#line','a dome');await page.keyboard.press('Enter');
        await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='Dome'&&flowStage.thing.kind==='photo'&&!flowStage.busy&&flowLog.state().relief===true,n,{timeout:25000})
          .catch(async()=>{throw Error('the photograph did not come with its depth: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1)?.focus,kind:flowStage.thing.kind,busy:flowStage.busy,travel:flowStage.travel,relief:flowLog.state().relief})))+' page errors '+broken)});
        assert.deepEqual(broken,[]);await page.locator('#pause').click();await page.waitForTimeout(3200);
        const box=await page.evaluate(()=>{const a=flowStage.onPhoto([.3,.3],true),b=flowStage.onPhoto([.7,.7],true);return a&&b&&{x:a[0],y:a[1],width:b[0]-a[0],height:b[1]-a[1]}});
        // How much the colours under the middle of the picture change: brightness is left out, as the light on a relief wanders.
        const differ=(a,b)=>page.evaluate(async([a,b])=>{
          const load=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};
          const p=await load(a),q=await load(b),share=(d,k)=>(d[k]+1)/(d[k]+d[k+1]+d[k+2]+3);let s=0;for(let k=0;k<p.length;k+=4)s+=Math.abs(share(p,k)-share(q,k));return s/(p.length/4)},[a,b].map(v=>v.toString('base64')));
        const swing=dx=>page.evaluate(dx=>flowStage.swing(dx,0),dx),shot=()=>page.screenshot({clip:box});
        const apart=async dx=>{await swing(dx);await page.waitForTimeout(1200);const a=await shot();await swing(-2*dx);await page.waitForTimeout(1200);const b=await shot();await swing(dx);await page.waitForTimeout(1200);return differ(a,b)};
        const deep=await apart(.35),still=await apart(0);
        // The same picture without its relief: it is held back from rising, then let rise again.
        await page.evaluate(()=>{flowStage.thing.reliefAt=1e9});const flat=await apart(.35);await page.evaluate(()=>{flowStage.thing.reliefAt=-1e3});
        assert.ok(deep>flat*1.5&&deep>still*3,'the relief does not bend as the view swings: '+JSON.stringify({deep,flat,still}));
        assert.deepEqual(broken,[]);await page.locator('#pause').click();assert.equal(await page.evaluate(()=>flowLog.state().paused),false);
        ok(name+': a photograph whose depth came with it stands as a relief from the start and bends as the view swings ('+deep.toFixed(3)+' against '+flat.toFixed(3)+' flat, '+still.toFixed(3)+' still)');
      }
      // Three dots in the corner open the owner's settings: the look changes at a press, the models are named, what is kept is counted.
      {
        await page.locator('#more').click();await page.waitForSelector('#setup:not([hidden]) .pick button',{timeout:5000});
        const shown=await page.evaluate(()=>({titles:[...document.querySelectorAll('#setup h3')].length,models:[...document.querySelectorAll('#setup input')].map(i=>i.value),kept:document.querySelectorAll('#setup .row b').length,box:(b=>[b.left,b.top,b.right,b.bottom])(document.getElementById('setup').getBoundingClientRect())}));
        assert.ok(shown.titles>=3&&shown.models.length===2&&shown.models.every(Boolean),'the settings lack their parts: '+JSON.stringify(shown));assert.ok(shown.box[0]>=0&&shown.box[2]<=width&&shown.box[3]<=height,'the settings leave the screen');
        const before=await page.evaluate(()=>flowLog.steps.length);
        await page.locator('#setup .pick button').nth(1).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light',null,{timeout:5000}).catch(()=>{throw Error('"Light" in the settings did not turn the screen light')});
        await page.locator('#setup .pick button').nth(0).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark',null,{timeout:5000});
        const field=page.locator('#setup input').first();await field.fill('writer-from-settings');await field.press('Enter');
        await page.waitForFunction(()=>fetch('setup').then(r=>r.json()).then(s=>s.models.writer==='writer-from-settings'),null,{timeout:5000}).catch(()=>{throw Error('the model named in the settings was not taken')});
        await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.getElementById('setup').hidden),true);
        ok(name+': three dots open the settings: light and dark at a press, the writing model by its name, closed by Escape');
      }
      // What was seen is saved from the settings as one page, and that page plays by itself: no server asked, nothing reached.
      if(name==='desktop'){
        await page.locator('#more').click();await page.waitForSelector('#setup:not([hidden]) .keep button',{timeout:5000});
        const [res]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/journey'),{timeout:30000}),page.locator('#setup .keep button').click()]);
        const saved=await res.json(),open=page.locator('#setup .keep a:not(.down)');await open.waitFor({timeout:5000});
        const row=await page.locator('#setup .keep').innerText(),href=await open.getAttribute('href');
        assert.ok(saved.scenes>=2&&row.includes(String(saved.scenes))&&/\d\s*(kB|MB|B)\b/.test(row),'the saved row does not say what was kept: '+row);
        assert.match(href,/^journey\/[\p{L}\p{N}-]+\.html$/u);assert.equal(href,'journey/'+saved.name);
        assert.ok(fs.existsSync(join(process.env.AIMMERSE_HOME,'journeys',saved.name)),'the journey is not in the data folder');
        // Download puts the very bytes that were saved into the downloads folder, from the server: the browser downloads
        // nothing, so no file carries this server's address in its metadata.
        const downloads=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
        const down=page.locator('#setup .keep button.down');assert.equal(await down.getAttribute('href'),null);
        const [kept]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/journey/keep'),{timeout:15000}),down.click()]);
        const where=(await kept.json()).file,into=join(process.env.AIMMERSE_DOWNLOADS,saved.name);
        await page.waitForFunction(f=>[...document.querySelectorAll('#setup .fact')].some(p=>p.textContent.includes(f)),where,{timeout:5000}).catch(()=>{throw Error('the settings do not say where the file went: '+where)});
        assert.equal(where.replace(/^~/,process.env.HOME),into,'the file is not in the downloads folder');
        assert.ok(fs.readFileSync(into).equals(fs.readFileSync(join(process.env.AIMMERSE_HOME,'journeys',saved.name))),'the kept journey differs from the saved one');
        await page.waitForTimeout(800);assert.deepEqual(downloads,[],'the browser downloaded a file');
        ok(name+': Download puts the saved journey into the downloads folder, byte for byte, and the browser downloads nothing');
        await page.keyboard.press('Escape');
        const at=new URL(href,page.url()).href,view=await browser.newPage({viewport:{width,height},locale:'en-GB'}),seen={errors:[],console:[],reached:[]};
        view.on('pageerror',e=>seen.errors.push(e.message));view.on('console',m=>{if(m.type()==='error')seen.console.push(m.text())});
        view.on('request',r=>{const u=r.url();if(u!==at&&!/^(blob|data):/.test(u))seen.reached.push(u)});
        await view.goto(at);
        await view.waitForFunction(()=>flowLog.steps.length>=2,null,{timeout:40000}).catch(async()=>{throw Error('the saved journey does not play: '+JSON.stringify(await view.evaluate(()=>({steps:flowLog.steps.length,saved:FLOW_JOURNEY.steps.length}))))});
        const asked=await view.evaluate(()=>FLOW_JOURNEY.steps.map(s=>s.question).filter(Boolean));
        // The first question may come a few scenes in: the viewer's arrow hurries the journey on, as it does the live flow.
        for(let i=0;asked.length&&i<40&&!asked.includes(await view.evaluate(()=>document.getElementById('line').value));i++){await view.keyboard.press('ArrowRight');await view.waitForTimeout(1500)}
        if(asked.length&&!asked.includes(await view.evaluate(()=>document.getElementById('line').value)))throw Error('no question in the line: '+JSON.stringify(await view.evaluate(()=>({line:document.getElementById('line').value,saved:FLOW_JOURNEY.steps.map(s=>[s.id,s.question||'']),shown:flowLog.steps.map(s=>s.id)}))));
        const shown=await view.evaluate(()=>{const v=e=>!!e&&e.offsetParent!==null&&getComputedStyle(e).visibility!=='hidden';return {journey:document.documentElement.classList.contains('journey'),readOnly:document.getElementById('line').readOnly,more:v(document.getElementById('more')),made:v(document.querySelector('.made')),line:document.getElementById('line').value}});
        assert.ok(shown.journey&&shown.readOnly&&!shown.more&&shown.made,'the saved journey does not look like one: '+JSON.stringify(shown));
        // Its line is its timeline: a mark for each scene, one of them on air, and what was seen drawn over the rule as it plays.
        const bar=()=>view.evaluate(()=>{const b=document.getElementById('times'),v=e=>!!e&&e.offsetParent!==null&&getComputedStyle(e).visibility!=='hidden';return {shown:v(b),marks:b?.querySelectorAll('i').length,now:b?.querySelectorAll('i.now').length,traffic:v(document.getElementById('traffic')),seen:+(b&&getComputedStyle(b).getPropertyValue('--seen'))||0,count:FLOW_JOURNEY.steps.length,at:FLOW_JOURNEY.now}});
        const times=await bar();assert.ok(times.shown&&times.marks===times.count&&times.now===1&&!times.traffic,'the journey has no timeline: '+JSON.stringify(times));
        await view.waitForFunction(s=>+getComputedStyle(document.getElementById('times')).getPropertyValue('--seen')>s,times.seen,{timeout:6000}).catch(async()=>{throw Error('the seen part does not grow: '+JSON.stringify([times,await bar()]))});
        ok(name+': the saved journey\'s line is its timeline, '+times.count+' marks, one on air, and the seen part grows as it plays');
        // The arrows go a scene on and back; the scene that comes is the one of the journey at that place.
        const count=times.count,onAir=async(to,why)=>{
          await view.waitForFunction(to=>FLOW_JOURNEY.now===to,to,{timeout:25000}).catch(async()=>{throw Error(why+' did not reach scene '+to+': '+JSON.stringify(await view.evaluate(()=>({now:FLOW_JOURNEY.now,shown:flowLog.steps.slice(-4).map(s=>[s.id,s.focus])}))))});
          const s=await view.evaluate(to=>({last:flowLog.steps.at(-1).focus,want:FLOW_JOURNEY.steps[to].focus,marks:[...document.querySelectorAll('#times i')].map(m=>m.classList.contains('now'))}),to);
          assert.equal(s.last,s.want,why+' brought another scene');assert.deepEqual(s.marks,s.marks.map((_,k)=>k===to),why+' left the wrong mark on air');
        };
        const from=await view.evaluate(()=>FLOW_JOURNEY.now);
        for(const [key,by] of from<count-1?[['ArrowRight',1],['ArrowLeft',-1]]:[['ArrowLeft',-1],['ArrowRight',1]]){const at=await view.evaluate(()=>FLOW_JOURNEY.now);await view.keyboard.press(key);await onAir(at+by,key)}
        ok(name+': the arrow keys go a scene on and a scene back along the journey');
        // A press on the line takes the viewer to the scene there; pointing first names it in the line.
        const target=(from+Math.max(1,Math.floor(count/2)))%count,r=await view.locator('#times').boundingBox(),x=r.x+(target+.5)/count*r.width,y=r.y+r.height/2;
        await view.mouse.move(x-30,y-60);await view.mouse.move(x,y,{steps:4});
        const pointed=await view.evaluate(()=>({pointing:document.getElementById('form').classList.contains('pointing'),text:document.querySelector('form .point')?.textContent||'',heights:[...new Set([...document.querySelectorAll('#times i')].map(m=>getComputedStyle(m).height))]}));
        const named=await view.evaluate(t=>FLOW_JOURNEY.steps[t].focus||FLOW_JOURNEY.steps[t].say,target);
        assert.ok(pointed.pointing&&pointed.text===named,'pointing at the line does not name scene '+target+' by its name alone: '+JSON.stringify(pointed));
        // The marks are alike, the one on air and the one pointed at too: the line is no ruler.
        assert.equal(pointed.heights.length,1,'the marks of the timeline differ in height: '+pointed.heights);
        await view.mouse.down();await view.mouse.up();await onAir(target,'a press on the line');
        await view.mouse.move(x,y-300);assert.equal(await view.evaluate(()=>document.getElementById('form').classList.contains('pointing')),false,'the name stays after the pointer left');
        ok(name+': pointing at the line names scene '+(target+1)+' of '+count+' ("'+named+'"), and a press goes to it');
        // The photograph's depth went into the saved page, and the replay stands it as a relief without asking anybody.
        {
          const id=Buffer.from(domeUrl).toString('hex').slice(-24),at=await view.evaluate(id=>({has:!!FLOW_JOURNEY.depths?.[id],index:FLOW_JOURNEY.steps.findIndex(s=>s.photo?.id===id)}),id);
          assert.ok(at.has&&at.index>=0,'the saved journey lacks the depth of the photograph: '+JSON.stringify(at));
          const r=await view.locator('#times').boundingBox();await view.mouse.click(r.x+(at.index+.5)/count*r.width,r.y+r.height/2);
          await view.waitForFunction(i=>FLOW_JOURNEY.now===i&&flowStage.thing.kind==='photo'&&flowLog.state().relief===true,at.index,{timeout:20000})
            .catch(async()=>{throw Error('the replay does not stand the photograph as a relief: '+JSON.stringify(await view.evaluate(()=>({now:FLOW_JOURNEY.now,kind:flowStage.thing.kind,relief:flowLog.state().relief,missed:FLOW_JOURNEY.missed}))))});
          assert.deepEqual(seen.errors,[],'the saved journey broke');
          ok(name+': the saved journey carries the depth of its photograph, and plays it as a relief');
        }
        // Everything the page asked of its pictures was in the journey: no outline or picture is missing.
        assert.deepEqual(await view.evaluate(()=>FLOW_JOURNEY.missed),[]);await view.close();
        ok(name+': the settings save what was seen ('+saved.scenes+' scenes'+(asked.length?', '+asked.length+' questions':'')+'), and the saved page plays by itself, asking nobody; its line shows "'+shown.line+'"');
      }
      // A mark pressed with the pointer keeps no keyboard frame round it; reached with Tab, it shows one.
      if(name==='desktop'){
        const framed=id=>page.evaluate(id=>{const n=document.getElementById(id);return {active:document.activeElement===n,ring:n.matches(':focus-visible')}},id);
        const paused=()=>page.evaluate(()=>flowLog.state().paused);
        assert.equal(await paused(),false);
        await page.locator('#pause').click();assert.equal(await paused(),true,'the mark did not pause');
        await page.keyboard.press(' ');assert.equal(await paused(),false,'the space bar did not go on');
        assert.deepEqual(await framed('pause'),{active:false,ring:false},'the pause mark keeps a frame after a press');
        await page.locator('#more').click();await page.waitForSelector('#setup:not([hidden]) .pick button',{timeout:5000});
        // Controls in the settings still work after a press with the pointer.
        const scale=()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--scale').trim());
        await page.locator('#setup .size button').nth(1).click();await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--scale').trim()==='1.1',null,{timeout:5000}).catch(async()=>{throw Error('"+" did not make the text larger: '+await scale())});
        await page.locator('#setup .size button').nth(0).click();await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--scale').trim()==='1',null,{timeout:5000});
        // "Empty" is there only when something is kept; it asks once more before it empties.
        const empty=page.locator('#setup .row:not(.keep) button.empty');if(await empty.count()){await empty.first().click();assert.equal(await page.locator('#setup .sure').count(),1,'"Empty" did not ask first')}
        await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>document.getElementById('setup').hidden),true);
        assert.equal((await framed('more')).ring,false,'the three dots keep a frame after a press');
        let tabs=0;while(tabs<12&&!(await framed('pause')).active){await page.keyboard.press('Tab');tabs++}
        assert.deepEqual(await framed('pause'),{active:true,ring:true},'Tab does not bring the keyboard frame to the pause mark');
        await page.evaluate(()=>document.activeElement?.blur());assert.equal(await paused(),false);
        ok(name+': a mark pressed with the pointer keeps no frame, the settings answer presses, and Tab ('+tabs+') still shows the keyboard frame');
      }
      await page.evaluate(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
      await page.waitForTimeout(5600);
      const write=app.flow.snapshot().steps.length;await page.waitForTimeout(1200);assert.equal(app.flow.snapshot().steps.length,write);ok(name+': a hidden tab leaves and nothing more is written');
      assert.deepEqual(broken,[]);await page.close();app.close();
    }
  }finally{await browser.close()}
  process.exit(0);
})().catch(error=>{console.error('FAILED',error.message);process.exit(1)});
