import './home.js';
import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {find,held,known,yearsOf} from '../../main/js/extensions/data/index.js';
import {table as scaleTable} from '../../main/js/extensions/data/scales.js';
import {choose,parts} from '../../main/js/extensions/data/drivers/world-bank.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {clientName} from '../../main/js/core/contact.js';
import {extensionsOf} from '../../main/js/core/extensions.js';
import {channel,reachable} from './closing.js';
import {gallery} from '../../main/js/extensions/pictures/index.js';
import {still,sealed} from '../../main/js/core/journey.js';
// Nothing here may reach the network: whoever forgets a stand-in hears of it.
globalThis.fetch=async u=>{throw Error('a unit test asked '+new URL(u).hostname)};
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
const fresh=()=>({folder:fs.mkdtempSync(path.join(os.tmpdir(),'flow-data-')),memory:new Map()});
// The World Bank as it answers: a head and the rows; Sweden has no number for 2023, and the newest year is empty everywhere.
const indicators=[['SP.DYN.LE00.FE.IN','Life expectancy at birth, female (years)'],['SP.DYN.LE00.IN','Life expectancy at birth, total (years)'],['SP.POP.TOTL','Population, total'],['EN.GHG.CO2.PC.CE.AR5','Carbon dioxide (CO2) emissions excluding LULUCF per capita (t CO2e/capita)'],
  ['SL.UEM.TOTL.ZS','Unemployment, total (% of total labor force) (modeled ILO estimate)'],['EG.ELC.ACCS.ZS','Access to electricity (% of population)'],['EG.ELC.ACCS.RU.ZS','Access to electricity, rural (% of rural population)']];
const countries=[['JPN','JP','Japan'],['SWE','SE','Sweden'],['NOR','NO','Norway'],['KOR','KR','Korea, Rep.'],['WLD','1W','World']];
const series={JPN:{1960:67.6956097560976,1961:68.3519512195122,2022:84.0,2023:84.0412195121951,2024:null},SWE:{1960:73.0056097560976,1961:73.4739024390244,2022:83.1,2023:null,2024:null},NOR:{1960:73.5,2023:83.1121951219512},KOR:{2023:83.4},WLD:{2023:73.3}};
function bank(o={}){
  const asked=[];
  const fetcher=async(url,options)=>{const u=new URL(url);asked.push({url:u,options});
    if(o.redirect)return {ok:false,status:302,headers:new Headers({location:o.redirect}),body:{cancel:async()=>{}}};
    const rows=/\/source\/2\/indicator$/.test(u.pathname)?indicators.map(([id,name])=>({id,name})):/\/v2\/country$/.test(u.pathname)?countries.map(([id,iso2Code,name])=>({id,iso2Code,name,region:{value:id==='WLD'?'Aggregates':'Somewhere'}}))
      :Object.entries(series).flatMap(([iso,l])=>Object.entries(l).map(([date,value])=>({countryiso3code:iso,country:{id:iso.slice(0,2)},date,value:value&&(o.of?.(value)??value)}))).reverse();
    return {ok:!o.status,status:o.status||200,headers:new Headers(),body:{cancel:async()=>{}},json:async()=>[{page:1,pages:1,lastupdated:'2026-12-16'},rows]}};
  return {asked,fetcher};
}
// Wikidata as it answers. One statement of each kind that must not be taken: another unit, an outdated one, one marked as wrong.
const metre='http://www.wikidata.org/entity/Q11573',foot='http://www.wikidata.org/entity/Q3710';
const says=(amount,{unit=metre,rank='normal',year}={})=>({rank,mainsnak:{datavalue:{value:{amount:'+'+amount,unit}}},...(year?{qualifiers:{P585:[{datavalue:{value:{time:'+'+year+'-00-00T00:00:00Z',precision:9}}}]}}:{})});
const thing=(id,name,statements,more={})=>({id,labels:{en:{value:name},ru:{value:more.ru||name}},aliases:{en:(more.aliases||[]).map(value=>({value}))},sitelinks:more.title===null?{}:{enwiki:{title:more.title||name}},claims:{P2048:statements,...more.claims}});
const things=[thing('Q1','Tall Tower',[says('829.8'),says('828',{rank:'preferred'}),says('900',{rank:'deprecated'})],{ru:'Высокая башня',aliases:['The Tall One']}),
  thing('Q2','Second Tower',[says('2227',{unit:foot}),says('678.9')]),thing('Q3','Old Tower',[says('300',{year:1990}),says('310',{year:2020})]),thing('Q4','Feet Tower',[says('500',{unit:foot})]),thing('Q5','Hidden Tower',[says('100')],{title:null})];
