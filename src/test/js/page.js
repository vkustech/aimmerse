import './home.js';
// The real page in Chrome with made-up models, pictures and source. No network
// and no tokens. Run: node src/test/js/page.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {deflateSync,crc32} from 'node:zlib';
import {chromium} from 'playwright-core';
import {start} from '../../main/js/core/server.js';
import {build} from '../../main/js/extensions/transit/index.js';
import {model} from '../../main/js/extensions/builders/drivers/bodies.js';
import {shape} from '../../main/js/extensions/builders/drivers/shape.js';
import {examples} from '../../main/js/extensions/builders/drivers/solids.js';
function png(w,h,paint){
  const raw=Buffer.alloc((w*4+1)*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.set(paint(x/w,y/h),y*(w*4+1)+1+x*4);
  const part=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);return b};
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head.set([8,6],8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),part('IHDR',head),part('IDAT',deflateSync(raw)),part('IEND',Buffer.alloc(0))]);
}
// A made-up Earth: hills everywhere, no names. Like the real one, the same hill is where it is at every zoom of the
// tiles: heights follow the place on the Earth, not the place in a tile.
const hillTiles=new Map(),hills=(z,x,y)=>{const key=z+'/'+x+'/'+y;if(!hillTiles.has(key))hillTiles.set(key,png(256,256,(u,v)=>{const X=(x+u)/2**z,Y=(y+v)/2**z,h=32768+400+Math.round(300*Math.sin(X*2*Math.PI*90)*Math.cos(Y*2*Math.PI*70));return [h>>8,h&255,0,255]}));return hillTiles.get(key)};
const atlas={valid:()=>true,get:async(kind,z,x,y)=>kind==='relief'?hills(z,x,y):Buffer.alloc(0)};
const round=(x,y)=>Math.hypot(x-.5,y-.5)<.36;
const picture={data:png(360,240,(x,y)=>round(x,y)?[200,90+y*90,40,255]:[245,245,245,255]),type:'image/png'},fish={data:png(360,240,(x,y)=>round(x,y)?[60,110,190,255]:[245,245,245,255]),type:'image/png'},mask={data:png(360,240,(x,y)=>round(x,y)?[255,255,255,255]:[0,0,0,255]),type:'image/png'};
// A photograph of large tiles and a made-up depth for it: a soft dome, near in the middle. Tiles show any bending.
const tiles={data:png(1200,800,(x,y)=>(Math.floor(x*12)+Math.floor(y*8))%2?[230,150,60,255]:[60,110,190,255]),type:'image/png'};
const domeDepth=png(128,96,(x,y)=>{const g=Math.round(255*(.05+.9*(.5+.5*Math.cos(Math.min(1,Math.hypot((x-.5)*1.3,(y-.5)*1.6)/.42)*Math.PI))));return [g,g,g,255]});
const domeUrl='https://i.example.com/dome.png',isDome=id=>Buffer.from(id,'hex').includes('dome');
// Two photographs of one place for a curtain: the first red, the second blue, so each side is told by its colour.
const thenUrl='https://i.example.com/then.png',nowUrl='https://i.example.com/now.png',then={data:png(400,300,(x,y)=>[210,70+y*40,50,255]),type:'image/png'},now={data:png(300,400,(x,y)=>[40,90+y*40,215,255]),type:'image/png'};
const lateUrl='https://i.example.com/late1.png';
const isPair=(id,w)=>Buffer.from(id,'hex').includes(w);
// A made-up network of three lines round the middle of the made-up Earth, built as the open map's answer would be.
const transit=(()=>{
  const elements=[],stop=(id,name,lat,lon)=>elements.push({type:'node',id,lat,lon,tags:{name}});
  const line=(id,ref,colour,list)=>{list.forEach(([n,lat,lon],i)=>stop(id*100+i,n,lat,lon));elements.push({type:'relation',id,members:list.map((_,i)=>({type:'node',ref:id*100+i,role:'stop'})),tags:{type:'route',route:'subway',ref,colour}})};
  line(1,'1','#e42313',[['Alpha',49.96,9.94],['Beta',49.98,9.97],['Gamma',50,10],['Delta',50.02,10.03],['Epsilon',50.04,10.06]]);
  line(2,'2','#2f7fd0',[['North Gate',50.05,9.99],['Old Market',50.025,9.995],['Gamma',50.0004,10.0006],['Riverside',49.975,10.005],['South Yard',49.95,10.01]]);
  line(3,'3','#4fb04f',[['West End',50.01,9.92],['Delta',50.0203,10.0304],['Harbour',50.03,10.09]]);
  const net=build({elements,mode:'subway',place:'Testville, Testland',at:[50,10]});
  return {known:()=>net,network:async()=>net};
})();
const recorded=JSON.parse(fs.readFileSync(new URL('../resources/bodies.json',import.meta.url),'utf8'));
const known=new Set(),brought=new Map();
// A film of a few plain colours, none of them blue: red first, purple only round its middle. Its still is plain blue. Its file fails when a check says so.
const heron={data:png(1200,750,()=>[40,70,210,255]),type:'image/png'},reel={file:new URL('../resources/colours.webm',import.meta.url).pathname,fails:0};
const moving=q=>[{id:Buffer.from('https://i.example.com/heron-'+q+'.png').toString('hex').slice(-60),url:'https://i.example.com/heron-'+q+'.png',title:q,author:'Ada Pine',license:'CC0',flat:true,film:{seconds:2.4,width:320,height:200,bytes:fs.statSync(reel.file).size,kind:'webm'}}];
// Searches and forms that wait until a check lets them go: a scene whose picture is long in coming.
let letGo=()=>{},held=Promise.resolve();const hold=()=>{held=new Promise(r=>{letGo=r})};
// The page is told when no picture source answers, and when one does again; an author may become known late.
let outage=()=>{},author=()=>{};
// A close view of the dome: the part lies inside a larger file, 320 by 240 pixels of its 500 by 400.
const closeUps=[],closeUp=png(500,400,(x,y)=>x>=.1&&x<.74&&y>=.2&&y<.8?[210,60,160,255]:[20,20,20,255]);
const pictures={films:async q=>/^heron/.test(q)?moving(q):[],film:async()=>{if(reel.fails)throw Object.assign(Error('no film'),{status:reel.fails});return {file:reel.file,type:'video/webm',bytes:fs.statSync(reel.file).size}},outage:fn=>{outage=fn},view:async(id,part,long)=>{closeUps.push({id,part,long});return isDome(id)?{data:closeUp,type:'image/png',part:[.1,.2,.64,.6],long:320}:null},credit:p=>new Promise(r=>{author=name=>r({...p,author:name,license:p.license})}),bring:({type,data})=>{const id='own'+String(brought.size+1).padStart(4,'0');brought.set(id,{type,data});known.add(id);return id},search:async q=>/^kept back/.test(q)?held.then(()=>[]):q==='unsigned'?[{id:Buffer.from(nowUrl.replace('now','now3')).toString('hex').slice(-24),url:nowUrl.replace('now','now3'),title:'The square now, unsigned',author:'',license:'CC BY-SA 4.0',href:'https://commons.wikimedia.org/wiki/File:Square.jpg',later:true}]:q==='flat sheet'?[{id:Buffer.from(nowUrl.replace('now','now2')).toString('hex').slice(-24),url:nowUrl.replace('now','now2'),title:'The square now, a print',author:'P',license:'CC0',flat:true}]:q==='late one'||q==='late two'?held.then(()=>[{id:Buffer.from(lateUrl).toString('hex').slice(-24),url:lateUrl,title:'The square now, late',author:'A',license:'CC0'}]):q==='dome'?[{id:Buffer.from(domeUrl).toString('hex').slice(-24),url:domeUrl,title:'A dome of tiles',author:'A',license:'CC0'}]:q==='square then'?[{id:Buffer.from(thenUrl).toString('hex').slice(-24),url:thenUrl,title:'The square then',author:'A',license:'CC0'}]:q==='square now'?[{id:Buffer.from(nowUrl).toString('hex').slice(-24),url:nowUrl,title:'The square now',author:'B',license:'CC BY'}]:[],file:async()=>'/nowhere.png',share:({url,...rest})=>rest,
  article:async()=>null,close(){},trust(){},name:u=>Buffer.from(u).toString('hex').slice(-24),adopt:p=>{known.add(p.id);return p.id},address:id=>brought.has(id)?{id,own:true}:known.has(id)?{}:null,get:async id=>brought.get(id)||(isPair(id,'heron')?heron:isDome(id)?tiles:isPair(id,'then')?then:isPair(id,'now')?now:Buffer.from(id,'hex').includes('fish')?fish:picture),mask:async id=>isDome(id)?null:mask};
let n=0;const heard=[],ordered=[],attached=[];
const thought=()=>({see:'rye',focus:'Step '+ ++n,say:'A made-up sentence number '+n+' for this check.',color:'#b06a30',door:'x',fig:{kind:'bars',unit:'g',items:[['One',n%7+2],['Two',5]]}});
// A sentence of 120 characters with eight rows under it: together taller than some windows.
const long={see:'rye',focus:'A long list',color:'#b06a30',say:'Eight steps take a loaf from a jar of starter to a crust that sings as it cools on the rack overnight.',
  list:{ordered:true,rows:['Feed the starter','Mix the dough','Rest and salt','Stretch and fold','Shape the loaf','Proof it overnight','Heat the pot','Bake and cool'].map(name=>[name,'Give it time and keep the kitchen warm enough.'])}};
// A star of eight parts with long names, as a joined source draws itself: names that must give way to each other.
const eight={focus:'Eight parts',color:'#4080c0',say:'One source and seven ways to ask it.',graph:{nodes:[['s','vkusvill.ru'],['a','products search'],['b','product details'],['c','product barcode'],['d','product analogs'],['e','products discount'],['f','recipes'],['g','shops']],
  links:[['s','a'],['s','b'],['s','c'],['s','d'],['s','e'],['s','f'],['s','g'],['a','b']]}};
// A figure of three moments, two photographs behind a curtain, and a dial the answer depends on.
const played={focus:'Grown',say:'Each grew, the first most of all.',color:'#c08040',fig:{kind:'bars',title:'Grown',unit:'',frames:[{at:'early',items:[['One',10],['Two',20],['Three',5]]},{at:'middle',items:[['One',40],['Two',30],['Three',10]]},{at:'late',items:[['One',90],['Two',35],['Three',20]]}]}};
// Weather composed from numbers: heavy rain in a wind from the right with lightning; then a world with no sky; then a day whose moments each have their own.
const rain={focus:'Rain now',say:'Heavy rain and a strong wind, 12 °C.',color:'#6080a0',world:{air:'#2a3440',sky:{fall:[{amount:.9,speed:.9,size:.3,streak:.9,sway:.1}],wind:{from:'right',strength:.5,gusts:.4},flashes:.3,dim:.4}},fig:{kind:'bars',unit:'mm',items:[['Rain',8],['Usual',2]]}};
const calmAgain={focus:'Calm again',say:'The air is still again.',color:'#6080a0',world:{air:'#203040'},fig:{kind:'bars',unit:'m/s',items:[['Wind',1],['Gusts',2]]}};
const day={focus:'The day',say:'Rain in the morning, sun at noon, snow by evening.',color:'#7090b0',world:{air:'#203040'},fig:{kind:'bars',title:'Wind',unit:'m/s',frames:[
  {at:'09:00 6°',items:[['Wind',8],['Gusts',14]],sky:{fall:[{amount:.8,speed:.9,size:.3,streak:.9}],wind:{from:'left',strength:.4,gusts:.4},dim:.5}},
  {at:'12:00 9°',items:[['Wind',3],['Gusts',5]],sky:{sun:{side:.5,height:.7,strength:.8,warmth:.3}}},
  {at:'15:00 1°',items:[['Wind',2],['Gusts',4]],sky:{fall:[{amount:.6,speed:.12,size:.4,sway:.6}],dim:.6}}]}};
