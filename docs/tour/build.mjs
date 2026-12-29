// The site under docs/, in one command. Nothing here is a mock-up: every page is a journey saved by the product.
//   node docs/tour/build.mjs            the journeys that are there, put into the pages of this version and told in every
//                                       language of the page, the tour from words.mjs and the demos from demos.mjs, and
//                                       credits.md; offline, a second or two
//   node docs/tour/build.mjs --play     first plays the first steps anew through the product (needs Chrome and the
//                                       network, about five minutes); --play review plays all it can do (about ten);
//                                       --home <folder> names its data folder
//   node docs/tour/build.mjs --keep <saved.html> <name> [--without 3,5]   first puts a saved journey under
//                                       docs/journeys/<name>.html; a demo may leave scenes out, by their numbers, and is
//                                       otherwise as it was played in English: no sentence and no picture of it is
//                                       changed. Its other languages are translations written for the site: a new demo
//                                       needs its words in demos.mjs, and the build names each that is missing
import fs from 'node:fs';
import os from 'node:os';
import {join,posix} from 'node:path';
import {pathToFileURL} from 'node:url';
import {retold} from '../../src/main/js/core/journey.js';
import {reading} from '../../src/main/js/core/viewer.js';
import {read} from './page.mjs';
import {words} from './words.mjs';
import {words as demoWords} from './demos.mjs';
import {chapters,review} from './scenes.mjs';
const docs=join(import.meta.dirname,'..'),tour=join(docs,'index.html'),shelf=join(docs,'journeys');
const heldIn=html=>JSON.parse(/<script>window\.FLOW_JOURNEY=([^]*?)<\/script>/.exec(html)[1]);
const holding=(html,data)=>html.replace(/<script>window\.FLOW_JOURNEY=[^]*?<\/script>/,()=>'<script>window.FLOW_JOURNEY='+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>');
// What may stand here: works of the public domain and those free to share and change, with their maker named.
export const free=license=>/^(public domain|pd\b|cc0|no restrictions|nasa$|cc[ -]by(?:[ -]sa)?(?: \d(?:\.\d)?)?(?: [a-z]{2,3})?$)/i.test(String(license||'').trim());
// A journey as docs/ has it: its file, its name, and what it holds.
export const journeys=()=>[['index.html',tour],...fs.existsSync(shelf)?fs.readdirSync(shelf).filter(n=>n.endsWith('.html')&&n!=='index.html').sort().map(n=>['journeys/'+n,join(shelf,n)]):[]]
  .filter(([,file])=>fs.existsSync(file)).map(([name,file])=>({name,file,html:fs.readFileSync(file,'utf8')})).map(j=>({...j,data:heldIn(j.html)}));
// A work of art is credited by its article, which names the maker and no licence. These makers are long dead: their works are
// in the public domain everywhere.
const died={'Pieter Bruegel the Elder':1569,'Katsushika Hokusai':1849,'Hokusai':1849,'Vincent van Gogh':1890};
const licenceOf=p=>p.license||(died[p.author]?'public domain (the maker died in '+died[p.author]+')':'');
// Prints that came from a museum's own page, which gives no terms a program could read: what stands on it (read 2026-12-24).
const terms={'https://www.fujibi.or.jp/en/collection/artwork/06152/':'CC0','https://www.fujibi.or.jp/en/collection/artwork/06206/':'CC0','https://www.fujibi.or.jp/en/collection/artwork/06265/':'CC0',
  'https://clevelandart.org/art/1940.1002':'CC0','https://collections.lacma.org/object/79485':'Public domain'};
// Credit lines requested on the source pages. Keep these with the demo, outside the player.
const byline=new Map([
  ['https://commons.wikimedia.org/wiki/File:Long_Room_Interior,_Trinity_College_Dublin,_Ireland_-_Diliff.jpg','DAVID ILIFF'],
  ['https://commons.wikimedia.org/wiki/File:Aerial_photograph_60D_2012_05_13_8760_DxO_retusche.jpg','Walter Rademacher / Wikipedia · Lämpel']
]);
function licenceUrl(label){
  if(/^CC0$/i.test(label))return 'https://creativecommons.org/publicdomain/zero/1.0/';
  const m=/^CC[ -](BY(?:[ -]SA)?) ([1-4]\.0|2\.5)(?: ([a-z]{2,3}))?$/i.exec(label);
  if(!m)return;
  return 'https://creativecommons.org/licenses/'+m[1].toLowerCase().replace(' ','-')+'/'+m[2]+'/'+(m[3]?m[3].toLowerCase()+'/':'');
}
// Apply corrections on every rebuild, including both sides of comparisons, before retold seals the scripts.
export function credited(html){
  const data=heldIn(html);
  for(const s of data.steps)for(const p of [s.photo,s.versus?.photo]){
    if(!p)continue;
    if(Object.hasOwn(terms,p.href)){p.author='Katsushika Hokusai';p.license=terms[p.href]}
    if(byline.has(p.href))p.author=byline.get(p.href);
    // iNaturalist returns bare codes. Its app/models/shared/license_module.rb maps both to 4.0.
    if(/^https:\/\/www\.inaturalist\.org\/observations\/\d+$/.test(p.href)&&/^CC BY(?:-SA)?$/.test(p.license))p.license+=' 4.0';
    p.licenseHref=licenceUrl(p.license);
    if(p.licenseHref&&p.license!=='CC0')p.adapted=true;
  }
  return holding(html,data);
}
const cell=t=>String(t||'').replace(/\s+/g,' ').replace(/([|\\<>[\]])/g,'\\$1').trim();
export function credits(all){
  const out=['# Credits','','The demos and their previews resize, crop and compress images. Some scenes separate the image into layers for motion or add labels. Adapted images are shared under the licence linked for each original. The project’s MIT licence covers the code.',
    '','The aerial photograph in *All it can do* includes retouching by Lämpel. The links below identify the source versions, including any earlier edits.'],barred=[];
  for(const {name,data} of all){
    out.push('','## ['+cell(data.title)+']('+name+')');
    const seen=new Set(),maps=new Set(),head=out.length;
    for(const s of data.steps){
      if(s.atlas||s.map||s.fig?.kind==='network'||s.shape?.credit)maps.add(1);
      for(const p of [s.photo,s.versus?.photo])if(p&&!seen.has(p.id)){
        seen.add(p.id);
        // The logo is the project's own.
        if(out.length===head)out.push('','| Scene | Picture | Author | Licence |','| --- | --- | --- | --- |');
        if(p.own&&!p.author&&!p.license){out.push('| '+cell(s.focus)+' | The logo of aimmerse | aimmerse | the project’s own |');continue}
        const label=cell(p.license==='NASA'?'public domain (NASA)':licenceOf(p)),url=licenceUrl(p.license);
        const incomplete=/^cc[ -]by/i.test(p.license)&&(!url||url!==p.licenseHref||!p.author?.trim());
        if(incomplete||!(free(p.license)||(!p.license&&died[p.author]))||!p.href)barred.push(name+', '+s.focus+': '+(p.title||p.id)+' ('+(p.license||'no licence')+', '+(p.href||'no page')+')');
        out.push('| '+cell(s.focus)+' | ['+cell(p.title||'untitled')+']('+encodeURI(decodeURI(p.href||''))+') | '+cell(p.author||'unknown')+' | '+(url?'['+label+']('+url+')':label)+' |');
      }
    }
    // Goods on a shelf are a shop's own, shown as its public catalogue gave them: they are named with the shop, and no
    // free licence covers them.
    const shops=[...new Set(data.steps.filter(s=>s.things?.length&&s.source?.title).map(s=>s.source.title))];
    if(shops.length)out.push('','The goods of this journey are those of '+shops.map(cell).join(', ')+', as its public catalogue listed them on the day the journey was played. Their names, prices and photographs are the shop’s own: no free licence covers them, and neither does the project’s.');
  }
  // The moving picture of README.md is no page of the site: its photograph (gif.mjs) is named here.
  out.push('','The moving picture of the README: [Common kingfisher on a branch 01](https://commons.wikimedia.org/wiki/File:Common_kingfisher_on_a_branch_01.jpg) by Alexis LOURS, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), taken apart into layers and set in motion; [The Kingfisher](https://en.wikipedia.org/wiki/The_Kingfisher_(Van_Gogh)) by Vincent van Gogh, and [Fine Wind, Clear Morning](https://en.wikipedia.org/wiki/Fine_Wind,_Clear_Morning) and [The Great Wave off Kanagawa](https://en.wikipedia.org/wiki/The_Great_Wave_off_Kanagawa) by Katsushika Hokusai, all three in the public domain.');
  out.push('','Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License. Map tiles by [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://openmaptiles.org). Data from the [World Bank](https://data.worldbank.org), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The logo is the project’s own.','');
  return {text:out.join('\n'),barred};
}
// A saved journey without some of its scenes, and without the pictures that only they showed.
export function without(html,numbers){
  const data=heldIn(html),gone=data.steps.filter((s,i)=>numbers.includes(i+1)),steps=data.steps.filter(s=>!gone.includes(s)),told=JSON.stringify(steps);
  if(gone.includes(data.steps[0]))steps[0].question??=data.steps[0].question;
  const used=o=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>told.includes(JSON.stringify(k.split('|')[0]))));
  return holding(html,{...data,steps,photos:used(data.photos),masks:used(data.masks),depths:used(data.depths)});
}
// The ways onward of a scene, as scenes.mjs has them. While a scene is played the channel keeps two of a writer's at
// most; a page of the site may lead to more (its last scene, to every other journey), so each scene gets all of its own here.
// A page of the site is named there by its path from the first page, and is led to by the way from the page that names it
// ("name", as journeys() gives it): the site has no address of its own, and works wherever it is put, also from a folder.
const abroad=href=>/^[a-z][\w+.-]*:|^\/\//i.test(href||'');
export function offered(html,scenes,name='index.html'){
  const data=heldIn(html);if(data.steps.length!==scenes.length)throw Error('The page has '+data.steps.length+' scenes and scenes.mjs '+scenes.length);
  const way=to=>abroad(to)?to:posix.relative(posix.dirname(name),to);
  data.steps.forEach((s,i)=>{const ways=(scenes[i].links||[]).map(([label,href])=>({label,href:way(href)}));if(ways.length)s.offers=ways;else delete s.offers});
  return holding(html,data);
}
// The pages of the site are there to show what moves: they say so (motion), and the page then moves in full also where
// the system asks for less, until the viewer asks for less on the page itself (stage.js, flowCalm).
// (Before the page is told in its languages: that step seals the page, and what is written into it afterwards the browser refuses.)
export function moving(html){const data=heldIn(html);return data.motion==='full'?html:holding(html,{...data,motion:'full'})}
// A saved journey is named by its first scene. All it can do has a name of its own, the one its links carry, and so has
// a journey through a shop: its first scene is one shelf of many.
const titles={'journeys/review.html':'All it can do','journeys/vkusvill.html':'The VkusVill shop'};
export function named(html,title){if(!title)return html;const data=heldIn(html);return data.title===title?html:holding(html,{...data,title})}
// The links to the site's own journeys open them in the language this one is read in (#ru): each language has its own
// address. That holds for the demos and for the first steps, which are the site's first page.
export function led(html){
  const data=heldIn(html),demo=o=>!abroad(o.href)&&/^[^#]*\.html(?=#|$)/.exec(o.href||'')?.[0];let n=0;
  data.steps.forEach((s,i)=>(s.offers||[]).forEach((o,k)=>{
    const to=demo(o);if(!to)return;n++;o.href=to+'#'+data.language;
    for(const [l,told] of Object.entries(data.words||{})){const step=told.steps[i]||={},ways=step.offers??={};ways[k]={...ways[k],href:to+'#'+l}}
  }));
  return n?retold(holding(html,data),undefined,read).html:html;
}
// The page gives a scene time by how long its sentence is to a reader, each sign weighed by its script (flowReading in
// webapp/phrases.js). That is right on the whole and not for every sentence: a terse translation would still leave sooner
// than the English it stands for. In every language a scene stands as long as in English: what is missing (.047 s for a
// letter, readingOf in main.js) is added to its time (linger).
export function paced(html){
  const data=heldIn(html);let n=0;
  for(const told of Object.values(data.words||{}))told.steps.forEach((step,i)=>{
    const less=step.say?(reading(data.steps[i].say)-reading(step.say))*.047:0;if(less>=.5){n++;step.linger=less.toFixed(1)}
  });
  return n?retold(holding(html,data),undefined,read).html:html;
}
async function build(){
  const say=process.argv.slice(2),after=k=>{const i=say.indexOf(k);return i<0?undefined:say[i+1]};
  if(say.includes('--keep')){const i=say.indexOf('--keep');fs.mkdirSync(shelf,{recursive:true});const {lighter}=await import('./light.mjs');const less=(after('--without')||'').split(',').map(Number).filter(Boolean),saved=fs.readFileSync(say[i+1],'utf8');
    fs.writeFileSync(join(shelf,say[i+2].replace(/[^\w-]/g,'')+'.html'),await lighter(less.length?without(saved,less):saved))}
  if(say.includes('--play')){
    const {play}=await import('./play.mjs'),all=after('--play')==='review';
    const {html}=await play({home:after('--home')||fs.mkdtempSync(join(os.tmpdir(),'aimmerse-tour-')),shots:after('--shots'),chapters:all?review:chapters});
    fs.mkdirSync(shelf,{recursive:true});fs.writeFileSync(all?join(shelf,'review.html'):tour,html);
  }
  let poor=false;
  for(const {name,file,html} of journeys()){
    // The first steps and all it can do are written in scenes.mjs and told by words.mjs; a demo is as it was played.
    const ours=file===tour||name==='journeys/review.html',source=credited(html);
    const {html:told,unsaid}=retold(moving(ours?named(offered(source,(file===tour?chapters:review).flatMap(c=>c.scenes),name),titles[name]):named(source,titles[name])),ours?words:demoWords,read),linked=ours?led(told):told,made=file===tour?linked:paced(linked);fs.writeFileSync(file,made);
    if(unsaid.length){poor=true;console.error(name+': no words for\n'+[...new Set(unsaid.map(([l,t])=>JSON.stringify(t)))].map(t=>'  '+t+' ('+unsaid.filter(u=>JSON.stringify(u[1])===t).map(u=>u[0]).join(' ')+')').join('\n'))}
    console.log(name.padEnd(34),(Buffer.byteLength(made)/1e6).toFixed(1)+' MB');
  }
  const {text,barred}=credits(journeys());fs.writeFileSync(join(docs,'credits.md'),text);
  if(barred.length){poor=true;console.error('These pictures may not stand here:\n  '+barred.join('\n  '))}
  if(poor)process.exitCode=1;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)await build();
