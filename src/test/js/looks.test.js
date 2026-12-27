import './home.js';
import {nowhere} from './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {quick} from './clock.js';
import {service,counting} from '../../main/js/extensions/pictures/index.js';
import {gallery,reachable} from './closing.js';
import {shownAt} from '../../main/js/core/viewer.js';
import {still} from '../../main/js/core/journey.js';
import {picturesOf} from '../../main/js/extensions/pages/drivers/open-web.js';
import {studio,row,tick} from './stand-ins.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {extensionsOf} from '../../main/js/core/extensions.js';
// How candidates are gathered and offered to Eye, on answers as the sources gave them on 24 December 2026.
const answer=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
async function fetching(reply,run){const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(String(u));return reply(new URL(String(u)))};try{return await run(seen)}finally{globalThis.fetch=real}}
const titles=l=>l.map(p=>p.title);

// First in this file: it is the one whose minute must be empty when it begins.
test('Four planets in a row cost Wikimedia the check of their sentences and no more, and the scene after them does not wait',()=>{
  const planets=['Mars','Jupiter','Saturn','Uranus'],lead=n=>'https://upload.wikimedia.org/wikipedia/commons/a/ab/'+n+'.jpg';
  const reply=u=>{
    if(u.host==='images-api.nasa.gov'){const n=u.searchParams.get('q').split(' ')[0];return answer({collection:{items:['storm','clouds','rings','moons'].map(k=>({data:[{title:n+' '+k,nasa_id:n+k,center:'JPL'}],links:[{rel:'preview',href:'https://images-assets.nasa.gov/image/'+n+k+'/'+n+k+'~thumb.jpg',width:640,height:400},{rel:'canonical',href:'https://images-assets.nasa.gov/image/'+n+k+'/'+n+k+'~orig.jpg',width:2400,height:1500,size:9e5}]}))}})}
    const asked=(u.searchParams.get('titles')||'').split('|');return answer({query:{pages:Object.fromEntries(asked.filter(t=>!t.startsWith('File:')).map((t,i)=>[i,{pageid:10+i,title:t,extract:t+' is a planet.',description:'Planet of the Sun',pageimage:t+'.jpg',images:[{title:'File:'+t+'.jpg'},{title:'File:'+t+' other.jpg'}],original:{source:lead(t),width:2000,height:1500}}]))}});
  };
  return fetching(reply,async seen=>{
    const g=gallery({book:nowhere,fresh:true,count:false}),toWikimedia=()=>seen.filter(u=>/wiki(p|m)edia\.org\/w\//.test(u)).length,looks=[];let n=0;
    for(const see of planets){
      const s=studio({async hand(r,send){if(r.viewerSays)send(row({see,wiki:see,from:'nasa',say:'A planet of its own.'}))},async mind(){},async eye(r,send){looks.push(JSON.parse(r[0].text).titles);send('{"pick":0,"true":"unclear"}\n');await new Promise(()=>{})}},{...g,close(){},file:async x=>'/tmp/'+x.id,size:()=>({w:1600,h:1100})});
      const c=s.open({});c.connect('en');await tick(10);c.say('go').catch(()=>{});for(let i=0;i<600&&looks.length<=n;i++)await tick(10);n++;
      assert.match(looks.at(-1)[0],new RegExp('^1: '+see+': '+see));assert.equal(toWikimedia(),n,see+': one question, the check of its sentence');c.close();
    }
    const t=Date.now();assert.ok(await g.article('Lisbon',undefined,1));assert.ok(Date.now()-t<3000,'the next scene is answered at once');assert.equal(toWikimedia(),5);
    assert.equal(await g.lead('Neptune','Mars',undefined,1),null,'an article about something else lends no picture');
  });
});
test('NASA: a kind goes with a name of several things, the subject\'s own come first, only listed copies are fetched',()=>{
  const item=(id,title,keywords,...links)=>({data:[{title,nasa_id:id,center:'JPL',keywords}],links:links.map(([kind,w,h])=>({href:'https://images-assets.nasa.gov/image/'+id+'/'+id+'~'+kind,rel:/^thumb/.test(kind)?'preview':/^orig/.test(kind)?'canonical':'alternate',...(w?{width:w,height:h,size:9e5}:{})}))});
  const many=[item('kraft','Christopher Kraft, flight director',['Mercury'],['thumb.jpg',640,480],['orig.jpg',3000,2400]),item('limb','Mercury Colorful Limb',['Mercury','MESSENGER'],['thumb.jpg',640,360],['orig.jpg',1920,1080]),
    item('map','Map of Mercury Surface',['Mercury'],['thumb.jpg',640,360],['orig.jpg',1920,1080]),item('patch','STS Mercury',['Insignia','Crew Patch'],['thumb.jpg',640,640],['large.jpg',1920,1920]),
    item('edge','On the Edge of Mercury',['mercury','planet'],['small.jpg',637,640],['thumb.jpg',637,640],['orig.jpg']),item('png','Terminator View of Mercury',['mercury'],['thumb.jpg',502,512],['orig.png']),item('gone','Mercury unseen',['mercury'],['small.jpg',637,640],['thumb.jpg',637,640])];
  return fetching(()=>answer({collection:{items:many}}),async seen=>{
    const g=gallery({book:nowhere,fresh:true,count:false}),l=await g.house('nasa','Mercury',undefined,1,'Mercury (planet)');
    assert.equal(new URL(seen[0]).searchParams.get('q'),'Mercury planet');assert.equal(seen.length,1);
    assert.deepEqual(titles(l),['Mercury Colorful Limb','Christopher Kraft, flight director','On the Edge of Mercury','Terminator View of Mercury']);
    assert.deepEqual(l.map(p=>p.url.split('~')[1]),['orig.jpg','orig.jpg','orig.jpg','orig.png'],'no copy is guessed that the archive does not list');
    await g.house('nasa','Mercury limb',undefined,1,'Mercury (planet)');assert.equal(new URL(seen[1]).searchParams.get('q'),'Mercury limb','several words say it themselves');
  });
});

// The encyclopedia with its articles, and the archive with its files, in one stand-in.
const file=(name,cats,w=3000,h=2000)=>({title:'File:'+name,imagerepository:'shared',imageinfo:[{width:w,height:h,mime:'image/jpeg',url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/'+name.replace(/ /g,'_'),descriptionurl:'https://commons.wikimedia.org/wiki/File:'+name.replace(/ /g,'_'),extmetadata:{Artist:{value:'A'},LicenseShortName:{value:'CC0'},Categories:{value:cats}}}]});
const files=[file('Neptune Full.jpg','Neptune'),file('Neptune clouds.jpg','Photos of Neptune'),file('Pluto in True Color.jpg','Photos of Pluto'),file('MVIC sunset scan of Pluto.jpg','Pluto'),file('Crab Nebula.jpg','Images with annotations|Hubble images of nebulae'),
  file('Belt positions.jpg','PNG created with Matplotlib|Asteroid belt'),file('Old belt.jpg','Asteroid belt|Solar System diagrams'),file('Ceres.jpg','Asteroid belt'),file('Vesta.jpg','Asteroid belt')];
const page=(id,title,extract,images,description='')=>({pageid:id,title,extract,description,pageimage:images[0].replace(/ /g,'_'),images:images.map(i=>({title:'File:'+i}))});
const articles=[page(1,'Neptune','Neptune is the eighth planet from the Sun.',['Neptune Full.jpg','Neptune clouds.jpg','Crab Nebula.jpg'],'Eighth planet from the Sun'),page(2,'Pluto','Pluto is a dwarf planet beyond the orbit of Neptune.',['Pluto in True Color.jpg','MVIC sunset scan of Pluto.jpg','Crab Nebula.jpg']),
  page(3,'Asteroid belt','The asteroid belt is a region of the Solar System (not a planet).',['Belt positions.jpg','Old belt.jpg','Crab Nebula.jpg','Ceres.jpg','Vesta.jpg'])];
const wikimedia=u=>{const q=u.searchParams,asked=(q.get('titles')||'').split('|').map(t=>t.toLowerCase()),pages=[...articles,...files].filter(p=>asked.includes(p.title.toLowerCase()));return answer({query:{pages:Object.fromEntries((q.get('generator')?[]:pages).map((p,i)=>[i,p]))}})};
test('An article about something else gives only what names the subject; the boxes at its foot and drawings of numbers are left out',()=>fetching(wikimedia,async()=>{
  const g=gallery({book:nowhere,fresh:true,count:false,reach:reachable()});
  assert.deepEqual(titles(await g.search('Neptune',undefined,1,'Pluto')).sort(),['Neptune Full','Neptune clouds']);
  assert.deepEqual(titles(await g.search('Pluto',undefined,1,'Pluto')).sort(),['MVIC sunset scan of Pluto','Pluto in True Color']);
  assert.deepEqual(titles(await g.search('Asteroid belt',undefined,1,'Asteroid belt')).sort(),['Ceres','Vesta']);
}));
test('A one-word name goes to the archive with the kind its article carries',()=>fetching(wikimedia,async seen=>{
  const g=gallery({book:nowhere,fresh:true,count:false,reach:reachable()});await g.search('Java',undefined,1,'Java (programming language)');
  const asked=seen.map(u=>new URL(u).searchParams.get('gsrsearch')).filter(Boolean);assert.ok(asked.some(q=>q.startsWith('Java programming language ')),asked.join(' / '));
  assert.ok(!seen.some(u=>(new URL(u).searchParams.get('titles')||'').split('|').includes('Java')),'the bare name costs no question of its own');
}));

const p=(id,title,more={})=>({id,url:'https://a.example/'+id,title,author:'A '+id,...more});
async function play(one,pictures,pick,{sizes=()=>({w:1600,h:1100})}={}){
  const looked=[],asked=[],s=studio({async hand(r,send){if(r.viewerSays)send(row(one))},async mind(){},async eye(r,send){const q=JSON.parse(r[0].text),t=q.titles.map(t=>t.slice(3).split(' - ')[0]);looked.push(t);send(JSON.stringify({pick:pick(t),true:'unclear'})+'\n')}},
    {file:async x=>'/tmp/'+x.id,size:sizes,share:x=>({...x}),...pictures,search:async q=>{asked.push(q);return pictures.search(q)},nearest:async q=>{asked.push('nearest '+q);return pictures.nearest?.(q)||[]}});
  const c=s.open({});try{c.connect('en');await tick(10);await c.say('go');await tick(150);return {looked,asked,step:c.snapshot().steps.find(x=>x.era===2)}}finally{c.close()}
}
test('One series is one candidate, and the article\'s own picture stands beside NASA from the first look; the rest is asked after an empty one',async()=>{
  const series=[1,2,3,4,5,6].map(n=>p('c'+n,'Mars Celebration',{author:'NASA/Bill Ingalls',sure:true})).concat(p('v','Valley on Mars',{sure:true})),scene={see:'Mars',wiki:'Mars',from:'nasa',say:'The red planet.'};
  const around={house:async()=>series,lead:async()=>p('m','Mars from orbit',{sure:true}),search:async()=>[p('n','Mars dust storm',{sure:true})]};
  let r=await play(scene,around,t=>t.indexOf('Mars from orbit')+1);
  assert.deepEqual(r.looked,[['Mars from orbit','Mars Celebration','Valley on Mars']]);assert.equal(r.step.photo.id,'m');assert.deepEqual(r.asked,[]);
  r=await play(scene,around,t=>t.indexOf('Mars dust storm')+1);assert.equal(r.looked.length,2);assert.equal(r.step.photo.id,'n');assert.deepEqual(r.asked,['Mars']);
  // A naturalist's photographs carry the species' name, each by another person: they are different pictures.
  const cats=await play({see:'Snow Leopard',from:'nature',say:'It climbs.'},{house:async()=>[1,2,3].map(n=>p('s'+n,'Snow Leopard')),search:async()=>[]},()=>2);assert.equal(cats.looked[0].length,3);
});
test('After two empty looks only something wider or the open web is asked; what was refused does not come back as its sibling',async()=>{
  const all=['a','b','c','d','e','f','g','h','i'].map(x=>p(x,'Belt '+x.repeat(4),{sure:true}));
  let r=await play({see:'asteroid belt',say:'Rubble.'},{search:async()=>all,nearest:async()=>[p('z','Belt far',{sure:true})]},()=>0);
  assert.equal(r.looked.length,2,JSON.stringify(r.looked));assert.equal(new Set(r.looked.flat()).size,r.looked.flat().length);assert.equal(r.step.photo??null,null);assert.ok(r.step.form,'a form stands instead');
  r=await play({see:'asteroid belt',or:'asteroid',say:'Rubble.'},{search:async q=>q==='asteroid'?[p('v','Vesta',{sure:true})]:all,nearest:async()=>[]},t=>t.indexOf('Vesta')+1);
  assert.equal(r.step.photo.id,'v');assert.equal(r.looked.length,3);
  r=await play({see:'mars',say:'Red.'},{search:async()=>[p('x1','Mars Party 1',{author:'N'})],nearest:async()=>[p('x2','Mars Party 2',{author:'N'}),p('y','Mars globe')]},t=>t.indexOf('Mars globe')+1);
  assert.deepEqual(r.looked,[['Mars Party 1','Mars globe']],'one series and too few others: the next source is asked at once');
});

const alt='See Explanation. Clicking on the picture will download the highest resolution version available.';
const apod=(n,more='')=>'<html><head><title>APOD: Mars '+n+'</title></head><body><center><a href="image/2609/mars'+n+'_big.jpg"><IMG SRC="image/2609/mars'+n+'_1024.jpg" alt="'+alt+'"></a></center>'+more+'</body></html>';
test('A picture in a link to an image file is taken from that file; words about the click, or the same on several pictures, are no title',()=>{
  const at='https://apod.example.org/apod/ap1.html',base='https://apod.example.org/apod/image/2609/';
  assert.deepEqual(picturesOf(apod(1),at),[['',base+'mars1_big.jpg',undefined,false,base+'mars1_1024.jpg']]);
  const [plain,wiki,archive]=picturesOf('<a href="/gallery"><img src="a.jpg" alt="A heron"></a><a href="/wiki/File:B.jpg"><img src="b.jpg" alt="A boat"></a><a href="https://upload.wikimedia.org/wikipedia/commons/a/ab/C.jpg"><img src="c.jpg" alt="A cat"></a>','https://x.example.org/');
  assert.deepEqual([plain[1],plain[2],plain.length],['https://x.example.org/a.jpg','https://x.example.org/gallery',3]);assert.equal(wiki[1],'https://x.example.org/b.jpg');assert.equal(archive[1],'https://x.example.org/c.jpg');
  const shots=picturesOf('<figure><img src="a.jpg" alt="Photo"><figcaption>The north pole</figcaption></figure><figure><img src="b.jpg" alt="Photo"></figure><img src="c.jpg" alt="Crater">','https://x.example.org/');
  assert.deepEqual(shots.map(s=>s[0]),['The north pole','','Crater']);
});
test('The large file of a page goes by the rules of the open web, and the copy the page shows stands behind it',async()=>{
  const g=gallery({book:nowhere,fresh:true,count:false,guest:async u=>{if(/big/.test(u))throw Error('This page is too large');return {data:Buffer.from(u),type:'image/jpeg'}}});
  const got=await g.file({id:'guest1',guest:true,url:'https://apod.example.org/looks_big.jpg',less:'https://apod.example.org/looks_1024.jpg',title:'x'});assert.ok(got);
  assert.throws(()=>g.adopt({id:'guest2',guest:true,url:'https://127.0.0.1/x_big.jpg'}),/open web/);
});
test('Words that stand by the pictures of several pages name none of them: each is called by its page',async()=>{
  const reach=configure({wikipedia:false}),extensions=extensionsOf(reach),serve=extensions.serve;extensions.guests=id=>id==='pages'?['stand-in']:[];
  extensions.serve=async(id,key,...rest)=>id==='pages'?{by:{name:'stand-in'},value:{title:'Mars '+(key.at(-1)==='1'?'in June':'in autumn'),about:'',text:'Words.',links:[],numbers:[],pictures:[['NASA image',key+'/a.jpg']]}}:serve?.(id,key,...rest);
  const looked=[],s=studio({async hand(r,send){if(r.viewerSays)send(row({see:'Mars loop',from:'web',say:'It turns back.'}))},async mind(){},async 'scout'(r,send){send('{"pages":[["one","https://a.example.org/1"],["two","https://b.example.org/2"]]}\n')},
    async eye(r,send){looked.push(JSON.parse(r[0].text).titles);send('{"pick":1,"true":"unclear"}\n')}},{file:async x=>'/tmp/'+x.id,size:()=>({w:1600,h:1100}),share:x=>({...x})});
  const c=s.open({reach,extensions});try{c.connect('en');await tick(10);await c.say('go');await tick(150);assert.deepEqual(looked[0]?.map(t=>t.replace(/ \(.*/,'')),['1: Mars in June','2: Mars in autumn'])}finally{c.close()}
});
test('What Eye marks as drawn is called an illustration on the page and in a saved journey, never a photograph',async()=>{
  const main=new URL('../../main/webapp/',import.meta.url),read=f=>fs.readFileSync(new URL(f,main),'utf8'),page={};new Function('self',read('languages.js'))(page);
  const source=read('words.js'),from=source.indexOf('  const homes='),body=source.slice(from,source.indexOf('  function credited(',from)),creditOf=new Function('say','edited',body+';return creditOf')(page.flowLanguages.en,()=>false);
  for(const [mark,drawn,says] of [[true,true,'Illustration: Ada, CC0'],[false,undefined,'Photo: Ada, CC0'],['true',undefined,'Photo: Ada, CC0'],[undefined,undefined,'Photo: Ada, CC0']]){
    const s=studio({async hand(r,send){if(r.viewerSays)send(row({see:'black hole',say:'Light bends.'}))},async mind(){},async eye(r,send){send(JSON.stringify({pick:1,true:'unclear',drawn:mark})+'\n')}},{search:async()=>[p('hole','A black hole',{author:'Ada',license:'CC0'})],file:async()=>'/tmp/hole',size:()=>({w:1600,h:1100}),share:x=>({...x})});
    const c=s.open({});let step;try{c.connect('en');await tick(10);await c.say('go');await tick(80);step=c.snapshot().steps.find(x=>x.era===2)}finally{c.close()}
    assert.equal(step.photo.drawn,drawn,String(mark));assert.equal(creditOf(step.photo),says);assert.equal(creditOf(still(step).photo),says,'a saved journey says the same');
  }
  assert.equal(creditOf({guest:true,drawn:true,href:'https://esa.example/x'}),'Illustration: '+page.flowLanguages.en.unsigned+', via esa.example');assert.equal(creditOf({guest:true,href:'https://esa.example/x'}),'via esa.example');
  assert.equal(creditOf({work:true,author:'Hokusai',drawn:true}),'Hokusai','a work of art is credited to its maker');
});
test('A limit holds over any sixty seconds, also after a restart, and a pause that was asked for is added to it',async()=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'asked-')),times=[];let refuse=false;counting(dir);
  try{await quick(()=>fetching(()=>{times.push(Date.now());return refuse?new Response('',{status:429,headers:{'retry-after':'5'}}):answer({ok:1})},async()=>{
    const line=()=>service('Sliding',0,undefined,()=>3,{shared:true}),ask=(s,from,n)=>Promise.all(Array.from({length:n},(_,i)=>s('https://a.example/'+(from+i),undefined,0)));
    await ask(line(),0,2);await new Promise(r=>setTimeout(r,50000));await ask(line(),10,5);await ask(line(),20,3);
    for(const t of times)assert.ok(times.filter(x=>x>=t&&x<t+60000).length<=3,'more than three within a minute');
    refuse=true;const again=line();await assert.rejects(again('https://a.example/no',undefined,0),/429/);refuse=false;const at=times.at(-1);await line()('https://a.example/yes',undefined,0);assert.ok(times.at(-1)-at>=45000);
    for(const t of times)assert.ok(times.filter(x=>x>=t&&x<t+60000).length<=3);
  }))}finally{counting(null);fs.rmSync(dir,{recursive:true,force:true})}
});
// Seven scenes about two cats, written at once, as in the play of 25 December 2026: every article picture had been shown.
async function cats(rows,pictures,{eye=()=>1,screen='desktop',more={}}={}){
  const looks=[],asked=[],s=studio({async hand(r,send){if(r.viewerSays)for(const x of rows)send(row(x))},async mind(){},async eye(r,send){const q=JSON.parse(r[0].text);looks.push([q.subject,q.titles.map(t=>t.slice(3).split(' - ')[0])]);await tick(15);send(JSON.stringify({pick:eye(q),shows:'yes',part:[400,400,200,200],true:'unclear'})+'\n')},
    async closer(r,send){send('{"name":"tail","say":"x","box":[400,400,250,250]}\n')}},
    {file:async x=>'/tmp/'+x.id,size:()=>({w:1920,h:1900}),sharp:async()=>({w:1920,h:1900}),address:id=>({id,url:id}),share:x=>({...x}),creature:async w=>({Leopard:'Panthera pardus',Jaguar:'Panthera onca'})[w]||null,
      ...pictures,search:async(q,...a)=>{asked.push('usual '+q);return pictures.search?.(q,...a)||[]},house:async(n,q)=>{asked.push(n+' '+q);return pictures.house?.(n,q)||[]},nearest:async q=>{asked.push('nearest '+q);return pictures.nearest?.(q)||[]}});
  const c=s.open({debug:!!more.debug});try{c.connect('en');if(screen)c.viewer({shape:screen});await tick(10);await c.say('compare');for(let i=0;i<200&&!c.snapshot().steps.filter(x=>x.era===2).every(x=>x.done&&x.photo!==undefined);i++)await tick(10);await tick(120);return {looks,asked,steps:c.snapshot().steps.filter(x=>x.era===2),events:s.events}}finally{c.close()}
}
const herd=(n,k=14)=>Array.from({length:k},(_,i)=>p(n[0]+i,n,{author:'Person '+i+' of '+n,sure:true})),lead=n=>p(n+'-lead',n+' of the article',{sure:true});
test('Every scene about an animal is offered pictures this stream has not shown: the naturalists\' first, no part of an old one',async()=>{
  const r=await cats([['Leopard','Leopard'],['jaguar rosettes','Jaguar'],['jaguar head','Jaguar'],['jaguar profile','Jaguar'],['leopard tail','Leopard'],['leopard in tree','Leopard'],['leopard face','Leopard']].map(([see,wiki])=>({see,wiki})),
    {house:(n,q)=>herd(q),search:q=>[lead(/leopard/i.test(q)?'Leopard':'Jaguar')]});
  const ids=r.steps.map(x=>x.photo?.id);assert.equal(r.steps.length,7);assert.ok(ids.every(Boolean),ids.join());assert.equal(new Set(ids).size,7,ids.join());assert.ok(!r.steps.some(x=>x.photo.crop));
  for(const [see,titles] of r.looks)assert.equal(titles.length,3,see);assert.ok(!r.asked.some(a=>/^nearest/.test(a)));
  // Two by each person, one of them larger: the larger one that another scene has before it takes no free one's place.
  const pairs=n=>Array.from({length:14},(_,i)=>p(n[0]+i,n,{author:'Person '+(i>>1)+' of '+n,sure:true,px:{w:i%2?2000:4000,h:1500}}));
  const twice=await cats(['tail','face','in tree','paw'].map(x=>({see:'leopard '+x,wiki:'Leopard'})),{house:(n,q)=>pairs(q)});assert.equal(twice.looks.length,4,'nobody chose what another had: '+twice.looks.length);assert.equal(new Set(twice.steps.map(x=>x.photo?.id)).size,4);
  // Little is left of the shared minute: what costs it nothing is all that is asked.
  const poor=await cats([{see:'leopard tail',wiki:'Leopard'}],{house:(n,q)=>herd(q),short:()=>true});assert.deepEqual(poor.asked,['nature Leopard']);
  const thing=await cats([{see:'sextant arc',wiki:'Sextant'}],{search:()=>[p('a','Sextant'),p('b','Sextant arc')],nearest:()=>[p('c','Old sextant'),p('d','Sextant mirror')]});
  assert.deepEqual(thing.asked,['usual sextant arc','nearest sextant arc']);assert.equal(thing.looks[0][1].length,3,'two are no choice: the next question is asked before the first look');
});
test('A part of a picture already shown comes only when nothing fresh is there, and only as sharp as the screen draws it',async()=>{
  const rows=[{see:'Leopard',wiki:'Leopard'},{see:'leopard tail',wiki:'Leopard'}],only={search:()=>[lead('Leopard')]};
  let r=await cats(rows,only);assert.equal(r.steps[1].photo??null,null,'1920 px of a whole picture hold no part for a dense desktop');
  r=await cats(rows,{...only,sharp:async()=>({w:8000,h:7900})});assert.ok(r.steps[1].photo.crop,'nothing else is there and it is sharp');const [,,w,h]=r.steps[1].photo.crop;assert.ok(Math.max(w*8000,h*7900)>=1600,'as many pixels as are drawn: '+w*8000);
  r=await cats(rows,{search:q=>[lead('Leopard')],nearest:()=>[p('n','Leopard asleep')],sharp:async()=>({w:8000,h:7900})});assert.equal(r.steps[1].photo.id,'n');assert.equal(r.steps[1].photo.crop,undefined);
  assert.equal(shownAt('desktop',1.6),2477);assert.equal(shownAt('desktop',1),1620);assert.equal(shownAt('phone, upright',1),1290);assert.equal(shownAt(undefined,1),undefined);
});
test('Two animals are two things: the pair comes from the naturalists without waiting, and a "same" that contradicts itself is left out',async()=>{
  for(const [same,wiki,sent] of [[false,'Jaguar',false],[true,'Jaguar',undefined],[true,'Leopard',true],[undefined,'Jaguar',undefined]]){
    const r=await cats([{see:'Leopard',wiki:'Leopard',versus:{see:'Jaguar',wiki,labels:['leopard','jaguar'],same}}],{house:(n,q)=>q==='Jaguar'||wiki==='Leopard'&&q==='Leopard'?herd(q==='Jaguar'?'Jaguar':'Cat'):herd(q),search:()=>wiki==='Leopard'?[]:new Promise(()=>{})}),v=r.steps[0].versus;
    assert.ok(v,String(same)+wiki);assert.equal(v.same,sent);const patch=r.events.find(([e,d])=>e==='patch'&&d.patch.photo)[1].patch;assert.ok(patch.versus,'both in one patch');
  }
});
test('A creature is asked for by the scientific name its article gives, once for all its scenes',()=>fetching(u=>/inaturalist/.test(u.host)?answer({results:[1,2,3].map(i=>({uri:'https://www.inaturalist.org/observations/'+i,taxon:{name:'Panthera pardus',preferred_common_name:'Leopard'},photos:[{url:'https://inaturalist-open-data.s3.amazonaws.com/photos/'+i+'/square.jpg',license_code:'cc-by',attribution:'(c) P'+i+', x',original_dimensions:{width:2000,height:1500}}]}))})
  :answer({query:{pages:{1:{pageid:1,title:'Leopard',extract:'The leopard (Panthera pardus) is a large cat.'}}}}),async seen=>{
  const g=gallery({book:nowhere,fresh:true,count:false,reach:reachable()}),l=await Promise.all(['leopard tail','leopard in tree'].map(q=>g.house('nature',q,undefined,1,'Leopard')));
  assert.deepEqual(l.map(x=>x.length),[3,3]);const asked=seen.filter(u=>/inaturalist/.test(u));assert.equal(asked.length,1);assert.equal(new URL(asked[0]).searchParams.get('taxon_name'),'Panthera pardus');assert.equal(await g.creature('Leopard'),'Panthera pardus');
}));
