import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {join,posix} from 'node:path';
import {journey,retold,worded,still,sealed} from '../../main/js/core/journey.js';
import {reading} from '../../main/js/core/viewer.js';

// ---- a journey in several languages
const files={'index.html':'<!doctype html>\n<title>Flow</title>\n<script src="languages.js"></script>\n<script src="main.js"></script>\n</html>','main.js':'const end="</script>";','journey.js':'/* player */','scene.js':'/* worker */',
  'languages.js':fs.readFileSync(new URL('../../main/webapp/languages.js',import.meta.url),'utf8')},read=name=>files[name];
const held=html=>JSON.parse(/<script>window\.FLOW_JOURNEY=([^]*?)<\/script>/.exec(html)[1]);
const steps=[
  {id:1,from:'hand',question:'the moon',focus:'The Moon',say:'The Moon circles the Earth.',key:'circles',color:'#ffffff',river:'rings',photo:{id:'p1',title:'The Moon',author:'The Moon',marks:[{at:[.1,.2],text:'crater'}],tour:[{part:[0,0,1,1],say:'A dark sea.'}]},source:{title:'Moon',href:'https://en.wikipedia.org/wiki/Moon'}},
  {id:2,from:'mind',focus:'Numbers',say:'Four numbers.',fig:{kind:'lines',title:'Numbers',unit:'km',series:[{name:'Moon',points:[[1,2]]}],frames:[{at:'today',items:[{n:'Moon',v:1}]}]},list:{title:'Rows',rows:[['Moon','a satellite'],['Earth']]}},
  {id:3,from:'mind',focus:'A machine',say:'A machine.',fig:{kind:'flow',links:[{from:'Moon',to:'Earth',v:2}]},mechanism:{beats:[[0,'It turns','rim']],text:'{"mechanism":"x","loop":8}\n{"id":"rim","label":"Wheel","at":[0,0,0]}\n{"beat":[0,"It turns","rim"]}'},solidScene:{code:'vec2 map(vec3 p){return p.xy;}',materials:[['Wheel','#ffffff']],parts:[['Wheel',[0,0,0]]]}},
  {id:4,from:'mind',focus:'Same',say:'Same.',offers:[{label:'The Moon',means:'https://example.org/moon'},{label:'More',means:'show more of it'},{label:'Mine',means:'http://192.168.0.7/moon'}]}];
const saved=()=>journey({steps,look:{theme:'dark'},language:'en',version:'0.0.1',pictures:{get:id=>({type:'image/jpeg',data:Buffer.from('jpeg '+id)})},read});
const Moon={'the moon':'луна','The Moon':'Луна','The Moon circles the Earth.':'Луна обходит Землю.',circles:'обходит',crater:'кратер','A dark sea.':'Тёмное море.',Moon:'Луна',Numbers:'Числа','Four numbers.':'Четыре числа.',km:'км',today:'сегодня',Rows:'Строки','a satellite':'спутник',Earth:'Земля','A machine':'Машина','A machine.':'Машина.',Wheel:'Колесо','It turns':'Оно вращается',Same:'Same','Same.':'Same.'};