const curtain={see:'square then',focus:'The square',say:'The same square, then and now.',color:'#a05040',versus:{see:'square now',labels:['then','now']}};
const dial={see:'rye',focus:'Pancakes',say:'For four people: four eggs.',color:'#d8b070',list:{rows:[['Eggs','4'],['Flour','2 cups']]},dial:{ask:'For how many?',name:'people',min:1,max:12,step:1,at:4}};
const shop={focus:'Shop',say:'Everything by department.',color:'#5d9a4a',place:{tool:'find',args:{},tabs:[['Bread',{q:'bread'}],['Fruit',{q:'fruit'}],['Fish',{q:'fish'}]],sorts:[['Popular',{sort:'p'}],['Cheap',{sort:'c'}]],basket:true}};
// Solid things: a chair; a program the graphics card refuses (it passes every check here), and what mends it.
const face=JSON.stringify({...examples[3],parts:examples[3].parts.slice(0,1)}),chair=JSON.stringify(examples[0]),stillChair=JSON.stringify({...examples[0],spin:0}),broken=JSON.stringify({...examples[0],map:'return vec2(sdSphere(p,.5)+nothere,0.);'});
const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
  if(name==='solid'){const words=typeof input==='string'?input:input.find(p=>p.type==='text')?.text||'';heard.push(['solid',words]);return /Rebuild the attached picture/.test(words)?face:/^Build: broken/.test(words)?broken:/graphics card could not compile/.test(words)?stillChair:chair}
  // Eye takes the photograph of tiles, whole, without a part to lift; each half of a curtain plainly shows its moment.
  if(name==='eye')return /A dome of tiles|The square (then|now)|heron \d/.test(JSON.stringify(input))?'{"pick":1,"shows":"yes","core":[500,500],"part":null,"true":"unclear"}':'';
  // A picture of the viewer's own comes as a part beside the words.
  const words=Array.isArray(input)?input.find(p=>p.type==='text')?.text||'':input;if(Array.isArray(input))attached.push([name,input.find(p=>p.type==='localImage')?.path]);
  const r=(name==='hand'||name==='mind')&&words[0]==='{'?JSON.parse(words):{};heard.push([name,r]);
  // A list keeps no chart beside it: its picture is a sculpted cloud.
  if(name==='shape'&&/kept back head|late one/.test(String(input)))await held;
  if(name==='shape'&&/A long list|Pancakes|kept back|late two/.test(String(input)))return '{"x":"2*a-1","y":"0.3*sin(6*pi*a+t)","z":"b-0.5","c":"0.8"}';
  if(name==='build')return '{"loop":8,"bodies":[["o","O",0.23,"#e5484d",[0,0,0]],["a","H",0.17,"#f4f4f4",[[0,-1.2,0,0],[3,-0.4,0.2,0]]],["b","H",0.17,"#f4f4f4",[[0,1.2,0,0],[3,0.4,0.2,0]]]],"links":[["o","a",1,3],["o","b",1,3]],"flashes":[[3,"o"]],"beats":[[0,"They meet."],[3,"They join."]]}';
  const list=name==='hand'&&/^two herons/.test(r.viewerSays)?[1000,2000].map(k=>({see:'heron '+(k+ +r.viewerSays.slice(11)),focus:'heron '+(k+ +r.viewerSays.slice(11)),say:'A heron lands, take '+(k+ +r.viewerSays.slice(11))+'.',color:'#6080c0',moving:true}))
    :name==='hand'&&/^heron \d/.test(r.viewerSays)?[{see:r.viewerSays,focus:r.viewerSays,say:'A heron leaves the water, take '+r.viewerSays.slice(6)+'.',color:'#6080c0',moving:true}]
    :name==='hand'&&r.viewerSet?[{inPlace:true,focus:'Pancakes',say:'For '+r.viewerSet.value+' people: '+r.viewerSet.value+' eggs.',list:{rows:[['Eggs',String(r.viewerSet.value)],['Flour',r.viewerSet.value/2+' cups']]}}]
    :r.viewerSays==='the weather'?[rain]:r.viewerSays==='calm again'?[calmAgain]:r.viewerSays==='the day ahead'?[day]:r.viewerSays==='play the data'?[played]:r.viewerSays==='a curtain'?[curtain]:r.viewerSays==='whose is it'?[{see:'unsigned',focus:'Unsigned',say:'A picture whose author is not known yet.',color:'#6080c0'}]:r.viewerSays==='a flat print'?[{see:'flat sheet',focus:'Sheet',say:'A print hangs whole.',color:'#6080c0'}]:r.viewerSays==='a plate'?[{see:'square now',focus:'Plate',say:'Numbers, and the picture beside them.',color:'#6080c0',fig:{kind:'bars',unit:'g',items:[['One',3],['Two',5]]}}]:r.viewerSays==='a stand-in'?[{see:'late two',focus:'Stand-in',say:'A form stands in until the photograph is here.',color:'#c07040'},{see:'rye',focus:'After it',say:'The next one.',color:'#c07040',fig:{kind:'bars',unit:'g',items:[['One',3],['Two',5]]}}]:r.viewerSays==='in planes'?[{look:{manner:'blocks'}}]:r.viewerSays==='in woodcut'?[{look:{manner:'carved',mannerAmount:.7}}]:r.viewerSays==='a blue square'?[{see:'square now',focus:'Blue',say:'A blue square.',color:'#6080c0'}]:r.viewerSays==='a picture that is late'?[{see:'late one',focus:'Late',say:'The sentence comes first, its picture a little later.',color:'#c07040'}]:r.viewerSays==='one that waits'?[{see:'square now',focus:'Before',say:'A square.',color:'#6080c0'},{see:'kept back head',focus:'Head',say:'This one waits for its picture.',color:'#6080a0'},{see:'kept back second',focus:'Second',say:'This one has its form already.',color:'#6080a0',form:'a wave, kept back second'}]:r.viewerSays==='a dial'?[dial]:name==='hand'&&r.viewerShows&&r.viewerSays==='make it 3D'?[{focus:'Rebuilt',say:'The drawing, given its volume.',color:'#e0a070',marks:[{at:[392,378],text:'eye'},{at:[40,40],text:'paper'}],solid:{build:'the drawn face: head, ears, neck, collar',of:'picture'}}]:name==='hand'&&r.viewerShows?[{focus:'Your picture',say:'A red field with a blue window, as asked: '+(r.viewerSays||'nothing')+'.',color:'#c04020',tour:[{part:[250,250,500,500],say:'The blue window in the middle.'}]},thought()]:r.viewerSays==='a dome'?[{see:'dome',focus:'Dome',say:'A dome rises out of the picture.',color:'#8060a0'}]:r.viewerSays==='a graph of eight'?[eight]:r.viewerSays==='a long list'?[long]:r.viewerSays==='in black and white'?[{look:{image:{saturation:0}}}]:r.viewerSays==='more contrast'?[{look:{image:{contrast:2}}}]:r.viewerSays==='make a grey shop'?[{...shop,say:'Everything in grey.',look:{image:{saturation:0,tint:'#3355ff',tintAmount:1}}}]:r.viewerSays==='strictly their colours'?[{look:{brandWeight:1}}]:r.viewerSays==='more from the photos'?[{look:{brandWeight:0}}]:r.viewerSays==='black on white'?[{look:{theme:'light'}}]:r.viewerSays==='as it was'?[{look:'default'}]:r.viewerSays==='make a shop'?[shop]:r.viewerSays==='make a board'?[{focus:'Extras',say:'What can be added.',color:'#8a7a4a',place:{tool:'find',args:{q:'plain'},basket:true,currency:'EUR',per:'night'}}]:r.viewerSays==='the lines of the city'?[{focus:'Lines',say:'Three lines cross the city and meet at Gamma.',color:'#4060a0',transit:{place:'Testville',stress:['1'],names:['Gamma']}}]:r.viewerSays==='where is it'?[{focus:'Here',say:'It is here.',map:{at:[50,10],span:400,places:[['Here',50,10]]}}]:r.viewerSays==='build a chair'?[{focus:'Chair',say:'An oak chair, seen from all sides.',color:'#a06040',solid:'oak chair: four legs, a seat, a curved back'}]:r.viewerSays==='build a broken thing'?[{focus:'Mended',say:'A thing that had to be mended once.',color:'#a06040',solid:'broken: a thing'}]:r.viewerSays==='burn it'?[{focus:'Burning',say:'Two become one.',see:'x',color:'#4080c0',model:'water molecule'}]:r.fillCardFirst?[{card:{say:r.viewerOpened?'Known about it: '+JSON.parse(r.fullRecord).secret+'.':'These make a soup.',facts:r.viewerOpened?[['Weight','90 g']]:[],actions:[['Similar','Build a place of similar things']]}},thought()]:r.viewerPressed&&/^Show /.test(r.youMeantByIt)?[{...thought(),focus:'Closer: '+r.youMeantByIt.slice(5)}]:r.viewerPressed?[{...shop,focus:'Similar things',say:'Near to it.'}]:name==='mind'&&r.viewerMarked?[{offer:{label:'Into '+r.viewerMarked[0].what,means:'Show '+r.viewerMarked[0].what}},...Array.from({length:r.writeNext},thought)]:name==='hand'||name==='mind'?Array.from({length:r.writeNext},thought):[];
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
// How many pixels of a box have the colour of wood: warm, red over green over blue.
async function counted(page,clip){
  const b64=(await page.screenshot({clip})).toString('base64');
  return page.evaluate(async b64=>{
    const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);
    const d=x.getImageData(0,0,i.width,i.height).data;let n=0;for(let k=0;k<d.length;k+=4)if(d[k]>d[k+1]*1.12&&d[k+1]>d[k+2]*1.05&&d[k]>55)n++;return n;
  },b64);
}
// How many pixels of a box show a rebuilt drawing's own colours: the green of its eyes, the orange of its collar.
async function painted(page,clip){
  const b64=(await page.screenshot({clip})).toString('base64');
  return page.evaluate(async b64=>{
    const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);
    const d=x.getImageData(0,0,i.width,i.height).data;let green=0,orange=0;
    for(let k=0;k<d.length;k+=4){const r=d[k],g=d[k+1],b=d[k+2];if(g>r*1.4&&g>b*1.3&&g>80)green++;if(r>170&&g>80&&g<r*.75&&b<g*.6)orange++}
    return {green,orange};
  },b64);
}
// How much of the page is plainly blue, as a share: the colour of a picture that should be gone.
async function blueness(page){
  const b64=(await page.screenshot()).toString('base64');
  return page.evaluate(async b64=>{
    const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);
    const d=x.getImageData(0,0,i.width,i.height).data;let n=0;for(let k=0;k<d.length;k+=4)if(d[k+2]>d[k]*1.15&&d[k+2]>40)n++;return n/(d.length/4);
  },b64);
}
// How much a part of the page changes from one moment to the next: the mean difference of its pixels in two shots, 0-255.
async function stirred(page,clip,gap=120){
  let sum=0;
  for(let round=0;round<3;round++){
    const a=(await page.screenshot({clip})).toString('base64');await page.waitForTimeout(gap);const b=(await page.screenshot({clip})).toString('base64');
    sum+=await page.evaluate(async([a,b])=>{
      const read=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};
      const p=await read(a),q=await read(b);let d=0;for(let k=0;k<p.length;k+=4)d+=Math.abs(p[k]-q[k])+Math.abs(p[k+1]-q[k+1])+Math.abs(p[k+2]-q[k+2]);return d/(p.length/4)/3;
    },[a,b]);
  }
  return sum/3;
}
const green=c=>c.g>c.r*1.3&&c.g>c.b*1.15,rgb=s=>{const [r,g,b]=s.match(/[\d.]+/g).map(Number);return {r,g,b}};
const items=q=>Array.from({length:10},(_,i)=>({id:q+i,name:q+' number '+i,price:{current:100+i,currency:'EUR'},images:['https://i.example.com/'+q+i+'.png']}));
// A computer that falls asleep during the run lets every wait expire at its wake: such a failure says nothing about the page.
let slept=0,beat=Date.now();setInterval(()=>{const t=Date.now();if(t-beat>20000)slept+=t-beat;beat=t},1000).unref();
(async()=>{
  // A live source of its own, given to the server instead of the real one.
  const connect=()=>({pictured:()=>true,url:'https://mcp.example.com/mcp',open:async()=>({host:'mcp.example.com',orders:true,tools:[{name:'find',description:'',input:{properties:{q:{},sort:{},page:{}}}},{name:'item_details',input:{properties:{id:{type:'string'}},required:['id']}}]}),
    order:async list=>{ordered.push(list);return 'https://shop.example.com/b/'+list.map(i=>i.id+'x'+i.count).join('-')},
    call:async(tool,a)=>tool==='item_details'?{id:a.id,name:'Record of '+a.id,images:['https://i.example.com/again'+a.id+'.png'],secret:'baked at four for '+a.id}:a.q==='plain'?{services:Array.from({length:8},(_,i)=>({id:'s'+i,name:'Extra number '+i,pricePerNight:5+i,description:'A line about extra number '+i+'.'}))}:{items:items(a.sort==='c'?'cheap':a.q)}});
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  // FLOW_TIMES=1 also says how many seconds each check took.
  let asked=0,since0=Date.now();const ok=text=>{console.log('ok  '+text+(process.env.FLOW_TIMES?'  ['+((Date.now()-since0)/1000).toFixed(1)+' s]':''));since0=Date.now()};
  try{
    // FLOW_ONLY=film runs only the checks of films, FLOW_ONLY=posed those of single scenes; both stand at the end.
    for(const [name,width,height] of process.env.FLOW_ONLY?[]:[['desktop',1440,900],['phone',390,844]]){
      const app=await start({memory:null,models,pictures,atlas,connect,transit,config:{mcp:{url:'x',allow:[]},references:[{url:'https://example.com/',palette:['#2dbe64','#fa5f0a']}]}});
      const page=await browser.newPage({viewport:{width,height},locale:'en-GB'}),broken=[];
      page.on('pageerror',e=>broken.push(e.message));
      await page.goto(app.url);
      await page.waitForFunction(()=>flowLog.steps.length>=2&&!flowStage.busy,null,{timeout:45000}).catch(async()=>{
        throw Error(name+': the flow did not go on. '+JSON.stringify(await page.evaluate(()=>({steps:flowLog.steps.map(s=>[s.id,s.focus,s.kind]),busy:flowStage.busy,rest:flowStage.rest,kind:flowStage.thing.kind,state:document.getElementById('state').textContent})))+' server '+JSON.stringify(app.flow.snapshot().steps.slice(-4).map(s=>[s.id,s.focus,s.from,s.done]))+' air '+app.flow.snapshot().air+' '+broken);
      });
      const gaps=await page.evaluate(()=>flowLog.gaps);
      assert.ok(gaps.every(g=>g<16000) /* a figure is read for 11 s, and the way to it takes up to 4 */,'a step stayed too long: '+gaps);ok(name+': the flow goes on by itself, '+gaps[0]+' ms between steps');
      // A computer that draws slowly shows fewer frames, not slower scenes: with each frame held up, a scene still rests in real seconds.
      {
        await page.waitForFunction(()=>!flowStage.busy&&flowStage.rest>.3,null,{timeout:20000});
        const slow=await page.evaluate(()=>new Promise(done=>{const t0=performance.now(),r0=flowStage.rest;const f=()=>{const t=performance.now();while(performance.now()-t<120);if(performance.now()-t0<2500)requestAnimationFrame(f);else done([(performance.now()-t0)/1000,flowStage.rest-r0])};requestAnimationFrame(f)}));
        assert.ok(slow[1]>slow[0]*.75,'slow frames slow the scenes down: '+slow.map(v=>v.toFixed(2)));ok(name+': with frames of 120 ms a scene still lasts its real seconds ('+slow.map(v=>v.toFixed(1)).join(' s of the clock, ')+' s of the scene)');
      }
      // Stay here: the scene is not replaced until the mark is pressed again; the view still answers the hand.
      await page.waitForFunction(()=>!flowStage.busy);await page.locator('#pause').click();
      const stayed=await page.evaluate(()=>({n:flowLog.steps.length,zoom:flowStage.zoom}));
      await page.mouse.move(width/2,height*.4);await page.mouse.wheel(0,-240);await page.waitForTimeout(Math.max(9000,gaps[0]+3500) /* one whole turn of a scene and more */);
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
      // Colours ease to their new values: what is read after that is read as soon as they have stopped changing.
      const calmed=async()=>{await page.waitForTimeout(500);let was='';for(let k=0;k<12;k++){const v=await page.evaluate(()=>[...flowStage.tint.flat().map(v=>v.toFixed(2)),getComputedStyle(document.querySelector('.board.on [aria-pressed=true]')||document.body).color].join());if(v===was)return;was=v;await page.waitForTimeout(200)}};
      const wish=async text=>{const n=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line',text);await page.keyboard.press('Enter');await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='Shop'&&document.querySelector('.board.on')&&document.querySelector('.thing.on')&&!flowStage.busy&&flowStage.rest>1,n,{timeout:15000});await calmed();return hue()};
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
      // The sheet is written anew while a button of it is held down (an answer or a link arrives just then): the press still counts.
      {
        await page.waitForTimeout(600);const b=await page.locator('.sheet:not(.gone) .back').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
        await page.evaluate(()=>{const steps=document.querySelectorAll('.sheet:not(.gone) .step');steps[1].click()});await page.waitForTimeout(60);await page.mouse.up();
        await page.waitForFunction(()=>document.querySelector('.board.on')&&!document.querySelector('.sheet:not(.gone)')&&document.querySelector('.thing.on'),null,{timeout:8000}).catch(()=>{throw Error('a press is lost when the sheet changes under it')});
        await page.waitForFunction(()=>!flowStage.busy);await page.locator('#basket').click();await page.waitForFunction(()=>document.querySelector('.sheet:not(.gone) .held li')&&!flowStage.busy,null,{timeout:12000});
        await page.locator('.sheet:not(.gone) .held li').first().locator('.step').first().click();await page.waitForFunction(()=>/4 · /.test(document.getElementById('basket').textContent));
      }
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
      // The stage tells where the place the map names stood on the page just before the closer map took over, and where
      // the closer map puts it just after: the two must be the same point.
      const swapped=await page.evaluate(()=>flowStage.lastSwap);
      for(let i=0;i<16;i++){await page.mouse.wheel(0,-70);await page.waitForTimeout(30)}
      await page.waitForFunction(()=>flowStage.thing.atlas.span<200&&!flowStage.busy,null,{timeout:12000});
      {
        const swap=await page.evaluate(()=>flowStage.lastSwap);
        assert.ok(swap&&JSON.stringify(swap)!==JSON.stringify(swapped),'the closer map never took over');
        assert.ok(swap.before&&swap.after,'the named place vanished as the closer map came: '+JSON.stringify(swap));
        const jump=Math.hypot(swap.after[0]-swap.before[0],swap.after[1]-swap.before[1]);
        assert.ok(jump<width*.06,'going closer jumps: the named place moved '+Math.round(jump)+' px as the closer map came');
        ok(name+': going closer keeps the view: the named place moves '+Math.round(jump)+' px as the closer map takes over');
      }
      assert.ok(!green(rgb(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent')))),'the brand stays after leaving its place');
      const near=await page.evaluate(()=>flowStage.thing.atlas.at);assert.ok(Math.hypot(near[0]-50,near[1]-10)<.6,'the closer map is elsewhere: '+near);
      await page.waitForTimeout(1500);for(let i=0;i<14;i++){await page.mouse.wheel(0,80);await page.waitForTimeout(30)}
      await page.waitForFunction(()=>flowStage.thing.atlas?.span>300&&!flowStage.busy,null,{timeout:12000});ok(name+': a map opens, and the wheel goes closer and back');
      // The place the step names is shown, no name lies on another, and a name answers the pointer and the press.
      {
        await page.waitForSelector('.mark.here.on b',{timeout:8000});
        const marks=await page.evaluate(()=>[...document.querySelectorAll('.mark.on b')].map(b=>{const r=b.getBoundingClientRect();return {text:b.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom}}));
        assert.ok(marks.some(m=>m.text==='Here'),'the place the step names is not shown');
        const on=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
        assert.ok(marks.every((m,i)=>marks.every((n,j)=>i===j||!on(m,n))),'names on the map lie on each other: '+JSON.stringify(marks));
        const here=page.locator('.mark.here.on b').first(),colour=()=>here.evaluate(b=>getComputedStyle(b).color),was=await colour();
        await here.hover();await page.waitForTimeout(400);assert.notEqual(await colour(),was,'pointing at a place does not light it');
        const since=heard.length;await here.click();
        for(let t=0;t<40&&!heard.slice(since).some(([,r])=>r.viewerPointsAt==='Here');t++)await page.waitForTimeout(100);
        assert.ok(heard.slice(since).some(([,r])=>r.viewerPointsAt==='Here'&&r.onTheMapOf),'a pressed place was not asked about');
        await page.mouse.move(2,2);
        ok(name+': the place a map names is shown ('+marks.length+' names, none on another), lights when pointed at and is asked about when pressed');
      }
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
      // A free solid thing: compiled, standing where the stage puts it, sharing depth with the stage's bodies, its parts
      // named apart from each other and from the sentence; a program the graphics card refuses is mended once; turning
      // the view shows another side.
      {
        await page.mouse.move(2,2);await page.fill('#line','build a chair');await page.keyboard.press('Enter');
        await page.waitForFunction(()=>flowStage.thing.kind==='solid'&&flowLog.steps.at(-1)?.focus==='Chair'&&!flowStage.busy,null,{timeout:25000}).catch(async()=>{throw Error('no solid chair: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1)?.focus,kind:flowStage.thing.kind}))))});
        await page.locator('#pause').click();await page.waitForTimeout(1800);
        const middle=await page.evaluate(()=>flowStage.onShape([0,0,0])),box={x:Math.max(0,middle[0]-150),y:Math.max(0,middle[1]-150),width:300,height:300};
        const wood=await counted(page,box);
        assert.ok(wood>900,'the chair is not on the screen where it stands: '+wood+' wooden pixels');
        const depth=await page.evaluate(async()=>{
          const c=new OffscreenCanvas(200,150),gl=c.getContext('webgl2'),s=makeSolids(gl,{library:SOLID_LIBRARY}),scene=flowStage.thing.solid;gl.bindVertexArray(gl.createVertexArray());
          const t=s.prepare(scene);for(let k=0;k<200&&!t.ready&&!t.failed;k++)await new Promise(r=>setTimeout(r,20));if(!t.ready)return {error:t.failed?.error||'not compiled'};
          const TAN=Math.tan(23*Math.PI/180),f={view:[1,0,0,0,1,0,0,0,-1],lens:[1/(TAN*4/3),1/TAN],pxu:150/(2*TAN),at:[0,0,-3],turn:[1,0,0,0,1,0,0,0,1],fit:1/scene.size,time:0,clock:0,show:1,quality:1,paper:0};
          // The depth a body of the stage has at distance z (solidInk); what is behind it must not be drawn. A pixel
          // counts where anything of the thing stands, veil, thread or grain: its matter is light, not an opaque skin.
          const at=z=>(((z-.05)*1.002-.05)/z)*.5+.5;
          const count=d=>{gl.viewport(0,0,200,150);gl.depthMask(true);gl.clearDepth(d);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);s.draw(t,f);const p=new Uint8Array(120000);gl.readPixels(0,0,200,150,gl.RGBA,gl.UNSIGNED_BYTE,p);let n=0;for(let i=3;i<p.length;i+=4)if(p[i]>20)n++;return n};
          const all=count(1),half=count(at(3)),none=count(at(1.95));s.drop(t);return {all,half,none};
        });
        assert.ok(depth.all>500&&depth.half>depth.all*.1&&depth.half<depth.all*.9&&depth.none===0,'the solid does not share depth with the stage\'s bodies: '+JSON.stringify(depth));
        // A part on the far side waits until the chair turns it towards the eye. On a narrow screen the thing fills the
        // width and no name may cover it: there are none.
        if(width<height)await page.waitForTimeout(2500);
        else await page.waitForFunction(()=>document.querySelector('.mark.here.on'),null,{timeout:12000}).catch(async()=>{throw Error('no part is named: '+JSON.stringify(await page.evaluate(()=>({seen:flowStage.thing.sdf?.seen,parts:flowStage.thing.solid?.parts.map((p,i)=>flowStage.solidPart(i)),marks:document.querySelectorAll('.mark.here').length}))))});
        const names=await page.evaluate(()=>[...document.querySelectorAll('.mark.here.on')].map(n=>{const b=n.lastChild.getBoundingClientRect();return {text:n.textContent,left:b.left,right:b.right,top:b.top,bottom:b.bottom}}));
        const leaf=await page.locator('.leaf:not(.gone)').boundingBox(),on=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
        assert.ok(width<height?names.length===0:names.length>=1&&names.every(n=>['seat','back rest','leg'].includes(n.text)),'the parts are not named as the screen allows: '+JSON.stringify(names));
        assert.ok(names.every((n,i)=>names.every((m,j)=>i===j||!on(n,m))),'names of parts lie on each other: '+JSON.stringify(names));
        assert.ok(names.every(n=>!on(n,{left:leaf.x,right:leaf.x+leaf.width,top:leaf.y,bottom:leaf.y+leaf.height})),'a name of a part lies on the sentence');
        assert.ok(names.every(n=>n.left>=0&&n.top>=0&&n.right<=width&&n.bottom<=height),'a name of a part leaves the window');
        await page.locator('#pause').click();
        ok(name+': a solid chair stands where the stage puts it ('+wood+' wooden pixels), shares depth ('+depth.half+' of '+depth.all+' before the middle), and its parts are named apart ('+names.map(n=>n.text).join(', ')+')');
        const since=heard.length;
        await page.fill('#line','build a broken thing');await page.keyboard.press('Enter');
        await page.waitForFunction(()=>flowStage.thing.kind==='solid'&&flowLog.steps.at(-1)?.focus==='Mended'&&!flowStage.busy,null,{timeout:30000}).catch(async()=>{throw Error('the broken program was not mended: '+JSON.stringify(heard.slice(since).filter(([w])=>w==='solid').map(([,i])=>String(i).slice(0,160))))});
        const asked=heard.slice(since).filter(([w])=>w==='solid').map(([,i])=>i);
        assert.equal(asked.length,2,'the builder was asked '+asked.length+' times');assert.match(asked[1],/graphics card could not compile it: .*(nothere|undeclared)/i);
        // A drag is not taken for 1.6 s after a scene has passed: the hand waits that out before it turns the view.
        await page.locator('#pause').click();await page.waitForTimeout(1900);
        const at2=await page.evaluate(()=>flowStage.onShape([0,0,0]));
        // How wide the thing's own left-to-right stands on the page, against its height: a turn of the view narrows it, by a
        // little or by more as the thing sways and stands aside; how far the view went round tells the turn itself.
        const across=()=>page.evaluate(()=>{const o=flowStage.onShape([0,0,0]),x=flowStage.onShape([.5,0,0]),y=flowStage.onShape([0,.5,0]);return Math.abs(x[0]-o[0])/Math.abs(y[1]-o[1])});
        const before=await across();
        await page.mouse.move(at2[0],at2[1]);await page.mouse.down();for(let i=1;i<=12;i++){await page.mouse.move(at2[0]-i*14,at2[1]);await page.waitForTimeout(16)}await page.mouse.up();
        await page.waitForTimeout(1100);const after=await across(),orbited=await page.evaluate(()=>Math.abs(flowStage.orbit[0])),at3=await page.evaluate(()=>flowStage.onShape([0,0,0]));
        const seen=await counted(page,{x:Math.max(0,at3[0]-160),y:Math.max(0,at3[1]-160),width:320,height:320});
        assert.ok(orbited>.5&&after<before*.96&&seen>900,'turning the view does not show another side: '+orbited.toFixed(2)+' round, '+before.toFixed(2)+' -> '+after.toFixed(2)+' wide, '+seen+' wooden pixels');
        const turned=Math.round(orbited*180/Math.PI),idle=seen;
        await page.mouse.move(2,2);await page.locator('#pause').click();
        ok(name+': a program the graphics card refuses is mended once, and turning the view shows another side (turned by about '+turned+'°, '+idle+' wooden pixels)');
        // The viewer's own drawing rebuilt in 3D: the builder is handed it, and the solid stands wearing its colours (the
        // drawing's green eyes and orange collar, which no material of the scene has), with no error from the card.
        const glErrors=[],listen=m=>{if(m.type()==='error'||/GL_|WebGL/.test(m.text()))glErrors.push(m.text())};page.on('console',listen);
        // The scene before it is a photograph with much blue in it, so that anything left of it would be seen.
        await page.fill('#line','a blue square');await page.keyboard.press('Enter');
        await page.waitForFunction(()=>flowLog.steps.at(-1)?.focus==='Blue'&&flowStage.thing.kind==='photo'&&!flowStage.busy,null,{timeout:20000}).catch(()=>{throw Error('no photograph before the drawing')});
        const blueBefore=await blueness(page);
        const before3=heard.length;await page.fill('#line','make it 3D');
        await page.evaluate(async()=>{
          const c=new OffscreenCanvas(600,800),x=c.getContext('2d');x.fillStyle='#fbfaf6';x.fillRect(0,0,600,800);x.lineWidth=5;x.strokeStyle='#3a2a1a';
          x.fillStyle='#ef8a2c';x.beginPath();x.moveTo(100,800);x.quadraticCurveTo(110,640,250,600);x.lineTo(350,600);x.quadraticCurveTo(490,640,500,800);x.closePath();x.fill();x.stroke();
          x.fillStyle='#f2cfae';x.fillRect(250,500,100,110);x.fillStyle='#f4d3b4';x.beginPath();x.ellipse(300,330,170,200,0,0,Math.PI*2);x.fill();x.stroke();
          x.fillStyle='#7d5232';x.beginPath();x.moveTo(140,370);x.quadraticCurveTo(160,520,300,532);x.quadraticCurveTo(440,520,460,370);x.quadraticCurveTo(300,395,140,370);x.fill();
          for(const ex of [235,365]){x.fillStyle='#fff';x.beginPath();x.ellipse(ex,300,40,30,0,0,Math.PI*2);x.fill();x.stroke();x.fillStyle='#22b04a';x.beginPath();x.arc(ex,302,22,0,Math.PI*2);x.fill()}
          const d=new DataTransfer();d.items.add(new File([await c.convertToBlob({type:'image/png'})],'face.png',{type:'image/png'}));
          document.getElementById('line').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));
        });
        // Every frame of the way from the photograph to the solid is timed.
        await page.evaluate(()=>{window.wayFrames=[];let last=0;const tick=()=>{const t=performance.now(),s=flowStage;if(last&&s.busy&&s.thing.kind==='solid'&&s.thing.solid?.picture)wayFrames.push(t-last);last=t;if(!window.wayOver)requestAnimationFrame(tick)};requestAnimationFrame(tick)});
        await page.waitForFunction(()=>flowStage.thing.kind==='solid'&&flowLog.steps.at(-1)?.focus==='Rebuilt'&&!!flowStage.thing.solid?.picture&&!flowStage.busy,null,{timeout:40000}).catch(async()=>{throw Error('the drawing was not rebuilt: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1),kind:flowStage.thing.kind}))))});
        assert.ok(heard.slice(before3).some(([w,i])=>w==='solid'&&/Rebuild the attached picture/.test(i)),'the builder was not handed the picture');
        await page.locator('#pause').click();await page.waitForTimeout(1500);
        const at4=await page.evaluate(()=>flowStage.onShape([0,0,0])),paint=await painted(page,{x:Math.max(0,at4[0]-200),y:Math.max(0,at4[1]-260),width:400,height:520});
        assert.ok(paint.green>60&&paint.orange>1500,'the rebuilt drawing does not wear its own colours: '+JSON.stringify(paint));
        // Nothing of the photograph before stays behind the solid.
        const left=await blueness(page);assert.ok(blueBefore>.05&&left<.004,'the picture of the scene before is still on the stage: '+[blueBefore,left]);ok(name+': nothing is left of the picture before the solid (blue '+(blueBefore*100).toFixed(0)+' % of the page then, '+(left*100).toFixed(2)+' % now)');
        // The writer's marks on the drawing are carried onto the solid: the one on an eye stands on the thing, the one on
        // the bare paper meets nothing there and is not shown. On a narrow screen no name covers the thing.
        if(width>height){
          await page.waitForFunction(()=>[...document.querySelectorAll('.mark.here.on')].some(n=>n.textContent==='eye'),null,{timeout:12000}).catch(async()=>{throw Error('the mark on the eye is not on the solid: '+JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('.mark.here')].map(n=>[n.textContent,n.className]))))});
          const eye=await page.evaluate(()=>{const n=[...document.querySelectorAll('.mark.here.on')].find(n=>n.textContent==='eye'),b=n.getBoundingClientRect(),o=flowStage.onShape([0,0,0]);return {x:b.left,y:b.top,ox:o[0],oy:o[1]}});
          assert.ok(Math.hypot(eye.x-eye.ox,eye.y-eye.oy)<300,'the mark on the eye stands off the solid: '+JSON.stringify(eye));
        }
        await page.waitForTimeout(1500);
        assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.mark.here.on')].filter(n=>n.textContent==='paper'||n.textContent==='eye'&&innerWidth<innerHeight).length),0,'a mark stands where the solid is not');
        const way=await page.evaluate(()=>{window.wayOver=true;return {n:wayFrames.length,worst:Math.round(Math.max(...wayFrames))}});
        assert.ok(way.n>20&&way.worst<=120,'the way from the photograph to the solid hitches: '+JSON.stringify(way));ok(name+': the way from a photograph to its solid has no frame over 120 ms (worst '+way.worst+' of '+way.n+')');
        // Less motion, asked while the page is open: the solid's own time stands still, and goes on when the wish is gone.
        const aged=()=>page.evaluate(async()=>{const a=flowStage.solidAge;await new Promise(r=>setTimeout(r,2000));return Math.abs(flowStage.solidAge-a)});
        await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(300);
        const quiet=await aged();await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(300);const lively=await aged();
        assert.ok(quiet<.01&&lively>.5,'a solid moves by itself where less motion is asked: '+[quiet,lively]);ok(name+': with less motion asked a solid keeps its angle, and moves again when the wish is gone');
        // Another size of window, and back: the sentence, the thing and the foot are inside, names apart from the sentence.
        if(width>height)for(const [w,h] of [[390,844],[width,height]]){
          await page.setViewportSize({width:w,height:h});
          const fits=()=>{const box=n=>n.getBoundingClientRect(),inside=b=>b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1,leaf=document.querySelector('.leaf:not(.gone)'),at=flowStage.onShape([0,0,0]);if(!leaf||!at)return false;
            const l=box(leaf),apart=[...document.querySelectorAll('.mark.on b')].map(box).every(b=>b.left>=l.right||b.right<=l.left||b.top>=l.bottom||b.bottom<=l.top);
            return flowStage.stats.W>innerWidth*.68&&flowStage.stats.W<=innerWidth+1&&inside(l)&&inside(box(document.getElementById('form')))&&inside(box(document.getElementById('state')))&&l.bottom<=box(document.getElementById('form')).top+2&&at[0]>0&&at[0]<innerWidth&&at[1]>0&&at[1]<l.bottom&&apart};
          await page.waitForFunction(fits,null,{timeout:3000}).catch(()=>{throw Error('the scene does not fit a window of '+w+'x'+h)});
        }
        if(width>height)ok(name+': the scene fits a narrow window and the wide one again, while it stands');
        page.off('console',listen);assert.deepEqual(glErrors,[],'the graphics card complained');
        await page.mouse.move(2,2);await page.locator('#pause').click();
        ok(name+': a drawing the viewer brings is rebuilt in 3D, the builder handed the picture, and the solid wears its colours ('+paint.green+' green, '+paint.orange+' orange pixels)');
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
      // A figure of moments plays them once by itself, values gliding between them, then rests; then the bead is the viewer's.
      {
        const n=await page.evaluate(()=>flowLog.steps.length);await page.mouse.move(2,2);await page.fill('#line','play the data');await page.keyboard.press('Enter');
        await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='Grown'&&document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)'),n,{timeout:20000});
        const seen=await page.evaluate(()=>new Promise(done=>{const t=document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)'),out=[];const tick=()=>{out.push([+t.ariaValueNow,t.ariaValueText,[...document.querySelectorAll('.tag.fig.on')].map(n=>n.textContent).join('|')]);if(out.length<90)setTimeout(tick,100);else done(out)};tick()}));
        const values=seen.map(v=>v[0]),between=seen.filter(v=>v[0]>.05&&v[0]<1.95&&Math.abs(v[0]-Math.round(v[0]))>.1);
        assert.ok(values.every((v,i)=>!i||v>=values[i-1]-1e-6)&&values.at(-1)===2,'the moments do not play once, forward, to the last: '+values.join(' '));
        assert.ok(between.length>5,'no values between moments: '+JSON.stringify(seen.slice(0,30)));
        assert.ok(seen.some(([,,tags])=>/\b(1[1-9]|2[0-9]|3[0-9])\b/.test(tags.split('|')[1]||'')),'the numbers did not glide: '+JSON.stringify(seen.map(v=>v[2]).slice(0,40)));
        assert.equal(seen.at(-1)[1],'late');await page.waitForTimeout(2000);assert.equal(await page.evaluate(()=>+document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)').ariaValueNow),2,'it did not rest on the last moment');
        // By mouse: held between two moments the values are between them; let go, it settles on the nearest.
        const box=await page.locator('.leaf:not(.gone) .thread.frames:not(.ghost)').boundingBox(),y=box.y+box.height-13;
        await page.mouse.move(box.x+box.width*.9,y);await page.mouse.down();await page.mouse.move(box.x+box.width*.3,y,{steps:6});await page.waitForTimeout(400);
        const held=await page.evaluate(()=>({v:+document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)').ariaValueNow,name:document.querySelector('.leaf:not(.gone) .thread.frames .name').textContent,one:document.querySelectorAll('.tag.fig.on')[1]?.textContent,steps:flowLog.steps.length}));
        assert.ok(Math.abs(held.v-.6)<.08&&held.name==='middle','the bead does not follow the hand: '+JSON.stringify(held));
        assert.ok(+held.one>10&&+held.one<40&&+held.one!==Math.round(+held.one/10)*10,'held between moments, the values are not between them: '+JSON.stringify(held));
        await page.mouse.up();await page.waitForFunction(()=>+document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)').ariaValueNow===1,null,{timeout:3000});
        // By keys: one moment at a time.
        await page.locator('.leaf:not(.gone) .thread.frames:not(.ghost)').focus();await page.keyboard.press('ArrowRight');await page.waitForTimeout(500);
        const keyed=await page.evaluate(()=>({v:+document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)').ariaValueNow,text:document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)').ariaValueText,one:document.querySelectorAll('.tag.fig.on')[1]?.textContent}));
        assert.deepEqual(keyed,{v:2,text:'late',one:'90'},'an arrow key does not go a moment on');
        const inside=await page.locator('.leaf:not(.gone) .thread.frames:not(.ghost)').evaluate(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight});
        assert.ok(inside,'the thread leaves the window');assert.equal(await page.evaluate(()=>flowLog.steps.length),held.steps,'moving the bead moved on to another scene');
        await page.evaluate(()=>document.activeElement?.blur());assert.deepEqual(broken,[]);
        ok(name+': a figure of three moments plays once with values gliding between them, rests on the last, and follows the bead by mouse and by keys');
      }
      // A composed sky: the stage takes the scene's numbers and the air moves with them; a scene without a sky lets it go;
      // a figure whose moments have skies changes the weather as the bead goes through them.
      {
        const say=async(text,focus)=>{const n=await page.evaluate(()=>flowLog.steps.length);await page.mouse.move(2,2);await page.fill('#line',text);await page.keyboard.press('Enter');
          await page.waitForFunction(([n,f])=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus===f&&!flowStage.busy,[n,focus],{timeout:25000}).catch(async()=>{throw Error('"'+text+'" did not come on air: '+JSON.stringify(await page.evaluate(()=>flowLog.steps.slice(-2).map(s=>s.focus))))})};
        const sky=()=>page.evaluate(()=>flowStage.skyNow.map(v=>Math.round(v*100)/100));
        const reach=(test,why,timeout=8000)=>page.waitForFunction(test,null,{timeout}).catch(async()=>{throw Error(why+': '+JSON.stringify(await sky()))});
        await say('the weather','Rain now');
        await reach(()=>{const v=flowStage.skyNow;return v[0]>.85&&v[1]>.85&&v[3]>.85&&v[20]<-.45&&v[21]>.35&&v[26]>.25&&v[28]>.35},'the sky did not take the numbers of the scene');
        // Held on this scene, the same air is measured in rain and, once the sky is let go by hand, at rest.
        const pause=()=>page.evaluate(()=>document.getElementById('pause').click());await pause();assert.equal(await page.evaluate(()=>flowLog.state().paused),true);
        const clip={x:Math.round(width*.5),y:Math.round(height*.05),width:Math.round(width*.45),height:Math.round(height*.28)},wet=await stirred(page,clip);
        await page.evaluate(()=>flowStage.sky({}));await page.waitForTimeout(5000);const dry=await stirred(page,clip);
        await pause();assert.equal(await page.evaluate(()=>flowLog.state().paused),false);assert.equal(await page.evaluate(()=>flowLog.steps.at(-1).focus),'Rain now');
        // The river moves by itself at rest; rain adds its own movement on top (seen: 3.7 to 5.5 more, of 6 to 8).
        assert.ok(wet>dry*1.2&&wet-dry>1.5,'the rain does not move the air: '+JSON.stringify({wet,dry}));
        await say('calm again','Calm again');
        await reach(()=>{const v=flowStage.skyNow;return v.every((x,i)=>i===22||i===23||Math.abs(x)<.03)},'a scene without a sky did not bring it to rest');
        await say('the day ahead','The day');
        await reach(()=>{const v=flowStage.skyNow;return Math.abs(v[0]-.6)<.04&&Math.abs(v[1]-.12)<.04&&v[28]>.55},'the figure did not rest on the sky of its last moment',20000);
        const thread=page.locator('.leaf:not(.gone) .thread.frames:not(.ghost)'),box=await thread.boundingBox(),y=box.y+box.height-13;
        await page.mouse.move(box.x+box.width*.95,y);await page.mouse.down();await page.mouse.move(box.x+box.width*.04,y,{steps:6});
        await reach(()=>{const v=flowStage.skyNow;return v[0]>.75&&v[1]>.85&&v[20]>.35},'dragging the bead to the morning did not bring its rain');await page.mouse.up();
        await thread.focus();await page.keyboard.press('ArrowRight');
        await reach(()=>{const v=flowStage.skyNow;return v[24]>.75&&v[0]<.03&&Math.abs(v[23]-.7)<.03},'the noon of the figure did not bring its sun');
        await page.evaluate(()=>document.activeElement?.blur());assert.deepEqual(broken,[]);
        ok(name+': a composed sky takes the scene\'s numbers and moves the air ('+wet.toFixed(1)+' against '+dry.toFixed(1)+' at rest), a scene without one lets it go, and a figure\'s moments bring their own weather as the bead moves');
      }
      // A curtain: two pictures in one pane; the line sweeps in once, and the bead draws it aside.
      {
        const n=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line','a curtain');await page.keyboard.press('Enter');
        await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='The square'&&flowStage.curtain!==null&&!flowStage.busy,n,{timeout:25000})
          .catch(async()=>{throw Error('no curtain: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1)?.focus,curtain:flowStage.curtain,kind:flowStage.thing.kind})))+JSON.stringify(app.flow.snapshot().steps.slice(-2).map(s=>[s.focus,s.photo?.id,!!s.versus])))});
        await page.waitForFunction(()=>Math.abs(flowStage.curtain-.5)<.01,null,{timeout:6000}).catch(async()=>{throw Error('the curtain did not sweep to the middle: '+await page.evaluate(()=>flowStage.curtain))});
        await page.locator('#pause').click();await page.waitForTimeout(600);
        const at=async x=>{const p=await page.evaluate(x=>flowStage.onPane([x,.5]),x);return pixels(page,{x:p[0]-6,y:p[1]-6,width:12,height:12})},red=c=>c.r>c.b*1.6,blue=c=>c.b>c.r*1.6;
        const before=[await at(.38),await at(.62)];
        assert.ok(red(before[0])&&blue(before[1]),'each side does not show its own picture: '+JSON.stringify(before));
        const bead=await page.locator('.thread.curtain .bead').boundingBox(),to=await page.evaluate(()=>flowStage.onPane([.9,.5]));
        await page.mouse.move(bead.x+bead.width/2,bead.y+bead.height/2);await page.mouse.down();await page.mouse.move(to[0],bead.y+bead.height/2,{steps:8});await page.mouse.up();await page.waitForTimeout(500);
        const after=await at(.62),split=await page.evaluate(()=>flowStage.curtain);
        assert.ok(split>.8&&red(after),'dragging the bead did not draw the curtain aside: '+JSON.stringify({split,after}));
        const labels=await page.$$eval('.tag.side.on',l=>l.map(n=>n.textContent));assert.deepEqual(labels.sort(),['now','then']);
        assert.match(await page.locator('.leaf:not(.gone) .source').textContent(),/Photo: A, CC0.*Photo: B, CC BY/,'the second picture is not credited in the same line');
        await page.locator('.thread.curtain').focus();await page.keyboard.press('Home');await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>flowStage.curtain),0,'keys do not move the curtain');
        await page.evaluate(()=>document.activeElement?.blur());await page.locator('#pause').click();assert.deepEqual(broken,[]);
        ok(name+': a curtain sweeps in, shows each picture on its side ('+before.map(c=>c.r>c.b?'red':'blue').join(' | ')+'), and its bead draws it aside by mouse and keys');
      }
      // A dial: the viewer sets a value; the writer hears it and answers in place, in the same scene.
      {
        const n=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line','a dial');await page.keyboard.press('Enter');
        await page.waitForFunction(n=>flowLog.steps.length>n&&flowLog.steps.at(-1).focus==='Pancakes'&&document.querySelector('.leaf:not(.gone) .dial .thread'),n,{timeout:25000});
        await page.waitForTimeout(1200);const scene=await page.evaluate(()=>({id:flowLog.steps.at(-1).id,count:flowLog.steps.length,ask:document.querySelector('.leaf:not(.gone) .dial .ask').textContent,value:document.querySelector('.leaf:not(.gone) .dial .thread').ariaValueText}));
        assert.deepEqual([scene.ask,scene.value],['For how many?','4']);
        const box=await page.locator('.leaf:not(.gone) .dial .thread').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width,'the dial leaves the window');
        const since=heard.length;await page.locator('.leaf:not(.gone) .dial .thread').focus();for(let i=0;i<3;i++)await page.keyboard.press('ArrowRight');
        const set=await (async()=>{for(let t=0;t<60;t++){const h=heard.slice(since).findLast(([w,r])=>w==='hand'&&r.viewerSet);if(h)return h[1];await page.waitForTimeout(100)}})();
        assert.deepEqual(set?.viewerSet,{name:'people',value:7},'the writer did not hear the value set');
        await page.waitForFunction(()=>/For 7 people: 7 eggs/.test(document.querySelector('.leaf:not(.gone)')?.textContent||''),null,{timeout:9000}).catch(async()=>{throw Error('the answer did not land in place: '+await page.evaluate(()=>document.querySelector('.leaf:not(.gone)')?.textContent))});
        const after=await page.evaluate(()=>({id:flowLog.steps.at(-1).id,count:flowLog.steps.length,rows:[...document.querySelectorAll('.leaf:not(.gone) .list li')].map(l=>l.textContent),value:document.querySelector('.leaf:not(.gone) .dial .thread')?.ariaValueText}));
        assert.deepEqual([after.id,after.count],[scene.id,scene.count],'the answer came as a new scene');assert.deepEqual(after.rows,['Eggs7','Flour3.5 cups']);assert.equal(after.value,'7','the dial did not keep its value');
        // By mouse, at the very end of the thread: the most it takes.
        const again=await page.locator('.leaf:not(.gone) .dial .thread').boundingBox();await page.mouse.click(again.x+again.width-1,again.y+again.height-13);
        await page.waitForFunction(()=>/For 12 people/.test(document.querySelector('.leaf:not(.gone)')?.textContent||''),null,{timeout:9000});
        await page.evaluate(()=>document.activeElement?.blur());assert.deepEqual(broken,[]);
        ok(name+': a dial set by keys and by mouse reaches the writer (7, then 12), and the answer lands in the same scene with the dial as set');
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
        assert.deepEqual(broken,[]);await page.locator('#pause').click();
        // The picture's own slow sway would be measured too: with less motion asked, only the swing by hand is left.
        await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(3200);
        const box=await page.evaluate(()=>{const a=flowStage.onPhoto([.3,.3],true),b=flowStage.onPhoto([.7,.7],true);return a&&b&&{x:a[0],y:a[1],width:b[0]-a[0],height:b[1]-a[1]}});
        // How much the colours under the middle of the picture change: brightness is left out, as the light on a relief wanders.
        const differ=(a,b)=>page.evaluate(async([a,b])=>{
          const load=async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};
          const p=await load(a),q=await load(b),share=(d,k)=>(d[k]+1)/(d[k]+d[k+1]+d[k+2]+3);let s=0;for(let k=0;k<p.length;k+=4)s+=Math.abs(share(p,k)-share(q,k));return s/(p.length/4)},[a,b].map(v=>v.toString('base64')));
        const swing=dx=>page.evaluate(dx=>flowStage.swing(dx,0),dx),shot=()=>page.screenshot({clip:box});
        const apart=async dx=>{await swing(dx);await page.waitForTimeout(1200);const a=await shot();await swing(-2*dx);await page.waitForTimeout(1200);const b=await shot();await swing(dx);await page.waitForTimeout(1200);return differ(a,b)};
        const deep=await apart(.35),still=await apart(0);
        // The same picture without its relief: it is held back from rising, then let rise again.
        await page.evaluate(()=>{flowStage.thing.reliefAt=1e9});const flat=await apart(.35);await page.evaluate(()=>{flowStage.thing.reliefAt=-1e3});await page.emulateMedia({reducedMotion:'no-preference'});
        // Two shots of a scene at rest already differ a little (the river moves). What counts is what the swing adds
        // beyond that: with its relief the picture must change a third more than without it, and many times more than at rest.
        // The relief is kept low enough to tear nothing: its depth never climbs faster than 3.4 of its range per height of the picture.
        const steepest=await page.evaluate(()=>{const g=flowStage.thing.heights;let most=0;for(let y=1;y<g.h;y++)for(let x=0;x<g.w;x++)most=Math.max(most,Math.abs(g.data[y*g.w+x]-g.data[(y-1)*g.w+x])*g.h/255);return most});
        assert.ok(steepest<4,'the relief is steep enough to tear: '+steepest);
        assert.ok(deep-still>(flat-still)*1.3&&deep>still*8,'the relief does not bend as the view swings: '+JSON.stringify({deep,flat,still}));
        assert.deepEqual(broken,[]);await page.locator('#pause').click();assert.equal(await page.evaluate(()=>flowLog.state().paused),false);
        ok(name+': a photograph whose depth came with it stands as a relief from the start and bends as the view swings ('+deep.toFixed(3)+' against '+flat.toFixed(3)+' flat, '+still.toFixed(3)+' still)');
      }
      // A closer look at a part of that photograph: the pixels are those the source gave for the part, no more and no fewer.
      if(name==='desktop'){
        await page.waitForFunction(()=>!flowStage.busy,null,{timeout:9000}).catch(()=>{});
        const was=await page.evaluate(async()=>{const s=flowLog.steps.findLast(s=>s.focus==='Dome');flowLog.detail=null;await fetch('look',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:s.id,point:[.5,.5],into:true,crop:[.3,.3,.4,.4]})});return s.id});
        await page.waitForFunction(was=>flowLog.steps.at(-1).id>was&&flowLog.steps.at(-1).focus===''&&flowLog.detail&&flowStage.thing.kind==='photo'&&!flowStage.busy,was,{timeout:20000,polling:50})
          .catch(async()=>{throw Error('no close view came: '+JSON.stringify(await page.evaluate(()=>({detail:flowLog.detail,steps:flowLog.steps.slice(-4).map(s=>[s.id,s.focus]),kind:flowStage.thing.kind})))+' asked '+JSON.stringify(closeUps))});
        // The part is one colour and the rest of the file nearly black: near its corners the screen must show the part.
        const near=await page.evaluate(()=>({...flowLog.detail,spots:[[.15,.15],[.85,.85]].map(p=>flowStage.onPhoto(p,true))}));
        assert.ok(near.w===320&&near.h===240&&near.real===320,'the close view has other pixels than the source gave: '+JSON.stringify(near));
        for(const [x,y] of near.spots){
          const shot=(await page.screenshot({clip:{x:Math.round(x),y:Math.round(y),width:4,height:4}})).toString('base64');
          const [r,g,b]=await page.evaluate(async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=new OffscreenCanvas(1,1),q=c.getContext('2d');q.drawImage(i,0,0,1,1);return [...q.getImageData(0,0,1,1).data]},shot);
          assert.ok(r>80&&r>g*1.6&&b>g*1.2,'the close view shows more than its part: '+[r,g,b]);
        }
        assert.ok(closeUps.some(c=>c.long>=1000&&c.part.every((v,i)=>Math.abs(v-near.crop[i])<.001)),'the part was asked for otherwise: '+JSON.stringify(closeUps));
        assert.deepEqual(broken,[]);ok(name+': a close view carries the 320 x 240 pixels its source gave for the part, cut from the file and never enlarged');
      }
      // A picture of the viewer's own, pasted or dropped, is on the screen within moments; the words in the line go with it
      // as their question and the line is emptied. Text pasted into the line stays text.
      if(name==='desktop'){
        const give=(how,extra)=>page.evaluate(async([how,extra])=>{
          const c=new OffscreenCanvas(320,240),x=c.getContext('2d');x.fillStyle='#c04020';x.fillRect(0,0,320,240);x.fillStyle='#2040c0';x.fillRect(80,60,160,120);
          const d=new DataTransfer();if(how!=='text')d.items.add(new File([await c.convertToBlob({type:'image/png'})],'IMG_0001.png',{type:'image/png'}));if(extra)d.setData('text/plain',extra);
          const line=document.getElementById('line'),glass=document.getElementById('stage'),send=(at,type,e)=>{at.dispatchEvent(e);return e.defaultPrevented};
          if(how!=='drop')return {taken:send(line,'paste',new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))};
          const over=send(glass,'dragover',new DragEvent('dragover',{dataTransfer:d,bubbles:true,cancelable:true})),inviting={on:document.getElementById('form').classList.contains('inviting'),says:line.placeholder};
          return {over,inviting,taken:send(glass,'drop',new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true})),after:document.getElementById('form').classList.contains('inviting')};
        },[how,extra]);
        for(const [how,words] of [['paste','what is this?'],['drop','']]){
          await page.waitForFunction(()=>!flowStage.busy,null,{timeout:9000}).catch(()=>{});await page.mouse.move(2,2);
          await page.fill('#line',words);const n=heard.length,was=await page.evaluate(()=>flowLog.steps.at(-1)?.id),t0=Date.now(),given=await give(how);
          assert.ok(given.taken,how+': the picture was not taken');assert.equal(await page.inputValue('#line'),'',how+': the line was not emptied');
          if(how==='drop')assert.ok(given.over&&given.inviting.on&&given.inviting.says==='Let it go'&&!given.after,'no quiet sign that a picture may be let go here: '+JSON.stringify(given));
          await page.waitForFunction(was=>{const s=flowLog.steps.at(-1);return s?.id!==was&&s?.by==='viewer'&&s.photo&&flowStage.thing.kind==='photo'},was,{timeout:3000}).catch(async()=>{throw Error(how+': the picture was not on air within 3 s: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1),kind:flowStage.thing.kind})))+' page errors '+broken)});
          const onAir=Date.now()-t0;
          const asked=await (async()=>{for(let t=0;t<60;t++){const h=heard.slice(n).find(([w,r])=>w==='hand'&&r.viewerShows);if(h)return h[1];await page.waitForTimeout(100)}})();
          assert.ok(asked,how+': the writer was not asked about the picture');assert.equal(asked.viewerSays,words||undefined,how+': the words of the line did not go with it');
          assert.ok(attached.some(([w,p])=>w==='hand'&&p),how+': the picture was not attached for the writer');
          await page.waitForFunction(w=>document.querySelector('.leaf:not(.gone)')?.textContent.includes('as asked: '+(w||'nothing')),words,{timeout:9000}).catch(async()=>{throw Error(how+': the writer\'s sentence did not land on the picture: '+await page.evaluate(()=>document.querySelector('.leaf:not(.gone)')?.textContent))});
          assert.ok(!/undefined|Photo:/.test(await page.evaluate(()=>document.querySelector('.leaf:not(.gone) .source')?.textContent||'')),how+': a credit for the viewer\'s own picture');
          assert.deepEqual(broken,[]);ok(name+': a '+(how==='drop'?'dropped':'pasted')+' picture is on air in '+onAir+' ms, '+(words?'with "'+words+'" as its question':'with no words')+', and the writer\'s sentence lands on it');
        }
        // Words in the clipboard are pasted as words; a file's own name beside its picture is no words.
        await page.fill('#line','');
        const text=await give('text','some words'),both=await give('paste','some words');
        assert.ok(!text.taken&&!both.taken,'pasted text was taken for a picture: '+JSON.stringify([text,both]));
        const last=await page.evaluate(()=>flowLog.steps.at(-1)?.id);
        await page.fill('#line','typed');const named=await give('paste','IMG_0001.png');assert.ok(named.taken&&await page.inputValue('#line')==='','a picture with only its file name was not taken');
        await page.waitForFunction(last=>flowLog.steps.at(-1)?.id!==last&&flowLog.steps.at(-1)?.by==='viewer',last,{timeout:5000});assert.deepEqual(broken,[]);
        ok(name+': text pasted into the line stays text; a picture with only its file name is a picture');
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
        // The answer names two scenes whose pictures were gone: the settings say so in one line.
        await page.route('**/journey',async r=>{const got=await r.fetch();await r.fulfill({response:got,json:{...await got.json(),lost:['One','Two']}})},{times:1});
        const [res]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/journey'),{timeout:30000}),page.locator('#setup .keep button').click()]);
        await page.waitForFunction(()=>document.getElementById('setup').textContent.includes('2 scenes could not be kept'),null,{timeout:5000}).catch(()=>{throw Error('the settings do not say that scenes were left out')});
        const saved=await res.json(),open=page.locator('#setup .keep a:not(.down)');await open.waitFor({timeout:5000});
        const row=await page.locator('#setup .keep').innerText(),href=await open.getAttribute('href');
        assert.ok(saved.scenes>=2&&row.includes(String(saved.scenes))&&/\d\s*(kB|KB|MB|B)\b/.test(row),'the saved row does not say what was kept: '+row);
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
        // In the replay the figure plays and follows the bead, the curtain sweeps and moves, and the dial shows its value and takes none.
        {
          const go=async focus=>{const i=await view.evaluate(f=>FLOW_JOURNEY.steps.findIndex(s=>s.focus===f),focus);assert.ok(i>=0,'the journey lacks '+focus);const r=await view.locator('#times').boundingBox();await view.mouse.click(r.x+(i+.5)/count*r.width,r.y+r.height/2);await view.waitForFunction(i=>FLOW_JOURNEY.now===i&&!flowStage.busy,i,{timeout:20000});await view.mouse.move(2,2)};
          await go('Grown');await view.waitForFunction(()=>+document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)')?.ariaValueNow===2,null,{timeout:12000}).catch(async()=>{throw Error('the replayed figure did not play: '+await view.evaluate(()=>document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)')?.ariaValueNow))});
          await view.locator('.leaf:not(.gone) .thread.frames:not(.ghost)').focus();await view.keyboard.press('Home');await view.waitForTimeout(400);
          assert.equal(await view.evaluate(()=>document.querySelector('.leaf:not(.gone) .thread.frames:not(.ghost)').ariaValueText),'early');await view.evaluate(()=>document.activeElement?.blur());
          await go('The square');await view.waitForFunction(()=>Math.abs(flowStage.curtain-.5)<.01,null,{timeout:8000});
          await view.locator('.thread.curtain').focus();await view.keyboard.press('End');await view.waitForTimeout(300);assert.equal(await view.evaluate(()=>flowStage.curtain),1);await view.evaluate(()=>document.activeElement?.blur());
          await go('Pancakes');const fixed=await view.evaluate(()=>{const t=document.querySelector('.leaf:not(.gone) .dial .thread');return {fixed:t?.ariaDisabled,tab:t?.tabIndex,value:t?.ariaValueText}});
          assert.deepEqual(fixed,{fixed:'true',tab:-1,value:'12'},'the replayed dial is not fixed at its value');
          const box=await view.locator('.leaf:not(.gone) .dial .thread').boundingBox();await view.mouse.click(box.x+5,box.y+box.height-13);await view.waitForTimeout(400);
          assert.equal(await view.evaluate(()=>document.querySelector('.leaf:not(.gone) .dial .thread').ariaValueText),'12','the replayed dial moved');
          // The rebuilt drawing comes back as itself: the solid, compiled again with no builder, wearing the drawing.
          await go('Rebuilt');await view.waitForFunction(()=>flowStage.thing.kind==='solid'&&!!flowStage.thing.solid?.picture&&!flowStage.busy,null,{timeout:20000}).catch(async()=>{throw Error('the replay does not rebuild the drawing: '+JSON.stringify(await view.evaluate(()=>({kind:flowStage.thing.kind,now:FLOW_JOURNEY.now}))))});
          await view.waitForTimeout(1500);{const at=await view.evaluate(()=>flowStage.onShape([0,0,0])),p=await painted(view,{x:Math.max(0,at[0]-200),y:Math.max(0,at[1]-260),width:400,height:520});assert.ok(p.green>60&&p.orange>1500,'the replayed solid does not wear the drawing: '+JSON.stringify(p))}
          assert.deepEqual(seen.errors,[]);ok(name+': in the saved journey the figure plays and scrubs, the curtain sweeps and moves, the dial stays at 12, and the drawing rebuilt in 3D stands again in its colours');
        }
        // In the replay the skies come back as they were: the rain's numbers, the rest after it, the weather of each moment.
        {
          const go=async focus=>{const i=await view.evaluate(f=>FLOW_JOURNEY.steps.findIndex(s=>s.focus===f),focus);assert.ok(i>=0,'the journey lacks '+focus);const r=await view.locator('#times').boundingBox();await view.mouse.click(r.x+(i+.5)/count*r.width,r.y+r.height/2);await view.waitForFunction(i=>FLOW_JOURNEY.now===i&&!flowStage.busy,i,{timeout:20000});await view.mouse.move(2,2)};
          const reach=(test,why,timeout=8000)=>view.waitForFunction(test,null,{timeout}).catch(async()=>{throw Error(why+': '+JSON.stringify(await view.evaluate(()=>flowStage.skyNow.map(v=>Math.round(v*100)/100))))});
          await go('Rain now');await reach(()=>{const v=flowStage.skyNow;return v[0]>.85&&v[20]<-.45&&v[26]>.25},'the replayed rain lacks its sky');
          await go('Calm again');await reach(()=>flowStage.skyNow.every((x,i)=>i===22||i===23||Math.abs(x)<.03),'the replay did not let the sky go');
          await go('The day');await reach(()=>Math.abs(flowStage.skyNow[0]-.6)<.04,'the replayed figure did not rest on its last sky',20000);
          await view.locator('.leaf:not(.gone) .thread.frames:not(.ghost)').focus();await view.keyboard.press('Home');
          await reach(()=>flowStage.skyNow[0]>.75&&flowStage.skyNow[1]>.85,'the replayed figure did not bring its morning rain');await view.evaluate(()=>document.activeElement?.blur());
          assert.deepEqual(seen.errors,[]);ok(name+': in the saved journey the rain, the calm after it and the weather of each moment come back');
        }
        // The name of the next scene by its ring never lies on the foot: the timeline and the credit under it.
        {
          const lying=()=>view.evaluate(()=>{const f=document.querySelector('body>footer').getBoundingClientRect();return [...document.querySelectorAll('.mark.door.on')].filter(n=>{const r=n.getBoundingClientRect(),b=n.querySelector('b')?.getBoundingClientRect();return Math.max(r.bottom,b?.bottom||0)>f.top+1}).map(n=>n.textContent)});
          // The ring and the name come once a scene has rested and the next is there; a scene without them is passed by.
          // It is made whether or not it may show: here it may already stand low, where the fix keeps it hidden.
          let door=false;for(let i=0;i<8&&!door;i++){door=await view.waitForFunction(()=>[...document.querySelectorAll('.mark.door')].some(n=>n.style.transform),null,{timeout:14000}).then(()=>true,()=>false);if(!door){await view.keyboard.press('ArrowRight');await view.mouse.move(2,2)}}
          if(!door)throw Error('no name of the next scene was shown in the replay: '+JSON.stringify(await view.evaluate(()=>({now:FLOW_JOURNEY.now,kind:flowStage.thing.kind,doors:[...document.querySelectorAll('.mark.door')].map(n=>n.className+' '+n.style.transform)}))));
          // The foot is made to reach over the ring: the name must give way, not lie on it.
          const at=await view.evaluate(()=>new DOMMatrix([...document.querySelectorAll('.mark.door')].find(n=>n.style.transform).style.transform).f);
          await view.evaluate(at=>{document.querySelector('body>footer').style.minHeight=Math.ceil(innerHeight-at+12)+'px'},at);
          const found=[];for(let i=0;i<12;i++){await view.waitForTimeout(150);found.push(...await lying())}
          await view.evaluate(()=>{document.querySelector('body>footer').style.minHeight=''});
          assert.deepEqual(found,[],'the name of the next scene lies on the foot');assert.deepEqual(await lying(),[]);
          ok(name+': in the saved journey the name of the next scene keeps clear of the timeline and its credit');
        }
        // A question of three lines keeps the credit inside the window, and the sentence (with its dial) clear of the foot.
        {
          await view.evaluate(()=>FLOW_JOURNEY.asked('A question long enough to need three lines in the line at the bottom: how did the people of every continent live, move and grow from 1950 to 2020, and why?',true));
          await view.waitForTimeout(1500);
          const fits=await view.evaluate(()=>{const made=document.querySelector('.made').getBoundingClientRect(),foot=document.querySelector('body>footer').getBoundingClientRect(),leaf=document.querySelector('.leaf:not(.gone)')?.getBoundingClientRect();return {made:made.bottom,height:innerHeight,foot:foot.top,leaf:leaf?.bottom,lines:Math.round(document.getElementById('line').scrollHeight/24)}});
          assert.ok(fits.lines>=3,'the question is not three lines: '+JSON.stringify(fits));
          assert.ok(fits.made<=fits.height,'the credit leaves the window: '+JSON.stringify(fits));assert.ok(fits.leaf===undefined||fits.leaf<=fits.foot+1,'the sentence lies on the foot: '+JSON.stringify(fits));
          ok(name+': in the saved journey a question of three lines keeps the credit inside the window and the sentence above the foot');
        }
        // A saved journey takes no pictures: a drop or a paste there does nothing.
        // The player numbers each round of the journey a million apart, so a scene's own number is what is left of it.
        {
          const before=await view.evaluate(()=>{window.posted=[];const real=fetch;window.fetch=(u,...a)=>{posted.push(String(u));return real(u,...a)};return flowLog.steps.length});
          const left=await view.evaluate(async()=>{
            const c=new OffscreenCanvas(64,64),d=new DataTransfer();c.getContext('2d').fillRect(0,0,8,8);d.items.add(new File([await c.convertToBlob({type:'image/png'})],'x.png',{type:'image/png'}));
            const e=[new DragEvent('dragover',{dataTransfer:d,bubbles:true,cancelable:true}),new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}),new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true})];
            for(const x of e)document.getElementById('stage').dispatchEvent(x);return e.every(x=>!x.defaultPrevented);
          });
          await view.waitForTimeout(1500);
          const after=await view.evaluate(()=>({posted:posted.filter(u=>/picture/.test(u)),inviting:document.getElementById('form').classList.contains('inviting'),viewer:flowLog.steps.filter(s=>s.by==='viewer'&&!FLOW_JOURNEY.steps.some(j=>j.id===s.id%1e6)).length,which:flowLog.steps.filter(s=>s.by==='viewer'&&!FLOW_JOURNEY.steps.some(j=>j.id===s.id%1e6)).map(s=>[s.id,s.focus,s.say]),ids:FLOW_JOURNEY.steps.map(j=>j.id)}));
          assert.ok(left&&!after.posted.length&&!after.inviting&&!after.viewer,'the saved journey took a picture: '+JSON.stringify(after));assert.deepEqual(seen.errors,[]);
          ok(name+': a drop or a paste in the saved journey does nothing ('+before+' scenes seen)');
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
      // The lines of a city lie on its map (last: pressing a station sets the writer to work): threads in their colours, stations named without overlap, a station pointed at named.
      {
        await page.mouse.move(2,2);await page.fill('#line','the lines of the city');await page.keyboard.press('Enter');
        await page.waitForFunction(()=>flowLog.steps.at(-1)?.focus==='Lines'&&window.flowScheme.shown&&!flowStage.busy,null,{timeout:25000}).catch(async()=>{throw Error('no lines of a city: '+JSON.stringify(await page.evaluate(()=>({last:flowLog.steps.at(-1)?.focus,kind:flowStage.thing.kind,shown:flowScheme.shown}))))});
        await page.locator('#pause').click();await page.waitForTimeout(1800);
        const drawn=await page.evaluate(()=>{const c=document.getElementById('scheme'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let red=0,blue=0;for(let i=0;i<d.length;i+=4){if(d[i+3]>120&&d[i]>150&&d[i+1]<90)red++;if(d[i+3]>40&&d[i+2]>d[i]*1.5&&d[i+2]>d[i+1])blue++}return {red,blue}});
        assert.ok(drawn.red>200&&drawn.blue>40,'the lines are not drawn in their colours: '+JSON.stringify(drawn));
        const names=await page.evaluate(()=>[...document.querySelectorAll('.tag.stop.on')].map(n=>{const b=n.getBoundingClientRect();return {text:n.textContent,left:b.left,right:b.right,top:b.top,bottom:b.bottom}}));
        const leaf=await page.locator('.leaf:not(.gone)').boundingBox(),on=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
        assert.ok(names.length>=3&&names.some(n=>n.text==='Gamma'),'too few stations are named, or not the one the sentence names: '+JSON.stringify(names));
        assert.ok(names.every((n,i)=>names.every((m,j)=>i===j||!on(n,m))),'names of stations lie on each other: '+JSON.stringify(names));
        assert.ok(names.every(n=>!on(n,{left:leaf.x,right:leaf.x+leaf.width,top:leaf.y,bottom:leaf.y+leaf.height})),'a station name lies on the sentence');
        assert.ok(names.every(n=>n.left>=0&&n.top>=0&&n.right<=width&&n.bottom<=height),'a station name leaves the window');
        const spot=await page.evaluate(n=>{const l=document.querySelector('.leaf:not(.gone)').getBoundingClientRect(),free=s=>!(s[1]>l.left-180&&s[1]<l.right+40&&s[2]>l.top-60&&s[2]<l.bottom+40)&&s[1]>40&&s[2]>60&&s[1]<innerWidth-200&&s[2]<innerHeight-120;return flowScheme.spots().find(s=>!n.includes(s[0])&&free(s))||flowScheme.spots().find(free)},names.map(n=>n.text));
        await page.mouse.move(spot[1],spot[2]);
        await page.waitForFunction(n=>[...document.querySelectorAll('.tag.stop.on')].some(e=>e.textContent===n),spot[0],{timeout:4000}).catch(()=>{throw Error('pointing at "'+spot[0]+'" does not name it')});
        const since=heard.length;await page.mouse.click(spot[1],spot[2]);
        await page.waitForFunction(()=>true);for(let t=0;t<40&&!heard.slice(since).some(([w,r])=>r.viewerPointsAt===spot[0]);t++)await page.waitForTimeout(100);
        assert.ok(heard.slice(since).some(([w,r])=>r.viewerPointsAt===spot[0]&&/Testville/.test(r.onTheLinesOf)),'a pressed station was not asked about');
        await page.mouse.move(2,2);await page.locator('#pause').click();
        ok(name+': the lines of a city are drawn on its map in their colours, '+names.length+' stations named without overlap, and a station pointed at is named and asked about');
      }
      // The first step of an answer does not wait for its picture: the sentence is on air at once, the river's threads hold
      // a frame open, and the picture grows inside it later, with the sentence and the view where they were.
      hold();await page.fill('#line','a picture that is late');
      const step1=page.waitForFunction(()=>flowLog.state().queue.length>0&&!flowStage.busy&&flowStage.thing.kind==='words',null,{timeout:15000,polling:50}).then(()=>Date.now());await page.keyboard.press('Enter');const came=await step1;
      const stands=()=>page.evaluate(()=>{const l=document.querySelector('.leaf:not(.gone)'),w=l?.querySelector('.w')?.getBoundingClientRect(),m=flowStage.thing;return {focus:flowLog.steps.at(-1)?.focus,say:l?.textContent||'',x:w?.left,y:w?.top,open:!!m.open,kind:m.kind,frame:m.frameGrown||0,busy:flowStage.busy,eye:flowStage.eye,rest:flowStage.rest}});
      await page.waitForFunction(()=>flowLog.steps.at(-1)?.focus==='Late'&&/sentence comes first/.test(document.querySelector('.leaf:not(.gone)')?.textContent||''),null,{timeout:6000,polling:50}).catch(async()=>{throw Error('the first sentence waits for its picture: '+JSON.stringify(await stands()))});
      const spokenIn=Date.now()-came;assert.ok(spokenIn<1800,'the first sentence came '+spokenIn+' ms after its step');
      await page.waitForFunction(()=>!flowStage.busy&&flowStage.thing.frameGrown>=1,null,{timeout:9000}).catch(async()=>{throw Error('no frame is held open: '+JSON.stringify(await stands()))});
      await page.waitForTimeout(Math.max(1200,6000-(Date.now()-came)));const waiting=await stands();assert.ok(waiting.open&&waiting.focus==='Late','the open frame did not stay: '+JSON.stringify(waiting));
      letGo();await page.waitForFunction(()=>flowStage.thing.kind==='photo'&&!flowStage.busy,null,{timeout:20000}).catch(async()=>{throw Error('the picture did not come into its frame: '+JSON.stringify(await stands()))});
      const stood=await stands(),moved=Math.hypot(...stood.eye.map((v,i)=>v-waiting.eye[i]));
      assert.ok(stood.focus==='Late'&&stood.frame>=1&&Math.abs(stood.x-waiting.x)<12&&Math.abs(stood.y-waiting.y)<60&&moved<.5,'the scene jumped when its picture came: '+JSON.stringify({waiting,stood,moved}));
      await page.waitForTimeout(2500);assert.equal((await stands()).focus,'Late','the picture was not given its time');
      ok(name+': the first sentence of an answer is on air '+spokenIn+' ms after it is written, a frame is held open, and the picture comes into it with the view still ('+moved.toFixed(2)+')');
      {
      // A flat sheet stands whole: nothing is lifted out of it, it has no relief, and it reaches all its four corners.
      const says=async(text,focus)=>{await page.mouse.move(2,2);await page.fill('#line',text);await page.keyboard.press('Enter');await page.waitForFunction(f=>flowLog.steps.at(-1)?.focus===f&&!flowStage.busy&&flowStage.rest>1.5&&!flowStage.thing.open,focus,{timeout:25000}).catch(async()=>{throw Error('no scene '+focus+': '+JSON.stringify(await page.evaluate(()=>[flowLog.steps.at(-1),flowStage.thing.kind])))})};
      const blueAt=async points=>{const out=[];for(const q of points){const p=await page.evaluate(q=>flowStage.onPhoto(q,true),q);if(!p||p[0]<8||p[1]<8||p[0]>width-8||p[1]>height-8){out.push(null);continue}const c=await pixels(page,{x:p[0]-4,y:p[1]-4,width:8,height:8});out.push(c.b>c.r*1.5&&c.b>.2)}return out};
      await says('a flat print','Sheet');
      const sheet=await page.evaluate(()=>{const m=flowStage.thing;return {kind:m.kind,part:!!m.part,mask:!!m.mask,relief:!!m.depths,frame:m.frameGrown}}),corners=await blueAt([[.05,.05],[.95,.05],[.95,.95],[.05,.95]]);
      assert.deepEqual({...sheet,frame:sheet.frame>=1},{kind:'photo',part:false,mask:false,relief:false,frame:true},'a print is cut or bent');assert.ok(corners.slice(0,3).every(Boolean),'a print does not reach its corners: '+corners);
      ok(name+': a flat print stands whole in its frame, out to its corners');
      // A picture without a known author is credited with its licence and where it was found; a name that comes later takes that
      // line, and neither the sentence nor the names move.
      await says('whose is it','Unsigned');
      const whose=()=>page.evaluate(()=>({credit:document.querySelector('.leaf:not(.gone) .source')?.textContent,y:Math.round(document.querySelector('.leaf:not(.gone) .w').getBoundingClientRect().top)}));
      const nobody=await whose();assert.equal(nobody.credit,'Photo: author not named, CC BY-SA 4.0, via Wikimedia Commons');
      author('Ada Pine');await page.waitForFunction(()=>/Ada Pine/.test(document.querySelector('.leaf:not(.gone) .source')?.textContent),null,{timeout:5000});
      const somebody=await whose();assert.equal(somebody.credit,'Photo: Ada Pine, CC BY-SA 4.0');assert.ok(Math.abs(somebody.y-nobody.y)<8,'the sentence moved when the author came: '+[nobody.y,somebody.y]);
      ok(name+': a picture without an author says so and names its licence and its place, and the author comes into that line');
      // When no source of pictures answers, the status line says that, once, and does not blame the model.
      const told=()=>page.evaluate(()=>document.getElementById('doing').textContent);
      outage(true);await page.waitForFunction(()=>/^Pictures cannot be reached/.test(document.getElementById('doing').textContent),null,{timeout:5000}).catch(async()=>{throw Error('an outage of the pictures is not told: '+await told())});
      assert.equal(await page.evaluate(()=>document.getElementById('state').hasAttribute('data-trouble')),false);
      outage(false);await page.waitForFunction(()=>!/^Pictures cannot/.test(document.getElementById('doing').textContent),null,{timeout:5000}).catch(()=>{throw Error('the outage is still told when it is over')});
      ok(name+': an outage of the pictures is told on the status line and taken back');
      // Beside numbers its picture is a small plate, whole and sharp; on an upright screen there is none, and no haze and no credit either.
      await says('a plate','Plate');
      const plate=await page.evaluate(()=>({pictured:flowStage.pictured,credit:document.querySelector('.leaf:not(.gone) .source')?.textContent||''}));
      if(width>height){const c=await blueAt([[.06,.06],[.94,.06],[.94,.94],[.06,.94],[.5,.5]]);assert.ok(c.every(Boolean)&&plate.pictured&&/B/.test(plate.credit),'the plate is not whole: '+JSON.stringify([c,plate]))}
      else assert.ok(!plate.pictured&&!plate.credit.includes('Photo'),'a picture that is not shown is credited');
      ok(name+': a picture beside numbers is '+(width>height?'a whole plate':'left out, with its credit'));
      // A form that stands in for a photograph gives it the front when it comes; until then nothing speaks of a photograph,
      // and its line is kept free, so the sentence stays where it is. The way on has one place and an arrow.
      hold();await says('a stand-in','Stand-in');
      const before9=await page.evaluate(()=>({kind:flowStage.thing.kind,credit:document.querySelector('.leaf:not(.gone) .source')?.textContent,y:document.querySelector('.leaf:not(.gone) .w').getBoundingClientRect().top}));
      assert.ok(before9.kind==='form'&&before9.credit==='','before the photograph: '+JSON.stringify(before9));
      letGo();await page.waitForFunction(()=>flowStage.thing.kind==='photo'&&!flowStage.busy&&flowStage.rest>1.5&&/Photo/.test(document.querySelector('.leaf:not(.gone) .source')?.textContent),null,{timeout:20000}).catch(async()=>{throw Error('the photograph did not take the front: '+JSON.stringify(await page.evaluate(()=>[flowStage.thing.kind,flowLog.steps.at(-1)])))});
      const after9=await page.evaluate(()=>document.querySelector('.leaf:not(.gone) .w').getBoundingClientRect().top);assert.ok(Math.abs(after9-before9.y)<10,'the sentence jumped by '+(after9-before9.y)+' when its credit came');
      ok(name+': a photograph takes the front of the form that stood in for it, its credit comes with it, and the sentence stays');
      const wayOn=()=>page.waitForFunction(()=>document.querySelector('.mark.door.on'),null,{timeout:12000}).then(()=>page.evaluate(()=>{const d=document.querySelector('.mark.door.on'),b=d.querySelector('b').getBoundingClientRect();return {x:Math.round(flowStage.door[0]/innerWidth*100),y:Math.round(flowStage.door[1]/innerHeight*100),arrow:getComputedStyle(d.querySelector('b'),'::before').content,inside:b.left>=0&&b.right<=innerWidth}}));
      const on=await wayOn().catch(()=>null);if(on){assert.ok(/→/.test(on.arrow)&&on.inside&&(width>height?(on.x>84||on.x<16)&&on.y>75:on.x>70),'the way on is not in its place: '+JSON.stringify(on));ok(name+': the way on stands in its corner with an arrow')}else assert.fail('no way on was shown');
      // By the keys alone: from the settings through the scene to the line, in the order of the screen; whatever is reached has
      // a name and a mark drawn by the stage, no box; what a screen reader hears is the sentence, once.
      {
        const spot=()=>page.evaluate(()=>{const n=document.activeElement,c=getComputedStyle(n),f=getComputedStyle(document.getElementById('form'),'::after'),dot=getComputedStyle(n,'::before'),b=(n.classList.contains('door')?n.lastElementChild:n).getBoundingClientRect(); // the way on is a point with its name hung on it
          return {is:n.id||(n.classList.contains('door')?'door':n.classList.contains('lead')?'word':n.tagName.toLowerCase()),name:(n.ariaLabel||n.textContent||'').trim(),outline:c.outlineStyle,marked:n.id==='line'?f.height==='2px':c.backgroundImage!=='none'||c.boxShadow!=='none'||n.classList.contains('door')&&dot.boxShadow!=='none',seen:b.width>0&&b.right>0&&b.left<innerWidth}});
        await page.evaluate(()=>document.getElementById('more').focus());await page.keyboard.press('Shift+Tab');await page.keyboard.press('Tab');
        const way=[await spot()];for(let k=0;k<14&&way.at(-1).is!=='pause';k++){await page.keyboard.press('Tab');way.push(await spot())}
        const names=way.map(w=>w.is),at=n=>names.indexOf(n);
        assert.ok(at('more')===0&&at('door')>0&&at('line')>at('door')&&at('pause')>at('line'),'the Tab key goes another way: '+names);
        assert.ok(way.every(w=>w.name&&w.seen&&w.marked&&w.outline==='none'),'something reached by the keys has no name or no mark: '+JSON.stringify(way.filter(w=>!(w.name&&w.seen&&w.marked&&w.outline==='none'))));
        const heardAloud=await page.evaluate(()=>new Promise(done=>{let n=0;const o=new MutationObserver(l=>{n+=l.length});const live=document.querySelectorAll('[aria-live],[role=status],[role=alert]');o.observe(live[0],{childList:true,characterData:true,subtree:true});setTimeout(()=>{o.disconnect();done({live:live.length,text:live[0].firstElementChild.textContent,say:flowLog.steps.at(-1).say,changes:n})},2500)}));
        assert.ok(heardAloud.live===1&&heardAloud.changes===0&&heardAloud.text===heardAloud.say,'a screen reader hears something else: '+JSON.stringify(heardAloud));
        // The settings: what lies under them is out of reach, Escape closes them and the keys stand where they stood.
        await page.evaluate(()=>document.getElementById('more').focus());await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.getElementById('setup').hidden&&document.getElementById('air').inert&&!!document.querySelector('#setup button'));
        await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>!!document.activeElement.closest('#setup')),'the Tab key does not enter the settings');
        await page.keyboard.press('Escape');await page.waitForFunction(()=>document.getElementById('setup').hidden&&document.activeElement.id==='more'&&!document.getElementById('air').inert,null,{timeout:4000}).catch(()=>{throw Error('Escape does not lead back from the settings')});
        // The way on, pressed with Enter.
        const n=await page.evaluate(()=>flowLog.steps.length);await page.evaluate(()=>document.getElementById('more').focus());for(let k=0;k<12&&(await spot()).is!=='door';k++)await page.keyboard.press('Tab');
        assert.equal((await spot()).is,'door');await page.keyboard.press('Enter');await page.waitForFunction(n=>flowLog.steps.length>n,n,{timeout:9000}).catch(()=>{throw Error('Enter on the way on does nothing')});
        await page.evaluate(()=>document.activeElement?.blur());ok(name+': by the keys alone one reaches '+[...new Set(names)].join(', ')+', and a screen reader hears the sentence once');
      }
      // No look patterns the letters or puts words into boxes.
      if(name==='desktop')for(const look of ['in planes','in woodcut']){
        const was=await page.evaluate(()=>flowLog.steps.length);await page.fill('#line',look);await page.keyboard.press('Enter');
        await page.waitForFunction(m=>document.documentElement.dataset.manner===m,look==='in planes'?'blocks':'carved',{timeout:15000});await page.waitForTimeout(3500);
        const odd=await page.evaluate(()=>[document.querySelector('.leaf:not(.gone)'),...document.querySelectorAll('.leaf:not(.gone) .w,.mark b,#doing')].filter(Boolean).filter(n=>{const c=getComputedStyle(n);return c.backgroundColor!=='rgba(0, 0, 0, 0)'||c.boxShadow!=='none'||c.borderLeftWidth!=='0px'||/url/.test(c.filter)}).map(n=>n.className||n.id));
        assert.deepEqual(odd,[],'a look draws on the words');
      }
      if(name==='desktop'){await page.fill('#line','as it was');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.documentElement.dataset.manner==='none',null,{timeout:15000});ok(name+': neither planes nor a woodcut draw boxes, bars or stripes on words')}
      }
      // A scene with nothing to show yet holds nobody up: the next one, its form ready and its photograph still sought,
      // goes on air a few seconds later, and the one that was passed follows as soon as it has something to show.
      hold();await page.fill('#line','one that waits');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>flowLog.steps.at(-1)?.focus==='Before'&&!flowStage.busy,null,{timeout:20000});const waited=Date.now();
      await page.waitForFunction(()=>flowLog.steps.at(-1)?.focus==='Second',null,{timeout:15000}).catch(async()=>{throw Error('a ready scene waits behind one that is not: '+JSON.stringify(await page.evaluate(()=>[flowLog.state().queue,flowLog.steps.at(-1)])))});
      const passing=Date.now()-waited;assert.ok(passing<12000 /* the scene before is read for 3 s, then 4 more */,'a ready scene waited '+passing+' ms behind one that is not');letGo();
      await page.waitForFunction(()=>flowLog.steps.at(-1)?.focus==='Head',null,{timeout:30000}).catch(async()=>{throw Error('the scene that was passed did not follow: '+JSON.stringify(await page.evaluate(()=>[flowLog.state().queue,flowLog.steps.slice(-3).map(s=>s.focus)])))});
      ok(name+': a ready scene passes one that has nothing to show after '+passing+' ms, and that one follows');
      await page.evaluate(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
      await page.waitForTimeout(5600);
      const write=app.flow.snapshot().steps.length;await page.waitForTimeout(1200);assert.equal(app.flow.snapshot().steps.length,write);ok(name+': a hidden tab leaves and nothing more is written');
      assert.deepEqual(broken,[]);await page.close();app.close();
    }
    // Scenes posed by hand: the page hears a made-up connection instead of the server's, so that what it draws of one
    // scene can be looked at alone. FLOW_ONLY=posed runs only these.
    if(!process.env.FLOW_ONLY||process.env.FLOW_ONLY==='posed')for(const [name,width,height] of [['desktop',1440,900],['phone',390,844]]){
      const app=await start({memory:null,models,pictures,atlas,config:{}}),page=await browser.newPage({viewport:{width,height},locale:'en-GB'}),broken=[],wrongs=[],wide=name==='desktop';
      page.on('pageerror',e=>broken.push(e.message));
      // A green disc with a loose green scrap beside it; the same disc with a rim like a saw; the globe before black space.
      const saw=(x,y)=>Math.hypot((x-.5)*1.5,y-.5)<.27+.035*Math.sign(Math.sin(Math.atan2(y-.5,(x-.5)*1.5)*46)),disc=(x,y)=>Math.hypot((x-.5)*1.5,y-.5)<.3,scrap=(x,y)=>Math.hypot((x-.12)*1.5,y-.2)<.07;
      const shown={disc:png(1800,1200,(x,y)=>disc(x,y)||scrap(x,y)?[40,200,70,255]:[150,60,150,255]),saw:png(600,400,(x,y)=>saw(x,y)?[40,200,70,255]:[150,60,150,255]),globe:png(600,400,(x,y)=>disc(x,y)?[40,90,220,255]:[0,0,0,255]),red:png(600,400,()=>[210,60,50,255]),blue:png(600,400,()=>[50,80,215,255])},
        masks={disc:png(600,400,(x,y)=>disc(x,y)||scrap(x,y)?[255,255,255,255]:[0,0,0,255]),saw:png(600,400,(x,y)=>saw(x,y)?[255,255,255,255]:[0,0,0,255])};
      await page.route(/\/photo\//,q=>{const [,id,part]=/photo\/(\w+)(\/\w+)?/.exec(q.request().url()),data=part==='/mask'?masks[id]:part?null:shown[id];return data?q.fulfill({body:data,contentType:'image/png'}):q.fulfill({status:404,body:''})});
      await page.route(/\/(act|look|air|viewer|depth|trouble)$/,q=>{if(q.request().method()!=='POST')return q.fallback();if(/trouble$/.test(q.request().url()))wrongs.push(q.request().postDataJSON());return q.fulfill({json:{ok:true}})});
      await page.addInitScript(look=>{window.EventSource=class{constructor(){this.on={};window.tell=(k,d)=>this.on[k]?.({data:JSON.stringify(d)});setTimeout(()=>window.tell('hello',{steps:[],air:-1,era:0,build:'b',run:'r',cut:'native',depth:'none',language:'en',look}),0)}addEventListener(k,f){this.on[k]=f}close(){}}},app.flow.snapshot().look);
      await page.goto(app.url);await page.waitForFunction(()=>window.flowStage&&window.tell);await page.waitForTimeout(500);
      let id=0;const step=o=>({id:++id,era:0,from:'mind',focus:'Thing '+id,say:'A sentence about the thing.',photo:null,done:true,frame:{text:'left'},...o}),tell=(k,d)=>page.evaluate(([k,d])=>tell(k,d),[k,d]);
      const aired=(s,timeout=30000)=>page.waitForFunction(id=>flowLog.state().now===id&&!flowStage.busy,s.id,{timeout}).catch(async()=>{throw Error(name+': scene '+s.id+' ('+s.say+') did not go on air: '+JSON.stringify(await page.evaluate(()=>flowLog.state())))});
      const show=async(o,rest=0)=>{const s=step(o);await tell('step',s);await page.keyboard.press('ArrowRight');await aired(s);await page.waitForFunction(r=>flowStage.rest>r,rest,{timeout:20000});return s};
      const photo=id=>({id,title:id,author:'Ada Pine',license:'CC0'}),at=async(q,size=8)=>{const p=await page.evaluate(q=>flowStage.onPhoto(q,true),q);return pixels(page,{x:Math.round(p[0]-size/2),y:Math.round(p[1]-size/2),width:size,height:size})};
      // The sentence stands still from its first word: what comes under it has its room already.
      const track=()=>page.evaluate(()=>{window.tops=new Set();clearInterval(window.track);window.track=setInterval(()=>{const l=document.querySelector('.leaf:not(.gone)');if(l)window.tops.add(l.querySelector('.line').getBoundingClientRect().top+scrollY-l.getBoundingClientRect().top+l.offsetTop)},40)});
      await track();await show({photo:photo('disc')},4.5);
      const cut=await page.evaluate(()=>({open:flowStage.opened,tops:[...window.tops],credit:document.querySelector('.leaf:not(.gone) .source')?.textContent,sides:document.querySelectorAll('.leaf:not(.gone) .sides:not(.ghost) button').length}));
      assert.equal(cut.open,true,'a clean disc is not lifted');assert.equal(cut.sides,2);assert.match(cut.credit,/Ada Pine, CC0/);assert.ok(Math.max(...cut.tops)-Math.min(...cut.tops)<2,name+': the sentence jumped by '+(Math.max(...cut.tops)-Math.min(...cut.tops))+' px');
      const parts=await page.evaluate(()=>flowStage.thing.part);assert.ok(parts[0]>.25,'the loose scrap is part of what was lifted: '+parts);
      const middle=await at([.5,.5]);assert.ok(green(middle),'the lifted disc is not where it should be: '+JSON.stringify(middle));
      await show({photo:photo('saw')},1.5);assert.equal(await page.evaluate(()=>flowStage.opened),null,'a subject with an edge like a saw was lifted');
      ok(name+': a lifted subject is one clean piece, a ragged one stays in its photograph, and the sentence never moves');
      // A thing before black space stands in the night of the stage, not in a black box.
      await show({photo:photo('globe')},1.5);assert.ok(await page.evaluate(()=>!!flowStage.thing.night),'the black ground was not seen');ok(name+': a picture on black has no box round it');
      // Two things compared: both there from the first moment, side by side on a wide window, for as long as the scene stands.
      const pair=await show({say:'One is red and the other is blue.',photo:photo('red'),versus:{photo:photo('blue'),labels:['Red','Blue']}},.4),half=x=>page.evaluate(x=>flowStage.onPane([x,.5]),x).then(p=>pixels(page,{x:Math.max(4,Math.min(width-14,Math.round(p[0]))),y:Math.round(p[1]),width:10,height:10}));
      for(const wait of [0,6000]){await page.waitForTimeout(wait);const [l,r]=[await half(.3),await half(.7)];assert.ok(l.r>l.b*1.5&&r.b>r.r*1.5,name+': the two do not stand side by side after '+wait+' ms: '+JSON.stringify([l,r]));assert.equal(await page.evaluate(()=>flowLog.state().now),pair.id)}
      ok(name+': two things compared stand side by side for as long as the scene does');
      // A model of bodies: a thread for every path, names clear of every body, the host and at least three more named.
      const solar=model(structuredClone(recorded.solar),recorded.solar.asked);await show({say:'Eight planets circle the Sun, from Mercury to Neptune.',model:solar},1.5);let least=99;
      for(let k=0;k<8;k++){
        const seen=await page.evaluate(()=>{const bodies=flowStage.thing.model.bodies.map((b,i)=>flowStage.onBody(i));return {ways:flowStage.thing.ways?.length,small:Math.min(...bodies.map(b=>b[4])),names:[...document.querySelectorAll('.tag.body.on')].map(n=>{const r=n.getBoundingClientRect();return [n.textContent,r.left,r.top,r.right,r.bottom,bodies.some(b=>Math.hypot(Math.max(r.left-b[0],0,b[0]-r.right),Math.max(r.top-b[1],0,b[1]-r.bottom))<b[4]-1)]})}});
        assert.equal(seen.ways,8,'paths drawn');assert.ok(seen.small>=2.4,'a body '+seen.small+' px large');const over=seen.names.filter(n=>n[5]);assert.deepEqual(over,[],name+': a name lies on a body');assert.ok(seen.names.some(n=>n[0]==='Sun'),name+': the host has no name');least=Math.min(least,seen.names.length);await page.waitForTimeout(500);
      }
      assert.ok(least>=(wide?7:4),name+': only '+least+' bodies are named');ok(name+': planets go round on drawn paths with '+least+' names or more, none on a body');
      // Room for the sentence: a form goes beside it, and no part of either lies on the other.
      if(wide){
        await show({say:'A form of its own stands beside these words, however long they are, and never under them.',shape:shape({x:'2.4*a-1.2',y:'0.8*sin(6.28*b)*0.5+0.1*sin(6*a+t)',z:'0.5*cos(6.28*b)',c:'0.8'})},4);
        const free=await page.evaluate(()=>{const m=flowStage.thing,r=document.createRange();r.selectNodeContents(document.querySelector('.leaf:not(.gone) .line'));const t=r.getBoundingClientRect(),a=m.shape.aspect,ex=a>1.47?1.25:.85*a,ey=a>1.47?1.25/a:.85,q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>flowStage.onShape([x*ex,y*ey,0])),x=q.map(p=>p[0]),y=q.map(p=>p[1]);
          return {over:Math.min(...x)<t.right-6&&Math.max(...x)>t.left+6&&Math.min(...y)<t.bottom-6&&Math.max(...y)>t.top+6,box:[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)].map(Math.round),text:[t.left,t.top,t.right,t.bottom].map(Math.round)}});
        assert.ok(!free.over,'the form lies on the sentence: '+JSON.stringify(free));ok(name+': a form makes room for the sentence');
      }
      // A figure says what its numbers are of; one without names is not drawn, and the writers hear of it.
      for(const form of ['bars','rings','treemap','bubbles','radial']){
        await show({say:'Autumn is wet.',fig:{kind:'amounts',form,unit:'mm',items:[{n:'Autumn',v:320},{n:'Winter',v:210}]}},1.2);
        const said=await page.evaluate(()=>[...document.querySelectorAll('.tag.fig.on')].map(n=>{const r=n.getBoundingClientRect();return [n.textContent,r.left>=0&&r.right<=innerWidth&&r.top>=0,parseFloat(getComputedStyle(n).fontSize)]}));
        assert.ok(said.some(t=>/\bmm\b/.test(t[0])&&t[1]&&t[2]>=11),name+': '+form+' does not say its unit: '+JSON.stringify(said));
      }
      const nameless=step({fig:{kind:'amounts',form:'bars',unit:'mm',items:[{n:'',v:3},{n:'B',v:2}]}});await tell('step',nameless);
      // A sentence that stands alone goes on air with nothing beside it, and is no trouble; its late picture grows in.
      const alone=await show({say:'Nobody has photographed the sound of a bell.',alone:true,photo:undefined},.6);
      assert.ok(wrongs.some(w=>w.kind==='figure'&&w.id===nameless.id),'a figure without names was not told');assert.ok(!await page.evaluate(id=>flowLog.steps.some(s=>s.id===id),nameless.id),'a figure without names was drawn');
      assert.equal(await page.evaluate(()=>flowStage.thing.kind),'none');assert.ok(!wrongs.some(w=>w.id===alone.id),'a sentence on its own is told as left out');
      await tell('patch',{id:alone.id,patch:{alone:null,photo:photo('red'),done:true}});await page.waitForFunction(id=>flowLog.state().now===id&&flowStage.thing.kind==='photo',alone.id,{timeout:9000}).catch(()=>{throw Error(name+': the late picture of a sentence did not grow in')});
      ok(name+': figures name their unit, a nameless one is not drawn, and a sentence may stand alone until its picture comes');
      // The settings: what is remembered of the viewer. The list is a stand-in, its answers are the server's.
      const keeps={allowed:true,on:true,subjects:Array.from({length:12},(_,i)=>({subject:'Subject '+(i+1),strength:i<3?'strong':i<8?'some':'faint'}))},asked=[];
      await page.route(/\/setup$/,async q=>{const b=q.request().postDataJSON();if(b){asked.push(b);if(b.forget)keeps.subjects=keeps.subjects.filter(s=>s.subject!==b.forget);if(b.clear==='interests')keeps.subjects=[];if(typeof b.remember==='boolean')keeps.on=b.remember}const real=await q.fetch({method:'GET',postData:undefined});return q.fulfill({json:{...await real.json(),interests:keeps}})});
      await page.locator('#more').click();await page.waitForSelector('#setup .subjects li',{timeout:5000});const list=()=>page.locator('#setup .subjects li');
      assert.equal(await list().count(),8);await page.getByRole('button',{name:'4 more'}).click();assert.equal(await list().count(),12);
      const fits=await page.evaluate(()=>[...document.querySelectorAll('#setup .subjects li')].every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}));assert.ok(fits,name+': the list leaves the window');
      // By the keys: forget one, and stand where one stood though the sheet was written anew.
      await page.getByRole('button',{name:'Forget: Subject 2',exact:true}).focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('#setup .subjects li').length===11,null,{timeout:5000});
      assert.deepEqual(asked.at(-1),{forget:'Subject 2'});assert.equal(await page.evaluate(()=>document.activeElement.ariaLabel),'Forget: Subject 3','the focus is lost when the sheet is written anew');
      await page.evaluate(()=>{window.stood=document.activeElement});await page.waitForFunction(()=>!window.stood.isConnected,null,{timeout:9000});assert.equal(await page.evaluate(()=>document.activeElement.ariaLabel),'Forget: Subject 3','the focus is lost when the sheet refreshes itself');
      await page.locator('#setup .remember').getByRole('button',{name:'Off'}).click();await page.waitForSelector('#setup .subjects.resting');assert.deepEqual(asked.at(-1),{remember:false});assert.match(await page.locator('#setup .fact.off').textContent(),/Nothing is added/);
      await page.locator('#setup .remember').getByRole('button',{name:'On'}).click();await page.waitForSelector('#setup .subjects:not(.resting)');assert.deepEqual(asked.at(-1),{remember:true});
      const every=page.locator('#setup .every');await every.click();assert.equal(await every.textContent(),'Sure?');assert.equal(keeps.subjects.length,11);await every.click();await page.waitForFunction(()=>document.getElementById('setup').textContent.includes('Nothing yet.'),null,{timeout:5000});assert.deepEqual(asked.at(-1),{clear:'interests'});
      await page.keyboard.press('Escape');ok(name+': the settings show what is remembered of the viewer; one is forgotten, all are, and it is turned off and on, by the keys too');
      // A card redrawn keeps the nodes that stay the same: a button replaced between press and release would lose the click.
      const nodes=await page.evaluate(()=>{const held=[{id:'a',name:'Bread',price:3,currency:'EUR',count:1}],basket=Object.assign(()=>{},{items:held,count:t=>held.find(i=>i.id===t.id)?.count||0,less(){},clear(){},undo(){}}),back=()=>{};back.to=()=>'before';
        const s={say:'What it is.',focus:'Bread',card:{item:held[0],facts:[['Weight','1 kg']],actions:[{label:'Compare'}],ready:true}},sheet=makeSheet(s,{say:flowLanguages.en,money:v=>'€'+v,number:String,basket,press:Object.assign(()=>{},{open(){}}),back,order(){}});
        const action=sheet.box.querySelector('.actions button'),facts=sheet.box.querySelector('dl'),price=sheet.box.querySelector('.price');held[0].count=2;sheet.draw();return [sheet.box.contains(action),sheet.box.contains(facts),!sheet.box.contains(price)]});
      assert.deepEqual(nodes,[true,true,true],'a card redrawn replaces what did not change');ok(name+': a card redrawn keeps what stays the same');
      assert.deepEqual(broken,[]);await page.close();app.close();
    }
    // A film in a picture's frame: the still first, then the film's own frames; it stops with whatever stops the scene,
    // and a scene that leaves lets go of it. One that cannot be had leaves its still.
    let take=0;
    for(const [name,width,height] of process.env.FLOW_ONLY&&process.env.FLOW_ONLY!=='film'?[]:[['desktop',1440,900],['phone',390,844]]){
      const app=await start({memory:null,models,pictures,atlas,config:{}}),page=await browser.newPage({viewport:{width,height},locale:'en-GB'}),broken=[],wrongs=[],asked=[];
      page.on('pageerror',e=>broken.push(e.message));page.on('request',q=>{if(/\/film$/.test(q.url()))asked.push(q.url());if(/\/trouble$/.test(q.url())&&q.postDataJSON()?.kind==='film')wrongs.push(q.postDataJSON())});
      // The writers send no films to who wants less motion; here one comes all the same, as when the wish is made later.
      await page.route('**/viewer',q=>q.fulfill({status:204}));
      await page.goto(app.url);await page.waitForFunction(()=>window.flowStage&&!!flowLog.steps.length,null,{timeout:45000});
      const show=async()=>{const line='heron '+ ++take;await page.fill('#line',line);await page.keyboard.press('Enter');await page.waitForFunction(f=>flowLog.steps.at(-1)?.focus===f&&flowStage.thing.kind==='photo'&&!flowStage.busy,line,{timeout:30000}).catch(async()=>{throw Error(name+': the scene of a film did not come: '+JSON.stringify(await page.evaluate(()=>[flowStage.thing.kind,flowLog.steps.slice(-5).map(s=>[s.focus,s.kind,s.photo]),flowLog.said])))})};
      const middle=async()=>{const [x,y]=await page.evaluate(()=>flowStage.onPane([.35,.3]));return pixels(page,{x:Math.round(x)-6,y:Math.round(y)-6,width:12,height:12})},blue=c=>c.b>c.r*1.5&&c.b>c.g*1.5,purple=c=>c.r>.4&&c.b>.45&&c.g<.35;
      const plays=()=>page.waitForFunction(()=>flowStage.thing.reel?.share===1&&!flowLog.film().on.video.paused,null,{timeout:12000}).catch(async()=>{throw Error(name+': the film did not play: '+JSON.stringify(await page.evaluate(()=>{const f=flowLog.film(),v=f.on?.video;return [f.spoilt,v?.paused,v?.readyState,v?.currentTime,flowStage.thing.reel?.share]})))});
      // Held at the door: the still is all there is until the film's first bytes are let go.
      let open9;const gate9=new Promise(r=>{open9=r});await page.route('**/film',async q=>{await gate9;await q.continue()});
      await show();await page.waitForTimeout(1500);const first=await middle();assert.ok(blue(first)&&!await page.evaluate(()=>!!flowStage.thing.reel),'the still does not stand first: '+JSON.stringify(first));
      open9();await plays();await page.unroute('**/film');
      const seen=[];for(let i=0;i<9;i++){seen.push(await middle());await page.waitForTimeout(170)}
      const apart=(a,b)=>Math.hypot(a.r-b.r,a.g-b.g,a.b-b.b);assert.ok(purple(seen[0]),'a film does not begin at the moment of its still, its middle: '+JSON.stringify(seen[0]));assert.ok(seen.every(c=>!blue(c))&&seen.some(c=>apart(c,seen[0])>.25),'the film\'s frames do not reach the picture: '+JSON.stringify(seen));
      assert.match(await page.evaluate(()=>document.querySelector('.leaf:not(.gone) .source')?.textContent||''),/^Film: Ada Pine/);
      const made=await page.evaluate(()=>new Promise(done=>{const G=WebGL2RenderingContext.prototype,n={texImage2D:0,generateMipmap:0,texStorage2D:0,texSubImage2D:0},real={};for(const k in n){real[k]=G[k];G[k]=function(...a){n[k]++;return real[k].apply(this,a)}}setTimeout(()=>{Object.assign(G,real);done(n)},1200)}));
      assert.ok(made.texSubImage2D>4&&made.texSubImage2D<=40&&!made.texImage2D&&!made.generateMipmap&&!made.texStorage2D,'a frame of a film costs more than writing it: '+JSON.stringify(made));
      ok(name+': a film takes over from its still at the moment the still was taken, its middle, '+made.texSubImage2D+' frames written in 1.2 s and nothing made for them');
      // Stay, hold, and a hidden page stop it; it goes on after each.
      const stands=async what=>{const a=await page.evaluate(()=>[flowLog.film().on?.video.paused,flowLog.film().on?.video.currentTime]);await page.waitForTimeout(500);const b=await page.evaluate(()=>flowLog.film().on?.video.currentTime);assert.ok(a[0]===true&&a[1]===b,'the film goes on while '+what+': '+JSON.stringify([a,b]))};
      // Each on a scene of its own: one that has had its time leaves as soon as it may.
      await show();await plays();await page.locator('#pause').click();await page.waitForTimeout(200);await stands('the viewer stays');await page.locator('#pause').click();await plays();
      await show();await plays();await page.mouse.move(width/2,height*.25);await page.mouse.down();await page.waitForTimeout(600);await stands('the viewer holds the scene');await page.mouse.up();await plays();
      await show();await plays();const covered=await page.evaluate(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));return flowLog.film().on.video.paused});assert.ok(covered,'the film plays on in a hidden page');await stands('the page is hidden');
      await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});await plays();ok(name+': a film stops at once when the viewer stays, holds the scene or hides the page, and goes on after');
      // It leaves with its scene.
      await page.evaluate(()=>{window.gone9=flowLog.film().on.video});await page.fill('#line','a flat print');await page.keyboard.press('Enter');
      await page.waitForFunction(()=>flowLog.film().on?.video!==window.gone9,null,{timeout:15000});const left=await page.evaluate(()=>({src:gone9.hasAttribute('src'),state:gone9.networkState,ready:gone9.readyState,paused:gone9.paused}));
      assert.deepEqual(left,{src:false,state:0,ready:0,paused:true},'the film is not let go of when its scene leaves');ok(name+': a film is let go of when its scene leaves');
      // Two in a row: the second is loaded while the first plays, and is handed over as it is.
      {
        const from=asked.length,no=++take;await page.fill('#line','two herons '+no);await page.keyboard.press('Enter');
        const on=k=>page.waitForFunction(f=>flowLog.steps.at(-1)?.focus===f&&flowStage.thing.kind==='photo'&&!flowStage.busy,'heron '+(k+no),{timeout:40000}).catch(()=>{throw Error(name+': film scene '+k+' of two did not come')});
        await on(1000);await plays();await page.waitForFunction(()=>flowLog.film().ahead?.video.readyState>1,null,{timeout:12000}).catch(()=>{throw Error(name+': the next film is not loaded ahead')});
        const waits=await page.evaluate(()=>{const f=flowLog.film();window.one9=f.on.video;window.two9=f.ahead.video;return two9.paused&&one9!==two9});assert.ok(waits,'the film loaded ahead plays already');
        await on(2000);await plays();const over=await page.evaluate(()=>({same:flowLog.film().on.video===two9,freed:!one9.hasAttribute('src')&&one9.networkState===0&&one9.paused}));
        assert.deepEqual(over,{same:true,freed:true},'the second film was not handed over, or the first was kept');assert.equal(asked.length-from,2,'two films took '+(asked.length-from)+' requests');assert.equal(new Set(asked.slice(from)).size,2);
        ok(name+': of two films in a row the second is loaded ahead and handed over with no second request, and the first is let go of');
      }
      // Every way it can fail leaves the still, asks no second time and tells the writers once.
      for(const status of [404,502,503]){
        await page.route('**/film',q=>q.fulfill({status,contentType:'application/json',headers:status===503?{'Retry-After':'1'}:{},body:'{"film":null}'}));
        const before=wrongs.length,tries=asked.length;await show();await page.waitForTimeout(3200);const c=await middle();
        assert.ok(blue(c)&&!await page.evaluate(()=>!!flowStage.thing.reel),status+': the still is gone: '+JSON.stringify(c));assert.equal(wrongs.length-before,1,status+' was told '+(wrongs.length-before)+' times');assert.equal(asked.length-tries,1,status+': the film was asked for '+(asked.length-tries)+' times');
        await page.unroute('**/film');
      }
      // The server itself may find that it cannot be had, and takes it back.
      reel.fails=502;await show();await page.waitForTimeout(2000);const kept=await middle();reel.fails=0;assert.ok(blue(kept),'a film taken back takes its still along');ok(name+': a film that cannot be had leaves its still, is asked for once and told once');
      // Where less motion is asked for nothing is loaded: a mark, found by the keys, plays it once.
      await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(300);const none=asked.length;await show();
      await page.waitForSelector('.mark.reel.on',{timeout:6000,state:'attached'}).catch(async()=>{throw Error(name+': a film that waits has no mark: '+JSON.stringify(await page.evaluate(()=>[flowStage.thing.kind,flowStage.rest,matchMedia('(prefers-reduced-motion: reduce)').matches,[...document.querySelectorAll('.mark')].map(n=>[n.className,n.style.transform]),document.querySelector('.leaf:not(.gone)')?.textContent,flowLog.steps.slice(-2).map(s=>s.focus)])))});await page.waitForTimeout(1500);
      assert.ok(blue(await middle())&&asked.length===none&&!await page.evaluate(()=>flowLog.film().on||flowLog.film().ahead),'a film is loaded though less motion is asked for');
      if(process.env.FLOW_SHOT)await page.screenshot({path:process.env.FLOW_SHOT+name+'-mark.png'});
      await page.evaluate(()=>document.getElementById('more').focus());for(let k=0;k<12&&!await page.evaluate(()=>document.activeElement.classList.contains('reel'));k++)await page.keyboard.press('Tab');
      const mark=await page.evaluate(()=>{const n=document.activeElement,b=n.lastElementChild.getBoundingClientRect();return {is:n.classList.contains('reel'),name:n.ariaLabel,size:[b.width,b.height]}});assert.deepEqual(mark,{is:true,name:'Play the film',size:[64,64]},'the keys do not reach the mark');
      await page.keyboard.press('Enter');await plays();{const v=await page.evaluate(()=>[flowLog.film().on.video.loop,flowLog.film().on.video.currentTime]);assert.ok(!v[0]&&v[1]<1.1,'a press does not play the film once from its start: '+v)}assert.ok(!blue(await middle()));
      await page.waitForFunction(()=>!flowLog.film().on&&!flowStage.thing.reel&&document.querySelector('.mark.reel.on'),null,{timeout:8000}).catch(()=>{throw Error(name+': a film played once does not give way to its still')});assert.ok(blue(await middle()));
      ok(name+': with less motion a film waits behind a mark, loads nothing, and plays once at a press');
      assert.deepEqual(broken,[]);await page.close();app.close();
    }
    // The page tells the writers what kind of screen it is on.
    for(const [shape,options] of [['desktop',{viewport:{width:1440,height:900}}],['phone-upright',{viewport:{width:390,height:844},hasTouch:true,isMobile:true}]]){
      const app=await start({memory:null,models,pictures,atlas,config:{}}),page=await browser.newPage({...options,locale:'en-GB'}),told=page.waitForRequest(q=>q.method()==='POST'&&/\/viewer$/.test(q.url()),{timeout:20000});
      await page.goto(app.url);const body=(await told).postDataJSON();
      assert.equal(body.shape,shape);assert.ok(body.words>=8&&body.words<=22&&body.names>=3&&body.names<=16&&body.calm===false,'an odd screen was told: '+JSON.stringify(body));
      ok('the writers are told of a screen: '+JSON.stringify(body));await page.close();app.close();
    }
  }finally{await browser.close()}
  process.exit(0);
})().catch(error=>{if(Date.now()-beat>20000)slept+=Date.now()-beat;console.error('FAILED',error.message+(slept?'\nThe computer slept for '+Math.round(slept/1000)+' s during this run: run it again.':''));process.exit(1)});
