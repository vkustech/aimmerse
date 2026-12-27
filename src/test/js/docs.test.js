import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {load,extensionsOf,contracts} from '../../main/js/core/extensions.js';
import {configure,table,tableWith} from '../../main/js/core/entrypoints.js';
import {contactOf} from '../../main/js/core/contact.js';
import {catalogue} from '../../main/js/extensions/index.js';
import {forecast} from '../../main/js/extensions/weather/index.js';
import {execFileSync} from 'node:child_process';
import {keeper} from '../../main/js/core/interests.js';
import {quoting} from '../../main/js/core/quoted.js';
import {KEPT} from '../../main/js/extensions/pictures/film.js';
import {CAPS} from '../../main/js/core/shelves.js';
import {LIFE} from '../../main/js/core/door.js';
import {momentOf} from '../../main/js/core/viewer.js';

// The examples of docs/ are run here, so that the pages cannot drift from the code.
const root=path.join(import.meta.dirname,'..','..','..'),samples=path.join(import.meta.dirname,'..','resources','drivers');
const page=name=>fs.readFileSync(path.join(root,'docs',name),'utf8'),pages=['config.md','extensions.md','privacy.md'];
const blocks=(text,kind)=>[...text.matchAll(/^```(\w+)\n([^]*?)^```$/gm)].filter(m=>m[1]===kind).map(m=>m[2]);
async function applied(config,from=samples){
  const loaded=await load(config.extensions,{from}),reach=configure(config.entrypoints,tableWith(loaded.declares),{contact:contactOf(config)});
  return {loaded,reach,x:extensionsOf(reach,config.extensions,{loaded})};
}
for(const name of pages)test('every JSON example of docs/'+name+' is a configuration that is taken as it stands',async()=>{
  const all=blocks(page(name),'json'),keys=[...page('config.md').matchAll(/^\| `(\w+)` \|/gm)].map(m=>m[1]);assert.ok(all.length);
  for(const json of all){
    const config=JSON.parse(json);assert.ok(Object.keys(config).every(k=>keys.includes(k)),'a key the page lists: '+json);
    assert.deepEqual((await applied(config)).loaded.refused,[],json);
  }
});
test('what docs/config.md says is refused is refused, for the reason it gives',async()=>{
  const rows=[...page('config.md').matchAll(/^\| `(\{.*\})` \| (.*) \|$/gm)];assert.ok(rows.length>5);
  for(const [,json,why] of rows)await assert.rejects(applied(JSON.parse(json)),error=>error.message.includes(why)||assert.fail(json+': '+error.message));
});
test('the table and the limits of docs/extensions.md are those of every ability that takes a driver of code',()=>{
  const text=page('extensions.md'),all=Object.entries(contracts()),most=(id,c)=>c.most??30;
  for(const [id,c] of all)assert.ok(text.includes('| '+id+' | `'+c.call+'` | '+c.takes+' | '+c.gives+' |'),'docs/extensions.md needs this row: | '+id+' | `'+c.call+'` | '+c.takes+' | '+c.gives+' |');
  const told=/A driver is asked at most (.*)\.$/m.exec(text)[1];
  for(const [id,c] of all){const part=told.split(/, | and (?=\d)/).find(p=>new RegExp('\\b'+id+'\\b').test(p));assert.equal(parseInt(part),most(id,c),id+' in "'+told+'"')}
  for(const [id,c] of all)assert.equal(c.seconds??15,id==='transit'?60:15,id);assert.match(text,/60 seconds for transit, 15 for the rest/);
});
test('the driver in docs/extensions.md is the sample, loads from a folder of its own and answers',async()=>{
  const [code]=blocks(page('extensions.md'),'js'),[json]=blocks(page('extensions.md'),'json');
  assert.equal(code.trim(),fs.readFileSync(path.join(samples,'sample-weather.js'),'utf8').trim());
  const from=fs.mkdtempSync(path.join(process.env.AIMMERSE_HOME,'docs-')),real=globalThis.fetch;fs.writeFileSync(path.join(from,'sample-weather.js'),code);
  globalThis.fetch=async()=>new Response('{"time":"2026-03-01 14:00","celsius":4.5,"sky":"overcast","metresPerSecond":9,"degrees":270}');
  try{
    const {loaded,reach}=await applied(JSON.parse(json),from);assert.deepEqual(loaded.refused,[]);
    assert.equal((await forecast('The harbour',{reach})).now.temp,4.5);
  }finally{globalThis.fetch=real}
});
test('the docs name every ability whose drivers may be put in another order',()=>{
  const ids=catalogue().filter(e=>e.asks?.order).map(e=>e.id),said=ids.slice(0,-1).join(', ')+' and '+ids.at(-1);
  assert.ok(page('config.md').includes('`prefer` and `avoid` work for '+said+'.'),said);assert.ok(page('extensions.md').includes('- prefer or avoid drivers of '+said+'\n'),said);
});