test('A journey told in another language holds its scenes and pictures once, and of that language only what differs',async()=>{
  const {html}=await saved(),{html:both,unsaid}=retold(html,{ru:Moon},read),data=held(both),[one,two,three,four]=data.words.ru.steps;
  assert.deepEqual(unsaid,[]);assert.deepEqual(data.steps,held(html).steps,'the scenes stand as they were');
  assert.equal(both.split(Buffer.from('jpeg p1').toString('base64')).length,2,'a picture is written once');
  assert.equal(data.words.ru.title,'Луна');
  assert.deepEqual(one,{question:'луна',focus:'Луна',say:'Луна обходит Землю.',key:'обходит',photo:{marks:{0:{text:'кратер'}},tour:{0:{say:'Тёмное море.'}}},source:{title:'Луна'}},'the title and the maker of a picture, colours and addresses are no words');
  assert.deepEqual(two.fig,{title:'Числа',unit:'км',series:{0:{name:'Луна'}},frames:{0:{at:'сегодня',items:{0:{n:'Луна'}}}}});assert.deepEqual(two.list,{title:'Строки',rows:{0:{0:'Луна',1:'спутник'},1:{0:'Земля'}}});
  assert.deepEqual(three.fig,{links:{0:{from:'Луна',to:'Земля'}}});assert.deepEqual(three.mechanism.beats,{0:{1:'Оно вращается'}},'the part a moment is about is named by its handle');assert.match(three.mechanism.text,/"label":"Колесо"[^]*\[0,"Оно вращается","rim"\]/);
  assert.deepEqual(three.solidScene,{parts:{0:{0:'Колесо'}}},'the program and the names of its materials are left alone');
  assert.deepEqual(four,{offers:{0:{label:'Луна'}}});
});
test('Words a language has nothing for are told, and stay as they were; a journey without words speaks one language',async()=>{
  const {html}=await saved(),{'A dark sea.':gone,...less}=Moon,r=retold(html,{ru:less,en:{Moon:'x'},xx:{Moon:'y'}},read);
  assert.deepEqual(r.unsaid,[['ru','A dark sea.']]);assert.deepEqual(Object.keys(held(r.html).words),['ru'],'neither its own language nor an unknown one');
  assert.equal(held(html).words,undefined);
  // Put into the pages of a newer version, a journey keeps the words it has; told with none, it loses them.
  assert.deepEqual(held(retold(r.html,undefined,read).html).words,held(r.html).words);assert.equal(held(retold(r.html,{},read).html).words,undefined);
  assert.throws(()=>retold('<title>A page</title>',{},read),/not a saved journey/);
});
test('A journey in several languages carries their words of the page and no others, under the same policy',async()=>{
  const {html}=retold((await saved()).html,{ru:Moon,fr:Moon},read),table=/<script id="js:languages\.js">([^]*?)<\/script>/.exec(html)[1],self={};new Function('self',table)(self);
  assert.deepEqual(Object.keys(self.flowLanguages).sort(),['en','fr','ru']);
  const policy=/http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)[1];
  assert.match(policy,/^default-src 'none'; script-src ('sha256-[\w+/=]+' )+blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; connect-src blob: data:; base-uri 'none'; form-action 'none'$/);
  const run=[...html.matchAll(/<script(?: id="[^"]*")?>([^]*?)<\/script>/g)].map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'");
  assert.equal(run.length,4);assert.deepEqual(policy.match(/'sha256-[^']+'/g),run,'every script that stands in the page, and no other, may run');
  assert.ok(!html.includes('</script><b>'));
});
test('Of the ways onward a journey keeps those that are public addresses, as links',()=>{
  const kept=s=>sealed(still(s)).offers;
  assert.deepEqual(kept(steps[3]),[{label:'The Moon',href:'https://example.org/moon'}]);
  assert.equal(kept({id:5,say:'A.',offers:[{label:'Mine',means:'http://localhost:4319/x'},{label:'More',means:'see https://example.org'}]}),undefined);
  assert.deepEqual(kept({id:6,say:'A.',offers:[{label:'B',means:'https://example.org/a?token=1&b=2'}]}),[{label:'B',href:'https://example.org/a?b=2'}],'as every link: without what tracks or opens');
});
test('worded gives every string that is read, and leaves the scene as it was',()=>{
  const heard=[],before=JSON.stringify(steps[0]);worded(steps[0],t=>(heard.push(t),t.toUpperCase()));
  assert.deepEqual(heard.sort(),['A dark sea.','Moon','The Moon','The Moon circles the Earth.','circles','crater','the moon'].sort());assert.equal(JSON.stringify(steps[0]),before);
});

// ---- the site itself, as it lies in docs/
const root=join(import.meta.dirname,'../../..'),docs=join(root,'docs');
const {journeys,credits,free,without}=await import('../../../docs/tour/build.mjs'),{words,order}=await import('../../../docs/tour/words.mjs'),{words:demoWords}=await import('../../../docs/tour/demos.mjs'),{chapters,review:further}=await import('../../../docs/tour/scenes.mjs');
const all=journeys(),tour=all[0],whole=all.find(j=>j.name==='journeys/review.html'),size=dir=>fs.readdirSync(dir,{withFileTypes:true}).reduce((n,e)=>n+(e.isDirectory()?size(join(dir,e.name)):fs.statSync(join(dir,e.name)).size),0);
test('The site is the first steps, all it can do and the demos, each a journey of its own and within its size',()=>{
  assert.equal(tour.name,'index.html');assert.ok(whole,'all it can do is a journey of its own');
  // Every page of the site is shown in full motion, whatever the viewer's system asks: it is there to show what moves.
  for(const j of all)assert.equal(j.data.motion,'full',j.name+' does not ask for full motion');
  // A page is sealed: the browser runs only the scripts whose marks stand in its policy. Whatever is written into a page
  // after it was sealed (the build once did so) is refused, and the page then stands empty.
  for(const j of all){
    const policy=/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(j.html)?.[1]||'',scripts=[...j.html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="text\/plain")[^>]*>([^]*?)<\/script>/g)].map(m=>m[1]);
    assert.ok(policy&&scripts.length,j.name+' has no policy or no scripts');
    for(const s of scripts)assert.ok(policy.includes("'sha256-"+createHash('sha256').update(s).digest('base64')+"'"),j.name+': a script of '+s.length+' characters is not in the policy the page was sealed with');
  }assert.ok(all.length>=4&&all.length<=7,'the first steps, all it can do and two to five demos: '+all.map(j=>j.name));
  // The first steps are the demo: one sentence of five claims, the setup right after it, then a scene to prove each claim
  // (two for the turn from dark to light); the last of them leads on. Nine scenes at most: nobody is kept from trying it by
  // a long film about it.
  assert.ok(fs.statSync(tour.file).size<=5e6);assert.ok(tour.data.steps.length<=9,'the first steps have '+tour.data.steps.length+' scenes');
  // Its first sentence is the value, and the words the page sets in its accent in the scenes after it are its claims.
  assert.match(tour.data.steps[0].say,/^An endless, AI-generated visual channel in your browser\./);assert.ok(!tour.data.steps.some(s=>/\binstead\b/i.test(s.say)),'a sentence explains by "instead"');
  assert.deepEqual(tour.data.steps.slice(1).map(s=>s.key).filter(k=>/^[A-Z]/.test(k)&&tour.data.steps[0].say.toLowerCase().includes(k.toLowerCase())),['Visual','AI-generated','Hyperpersonalised','Adaptive','Endless'],'each claim of the first sentence is proved once');
  // The second scene is the setup: the command itself stands in it.
  assert.equal(tour.data.steps[1].key,'Setup');assert.match(tour.data.steps[1].code?.text||'',/^npx aimmerse /);
  // One scene is a thing built for a question, with its parts named, and no picture beside it.
  {const built=tour.data.steps.filter(s=>s.solidScene&&!s.photo);assert.equal(built.length,1,'the first steps show one thing that is built whole');assert.ok(built[0].solidScene.parts.length>=3,'its parts are named')}
  for(const j of all.slice(1)){assert.ok(fs.statSync(j.file).size<=(j===whole?10e6:7e6),j.name);assert.ok(j.data.steps.length>=6&&j.data.steps.length<=(j===whole?12:9),j.name+' has '+j.data.steps.length+' scenes')}
  assert.ok(size(docs)<=50e6);assert.ok(fs.statSync(join(docs,'assets/aimmerse.gif')).size<=5e6);
});
test('The journey through the shop ends at its basket: what was gathered on the way, and the code of the link the shop gave for it',()=>{
  const shop=all.find(j=>j.name==='journeys/vkusvill.html'),steps=shop.data.steps,last=steps.at(-1),held=steps.map(s=>(s.held||[]).reduce((n,t)=>n+t.count,0));
  assert.ok(last.card?.basket&&last.card.still&&last.card.orders,'its last scene is the basket, as it stood');assert.equal(steps.filter(s=>s.card).length,1);
  // The link is the shop's own, whole, for exactly what the basket holds; the page draws its code and asks nobody.
  const link=new URL(last.card.link);assert.equal(link.protocol,'https:');assert.ok(link.hostname===last.source.title||link.hostname.endsWith('.'+last.source.title),'the link leads to the shop named on the screen');
  assert.ok(last.held.length>=3&&last.held.every(t=>t.name&&t.count>0&&Number.isFinite(t.price)),'the basket names what it holds, with prices');
  assert.deepEqual(last.things.map(t=>t.id).sort(),last.held.map(t=>t.id).sort(),'the things beside the basket are the things in it');
  // On the way things are taken on at least two shelves, each marked there; nothing leaves the basket.
  assert.ok(held.every((n,i)=>!i||n>=held[i-1]));
  const taken=steps.filter((s,i)=>held[i]>(held[i-1]||0));assert.ok(taken.length>=2&&taken.every(s=>s.place?.basket==='still'),'things are taken on shelves that show it');
  for(const s of taken)assert.ok(s.held.some(t=>s.things.some(x=>x.id===t.id)),s.focus+': what is taken stands on the shelf');
  // In every language the basket names its things in that language.
  for(const l of order){const told=shop.data.words[l].steps.at(-1);assert.ok(told&&last.held.filter((t,i)=>told.held?.[i]?.name&&told.held[i].name!==t.name).length>=last.held.length-1,l+': the basket is not named in this language')}
});
test('Every link of the first steps and of all it can do leads to a page of the site',()=>{
  // The site has no address of its own: a page leads to another by the way from itself, so the site works wherever it is
  // put, and from a folder. "at" is the page a link of a journey leads to, by its path from the site's first page.
  const ways=j=>j.data.steps.flatMap(s=>s.offers||[]),at=(j,href)=>posix.join(posix.dirname(j.name),href.split('#')[0]);
  // The first steps lead on to the other journeys by links, not by showing them.
  // Their last scene is where the other journeys are found, every one of them: the README lists none.
  {const last=tour.data.steps.at(-1).offers.map(o=>at(tour,o.href));for(const j of all.slice(1))assert.ok(last.includes(j.name),'the last scene of the first steps does not lead to '+j.name);
    // All it can do ends the same way: back to the first steps and on to every demo, each in the language it is read in.
    const end=whole.data.steps.at(-1).offers.map(o=>at(whole,o.href)+'#'+o.href.split('#')[1]),i=whole.data.steps.length-1;assert.ok(end.includes('index.html#en'),'the last scene of all it can do does not lead back to the first steps: '+end);
    for(const j of all.slice(1))if(j!==whole)assert.ok(end.includes(j.name+'#en'),'the last scene of all it can do does not lead to '+j.name);
    for(const l of order)assert.deepEqual(Object.values(whole.data.words[l].steps[i].offers).map(o=>o.href?.split('#')[1]),whole.data.steps[i].offers.map(()=>l),l+': the links of the last scene keep the language');
    const readme=fs.readFileSync(join(root,'README.md'),'utf8');assert.ok(!/journeys\//.test(readme),'the README lists no journey')}
  assert.ok(ways(tour).filter(o=>at(tour,o.href).startsWith('journeys/')).length>=3);
  for(const [journey,told] of [[tour,chapters],[whole,further]])assert.equal(ways(journey).length,told.flatMap(c=>c.scenes).flatMap(s=>s.links||[]).length,journey.name+': every way onward of the scenes was offered while they were played');
  for(const j of [tour,whole])for(const {href} of ways(j)){
    // No scene leads to the repository: the package is named once, at the foot of every page.
    assert.ok(!/^[a-z][\w+.-]*:|^\//i.test(href),j.name+': '+href+' leads away from the site');
    const to=at(j,href);assert.ok(!to.startsWith('..')&&fs.existsSync(join(docs,to)),j.name+': '+href+' is not there');
  }
  const index=fs.readFileSync(join(docs,'journeys/index.html'),'utf8'),named=[...index.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1]).filter(h=>!/^(https:|data:|#)/.test(h));
  for(const h of named)assert.ok(fs.existsSync(join(docs,'journeys',h.replace(/\/$/,'/index.html'))),h);
  for(const j of all.slice(1))assert.ok(named.includes(j.name.replace('journeys/','')),j.name+' is in the list of the demos');
});
test('A demo may leave scenes out, whole and with the pictures that only they showed',()=>{
  const j=all[1],n=j.data.steps.length,{data}=retold(without(j.html,[1,n]),undefined,read),shown=new Set(data.steps.flatMap(s=>[s.photo?.id,s.versus?.photo?.id]).filter(Boolean));
  assert.deepEqual(data.steps.map(s=>s.id),j.data.steps.slice(1,-1).map(s=>s.id));assert.equal(data.steps[0].question,j.data.steps[1].question||j.data.steps[0].question,'the line it began with still opens it');
  assert.deepEqual(Object.keys(data.photos).sort(),[...shown].sort());assert.deepEqual({...data.steps[1]},{...j.data.steps[2]},'what stays is as it was');
});
test('No page of the site asks another host for anything',()=>{
  for(const {name,html} of all){
    const policy=/http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)[1];assert.match(policy,/^default-src 'none'; script-src ('sha256-[\w+/=]+' )+blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; connect-src blob: data:; base-uri 'none'; form-action 'none'$/,name);
    assert.deepEqual([...html.replace(/<script[^>]*>[^]*?<\/script>/g,'').matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*?(?:src|href)="(?!data:|#)([^"]+)"/g)].map(m=>m[1]),[],name);
  }
  assert.doesNotMatch(fs.readFileSync(join(docs,'journeys/index.html'),'utf8'),/(?:src|srcset)="https?:|<link[^>]+href="https?:|url\(['"]?https?:|@import/);
});
test('The first steps and all it can do speak every language of the page, whole',()=>{
  const self={};new Function('self',files['languages.js'])(self);assert.deepEqual([...order,'en'].sort(),Object.keys(self.flowLanguages).sort());
  for(const j of [tour,whole]){assert.deepEqual(Object.keys(j.data.words).sort(),[...order].sort(),j.name);assert.deepEqual(retold(j.html,words,read).unsaid,[],j.name)}
  // The emphasised words of a sentence stand in it, in each language.
  for(const s of [tour,whole].flatMap(j=>j.data.steps))for(const l of order)if(s.key){const say=words[l][s.say],key=words[l][s.key];assert.ok(say.includes(key),l+': '+key+' | '+say)}
});
test('Every journey of the site has all the languages for every scene, and no text of it is empty',()=>{
  for(const {name,html,data} of all){
    const book=name==='index.html'||name==='journeys/review.html'?words:demoWords,laid=(v,o)=>o===undefined||o===0?v:typeof o==='string'?o:Array.isArray(v)?v.map((x,i)=>laid(x,o[i])):{...v,...Object.fromEntries(Object.keys(o).map(k=>[k,laid(v[k],o[k])]))};
    assert.equal(data.language,'en',name);assert.deepEqual(Object.keys(data.words).sort(),[...order].sort(),name);assert.deepEqual(retold(html,book,read).unsaid,[],name);
    for(const l of order){
      const told=data.words[l];assert.ok(told.title.trim(),name+' '+l);assert.equal(told.steps.length,data.steps.length,name+' '+l);
      data.steps.forEach((s,i)=>{
        const now=laid(s,told.steps[i]),at=[name,l,s.focus].join(' ');
        // (The basket has no name of its own: the page calls it by its own word for it, in each language.)
        assert.ok(now.say.trim()&&(now.focus.trim()||s.card?.basket),at);assert.notEqual(now.say,s.say,at);if(s.key)assert.ok(now.say.includes(now.key),at+': '+now.key+' | '+now.say);
        const count=v=>{let n=0;worded(v,t=>(n++,t));return n};assert.equal(count(now),count(s),at+' has an empty text');
        assert.deepEqual(now.frame,s.frame,at+': where the words stand is no word');
        // A scene of a demo stands as long as in English, and no longer than the words that are missing would take.
        if(name!=='index.html'){const less=(reading(s.say)-reading(now.say))*.047,more=+now.linger||0;assert.ok(more>=less-.5&&more<=Math.max(0,less)+.1,at+': '+less.toFixed(2)+' s less to read, '+more+' s added')}
      });
    }
  }
});
test('The tour opens a demo in the language it is read in',()=>{
  const demos=tour.data.steps.flatMap((s,i)=>(s.offers||[]).map((o,k)=>[o,i,k])).filter(([o])=>/^journeys\/[\w-]+\.html/.test(o.href));assert.ok(demos.length>=2);
  for(const [o,i,k] of demos){const [bare,to]=o.href.split('#');assert.equal(to,'en');for(const l of order)assert.equal(tour.data.words[l].steps[i].offers[k].href,bare+'#'+l)}
});
test('Every picture of the site has a permitted licence and is named in credits.md',()=>{
  const {text,barred}=credits(all);assert.deepEqual(barred,[]);assert.equal(fs.readFileSync(join(docs,'credits.md'),'utf8'),text,'run node docs/tour/build.mjs');
  // Goods on a shelf are a shop's own and under no free licence: a journey shows them only from the source named on its
  // screen, and the credits name that shop for the journey.
  for(const {name,data} of all)for(const s of data.steps)if(s.things?.length){assert.ok(s.source?.title,name+', '+s.focus+': goods without a named source');assert.ok(text.includes('those of '+s.source.title),name+': the credits do not name '+s.source.title)}
  for(const l of ['Public domain','CC0','CC BY 2.0','CC BY-SA 4.0','CC BY-SA 3.0 de','NASA'])assert.ok(free(l),l);
  for(const l of ['','CC BY-NC 2.0','CC BY-NC-SA 4.0','CC BY-ND 2.0','Pexels','All rights reserved'])assert.ok(!free(l),l);
});
test('Site credits carry the same licence links as the demos, including comparison photos',async()=>{
  const {credited}=await import('../../../docs/tour/build.mjs');
  const {text}=credits(all);
  for(const {html,data} of all){
    assert.deepEqual(held(credited(html)),data,'rebuilding the credits preserves the saved journey');
    for(const s of data.steps)for(const p of [s.photo,s.versus?.photo]){
      if(!/^CC BY/.test(p?.license))continue;
      assert.match(p.licenseHref,/^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\/\d\.\d\/$/);
      assert.ok(text.includes('| '+p.author+' | ['+p.license+']('+p.licenseHref+')'));
      assert.equal(p.adapted,true);
      if(p.href.includes('inaturalist.org/'))assert.match(p.license,/ 4\.0$/);
      if(p.href.endsWith('_Diliff.jpg'))assert.equal(p.author,'DAVID ILIFF');
    }
  }
  const photo={href:'https://example.org/picture',title:'Picture',author:'A',license:'CC BY'};
  const input=[{name:'example',data:{steps:[{versus:{photo}}]}}];
  assert.equal(credits(input).barred.length,1,'an unversioned licence needs review');
  photo.license='CC BY-SA 4.0';photo.licenseHref='https://creativecommons.org/licenses/by-sa/4.0/';
  assert.deepEqual(credits(input).barred,[]);
  photo.author='';
  assert.equal(credits(input).barred.length,1,'missing author');
});
