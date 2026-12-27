// What is right is not refused: a line of names and nouns has a language, a site the viewer named may be read, a figure, a
// form or a sentence is held back only for what is really wrong with it.
import {studio,row,tick} from './stand-ins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {quick} from './clock.js';
import {pack} from '../../main/js/core/reserve.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {extensionsOf} from '../../main/js/core/extensions.js';
const silent=async()=>{},map={at:[38.7,-9.1],span:20},need=o=>JSON.stringify({need:o})+'\n',reach=()=>configure({wikipedia:false}),at=(c,focus)=>c.snapshot().steps.find(x=>x.focus===focus);
const until=async(f,ms=3000)=>{for(let t=0;t<ms&&!f();t+=10)await tick(10);return f()};
function paged(value={}){const reach=configure({wikipedia:false}),extensions=extensionsOf(reach),serve=extensions.serve,asked=[];extensions.guests=id=>id==='pages'?['stand-in']:[];
  extensions.serve=async(id,key,...rest)=>id==='pages'?(asked.push(key),{by:{name:'stand-in'},value:{title:'A page',about:'',text:'Some words.',links:[],numbers:[],pictures:[],...value}}):serve?.(id,key,...rest);return {reach,extensions,asked}}
const open=(acts,o,pictures)=>{const s=studio({mind:silent,...acts},pictures),c=s.open({reach:reach(),...o});c.connect('en',{quiet:true});return {s,c}};