function data(){
  const asked=[];
  const line=async url=>{const q=new URL(url).searchParams;asked.push(new URL(url));
    if(q.get('action')==='wbsearchentities')return {search:q.get('type')==='item'&&/hidden/i.test(q.get('search'))?[{id:'Q5',label:'Hidden Tower',match:{text:'Hidden Tower'}}]:[]};
    const want=q.get('titles')?.split('|'),ids=q.get('ids')?.split('|');
    return {entities:Object.fromEntries([...things.filter(t=>want?want.includes(t.sitelinks.enwiki?.title):ids.includes(t.id)).map(t=>[t.id,t]),...(want?[['-1',{site:'enwiki',title:'x',missing:''}]]:[])])}};
  return {asked,line};
}
const reach=configure();
test('World Bank: years of a place, the numbers exactly as fetched, one question a measure, kept on disk',async()=>{
  const b=bank(),where=fresh(),ask=(w,o)=>find(w,{reach,order:['world-bank'],fetcher:b.fetcher,...where,...o});
  const t=await ask('life expectancy',{places:['Japan','Sweden','Atlantis'],years:[1960,2024]});
  assert.equal(t.title,'Life expectancy at birth, total');assert.equal(t.unit,'years');
  assert.deepEqual(t.rows,[['Japan',67.6956097560976,1960],['Japan',68.3519512195122,1961],['Japan',84,2022],['Japan',84.0412195121951,2023],['Sweden',73.0056097560976,1960],['Sweden',73.4739024390244,1961],['Sweden',83.1,2022]]);
  assert.deepEqual(t.source,{name:'World Bank',url:'https://data.worldbank.org/indicator/SP.DYN.LE00.IN',licence:'CC BY 4.0',code:'SP.DYN.LE00.IN'});
  assert.match(t.note,/not known here as a country or region: Atlantis/);assert.match(t.note,/female \(years\) = SP\.DYN\.LE00\.FE\.IN/);
  assert.equal(b.asked.length,3);assert.doesNotMatch(b.asked.map(a=>a.url.href).join(' '),/JPN|SWE|Japan|Atlantis/,'nobody outside learns which countries were asked about');
  assert.doesNotMatch(JSON.stringify(b.asked[0].options.headers),/@|mailto|http/);
  // The newest number each place has, largest first; the same measure asks nobody again, nor after a restart.
  assert.deepEqual((await ask('life expectancy',{places:['Sweden','Japan']})).rows,[['Japan',84.0412195121951,2023],['Sweden',83.1,2022]]);
  assert.deepEqual((await find('life expectancy in Japan since 2022',{reach,fetcher:b.fetcher,folder:where.folder,memory:new Map()})).rows.map(r=>r[2]),[2022,2023],'a place and years within the words are understood');
  assert.equal(b.asked.length,3);
  assert.deepEqual((await ask('life expectancy',{places:['South Korea'],language:'ru'})).rows,[['Южная Корея',83.4,2023]].map(r=>[t2(r[0]),...r.slice(1)]),'by its everyday name, labelled in the viewer\'s language');
  assert.equal(await ask('height of hats',{places:['Japan']}),null);assert.equal(await ask('life expectancy',{places:['Atlantis']}),null);
});
const t2=()=>new Intl.DisplayNames(['ru'],{type:'region'}).of('KR');
test('a measure is found by its words, and its unit is read from its name',()=>{
  const list=indicators.map(([id,name])=>({id,name})),of=w=>choose(list,w)[0]?.id;
  assert.equal(of('population'),'SP.POP.TOTL');assert.equal(of('CO2 emissions per person'),'EN.GHG.CO2.PC.CE.AR5');assert.equal(of('access to electricity'),'EG.ELC.ACCS.ZS');assert.equal(of('female life expectancy'),'SP.DYN.LE00.FE.IN');
  assert.equal(of('sp.dyn.le00.fe.in'),'SP.DYN.LE00.FE.IN','or by its code');assert.equal(of('length of beards'),undefined);
  assert.deepEqual(parts('Unemployment, total (% of total labor force) (modeled ILO estimate)'),{title:'Unemployment, total (modeled ILO estimate)',unit:'% of total labor force'});
  assert.deepEqual(parts('Carbon dioxide (CO2) emissions excluding LULUCF per capita (t CO2e/capita)').unit,'t CO2e/capita');assert.equal(parts('Population, total').unit,'people');
  assert.deepEqual(yearsOf([1960,2024]),{from:1960,to:2024});assert.deepEqual(yearsOf([1960,1990,2020]),{list:[1960,1990,2020]});assert.deepEqual(yearsOf(1990),{from:1990,to:1990});assert.equal(yearsOf('soon'),undefined);
});
test('Wikidata: the preferred statement, in the unit most things have, the newest where dated; one question for all names',async()=>{
  const d=data(),t=await find('height',{things:['Tall Tower','Second Tower','Old Tower','Feet Tower','Hidden Tower','Nowhere Tower'],reach,line:d.line,language:'ru',...fresh()});
  assert.deepEqual(t.rows,[['Высокая башня',828],['Second Tower',678.9],['Old Tower',310,2020],['Hidden Tower',100]]);assert.equal(t.unit,'m');assert.equal(t.title,'height');
  assert.deepEqual(t.source,{name:'Wikidata',url:'https://www.wikidata.org/wiki/Q1',licence:'CC0',code:'P2048'});
  assert.match(t.note,/no such number for Nowhere Tower/);assert.match(t.note,/another unit, so left out: Feet Tower/);assert.match(t.note,/Высокая башня 829\.8/);assert.doesNotMatch(t.note,/900/);
  assert.equal(d.asked.filter(u=>u.searchParams.get('titles')).length,1);assert.equal(d.asked.length,4,'one for all, two searches, and what they found');
  const one=data();assert.equal((await find('architectural height',{things:['Tall Tower','Old Tower'],reach,line:one.line,...fresh()})).rows.length,2);assert.equal(one.asked.length,1);
  // The minute's questions are used up after the first: its rows are told all the same, and not kept as if they were all.
  const short=data(),where=fresh(),cut=await find('height',{things:['Tall Tower','Hidden Tower'],reach,...where,line:async u=>{if(/wbsearch/.test(u))throw Error('Wikimedia asked for a pause');return short.line(u)}});
  assert.deepEqual(cut.rows,[['Tall Tower',828]]);assert.match(cut.note,/could not be looked up now: Hidden Tower/);assert.deepEqual(fs.readdirSync(where.folder),[]);
  assert.ok(d.asked.every(u=>u.hostname==='www.wikidata.org'));
});
test('no driver asks a host it did not declare, and one that is switched off is not asked',async()=>{
  await assert.rejects(find('population',{places:['Japan'],order:['world-bank'],reach,...fresh(),fetcher:bank({redirect:'https://evil.example.org/v2/country'}).fetcher}),/evil\.example\.org is not declared by world-bank/);
  const b=bank();assert.equal(await find('population',{places:['Japan'],reach:configure({'world-bank':false,wikidata:false}),fetcher:b.fetcher,...fresh()}),null);assert.equal(b.asked.length,0);
  // The polite line of Wikidata's own is guarded too: a redirect elsewhere is refused there.
  const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{seen.push(new URL(u).hostname);return {status:302,headers:new Headers({location:'https://evil.example.org/'}),body:{cancel:async()=>{}}}};
  try{await assert.rejects(find('height',{things:['Tall Tower'],reach,...fresh()}),/evil\.example\.org is not declared by wikidata/)}finally{globalThis.fetch=real}
  assert.deepEqual(seen,['www.wikidata.org']);
  await assert.rejects(find('population',{places:['Japan'],order:['world-bank'],reach,...fresh(),fetcher:bank({status:503}).fetcher}),/answered 503/);
  assert.deepEqual(extensionsOf(reach).order('data'),['world-bank','wikidata']);
});
const table={title:'height',unit:'m',rows:[['Tall Tower',828],['Second Tower',678.9],['Old Tower',310]],names:{'Tall Tower':['The Tall One','Высокая башня']},credit:{title:'Wikidata'}};
const years={title:'Population, total',unit:'people',rows:[['Japan',93216000,1960],['Japan',123975371,2024],['Sweden',7484656,1960],['Sweden',10569709,2024]],names:{Japan:['Япония']},credit:{title:'World Bank'}};
const long={title:'Life expectancy at birth, total',unit:'years',rows:Array.from({length:65},(_,i)=>['Japan',67.6956+i*.25,1960+i]),names:{},credit:{title:'World Bank'}};
test('a figure is held to the rows: rounding stays, a wrong value is replaced, a value with no row has it refused',()=>{
  const bars=(items,more={})=>held({kind:'bars',unit:'m',items,...more},[table]);
  assert.deepEqual(bars([['Tall Tower',828],['Second Tower',679]]).fig.items,[['Tall Tower',828],['Second Tower',679]],'679 is 678.9 as exactly as it is shown');
  const mended=bars([['The Tall One',830.5],['Высокая башня',828],['Second Tower',678.9]]);assert.deepEqual(mended.fig.items,[['The Tall One',828],['Высокая башня',828],['Second Tower',678.9]]);assert.deepEqual(mended.fixes,[[830.5,828]]);assert.equal(mended.credit.title,'Wikidata');
  assert.match(bars([['Tall Tower',828],['Fourth Tower',400]]).refused,/"Fourth Tower" is not among the fetched rows \(Tall Tower, Second Tower, Old Tower\)/);
  assert.match(bars([['Towers',[['Tall Tower',828],['Second Tower',679]]]]).refused,/is not among|parts within parts/);
  // Feet: no number agrees, so the fetched ones come with their own unit.
  const feet=bars([['Tall Tower',2717],['Second Tower',2227]],{unit:'ft'});assert.deepEqual(feet.fig.items,[['Tall Tower',828],['Second Tower',678.9]]);assert.equal(feet.fig.unit,'m');
  assert.match(held({kind:'flow',items:[['Tall Tower','Old Tower',3]]},[table]).refused,/cannot be drawn from these rows/);
  // By the id alone: the rows are put in whole.
  assert.deepEqual(held({kind:'radial',data:'t1'},[table]).fig,{kind:'radial',unit:'m',title:'height',items:[['Tall Tower',828],['Second Tower',678.9],['Old Tower',310]]});
});
test('years, scales and moments: the number of the year it says, in the scale the unit names',()=>{
  const of=(fig,language)=>held(fig,[years],language);
  assert.deepEqual(of({kind:'bars',unit:'million',items:[['Japan 2024',124],['Sweden 2024',11.2]]}).fig.items,[['Japan 2024',124],['Sweden 2024',10.569709]]);
  assert.deepEqual(of({kind:'bars',unit:'млн человек',title:'Население, 1960',items:[['Япония',93.2],['Sweden',7.5]]},'ru').fig.items,[['Япония',93.2],['Sweden',7.5]]);
  assert.match(of({kind:'bars',unit:'people',items:[['Japan 2024',124],['Sweden 2024',10.6]]}).refused,/10\^6 times too small in the unit "people"/,'millions that do not say so are not passed as people, nor is the sentence about them rewritten');
  assert.match(of({kind:'bars',items:[['Japan',5],['Sweden',6]]}).refused,/several years/);assert.match(of({kind:'bars',items:[['Japan 2010',5],['Sweden 2024',6]]}).refused,/not among|no row for/);
  const frames=of({kind:'bars',unit:'million',frames:[{at:'1960',items:[['Japan',93.2],['Sweden',7.5]]},{at:'2024',items:[['Japan',150],['Sweden',10.6]]}]});assert.deepEqual(frames.fig.frames[1].items,[['Japan',123.975371],['Sweden',10.6]]);
  const lines=held({kind:'lines',title:'Japan',data:'t1'},[long]);assert.equal(lines.fig.series[0][1].length,65);assert.deepEqual(lines.fig.series[0][1][0],[1960,67.6956]);
  assert.match(held({kind:'lines',series:[['Germany',[[1960,67.7],[1961,67.9],[1962,68.2]]]]},[long]).refused,/the line "Germany" is not among/,'another country\'s name on fetched numbers is as false as a made-up number');
  assert.match(held({kind:'lines',series:[['Japan',[[1950,60],[1961,67.9],[1962,68.2]]]]},[long]).refused,/no row for "Japan" in 1950/);
  // The writer is told few enough rows to read, the first and the last among them.
  const told=known(long,20);assert.ok(told.rows.Japan.length<=21&&told.more);assert.deepEqual(told.rows.Japan[0],[1960,67.696]);assert.equal(told.rows.Japan.at(-1)[0],2024);
});
const src={name:'World Bank',code:'NY.GDP.MKTP.CD',url:'https://data.worldbank.org/',licence:'CC BY 4.0'},rowsOf=(unit,rows,more={})=>({title:'x',unit,rows,names:{},source:src,credit:{},...more});
test('a right figure stays right whatever language names its scale: every word of the table, language by language',async t=>{
  const gdp=rowsOf('current US$',[['A',1.62e15],['B',2.3e15]]),same=(unit,language,by)=>{const h=held({kind:'bars',unit,items:[['A',1.62e15/by],['B',2.3e15/by]]},[gdp],language);assert.deepEqual([h.refused,h.fixes,h.fig?.unit],[undefined,[],unit],language+': '+unit)};
  const units={en:[['thousand people',1e3],['million US$',1e6],['US$ billion',1e9],['$bn',1e9],['current US$, trillions',1e12],['K people',1e3],['€M',1e6]],
    es:[['mil personas',1e3],['miles de dólares',1e3],['millones de dólares',1e6],['mil millones de dólares',1e9],['miles de millones de dólares',1e9],['billones de dólares',1e12],['mil M €',1e9]],
    pt:[['mil pessoas',1e3],['milhões de dólares',1e6],['US$ mi',1e6],['mil milhões de dólares',1e9],['bilhões de dólares',1e9],['US$ bi',1e9],['trilhões de dólares',1e12]],
    fr:[['milliers de dollars',1e3],['k€',1e3],['millions de dollars',1e6],['milliards de dollars',1e9],['Md€',1e9],['mille milliards de dollars',1e12]],
    de:[['Tausend Dollar',1e3],['Tsd. Dollar',1e3],['Mio. €',1e6],['Dollar in Millionen',1e6],['Milliarden Dollar',1e9],['Mrd. Dollar',1e9],['Billionen Dollar',1e12]],
    it:[['migliaia di dollari',1e3],['milioni di dollari',1e6],['miliardi di dollari',1e9],['mld di dollari',1e9],['mille miliardi di dollari',1e12]],
    nl:[['duizend dollar',1e3],['miljoen dollar',1e6],['mln dollar',1e6],['miljard dollar',1e9],['biljoen dollar',1e12]],
    pl:[['tys. dolarów',1e3],['miliony dolarów',1e6],['miliardów dolarów',1e9],['mld dolarów',1e9],['biliony dolarów',1e12]],
    tr:[['bin dolar',1e3],['milyon dolar',1e6],['milyar dolar',1e9],['trilyon dolar',1e12]],
    zh:[['千人',1e3],['万美元',1e4],['百万美元',1e6],['亿美元',1e8],['十亿美元',1e9],['万亿美元',1e12],['国内生产总值（亿美元）',1e8]],
    ja:[['千人',1e3],['万ドル',1e4],['百万ドル',1e6],['億ドル',1e8],['十億ドル',1e9],['兆ドル',1e12]],
    ko:[['천 명',1e3],['만 달러',1e4],['백만 달러',1e6],['억 달러',1e8],['십억 달러',1e9],['조 달러',1e12]],
    uk:[['тис. доларів',1e3],['мільйони доларів',1e6],['мільярди доларів',1e9],['млрд доларів',1e9],['трильйони доларів',1e12]],
    ru:[['тысячи долларов',1e3],['тыс. долларов',1e3],['миллионы долларов',1e6],['миллиарды долларов',1e9],['млрд долларов',1e9],['в миллиардах долларов',1e9],['триллионы долларов',1e12]]};
  assert.deepEqual(Object.keys(units).sort(),Object.keys(scaleTable).sort());
  for(const [language,list] of Object.entries(units))await t.test(language,()=>{for(const [unit,by] of list)same(unit,language,by)});
});
test('the sign of a unit is no scale, and a scale that cannot be told is never guessed: the figure is refused, nothing is rewritten',()=>{
  const as=(t,fig,language)=>held({kind:'bars',data:'t1',...fig},[t],language),v=h=>h.fig?.items.map(i=>i[1]);
  assert.deepEqual(v(as(rowsOf('mi',[['Nilo',4130],['Amazonas',3980]]),{},'pt')),[4130,3980]);
  const suns=rowsOf('kelvin',[['Sun',5772],['Sirius',9940]]),k=as(suns,{unit:'K',items:[['Sun',5772],['Sirius',9940]]},'en');assert.deepEqual(v(k),[5772,9940]);assert.equal(k.fig.unit,'kelvin');
  assert.deepEqual(v(as(suns,{unit:'K'},'en')),[5772,9940]);assert.deepEqual(v(as(rowsOf('m',[['a',12],['b',7]]),{unit:'m'},'en')),[12,7]);
  // What is divided by has a scale of its own, which is not that of the numbers.
  for(const [unit,l] of [['cases per million','en'],['Fälle pro Million','de'],['случаев на миллион','ru'],['每百万人','zh']])assert.deepEqual(v(as(rowsOf('cases per million people',[['a',12],['b',7]]),{unit,items:[['a',12],['b',7]]},l)),[12,7],unit);
  assert.deepEqual(v(as(rowsOf('kg',[['a',12],['b',7]]),{unit:'千克',items:[['a',12],['b',7]]},'zh')),[12,7]);
  const gdp=rowsOf('current US$',[['A',1.62e12],['B',2.3e12]]),near=[['A',1620],['B',2300]];
  for(const [unit,l] of [['Billion Dollar','de'],['billion US$',undefined],['K','en'],['Tausender','de'],['zillions','en']])assert.match(as(gdp,{unit,items:near},l).refused||'',/none of its numbers/,unit+' '+l);
  // The rows may be in millions themselves.
  assert.deepEqual(v(as(rowsOf('million US$',[['A',1620000],['B',2300000]]),{unit:'Milliarden Dollar',items:near},'de')),[1620,2300]);
  // A sentence in feet is not told in metres' numbers; one that is merely wrong is put right.
  assert.deepEqual(as(table,{unit:'ft',items:[['Tall Tower',2717],['Second Tower',2227]]}).fixes,[]);assert.deepEqual(as(table,{unit:'metres',items:[['Tall Tower',830.5]]}).fixes,[[830.5,828]]);
});
test('a year is no round number: only the same one agrees',()=>{
  const rows=[['Eiffel Tower',1889],['Tower Bridge',1894]],items=[['Eiffel Tower',1890],['Tower Bridge',1900]];
  for(const t of [rowsOf('',rows,{title:'year of inception'}),rowsOf('',rows,{title:'inception',years:true})]){const h=held({kind:'bars',items},[t],'en');assert.deepEqual(h.fig.items.map(i=>i[1]),[1889,1894]);assert.deepEqual(h.fixes,[[1890,1889],[1900,1894]])}
  assert.deepEqual(held({kind:'bars',items},[rowsOf('visitors',rows)],'en').fixes,[],'an amount may still be rounded');
});
test('lines of more names than can be drawn are refused with their number, never cut off; a name alone brings all its years',()=>{
  const rows=['Japan','Sweden','Norway','Chile','Peru','Kenya'].flatMap((n,i)=>[2000,2010,2020].map(y=>[n,i+y/1000,y])),six=rowsOf('years',rows),lines=(more,t=six)=>held({kind:'lines',data:'t1',...more},[t],'en');
  assert.match(lines({}).refused,/at most 4 names, and these are 6 \(Japan, Sweden, Norway, Chile, Peru, Kenya/);assert.match(lines({series:['Japan','Sweden','Norway','Chile','Peru'].map(n=>[n,[[2000,1],[2010,1],[2020,1]]])}).refused,/at most 4/);
  assert.deepEqual(lines({series:[['Kenya'],['Peru']]}).fig.series,[['Kenya',[[2000,7],[2010,7.01],[2020,7.02]]],['Peru',[[2000,6],[2010,6.01],[2020,6.02]]]]);
  assert.equal(lines({},rowsOf('years',rows.slice(0,12))).fig.series.length,4);
});
const open=[];afterEach(()=>{for(const c of open.splice(0))c.close()});
function studio(hand,statistics,mind=()=>{}){
  const log=[],models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
    const said=typeof input==='string'&&input[0]==='{'?JSON.parse(input):{};if(name==='hand')log.push(said);if(name==='mind')mind(said);
    const out=name==='hand'?await hand(said):'';text(out);return out;
  }})};
  const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish(){},brands:async()=>null,data:statistics});c.connect('en');open.push(c);
  return {c,log};
}
const step=o=>JSON.stringify({focus:'Towers',say:'The tallest tower stands 830.5 metres high.',key:'830.5 metres',color:'#4060a0',...o})+'\n';
const need=JSON.stringify({need:{data:'height',things:['Tall Tower','Second Tower','Old Tower']}})+'\n';
const statistics=()=>{const d=data(),where=fresh();return {find:(w,o)=>find(w,{...o,reach,line:d.line,...where})}};
test('need.data tells the writer the rows; its figure is put right, credited to the source, and a saved journey keeps the credit',{timeout:8000},async()=>{
  const s=studio(async r=>r.viewerSays?need:r.webAnswered?step({fig:{kind:'bars',title:'Height',unit:'m',items:[['Tall Tower',830.5],['Second Tower',678.9]]}}):'',statistics());
  await s.c.say('the tallest towers');await tick(60);
  const told=s.log.find(r=>r.webAnswered)?.webAnswered;
  assert.equal(told.data,'t1');assert.deepEqual(told.rows,[['Tall Tower',828],['Second Tower',678.9],['Old Tower',310,2020]]);assert.equal(told.unit,'m');assert.match(told.note,/"data":"t1"/);
  const shown=s.c.snapshot().steps.find(x=>x.focus==='Towers');
  assert.deepEqual(shown.fig.items,[{n:'Tall Tower',v:828},{n:'Second Tower',v:678.9}]);
  assert.equal(shown.say,'The tallest tower stands 828 metres high.','the sentence does not contradict its figure');assert.equal(shown.key,'828 metres');
  const credit={title:'Wikidata, CC0: height (P2048)',href:'https://www.wikidata.org/wiki/Q1',live:true};
  assert.deepEqual(shown.source,credit);
  const kept=sealed(still({...shown,made:Date.now(),era:3}));assert.deepEqual(kept.source,credit);assert.deepEqual(kept.fig,shown.fig);
});
test('a figure with a number nobody fetched is held back, the writer hears why once, and what it mends is shown',{timeout:8000},async()=>{
  const wrong=step({fig:{kind:'bars',items:[['Tall Tower',828],['Fifth Tower',555]]}});
  const good=studio(async r=>r.viewerSays?need:r.webAnswered?wrong:r.figureRefused?step({fig:{kind:'bars',data:'t1'}}):'',statistics());
  await good.c.say('towers');await tick(60);
  assert.match(good.log.find(r=>r.figureRefused).figureRefused.why,/"Fifth Tower" is not among/);
  const all=good.c.snapshot().steps.filter(x=>x.focus==='Towers');assert.equal(all.length,1);assert.deepEqual(all[0].fig.items.map(i=>i.v),[828,678.9,310]);
  // One that does not mend it is told once only; the step goes on without a figure.
  const bad=studio(async r=>r.viewerSays?need:r.webAnswered||r.figureRefused?wrong:'',statistics());
  await bad.c.say('towers');await tick(60);
  assert.equal(bad.log.filter(r=>r.figureRefused).length,1);
  const bare=bad.c.snapshot().steps.filter(x=>x.focus==='Towers');assert.equal(bare.length,1);assert.equal(bare[0].fig,undefined);
});
test('a figure without a data need stays as it is; one that nobody knows numbers for is not drawn from memory',{timeout:8000},async()=>{
  const free=studio(async r=>r.viewerSays?step({fig:{kind:'bars',unit:'kg',items:[['A',3],['B',4]]}}):'',statistics());
  await free.c.say('weights');await tick(40);
  const shown=free.c.snapshot().steps.find(x=>x.focus==='Towers');assert.deepEqual(shown.fig.items.map(i=>i.v),[3,4]);assert.equal(shown.source,undefined);
  const none=studio(async r=>r.viewerSays?JSON.stringify({need:{data:'height',things:['Nowhere Tower']}})+'\n':'',statistics());
  await none.c.say('nowhere');await tick(40);
  const told=none.log.find(r=>r.webAnswered).webAnswered;assert.equal(told.found,false);assert.match(told.note,/never draw one from memory/);
});
test('a busy minute: the question keeps its place in the line, and the next who asks the same has the answer',async()=>{
  const d=data(),where=fresh(),slow=async u=>{await tick(60);return d.line(u)},ask=()=>find('height',{things:['Tall Tower'],reach,line:slow,wait:20,...where});
  await assert.rejects(ask(),/no answer in time/);await tick(80);
  assert.deepEqual((await ask()).rows,[['Tall Tower',828]]);assert.equal(d.asked.length,1,'asked once');
});
test('Wikidata is asked within the one count of all Wikimedia sites',()=>{
  const code=fs.readFileSync(path.join(import.meta.dirname,'../../main/js/extensions/data/drivers/wikidata.js'),'utf8');
  assert.match(code,/service\('Wikimedia',350,undefined,wikimediaMost,\{shared:true,/,'the name of the count is that of the pictures, and so is its size');
});
test('the same figure again within five scenes is refused once; another view, other names or later scenes are no repeat',{timeout:8000},async()=>{
  const view=(fig,t=table)=>held(fig,[t]).view.key,all={kind:'bars',data:'t1'};
  assert.equal(view(all),view({kind:'bars',items:[['The Tall One',828],['Old Tower',310],['Second Tower',679]]}),'in another order and under other names');
  assert.notEqual(view(all),view({kind:'radial',data:'t1'}));assert.notEqual(view(all),view({kind:'bars',items:[['Tall Tower',828],['Old Tower',310]]}));
  const line=(a,b,s=1)=>view({kind:'lines',series:[['Japan',long.rows.filter(r=>r[2]>=a&&r[2]<=b&&(r[2]-a)%s===0).map(r=>[r[2],r[1]])]]},long);
  assert.equal(line(1960,2020),line(1960,2020,5),'the same line with years left out');assert.notEqual(line(1960,2020),line(1990,2020));
  const drawn=(focus,say,fig)=>step({focus,say,key:undefined,fig,list:{rows:[['one','two'],['three','four']]}}),words=['Granite foundations carry enormous weight downward.','Lifts travel quickly between crowded lobbies.','Window cleaners hang beside mirrored facades.','Architects argue about decorative spires endlessly.','Engineers tune giant pendulums against storms.'];
  const run=async(between,mended)=>{
    const s=studio(async r=>r.viewerSays?need:r.webAnswered?drawn('First','Three towers compared by their height.',{kind:'bars',data:'t1'})+words.slice(0,between).map((w,i)=>drawn('Between '+i,w)).join('')+drawn('Second','Measured again these giants keep their order.',{kind:'bars',data:'t1'}):r.figureRefused?mended:'',statistics());
    await s.c.say('towers');await tick(80);return {asked:s.log.filter(r=>r.figureRefused),steps:s.c.snapshot().steps};
  };
  let r=await run(1,drawn('Second','Measured again these giants keep their order.',{kind:'bars',data:'t1'}));
  assert.equal(r.asked.length,1);assert.match(r.asked[0].figureRefused.why,/"First" has just shown this very figure/);
  assert.ok(r.steps.find(x=>x.focus==='First').fig);assert.equal(r.steps.find(x=>x.focus==='Second').fig,undefined,'not mended: the step goes on without it');
  r=await run(1,drawn('Second','Measured again these giants keep their order.',{kind:'radial',data:'t1'}));assert.equal(r.steps.find(x=>x.focus==='Second').fig.form,'radial');
  r=await run(5,'');assert.equal(r.asked.length,0);assert.ok(r.steps.find(x=>x.focus==='Second').fig,'five scenes later it may come back');
});
test('the owner\'s contact goes to Wikidata as to the pictures\' Wikimedia, and lifts the one count they share; without it the ten a minute hold',async()=>{
  const real=globalThis.fetch,seen=[];globalThis.fetch=async(u,o)=>{if(new URL(u).hostname!=='www.wikidata.org')throw Error('a unit test asked '+u);seen.push(o.headers['User-Agent']);return new Response(JSON.stringify(await data().line(u)))};
  // Nine questions of this minute were asked by the pictures, or by another instance.
  const run=async reach=>{
    const count=fs.mkdtempSync(path.join(os.tmpdir(),'flow-count-')),book=path.join(count,'wikimedia.log');fs.writeFileSync(book,('t '+Date.now()+'\n').repeat(9));
    const g=gallery({book:'/dev/null/never.json',count,reach});try{return [await find('height',{things:['Tall Tower'],reach,wait:1500,...fresh()}).then(t=>t.rows,e=>e.message),fs.readFileSync(book,'utf8').trim().split('\n').length]}finally{g.close()}
  };
  try{
    assert.deepEqual(await run(reachable()),[[['Tall Tower',828]],10],'it is written into the same count');assert.deepEqual(seen,[clientName({contact:true},'tests@example.org')]);
    assert.deepEqual(await run(configure()),['no answer in time',9]);assert.equal(seen.length,1,'nobody was asked');
  }finally{globalThis.fetch=real}
});
test('the stream writer is told what has been drawn',{timeout:8000},async()=>{
  const minds=[],s=studio(async r=>r.viewerSays?need:r.webAnswered?step({fig:{kind:'bars',data:'t1'}})+step({focus:'Other',say:'Something else is weighed by hand here.',fig:{kind:'bars',title:'Weights',items:[['A',3],['B',4]]}}):'',statistics(),r=>{if(r.toldSoFar)minds.push(r.toldSoFar)});
  await s.c.say('towers');await tick(120);
  const told=minds.at(-1);assert.equal(told.find(x=>x.focus==='Towers').figure,'height; bars; Tall Tower, Second Tower, Old Tower; 2020');
});