// ---- docs/privacy.md: what it says of services, switches and limits is held to the code.
const main=path.join(root,'src','main'),code=file=>fs.readFileSync(path.join(main,...file.split('/')),'utf8');
const help=()=>execFileSync(process.execPath,[path.join(main,'js','cli.js'),'--help'],{encoding:'utf8'});
// A number of the code that no module exports, read where it stands. One that moved fails here, and the page is looked at again.
const limit=(file,pattern)=>{const m=pattern.exec(code(file));assert.ok(m,file+' no longer has '+pattern+': see whether docs/privacy.md still says what is true');return Number(m[1])};
const cells=line=>line.split(' | ').map(c=>c.replace(/^\| | \|$/g,'').trim());
const switches=()=>new Map(page('privacy.md').split('## The switches')[1].split('\n').filter(l=>/^\| (?!What|---)/.test(l)).map(cells).map(([what,usual,change])=>[what,{usual,change}]));
const keptIn=name=>cells(page('privacy.md').split('\n').find(l=>l.startsWith('| `'+name+'`'))||assert.fail('no row for '+name))[2];
test('docs/privacy.md names every service of the table, no other, and marks exactly those that get the contact',()=>{
  const rows=page('privacy.md').split('### Under what name')[0].split('\n').map(l=>/^\| ([^|]+) \| `([a-z0-9-]+)` \| (.+) \|$/.exec(l)).filter(Boolean).map(([,name,id,sent])=>({name,id,sent}));
  assert.deepEqual(rows.map(r=>r.id+': '+r.name).sort(),table().map(e=>e.id+': '+e.name).sort());
  assert.deepEqual(rows.filter(r=>/your contact/.test(r.sent)).map(r=>r.id).sort(),table().filter(e=>e.contact).map(e=>e.id).sort());
  const fixed=/not for (.*?) \|/.exec(page('privacy.md'))[1];
  assert.deepEqual([...fixed.matchAll(/`([\w-]+)`/g)].map(m=>m[1]).sort(),table().filter(e=>e.settled).map(e=>e.id).sort(),'services that no switch takes');
});
test('every option, variable, configuration and file that docs/privacy.md names exists',async()=>{
  const text=page('privacy.md'),spans=[...text.matchAll(/`([^`\n]+)`/g)].map(m=>m[1]),told=help(),all=fs.readdirSync(main,{recursive:true}).filter(f=>/\.c?js$/.test(f)).map(code).join('\n');
  const options=new Set(spans.flatMap(s=>s.match(/(?<![\w-])--[a-z-]+/g)||[]));assert.ok(options.size>10);
  for(const o of options)assert.match(told,new RegExp('^  (-\\w, )?'+o+'\\b','m'),o);
  for(const v of new Set(spans.flatMap(s=>s.match(/\b(AIMMERSE|XDG|ANTHROPIC)_\w+/g)||[])))assert.ok(all.includes('process.env.'+v),v);
  const configs=spans.filter(s=>s.startsWith('{"')),keys=[...page('config.md').matchAll(/^\| `(\w+)` \|/gm)].map(m=>m[1]);assert.ok(configs.length>4);
  for(const json of configs){const config=JSON.parse(json);assert.ok(Object.keys(config).every(k=>keys.includes(k)),json);await applied(config)}
  // The files of the data folder are those that home.js closes to other accounts.
  const own=new RegExp(/const OWN=\/(.*)\/;/.exec(code('js/core/home.js'))[1]),table=text.split('| In the data folder |')[1].split('\n\n')[0];
  const files=[...table.matchAll(/^\| (`[^|]+`) \|/gm)].flatMap(m=>[...m[1].matchAll(/`([^`]+)`/g)].map(x=>x[1]));assert.ok(files.length>14);
  for(const f of files)assert.ok(own.test(f),f+' is no file of the data folder');
  for(const f of ['files','depth','tiles','transit','mechanisms','outline','journeys','asked','codex','data','address','last.json','look.json','library.json','words.json','language.json','interests.json'])assert.ok(files.includes(f),'docs/privacy.md does not name '+f);
});
test('the limits in docs/privacy.md are those of the code',()=>{
  const row=switches(),is=(what,usual)=>assert.equal(row.get(what)?.usual,usual,what);
  const megabytes=limit('js/core/cache.js',/most=(\d+)e6/),tiles=limit('js/extensions/maps/tiles.js',/all\.length-(\d+)/),book=limit('js/extensions/pictures/library.js',/book\.size>(\d+)/),answered=limit('js/extensions/pictures/library.js',/ANSWERED=(\d+)/);
  const ahead=limit('js/core/reserve.js',/AHEAD=(\d+)/),days=limit('js/core/reserve.js',/DAYS=(\d+)/),seen=limit('js/core/reserve.js',/TOLD=(\d+)/);
  const keep=catalogue().find(e=>e.id==='data').settings.keep.default,month=limit('js/extensions/transit/drivers/overpass.js',/MONTH=(\d+)\*864e5/);
  const most=limit('js/core/interests.js',/MOST=(\d+)/),half=limit('js/core/interests.js',/HALF=(\d+)/),told=limit('js/core/interests.js',/TOLD=(\d+)/);
  const drivers=limit('js/core/extensions.js',/MOST_BROUGHT=(\d+)/);
  is('Pictures kept',megabytes+' MB, '+KEPT+' films');is('Map tiles kept',tiles+' files');is('Search words kept',answered+' days, '+book+' answers');
  is('Scenes for the next start',ahead+' scenes, '+days+' days');is('Numbers kept',keep+' days');is('Lines of cities kept',month+' days');
  is('Lasting interests','on; '+most+' subjects, halved every '+half+' days, '+told+' told');is('Sources the model brings','for a session, at most '+drivers+' drivers');
  is('Who writes','`'+/llm:\{type:'string',default:'(\w+)'\}/.exec(code('js/cli.js'))[1]+'`');
  assert.ok(keptIn('files').includes(megabytes+' MB')&&keptIn('files').includes('last '+KEPT));assert.ok(keptIn('tiles').includes(tiles+' files'));assert.ok(keptIn('library.json').includes(book+' answers'));
  // Folders with a size and an age (core/shelves.js): nothing read from them is older than they keep it.
  const shelf=name=>CAPS[name].days+' days, '+CAPS[name].most/1e6+' MB';assert.deepEqual([CAPS.data.days,CAPS.transit.days],[keep,month]);
  for(const name of ['data','transit','journeys'])assert.ok(keptIn(name).includes(shelf(name)),name+': '+shelf(name));is('Saved journeys kept',shelf('journeys'));is('Machines kept',shelf('mechanisms'));
  const built=keptIn('mechanisms');for(const words of ['a machine '+CAPS.mechanisms.days+' days after it was last shown, '+CAPS.mechanisms.most/1e6+' MB','`refs` '+shelf('mechanisms/refs'),'an answer '+limit('js/extensions/builders/drivers/mechanisms.js',/young=at=>Date\.now\(\)-at<(\d+)\*864e5/)+' days'])assert.ok(built.includes(words),words);
assert.ok(keptIn('last.json').includes(days+' days'));
  assert.ok(keptIn('words.json').includes('last '+limit('js/core/channel.js',/spoken\.size>(\d+)/)));
  const text=page('privacy.md'),says=words=>assert.ok(text.includes(words),'docs/privacy.md should say: '+words);
  says('up to '+ahead+' made and not seen, and the words of the last '+seen+' seen');says('up to the last '+limit('js/core/channel.js',/seen\.length>(\d+)\)seen\.shift/)+' scenes');
  says(limit('js/core/server.js',/all\.length>(\d+)/)+' files; past that, the oldest '+limit('js/core/server.js',/slice\(0,(\d+)\)\)fs\.rmSync\(join\(home\('depth'\)/)+' go');
  says('at most '+limit('js/core/extensions.js',/WORDS=(\d+)/)+' characters. A page');says('asked at most '+limit('js/core/extensions.js',/MOST_ASKED=(\d+)/)+' times');
  says('at most '+limit('js/core/extensions.js',/MOST_BROUGHT=(\d+)/)+' drivers');assert.equal(limit('js/core/entrypoints.js',/steering\(reach,\{most=(\d+)\}/),8);says('up to eight pages of the open web');
  says('at most '+limit('webapp/main.js',/Math\.min\(1,(\d+)\/Math\.max\(bitmap/)+' pixels a side');assert.equal(limit('webapp/main.js',/setTimeout\(leave,(\d+)\)/),5000);says('five seconds after its tab is hidden');
  // A picture the viewer brings: the JPEG for the models, the PNG of a see-through one for the page alone (privacy.test.js follows it).
  assert.equal(limit('webapp/main.js',/open\.size<=(\d+)\*2\*\*20/),limit('js/core/server.js',/clear\.length>(\d+)\*2\*\*20/));says('One over '+limit('webapp/main.js',/open\.size<=(\d+)\*2\*\*20/)+' MB is not made use of');
  says('past '+limit('js/extensions/pictures/library.js',/brought<=(\d+)e6/)+' MB of such pictures');
  says('once and within '+LIFE/1000+' seconds');
  says('first '+limit('js/core/channel.js',/'viewer says:',input\.slice\(0,(\d+)\)/)+' characters');says('up to '+limit('js/core/journey.js',/trim\(\)\.slice\(0,(\d+)\);/)+' characters each');
});
test('the links between the pages of docs/ lead to a heading that is there',()=>{
  const anchors=name=>[...page(name).matchAll(/^#+ (.*)$/gm)].map(m=>m[1].toLowerCase().replace(/[^\p{L}\p{N} -]/gu,'').replace(/ /g,'-'));
  for(const name of pages)for(const [,file,at] of page(name).matchAll(/\]\((\w+\.md)?(?:#([\w-]+))?\)/g)){
    assert.ok(!file||pages.includes(file),name+' links to '+file);if(at)assert.ok(anchors(file||name).includes(at),name+' links to '+(file||'')+'#'+at);
  }
});
test('what docs/privacy.md says of interests and of private instructions is what happens',async()=>{
  let now=Date.parse('2026-03-01T12:00:00Z');const k=keeper({now:()=>now});
  for(let i=0;i<70;i++)assert.ok(k.feed('subject '+String.fromCharCode(97+i%26)+String.fromCharCode(97+Math.floor(i/26)),'typed'));
  assert.equal(k.shown().subjects.length,60);assert.equal(k.told().length,10);
  for(const raw of ['https://example.org/a','you@example.org','notes.txt','case 1234567'])assert.equal(k.feed(raw,'typed'),false,raw);
  assert.equal(k.feed('type 2 diabetes','typed'),true,'nothing tells a sensitive subject from another: the page says so');
  now+=400*864e5;assert.equal(k.told(),undefined,'faded');
  const off=keeper({allowed:false});assert.equal(off.feed('sextants','typed'),false);assert.equal(off.told(),undefined);
  const file=path.join(process.env.AIMMERSE_HOME,'instructions.md');fs.writeFileSync(file,'never touch the blue ledger before the owner has read it');const quotes=await quoting([file]);
  assert.equal(quotes({say:'Never touch the blue ledger before the owner sleeps.'}),true,'eight words in a row');assert.equal(quotes({say:'Touch the blue ledger before the owner.'}),false,'seven');
  assert.ok(page('privacy.md').includes('it is '+limit('js/core/quoted.js',/SIGNS=(\d+)/)+' characters in a row'));
});
test('the page asks for no camera, microphone, location or cookie, as docs/privacy.md says',()=>{
  const webapp=path.join(main,'webapp');
  for(const f of fs.readdirSync(webapp))assert.doesNotMatch(fs.readFileSync(path.join(webapp,f),'utf8'),/getUserMedia|getDisplayMedia|mediaDevices|geolocation|SpeechRecognition|document\.cookie|sendBeacon|capture=/,f);
  for(const f of fs.readdirSync(path.join(main,'js'),{recursive:true}).filter(f=>/\.c?js$/.test(f)))assert.doesNotMatch(code('js/'+f),/set-cookie/i,f);
  // The writers are told the hour and never the zone (privacy.test.js looks at a whole request).
  assert.match(momentOf(new Date(2026,2,1,14,5)),/between 14:00 and 15:00$/);assert.match(page('privacy.md'),/"between 14:00 and 15:00"; not the minute, and not the time zone/);
  for(const f of fs.readdirSync(path.join(main,'js'),{recursive:true}).filter(f=>/\.c?js$/.test(f)))assert.doesNotMatch(code('js/'+f),/resolvedOptions\(\)\.timeZone|getTimezoneOffset|hostname\(\)|userInfo\(/,f);
});