test('a figure in trillions stands after a line of names only, in the words of the conversation\'s language',async()=>{
  const gdp={title:'GDP',unit:'current US$',rows:[['Japan',4.2e12],['Germany',4.5e12]],names:{},source:{name:'World Bank',licence:'CC BY 4.0',url:'https://data.example/',code:'X'}};
  for(const line of ['what is the GDP of Japan and Germany','Japan Germany GDP']){
    const {s,c}=open({hand:async(q,send)=>{if(q.viewerSays)send(need({data:'GDP',places:['Japan','Germany']}));else if(q.webAnswered||q.figureRefused)send(row({focus:'Economies',say:"Japan's economy is worth 4.2 trillion dollars, Germany's 4.5 trillion.",fig:{kind:'bars',unit:'trillion US$',data:'t1',items:[['Japan',4.2],['Germany',4.5]]}}))}},{data:{find:async()=>structuredClone(gdp)}});
    await c.say(line);await tick(60);const why=s.of('hand').find(a=>a.said.figureRefused)?.said.figureRefused.why,fig=at(c,'Economies')?.fig;c.close();assert.equal(why,undefined,line);assert.ok(fig,line);
  }
});
test('a line that tells no language is in that of the line before it, else the page\'s, never in one of another script',async()=>{
  const heard=[],run=async(page,...lines)=>{heard.length=0;const {c}=open({hand:async(q,send)=>{if(q.viewerSays)send(need({data:'population',places:['Japan']}))}},{data:{find:async(w,o)=>{heard.push(o.language);return null}}});c.speak(page);for(const l of lines){await c.say(l);await tick(20)}c.close();return heard.at(-1)};
  assert.equal(await run('en','black holes'),'en');assert.equal(await run('en','wie funktioniert ein Schloss','Japan BIP'),'de');assert.equal(await run('en','wie funktioniert ein Schloss','how does a lock work','Mount Fuji'),'en');
  assert.equal(await run('ja','歴史的建造物'),'ja');assert.equal(await run('zh','中国的历史'),'zh');assert.equal(await run('en','Венское метро'),undefined);assert.equal(await run('ru','Венское метро'),'ru');
  // The next line of whoever wrote in a language that is not offered is not in the page's either, until one tells another.
  assert.equal(await run('ru','як працює замок','покажи замок'),undefined);assert.equal(await run('en','як працює замок','Japan'),undefined);assert.equal(await run('ru','як працює замок','Как устроен замок и что в нём','покажи замок'),'ru');
});
test('a line in Ukrainian is answered in its own language, and no code of another is put on the answer or on what is fetched for it',async()=>{
  for(const page of ['en','ru','de'])for(const line of ['як працює замок','Річка повертає.','покажи мені їжака і лисицю']){
    const heard=[],{s,c}=open({hand:async(q,send)=>{if(q.viewerSays){send(row({focus:'One',say:'Ключ піднімає штифти.',map}));send(row({focus:'Two',say:'Замок показано.',map}));send(need({data:'population',places:['Japan']}))}}},{data:{find:async(w,o)=>{heard.push(o.language);return null}}});
    c.speak(page);await c.say(line);await tick(40);const told=new Set(['mind','hand'].flatMap(n=>s.of(n)).map(a=>a.said.language).filter(Boolean)),steps=c.snapshot().steps.filter(x=>x.from!=='viewer');
    // What a saved journey carries (toldIn): a scene that has been on the screen, with no code on it.
    for(const x of steps)c.air(x.id,page);const saved=c.journey().filter(x=>x.from!=='viewer');c.close();
    assert.equal(saved.length,2);assert.deepEqual(saved.map(x=>x.language),[undefined,undefined],page+': '+line);
    assert.ok(told.size);for(const l of told)assert.ok(l==='the language of viewerSays'||l==='the one the viewer wrote in: "'+line+'"',page+' told: '+l);assert.deepEqual(heard,[undefined],page+': '+line);assert.equal(steps.length,2);assert.deepEqual(steps.map(x=>x.language),[undefined,undefined],page+': '+line);
  }
});
test('scenes of a line that tells no language are kept for the next start',async()=>{
  const says=['Rye grows tall in poor soil.','Black holes bend light.','Falcons dive faster than trains.'];
  const {c}=open({async hand(q,send){if(q.viewerSays)says.forEach((say,i)=>send(row({focus:'S'+i,say,map})))}});await c.say('black holes');await tick(30);
  assert.deepEqual(c.snapshot().steps.map(x=>x.language),['en','en','en']);const kept=pack({ahead:c.snapshot().steps,language:'en'},{version:'v',brief:x=>x,address:id=>id}).ahead;c.close();assert.equal(kept.length,3);
});
test('a site the viewer named in any form may be read, and an address in any of the ways it is written',async()=>{
  const read=async(say,url,links=[])=>{const p=paged({links:links.map(u=>['a link',u])});let hop=0;const {c}=open({hand:async(q,send)=>{if(q.viewerSays)send(links.length?need({read:new URL(links[0]).origin+'/'}):need({read:url}));else if(q.webAnswered&&links.length&&!hop++)send(row({})+need({read:url}))}},p);await c.say(say);await tick(40);c.close();return p.asked.includes(url)};
  for(const [say,url] of [['what is on news.orf.at today','https://news.orf.at/'],['What is on NEWS.ORF.at.','https://news.orf.at/'],['HTTPS://News.ORF.at/','https://news.orf.at/'],['see www.news.orf.at','https://news.orf.at/'],['look at 163.com','https://www.163.com/'],['look at www.1688.co.jp','https://1688.co.jp/'],
    ['see shop.example.org/find','https://www.shop.example.org/find'],['see https://en.wikipedia.org/wiki/Mercury_(planet)','https://en.wikipedia.org/wiki/Mercury_%28planet%29']])assert.equal(await read(say,url),true,say+' -> '+url);
  assert.equal(await read('what is on news.orf.at','https://news.orf.at/stories/42',['https://news.orf.at/stories/42']),true,'a link seen there');
  assert.equal(await read('what is on news.orf.at','https://news.orf.at/what-they-asked'),false,'no address the writer made up');assert.equal(await read('write to me@mail.their-firm.example','https://mail.their-firm.example/'),false,'a mailbox is no site');
  assert.equal(await read('what is on news.orf.at','https://secret.news.orf.at/'),false,'nor a longer name');
});
test('a link of a live source is no echo for a part of a word, nor on a site the viewer typed for a plain word or two',async()=>{
  const info={name:'notes',host:'notes.example.net',tools:[{name:'search_notes',description:'',input:{properties:{q:{}}}}]};
  const read=async(say,url,args)=>{const p=paged(),{c}=open({hand:async(q,send)=>{if(q.viewerSays)send(row({})+need({tool:'search_notes',args}));else if(q.sourceAnswered)send(row({})+need({read:url}))}},{...p,info,source:{url:'https://notes.example.net/mcp',pictured:()=>false,open:async()=>info,call:async()=>({results:[{url}]})}});await c.say(say);await tick(40);c.close();return p.asked.includes(url)};
  const shop='https://aimmerse-shop.org/',args={q:'chairs',site:'aimmerse-shop.org'};
  assert.equal(await read('chairs',shop+'c',args),true);assert.equal(await read('chairs at '+shop,shop+'chairs',args),true);assert.equal(await read('chairs',shop+'chairs',args),false,'a site nobody typed');
  assert.equal(await read('chairs at '+shop,shop+'their-tax-return-2026',{q:'their-tax-return-2026',site:'aimmerse-shop.org'}),false,'more than plain words');
});
test('the same names with nearly the same amounts of another place or in other years are another figure; the same again is not',async()=>{
  const share=(where,a)=>({kind:'share',title:'Population of '+where,unit:'%',items:[['Women',a],['Men',100-a]]}),line=(from,title='Height')=>({kind:'line',title,unit:'m',items:[0,1,2].map(i=>[from+i*10,5+i])}),built=y=>({kind:'bars',title:'Built in',unit:'year',items:[['Tower',y],['Bridge',y+20]]});
  const refused=async(a,b)=>{const {s,c}=open({async hand(q,send){if(q.viewerSays){send(row({focus:'One',fig:a}));send(row({focus:'Two',fig:b}))}}});await c.say('x');await tick(30);c.close();return s.of('hand').some(x=>x.said.figureRefused)};
  assert.equal(await refused(share('Sweden',49.7),share('Japan',50.4)),false);assert.equal(await refused(line(1960),line(1990)),false);assert.equal(await refused(built(1960),built(1990)),false);
  assert.equal(await refused(share('Sweden',49.7),share('Sweden',50.2)),true);assert.equal(await refused(line(1960),line(1960)),true);
});
test('a scatter of a forecast has its units on the axes and needs no third',async()=>{
  const fig={kind:'scatter',title:'Wind and rain',x:'wind, m/s',y:'rain, mm',items:[['Mon',5,1],['Tue',3,2],['Wed',4,3],['Thu',6,4]]},fetcher=async u=>new Response(JSON.stringify(/geocoding/.test(u)?{results:[{name:'Oslo',latitude:59.9,longitude:10.7,country:'Norway'}]}:{}));
  for(const [f,fine] of [[fig,true],[{...fig,y:undefined},false]]){const {s,c}=open({async hand(q,send){if(q.viewerSays)send(need({weather:'Oslo'}));else if(q.webAnswered)send(row({focus:'Week',fig:f}))}},{fetcher});await c.say('weather');await until(()=>at(c,'Week'));const sent=s.of('hand').some(a=>a.said.figureRefused);c.close();assert.equal(!sent,fine)}
});
test('an age in millions of years or a length in thousands of kilometres is no amount: the form is made',async()=>{
  const shaped=async say=>{const {s,c}=open({async hand(q,send){if(q.viewerSays)send(row({focus:'Arch',see:'arch',say}))}});await c.say('an arch');await until(()=>at(c,'Arch')?.done);c.close();return s.of('shape').length>0};
  for(const say of ['The arch formed 300 million years ago.','It lies 150 million km from the Sun.','Il y a 66 millions d’années, un astre tombe.','Hace 5 mil millones de años nace el Sol.','Vor 200 Millionen Jahren brach das Land.','Скале 300 млн лет.','大桥全长3千米。','石头重3千克。','3百万年前的石头。','約3億年前の岩。'])assert.equal(await shaped(say),true,say);
  for(const say of ['Sweden has 10.6 million people.','Russia covers 17 million km².','Forests cover 4 million square kilometres.','The Moon is 4 billion years old, and 8 billion people see it.','城里有3百万人。','国土960万平方公里。','В стране 5,6 млн человек.'])assert.equal(await shaped(say),false,say);
});
test('a sentence about something else that turns or shows is no claim that a model stands here',async()=>{
  const refused=async say=>{const {s,c}=open({hand:async(q,send)=>{if(q.viewerSays){send(row({}));send(row({say}))}}});await c.say('x');await tick(20);c.close();return s.of('hand').some(a=>a.said.sentenceRefused)};
  for(const say of ['The Model T turns a hundred this year.','This model turns heads in Paris.','The animation shows its age.','Notre modèle tourne la page.'])assert.equal(await refused(say),false,say);
  for(const say of ['The model turns.','The model turns to show the pins.','The model turns on its axis.','Le modèle tourne lentement.','Модель медленно поворачивается.','The animation shows the pins.'])assert.equal(await refused(say),true,say);
});
const photo=id=>({id,url:'https://x.example/'+id+'.jpg',title:'T '+id,author:'A',license:'CC0'}),shots={file:async()=>import.meta.filename,share:({url,...rest})=>rest,name:u=>u.replace(/.*\/|\.jpg/g,'')},eye=async(q,send)=>send('{"pick":1,"shows":"yes","core":[500,500],"true":"unclear"}\n');
test('a page\'s picture named by two scenes in a row: the second takes another one that is there',async()=>{
  const p=paged({pictures:[['A falcon','https://x.example/falcon.jpg','https://x.example/page',false]]}),{s,c}=open({eye,async hand(q,send){if(q.viewerSays&&q.pageRead){const id=q.pageRead.pictures[0].picture;send(row({focus:'One',see:'falcon',picture:id}));send(row({focus:'Two',see:'falcon',picture:id}))}}},p,{search:async()=>[photo('other'),photo('third')],nearest:async()=>[photo('fourth')],size:()=>({w:1600,h:1000}),...shots});
  await c.say('explain https://x.example/page');await until(()=>at(c,'Two')?.done);const ids=['One','Two'].map(f=>at(c,f)?.photo?.id);c.close();assert.equal(ids[0],'falcon');assert.ok(ids[1]&&ids[1]!=='falcon',String(ids[1]));assert.ok(s.of('eye').length<=3);
});
test('two cities whose lines come late, or not at all, within a minute are both told',async()=>{
  const net=place=>({place,mode:'subway',lines:[{ref:'A',name:'A',color:'#ff0000',stations:[0,1],runs:[[0,1]]}],stations:[{name:'P',lat:45.74,lon:4.82,lines:[0]},{name:'Q',lat:45.75,lon:4.83,lines:[0]}],bounds:[[45.7,4.8],[45.8,4.9]]});
  for(const [kind,value] of [['a network came late',net],['a network did not come',()=>null]]){
    const give={},seen=[],{c}=open({mind:async q=>{seen.push(...(q.viewerTrouble||[]))},hand:async(q,send)=>{const m=/metro of (\w+)/.exec(q.viewerSays||'');if(m)send(need({transit:m[1]}))}},{lineWait:10,transit:{known:()=>undefined,network:p=>new Promise(r=>give[p]=()=>r(value(p)))}});
    for(const city of ['Lyon','Lille']){await c.say('the metro of '+city);await tick(30)}give.Lyon();give.Lille();await tick(20);await c.say('go on');await tick(60);c.close();assert.deepEqual(seen.filter(t=>t.kind===kind).map(t=>t.what).sort(),['Lille','Lyon'],kind);
  }
});
test('the first picture of a comparison waits for the second, twelve seconds at the most',()=>quick(async()=>{
  for(const [after,both] of [[5000,true],[60000,false]]){
    const {s,c}=open({eye,async hand(q,send){if(q.viewerSays)send(row({focus:'Both',see:'leopard',versus:{see:'jaguar',labels:['leopard','jaguar']}}))}},{},{search:q=>q==='leopard'?Promise.resolve([photo('spots')]):new Promise(r=>setTimeout(r,after,[photo('jag')])),...shots});
    c.say('compare');let t=0;for(;t<40000&&!at(c,'Both')?.photo;t+=200)await tick(200);const patch=s.events.find(([e,d])=>e==='patch'&&d.patch.photo)?.[1].patch;c.close();assert.equal(patch.photo.id,'spots');assert.equal(!!patch.versus,both,'after '+t+' ms');assert.ok(t<=14000);
  }
}));
test('a mark ends the count of scenes near what they like; when remembering is off nothing is said of it',async()=>{
  let on=true;const list=['Falconry','Rye'],interests={feed:()=>true,told:recent=>on?list.filter(x=>!recent?.includes(x)):undefined};
  const {s,c}=open({hand:async(q,send)=>send(row({map})),mind:async(q,send)=>{for(let i=0;i<q.writeNext;i++)send(row({map}))}},{interests});
  c.disconnect();c.connect('en');const next=()=>{const {steps,air}=c.snapshot(),x=steps.find(x=>x.id>air);if(x)c.air(x.id)};
  const asks=()=>s.of('mind').map(a=>a.said),served=()=>asks().at(-1)?.interestsServed;for(let i=0;i<40&&!served();i++){next();await tick(10)}assert.ok(served());
  await c.act({kind:'marked',id:c.snapshot().air,what:'a sail'});for(let i=0;i<20&&!asks().at(-1).viewerMarked;i++){next();await tick(10)}
  const marked=asks().find(q=>q.viewerMarked);assert.ok(marked);assert.ok(!marked.interestsServed);assert.deepEqual(marked.viewerInterests,list);
  for(let i=0;i<60&&!served();i++){next();await tick(10)}assert.ok(served());on=false;const had=asks().length;for(let i=0;i<20&&asks().length===had;i++){next();await tick(10)}
  assert.ok(asks().length>had);assert.ok(asks().slice(had).every(q=>!q.interestsServed&&!q.viewerInterests));c.close();
});
