import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {join} from 'node:path';
import {say,credit,known,tongue,fits,foreign,written,streamed,nameOf,keeper} from '../../main/js/core/languages.js';
import {journey,wordsOf} from '../../main/js/core/journey.js';
import {pack} from '../../main/js/core/reserve.js';
import {start} from './closing.js';
import {creditOf} from '../../main/js/extensions/builders/drivers/mechanisms.js';
const main=new URL('../../main/',import.meta.url),read=path=>fs.readFileSync(new URL(path,main),'utf8');
const Figures=new Function(read('webapp/figures.js')+'\nreturn Figures')();
const page={};new Function('self',read('webapp/languages.js'))(page);
const pages=page.flowLanguages,server=JSON.parse(read('resources/languages.json')),others=Object.keys(server).filter(l=>l!=='en');
// What each function of the page's table is called with. A key that takes a value has its samples here.
const samples={ahead:[[1,0],[1,5],[4,2]],minutes:[[7]],journeySaved:[[1,'8 MB'],[3,'8 MB'],[5,'8 MB']],journeyKept:[['/a/b.html']],journeyLost:[[1],[3],[5]],photoBy:[['Ada Pine, CC0']],drawnBy:[['Ada Pine, CC0']],filmBy:[['Ada Pine, CC0']],via:[['Flickr']],licence:[['public domain']],
  wikipedia:[['Sextant']],mapCredit:[['© OpenStreetMap contributors, OpenFreeMap; Terrain Tiles']],width:[['300']],raised:[[2],[5]],
  labelled:[['Basket','3']],percent:[[50]],interestsMore:[[2],[5]]};
// These two reword what they are given; every other function must show each of its values as it came.
const reworded=new Set(['licence','mapCredit']);
// The same as in English on purpose. In any language: the units of storage, and what is only punctuation. By language:
// words that are spelled alike, and "Wikipedia:", "via" and "50%" where that is how the language writes them.
const everywhere=new Set(['kb','mb','bytes','comma','labelled','percent']);
const same=new Set(['es.original','es.whole','es.total','es.wikipedia','pt.original','pt.whole','pt.total','pt.via','fr.original','fr.whole','fr.total','fr.via',
  'fr.form_radial','fr.form_scatter','de.textSize','de.drawnBy','de.original','de.wikipedia','it.wikipedia','it.minutes','es.minutes','pt.minutes','fr.minutes','nl.minutes','pl.minutes','nl.via','nl.wikipedia','pl.wikipedia']);
const alike=(l,k)=>everywhere.has(k)||same.has(l+'.'+k);
const forms=v=>typeof v==='string'?[v]:Object.values(v),holes=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join();
const every=(text,re)=>[...text.matchAll(re)].map(m=>m[1]);

test('Every word of the page and of the server exists in every language, filled in and translated',()=>{
  assert.deepEqual(Object.keys(pages).sort(),Object.keys(server).sort(),'the page and the server speak the same languages');
  for(const table of [pages,server])for(const l of Object.keys(table)){
    assert.deepEqual(Object.keys(table[l]).sort(),Object.keys(table.en).sort(),l+': the keys differ from the English ones');
    for(const [k,v] of Object.entries(table[l])){
      const en=table.en[k],at=l+'.'+k;
      if(typeof v==='function'){
        assert.equal(typeof en,'function',at);assert.equal(v.length,en.length,at+': takes other values');assert.ok(samples[k],at+': add its samples to this test');
        for(const args of samples[k]){
          const said=v(...args);assert.ok(said.trim()&&!/undefined|NaN|\[object/.test(said),at+': '+said);
          if(!reworded.has(k))for(const a of args)if(a)assert.ok(said.includes(String(a)),at+' does not show '+a+': '+said);
          if(l!=='en'&&!alike(l,k))assert.notEqual(said,en(...args),at+' is still English');
        }
        continue;
      }
      assert.ok(typeof v===typeof en&&Array.isArray(v)===Array.isArray(en),at+': another kind of value');
      for(const s of forms(v))assert.ok(typeof s==='string'&&s.trim(),at+' is empty');
      if(l!=='en'&&!alike(l,k)){
        if(/^[\p{P}\s]*$/u.test(forms(v).join('')))continue; // a separator has nothing to translate
        assert.notDeepEqual(v,en,at+' is still English');
      }
    }
  }
});
test('The placeholders match, and a sentence with a count has a form for each kind of number',()=>{
  for(const l of Object.keys(server))for(const [k,v] of Object.entries(server[l])){
    if(Array.isArray(v))continue;
    const want=holes(forms(server.en[k])[0]);
    for(const s of forms(v))assert.equal(holes(s),want,l+'.'+k+': '+s);
    if(typeof v==='object')assert.deepEqual(Object.keys(v).sort(),new Intl.PluralRules(l).resolvedOptions().pluralCategories.toSorted(),l+'.'+k);
  }
});
test('Every key the code looks up exists, and every key is looked up somewhere',()=>{
  const from=(file,re)=>every(read('webapp/'+file),re),list=(file,re)=>every(re.exec(read('webapp/'+file))?.[1]||'',/'(\w+)'/g);
  const figures=[{kind:'lines'},{kind:'scatter'},{kind:'flow'},{items:[{n:'a',v:1}]},{items:[{n:'a',v:1,c:[{n:'b',v:1},{n:'c',v:1}]}]}].flatMap(f=>Figures.forms(f));
  const busy=list('line.js',/order=\[([^\]]*)\],busy/),tones=list('setup.js',/for\(const t of \[([^\]]*)\]\)/);
  assert.ok(busy.length>4&&tones.length===2,'the dynamic lookups have moved: follow them here');
  const used=new Set([...from('main.js',/\bwords\.(\w+)/g),...from('line.js',/\bwords\.(\w+)/g),...from('setup.js',/\b(?:w|say\(\))\.(\w+)/g),...from('setup.js',/flowLanguages\[l\]\.(name)\b/g),
    ...['words.js','sheet.js','figures.js'].flatMap(f=>from(f,/(?<![.\w])say\.(\w+)/g)),...busy,...tones,...figures.map(f=>'form_'+f)]);
  assert.deepEqual([...used].filter(k=>!Object.hasOwn(pages.en,k)),[],'looked up and not in webapp/languages.js');
  assert.deepEqual(Object.keys(pages.en).filter(k=>!used.has(k)),[],'in webapp/languages.js and never looked up');
  const folder=new URL('js/',main),code=fs.readdirSync(folder,{recursive:true}).filter(f=>/\.c?js$/.test(f)).map(f=>fs.readFileSync(new URL(f,folder),'utf8')).join('\n'),own=read('js/core/languages.js');
  // The server's own file names its keys in quotes; everyone else calls it.
  const asked=[...every(code,/\blanguages\.say\([^;\n]*?,'(\w+)'/g),...every(code,/\blanguages\.all\('(\w+)'/g),...every(own,/say\([^()]*?'(\w+)'\)/g)],named=new Set([...asked,...every(own,/'(\w+)'/g)]);
  assert.deepEqual(asked.filter(k=>!Object.hasOwn(server.en,k)),[],'looked up and not in resources/languages.json');
  assert.deepEqual(Object.keys(server.en).filter(k=>!named.has(k)),[],'in resources/languages.json and never looked up');
});
test('No words for the viewer are written into the scripts of the page',()=>{
  for(const f of fs.readdirSync(new URL('webapp/',main)).filter(f=>f.endsWith('.js')&&f!=='languages.js'))
    assert.deepEqual(every(read('webapp/'+f),/((?:textContent|ariaLabel|\.title|placeholder)\s*=\s*'[A-Z][a-z]+[^']*')/g),[],f);
});
test('The settings offer exactly the languages of the tables, each by its code and named in itself',()=>{
  // The list is made from the table itself, whole: no language is named in the settings' own code.
  const setup=read('webapp/setup.js');assert.match(setup,/for\(const l of self\.flowChoice\(Object\.keys\(self\.flowLanguages\)\)\)[^\n]*language:l\b[^\n]*flowLanguages\[l\]\.name\b/);
  const order=mine=>{const p={};new Function('self','navigator',read('webapp/languages.js'))(p,{languages:mine});return p.flowChoice(Object.keys(pages))};
  assert.deepEqual(order([]).toSorted(),Object.keys(pages).toSorted());assert.deepEqual(order(['ja-JP','ru','xx']).slice(0,4),['ja','ru','en','de'],'those of the browser come first');
  const names=Object.values(pages).map(t=>t.name);assert.equal(new Set(names).size,names.length);
  for(const [l,t] of Object.entries(pages)){
    const own=new Intl.DisplayNames([l],{type:'language'}).of(l).toLocaleLowerCase(l);
    assert.ok(t.name.toLocaleLowerCase(l).includes(own),l+': '+t.name+', and not '+own);
    assert.ok(known(l));assert.deepEqual(new Intl.PluralRules(l).resolvedOptions().locale.split('-')[0],l,'this Node.js knows the plurals of '+l);
  }
});
test('The language of a text: the one it is thought to be in, unless its script says otherwise; the page and the server agree',()=>{
  const cases=[['The river bends.','de','de'],['The river bends.','ru','en'],['Река поворачивает.','en','ru'],['Река Sputnik поворачивает.','en','ru'],['The word Спутник means a companion.','fr','fr'],
    ['川が曲がる。','en','ja'],['河流转弯。','en','zh'],['東京都','ja','ja'],['강이 굽어요.','zh','ko'],['1812','pl','pl'],['','tr','tr'],[undefined,'it','it']];
  for(const [text,hint,want] of cases){assert.equal(tongue(text,hint),want,text);assert.equal(page.flowTongue(text,hint),want,'the page: '+text)}
  assert.equal(streamed('de','en'),'de');const typed=(line,page)=>streamed('the one the viewer wrote in: "'+line+'"',page);
  assert.equal(typed('ein Schloss','de'),'de');assert.equal(typed('Как устроен замок и что в нём','de'),'ru');assert.equal(typed('Как устроен замок и что в нём','ru'),'ru');
  // An English line on a German page is English, and one that tells nothing is nobody's: no language is made up for it.
  assert.equal(typed('How long do people live in Germany and Japan?','de'),'en');for(const [line,page] of [['покажи замок','ru'],['покажи замок','en'],['El Niño','en'],['São Paulo','en'],['Mount Fuji','de'],['1',undefined],['東京都','en']])assert.equal(typed(line,page),undefined,line);
  assert.equal(streamed('sv','en'),undefined);assert.equal(streamed(undefined,'de'),undefined);
  // Among languages of different scripts the letters are enough.
  for(const [text,want] of [['강이 굽어요.','ko'],['川が曲がる。','ja'],['河流在这里转弯了。','zh'],['Der Fluss ist hier nicht tief.','de'],['Le fleuve est ici dans une vallée.','fr'],['El río es ancho y las orillas son bajas.','es'],['O rio é largo e as margens são baixas.','pt'],['Il fiume è largo e le rive sono basse.','it'],['De rivier is hier niet diep.','nl'],['Rzeka jest tu szeroka i nie jest głęboka.','pl'],['Bu nehir çok geniş ve derin.','tr']])assert.equal(written(text),want,text);
  assert.deepEqual(['de','zh','xx'].map(nameOf),['German','Simplified Chinese','English']);
});
test('A line in Ukrainian, which is not offered, is told from Russian and is never taken for it, by the server and by the page',()=>{
  assert.ok(!known('uk')&&!Object.hasOwn(pages,'uk')&&!Object.hasOwn(server,'uk'));
  for(const line of ['як працює замок','Річка повертає.','покажи мені їжака і лисицю','що це'])for(const at of ['en','ru','de']){
    assert.equal(written(line,at),undefined,line);assert.equal(streamed('the one the viewer wrote in: "'+line+'"',at),undefined,line);
    assert.equal(tongue(line,at),'en',line);assert.equal(page.flowTongue(line,at),'en','the page: '+line);
    assert.ok(foreign(line)&&!fits(line,at),line+' is in no offered language, not even in the one it is named by');
  }
  // Russian is what it was, also where a line has no telling word or letter.
  for(const [line,at,want] of [['Как устроен замок и что в нём','en','ru'],['Венское метро','en','ru'],['покажи замок','de','ru'],['покажи замок','ru','ru'],['Как пройти на улицу Київ','ru','ru']]){
    assert.equal(tongue(line,at),want,line);assert.equal(page.flowTongue(line,at),want,'the page: '+line);assert.ok(!foreign(line),line);
  }
  assert.ok(fits('покажи замок','ru')&&!fits('покажи замок','en')&&fits('1812','de')&&!fits('1812','uk'));
  // A browser that prefers it gets the next one it names, and the choice in the settings does not put Russian first for it.
  const choice={};new Function('self','navigator',read('webapp/languages.js'))(choice,{languages:['uk-UA','pl','ru']});assert.deepEqual(choice.flowChoice(Object.keys(pages)).slice(0,3),['pl','ru','en']);
  const main=read('webapp/main.js');assert.match(main,/navigator\.languages[^\n]*\.find\(l=>Object\.hasOwn\(languages,l\)\)\|\|'en'/);
});
test('The chosen language is kept in its own file, and only one that is offered',()=>{
  const dir=fs.mkdtempSync(join(os.tmpdir(),'flow-language-')),file=join(dir,'deep','language.json');
  try{
    const one=keeper(file);assert.equal(one.get(),null);one.set('xx');one.set(undefined);assert.equal(one.get(),null);assert.ok(!fs.existsSync(file));
    one.set('ja');assert.equal(keeper(file).get(),'ja');
    fs.writeFileSync(file,'{"language":"constructor"}');assert.equal(keeper(file).get(),null);fs.writeFileSync(file,'{"language":"uk"}');assert.equal(keeper(file).get(),null,'a choice of an earlier version that is no longer offered');fs.writeFileSync(file,'not json');assert.equal(keeper(file).get(),null);
    const none=keeper(null);none.set('ko');assert.equal(none.get(),'ko');
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('The language chosen in the settings is kept with them, told to every page, and comes before the browser\'s own',async()=>{
  const dir=fs.mkdtempSync(join(os.tmpdir(),'flow-chosen-')),asked=[];let app;
  const models={role:({name})=>({warm(){},ask:async input=>{asked.push([name,String(input)]);return ''}}),usage:()=>null,close(){}};
  const run=()=>start({memory:join(dir,'last.json'),models,pictures:{search:async()=>[],get:()=>null},atlas:{valid:()=>false},config:{}});
  const hello=async lang=>{const stop=new AbortController(),r=(await fetch(app.url+'live?lang='+lang,{signal:stop.signal})).body.getReader();let text='';while(!/event: hello\ndata: .*\n/.test(text))text+=new TextDecoder().decode((await r.read()).value);await new Promise(d=>setTimeout(d,60));stop.abort();return JSON.parse(/event: hello\ndata: (.*)\n/.exec(text)[1])};
  const set=async body=>(await fetch(app.url+'setup',{method:'POST',headers:{'content-type':'application/json',origin:new URL(app.url).origin},body:JSON.stringify(body)})).json();
  try{
    app=await run();assert.equal((await hello('de')).language,null,'nothing chosen: the page goes by the browser');
    assert.ok(asked.some(([,t])=>/"language":"de"/.test(t)),'the writers are told the language of the page');
    assert.equal((await set({theme:'light'})).language,null);assert.equal((await set({language:'xx'})).language,null);assert.equal((await set({language:'ja'})).language,'ja');app.close();
    asked.length=0;app=await run();assert.equal((await hello('de')).language,'ja');assert.ok(asked.some(([,t])=>/"language":"ja"/.test(t)),'the choice holds after a restart');
  }finally{app?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('Numbers take the right form of the word beside them',()=>{
  const plain=s=>s.replaceAll('\u00a0',' '),{ru,en}=pages;
  assert.deepEqual([1,2,5,11,21,22].map(n=>plain(ru.journeySaved(n,'8 МБ'))),['Сохранена 1 сцена, 8 МБ','Сохранено 2 сцены, 8 МБ','Сохранено 5 сцен, 8 МБ','Сохранено 11 сцен, 8 МБ','Сохранена 21 сцена, 8 МБ','Сохранено 22 сцены, 8 МБ']);
  assert.deepEqual([en.journeySaved(1,'8 MB'),en.journeySaved(2,'8 MB')],['1 scene saved, 8 MB','2 scenes saved, 8 MB']);
  assert.deepEqual([1.5,2,5,12,21,22].map(n=>plain(ru.raised(n))),['1,5 раза','2 раза','5 раз','12 раз','21 раз','22 раза'].map(s=>'рельеф усилен в '+s));
  assert.deepEqual([ru.ahead(1,5),ru.ahead(3,0),en.ahead(1,5)],['готово 1 + 5 в работе','готово 3','1 ready + 5 in the making']);
  assert.equal(plain(ru.width('2.5')),'Ширина карты 2,5 км');
  const reads=(l,count)=>say(l,'connected',{host:'shop.example',count});
  assert.deepEqual([1,3,14].map(n=>/читать (.*)\./.exec(reads('ru',n))[1]),['1 вид данных','3 вида данных','14 видов данных']);
  const saved=(l,ns)=>ns.map(n=>plain(pages[l].journeySaved(n,'8 MB')).replace(/, 8 MB$/,''));
  assert.deepEqual(saved('pl',[1,2,5,22]),['Zapisano 1 scenę','Zapisano 2 sceny','Zapisano 5 scen','Zapisano 22 sceny']);
  assert.deepEqual([...saved('es',[1,2]),...saved('it',[1,2]),...saved('fr',[1,2]),...saved('pt',[1,2]),...saved('nl',[1,2]),...saved('de',[1,2])],['1 escena guardada','2 escenas guardadas','1 scena salvata','2 scene salvate',
    '1 scène enregistrée','2 scènes enregistrées','1 cena salva','2 cenas salvas','1 scène opgeslagen','2 scènes opgeslagen','1 Szene gespeichert','2 Szenen gespeichert']);
  assert.deepEqual([pages.de.width('16.000'),pages.de.width('2.5'),pages.ja.width('2.5')].map(plain),['Kartenbreite 16.000 km','Kartenbreite 2,5 km','地図の幅 2.5 km']);
  assert.deepEqual(['tr','fr','en'].map(l=>pages[l].percent(50)),['%50','50\u202f%','50%']);
  assert.match(reads('en',1),/1 kind of thing\.$/);assert.match(reads('en',4),/4 kinds of things\.$/);
});
test('What a machine was built after is said in the viewer\'s language, with names and licences as they are',()=>{
  const said=creditOf([{author:'Ann, by hand',license:'CC BY',source:'wikimedia',url:'a'},{author:'',license:'see Commons',source:'openverse',url:'b'}]);
  assert.equal(credit(said,'en'),said);
  assert.equal(credit(said,'ru'),'Основа: схема, автор Ann, by hand (CC BY); фотография, автор не указан (см. Commons)');
  for(const l of others){const own=credit(said,l);assert.ok(own.includes('Ann, by hand')&&own.includes('(CC BY)')&&!/\b(?:diagram|photograph|author not|see Commons)\b/.test(own),l+': '+own)}
  // The sentence for "nothing was found" is written in the driver: it must stay the one the table knows.
  assert.ok(read('js/extensions/builders/drivers/mechanisms.js').includes("'"+server.en.unreferenced+"'"));
  for(const l of others)assert.notEqual(credit(server.en.unreferenced,l),server.en.unreferenced);
  assert.equal(credit('','ru'),'');assert.ok(known('ru')&&!known('constructor'));
});
test('A sentence tied to its moment is not kept for the next run, in any language; one that only looks so is',()=>{
  const kept=(say,language)=>pack({ahead:[{id:1,focus:'x',say,language,photo:{id:'photo1'},done:true,made:Date.now()}]},{version:'1',brief:s=>s,address:()=>'a'}).ahead.length===1;
  const cases={
    en:[['The moon is full tonight.'],['The moon pulls the sea.']],
    es:[['Hoy nieva en Oslo.','Esta noche hay luna llena.','Mañana cambia el viento.'],['La mañana del 6 de junio llovía.','El río baja del glaciar.']],
    pt:[['Hoje neva em Oslo.','Nesta semana as cerejeiras florescem.','Agora a maré sobe.'],['De manhã a cidade cheira a pão.']],
    fr:[['Aujourd’hui, il neige à Oslo.','Hier soir, la lune était pleine.','Cet hiver est doux.'],['Cette année-là, le fleuve gela.','Nu descendant un escalier choqua New York.']],
    de:[['Heute schneit es in Oslo.','Morgen dreht der Wind.','In dieser Woche blühen die Kirschen.'],['Hier entspringt der Fluss.','Am Morgen des 6. Juni regnete es.']],
    it:[['Stasera la luna è piena.','Quest’anno il ghiacciaio arretra.','Ora è mezzogiorno a Roma.'],['La luce impiega un’ora e mezza.']],
    nl:[['Vandaag sneeuwt het in Oslo.','Vanavond is het volle maan.','Nu is het eb.'],['Hier ontspringt de rivier.']],
    pl:[['Dziś w Oslo pada śnieg.','W tym tygodniu kwitną wiśnie.','Wczorajszy sztorm ucichł.'],['Rzeka wypływa z lodowca.']],
    tr:[['Bugün Oslo’da kar yağıyor.','Bugünkü rüzgâr sert.','Bu akşam dolunay var.','Dün deniz sakindi.'],['Dünya güneşin çevresinde döner.','Bu yazı taşa kazındı.']],
    zh:[['今天奥斯陆下雪。','月亮现在很圆。','本周樱花盛开。'],['这种鸟出现在海边。','日本周边有许多岛屿。','明朝的瓷器很薄。']],
    ja:[['今日のオスロは雪。','今は満ち潮だ。','この冬は暖かい。'],['鳥が海辺にいました。','明日香村には古墳が多い。']],
    ko:[['오늘은 오슬로에 눈이 와요.','지금도 물이 차오르고 있어요.','이번 주에는 벚꽃이 펴요.'],['이번 주인공은 고래예요.','강은 빙하에서 시작돼요.']],
    ru:[['Сегодня в Осло снег.','Листья краснеют на этой неделе.','В этом месяце цветёт сирень.','Только что прошёл дождь.','В этом году зима мягкая.'],['Река вытекает из ледника.']],
  };
  assert.deepEqual(Object.keys(cases).sort(),Object.keys(pages).sort(),'every offered language has its sentences');
  for(const [l,[gone,stay]] of Object.entries(cases)){for(const s of gone)assert.ok(!kept(s,l),l+' is kept: '+s);for(const s of stay)assert.ok(kept(s,l),l+' is dropped: '+s)}
});
test('The words of the moment are looked for in time that grows with the text, whatever it is',()=>{
  const took=text=>{let best=1e9;for(let i=0;i<3;i++){const t=performance.now();pack({ahead:[{say:text,photo:{id:'p'},done:true}]},{version:'1',brief:s=>s,address:()=>'a'});best=Math.min(best,performance.now()-t)}return best};
  for(const part of ['dzisiejs','сегод','bu ','est','今','出现在','이번 ','a',' ','diese ','la mañana ','nu ','ce mois-là '])
    assert.ok(took(part.repeat(Math.ceil(2e5/part.length)))<1000,'200,000 characters of "'+part+'"');
});
test('A saved journey carries only the languages it is seen in, and its words load',async()=>{
  const source=read('webapp/languages.js'),files={'index.html':'<title>Flow</title>\n<script src="languages.js"></script>\n</html>','languages.js':source,'journey.js':'','scene.js':''};
  const save=async(language,steps)=>(await journey({steps,language,look:{},version:'0.0.1',pictures:{get:()=>null,mask:()=>null},read:n=>files[n]})).html;
  const load=html=>{const self={};new Function('self',/<script id="js:languages\.js">([^]*?)<\/script>/.exec(html)[1])(self);return self};
  const html=await save('de',[{id:1,say:'Ein Satz.',list:{rows:[]},language:'de'},{id:2,say:'Une phrase.',list:{rows:[]},language:'fr'}]),own=load(html);
  assert.deepEqual(Object.keys(own.flowLanguages).sort(),['de','en','fr']);
  assert.equal(own.flowLanguages.de.setup,pages.de.setup);assert.equal(own.flowLanguages.de.journeySaved(3,'8 MB'),pages.de.journeySaved(3,'8 MB'));
  assert.equal(own.flowTongue('Guten Tag','de'),'de');
  assert.ok(html.length<source.length/2,'the other languages stay behind');
  // A language that is not in the table changes nothing; a table of another shape goes whole.
  assert.deepEqual(Object.keys(load(await save('xx',[{id:1,say:'A sentence.',list:{rows:[]}}])).flowLanguages),['en']);
  for(const other of [source.replace(/^    \},$/gm,'    } ,'),source.replace('    es:{\n','    es:{ // Spanish\n'),'not a script {'])assert.equal(wordsOf(other,new Set(['en'])),other);
});
