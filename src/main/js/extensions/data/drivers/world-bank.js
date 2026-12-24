// Statistics of countries and world regions by year, from the World Bank's World Development Indicators (open data,
// no key): about 1500 measures since 1960. Its interface has no search by words, so its list of measures is fetched
// once and searched here; a measure is fetched whole, for every country and year, in one question. That way nobody
// outside learns which countries were asked about, and the next question about the same measure asks nobody. (It is
// also the one form that answers at once: questions about single countries took from half a second to over a minute.)
import {kept,fold} from '../store.js';
// Everyday words for a measure, and the measure they mean: what the names alone would leave open.
const usual=[[/^(total )?population( size)?$|^(number of )?(people|inhabitants)$/,'SP.POP.TOTL'],[/^life expectancy( at birth)?$/,'SP.DYN.LE00.IN'],
  [/^(co2|carbon dioxide|carbon)( emissions?)? (per capita|per person|per head)$|^(per capita|per person) (co2|carbon dioxide|carbon)( emissions?)?$/,'EN.GHG.CO2.PC.CE.AR5'],[/^(total )?(co2|carbon dioxide|carbon) emissions?$/,'EN.GHG.CO2.MT.CE.AR5'],
  [/^(greenhouse gas|ghg) emissions? (per capita|per person|per head)$/,'EN.GHG.ALL.PC.CE.AR5'],[/^(gdp|gross domestic product)$/,'NY.GDP.MKTP.CD'],[/^(gdp|gross domestic product|income) (per capita|per person|per head)$/,'NY.GDP.PCAP.CD'],
  [/^(gdp|economic) growth( rate)?$/,'NY.GDP.MKTP.KD.ZG'],[/^inflation( rate)?$/,'FP.CPI.TOTL.ZG'],[/^unemployment( rate)?$/,'SL.UEM.TOTL.ZS'],[/^(total )?(fertility( rate)?|births per woman|children per woman)$/,'SP.DYN.TFRT.IN'],
  [/^birth rate$/,'SP.DYN.CBRT.IN'],[/^death rate$/,'SP.DYN.CDRT.IN'],[/^(infant mortality)( rate)?$/,'SP.DYN.IMRT.IN'],[/^(child|under 5|under five) mortality( rate)?$/,'SH.DYN.MORT'],[/^(internet users?|internet use|internet access)( share)?$/,'IT.NET.USER.ZS'],
  [/^population density$/,'EN.POP.DNST'],[/^(urban population|urbani[sz]ation)( share| rate)?$/,'SP.URB.TOTL.IN.ZS'],[/^forest (area|cover)( share)?$/,'AG.LND.FRST.ZS'],[/^(surface |total )?area$/,'AG.SRF.TOTL.K2'],[/^land area$/,'AG.LND.TOTL.K2'],
  [/^(gini|gini index|gini coefficient|income inequality)$/,'SI.POV.GINI'],[/^military (spending|expenditure)( share)?$/,'MS.MIL.XPND.GD.ZS'],[/^population growth( rate)?$/,'SP.POP.GROW']];
const idle=new Set('the a an of in at by for and or to from with per number rate total level share over since between each every how many much average annual yearly latest current national country countries world'.split(' '));
const same={co2:['carbon'],ghg:['greenhouse'],person:['capita'],head:['capita'],people:['population'],spending:['expenditure'],users:['using'],jobless:['unemployment'],cars:['vehicles'],deaths:['death','mortality'],births:['birth'],women:['female'],men:['male'],girls:['female'],boys:['male']};
const stem=w=>w.length>4?w.replace(/(ies|es|s|e|y)$/,''):w;
// "Unemployment, total (% of total labor force) (modeled ILO estimate)": the unit stands in the first of the closing brackets.
function parts(name){
  const m=/^(.*?)\s*((?:\([^()]*\)\s*)+)$/.exec(name),[unit='',...more]=m?[...m[2].matchAll(/\(([^()]*)\)/g)].map(x=>x[1].trim()):[];
  return {title:(m?m[1]:name)+(more.length?' ('+more.join(', ')+')':''),unit:unit||(/^population\b/i.test(name)?'people':'')};
}
// The measures whose names hold every word that was asked, the plainest name first; the ones for one sex or one age stand behind.
function choose(list,words){
  const said=fold(words),byId=new Map(list.map(i=>[i.id,i])),code=byId.get(String(words).trim().toUpperCase());if(code)return [code];
  const known=byId.get(usual.find(([r])=>r.test(said))?.[1]),wants=said.split(' ').filter(w=>w&&!idle.has(w)).map(w=>[w,...(same[w]||[])].map(stem));
  const fits=wants.length?list.map(i=>{const has=fold(i.name).split(' ').map(stem);if(!wants.every(w=>w.some(x=>has.includes(x))))return;
    const starts=wants[0].some(x=>has[0]===x)?0:4,narrow=!/\b(fe)?male|ages|quintile|youth\b/.test(said)&&/female|\bmale\b|\bages?\b|quintile|youth/i.test(i.name)?20:0;return {i,at:has.length+starts+narrow-(/\btotal\b/i.test(i.name)?2:0)}}).filter(Boolean).sort((a,b)=>a.at-b.at).map(x=>x.i):[];
  return [...new Set([known,...fits].filter(Boolean))];
}
// A country as people name it, in English or in the viewer's language: the bank's own name ("Korea, Rep."), its codes,
// and the everyday name of its two-letter code, which Node.js knows in every language.
// (Making one of Node.js's registers of names takes milliseconds, asking it almost none: each is made once.)
const registers=new Map(),registerOf=(l,style)=>{const k=l+style;if(!registers.has(k)){let r=null;try{r=new Intl.DisplayNames([l],{type:'region',style,fallback:'none'})}catch{}registers.set(k,r)}return registers.get(k)};
const styles=['long','short'];
function called(code,language){
  const out=[];for(const l of new Set([language,'en']))for(const style of styles)try{const n=registerOf(l,style)?.of(code);if(n)out.push(n)}catch{}
  return [...new Set(out)];
}
// A figure may name a country in the language of the viewer, which is not always known: in these its name is told apart.
const spoken=['de','fr','es','it','pt','nl','pl','tr','ru','uk','zh','ja','ko'];
// Names the two registers above do not hold.
const also={USA:['USA','US','America','United States of America'],GBR:['UK','Britain','Great Britain'],TUR:['Turkey','Turkiye'],CZE:['Czech Republic'],WLD:['World','the world','global'],EUU:['EU'],COD:['DR Congo','Democratic Republic of the Congo'],COG:['Republic of the Congo'],NLD:['Holland'],ARE:['UAE'],EMU:['Eurozone'],MMR:['Burma']};
const namesOf=(c,language)=>[...(c.group?[]:called(c.iso2,language)),c.name,...(also[c.id]||[]),c.id];
async function find(words,{places=[],years,language='en',signal,reach,fetcher,keep=30,folder,memory,wait}={}){
  const store={days:keep,signal,...(folder?{folder}:{}),...(memory?{memory}:{}),...(wait?{wait}:{})};
  // The two lists stand behind every measure: one failure of theirs must not silence all of them for as long as it does one.
  const lists={...store,failed:10000};
  // A question goes on when its asker has left: what it brings is kept for the next one.
  const get=async(role,query,vars)=>{
    const url=reach.entry('world-bank',role,vars)+'?'+new URLSearchParams({format:'json',...query}),res=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(90000)});
    if(!res.ok){await res.body?.cancel?.();throw Error('The World Bank answered '+res.status)}
    const body=await res.json();if(!Array.isArray(body)||!Array.isArray(body[1]))throw Error('The World Bank gave no rows');
    if(body[0]?.pages>1)throw Error('The World Bank gave only a part');
    return body;
  };
  const countries=await kept('world-bank countries',async()=>(await get('countries',{per_page:'600'}))[1].map(c=>({id:c.id,iso2:c.iso2Code,name:String(c.name).trim(),...(c.region?.value==='Aggregates'?{group:true}:{})})),lists);
  const at=new Map();for(const c of countries)for(const n of namesOf(c,language))if(!at.has(fold(n)))at.set(fold(n),c);
  let named=places,rest=String(words);
  // "life expectancy in Japan": a place that was not given apart is taken out of the words.
  if(!named.length){named=[];for(const [n,c] of [...at].filter(([n])=>n.length>3).sort((a,b)=>b[0].length-a[0].length)){const s=' '+fold(rest)+' ';if(s.includes(' '+n+' ')){named.push(c.group?c.name:called(c.iso2,'en')[0]||c.name);rest=s.replace(' '+n+' ',' ').replace(/ (in|of|for|and) $/,' ').trim()}}}
  const chosen=[],missing=[];for(const p of named){const c=at.get(fold(p));if(!c)missing.push(p);else if(!chosen.includes(c))chosen.push(c)}
  if(!chosen.length)return null;
  const list=await kept('world-bank indicators',async()=>(await get('indicators',{per_page:'5000'}))[1].map(i=>({id:i.id,name:String(i.name).replace(/\s+/g,' ').trim()})),lists),[measure,...others]=choose(list,rest);
  if(!measure)return null;
  const all=await kept('world-bank series '+measure.id,async()=>{
    const [head,rows]=await get('series',{per_page:'30000'},{code:measure.id}),by={};
    for(const r of rows)if(typeof r.value==='number'&&/^\d{4}$/.test(r.date))(by[r.countryiso3code||r.country?.id]??=[]).push([+r.date,r.value]);
    return {updated:head.lastupdated,by};
  },store);
  const rows=[],names={},none=[];
  for(const c of chosen){
    const label=c.group?c.name:called(c.iso2,language)[0]||c.name,series=(all.by[c.id]||all.by[c.iso2]||[]).toSorted((a,b)=>a[0]-b[0]);
    // Without years, the newest number there is; its year is in the row, as it may differ from country to country.
    const some=!years?series.slice(-1):series.filter(([y])=>years.list?years.list.includes(y):y>=years.from&&y<=years.to);
    if(!some.length){none.push(label);continue}
    names[label]=[...new Set([...namesOf(c,language),...(c.group?[]:spoken.flatMap(l=>called(c.iso2,l)))])];for(const [y,v] of some)rows.push([label,v,y]);
  }
  if(!rows.length)return null;
  if(!years)rows.sort((a,b)=>b[1]-a[1]);
  const {title,unit}=parts(measure.name),note=[missing.length?'not known here as a country or region: '+missing.join(', '):'',none.length?'no number for '+none.join(', ')+(years?' in these years':''):'',
    others.length?'other measures of these words: '+others.slice(0,4).map(o=>o.name+' = '+o.id).join('; '):''].filter(Boolean).join('. ');
  return {title,unit,rows,names,source:{name:'World Bank',url:reach.link('world-bank','page',{code:measure.id}),licence:'CC BY 4.0',code:measure.id},...(note?{note}:{})};
}
export {find,choose,parts};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'world-bank',provider:'world-bank',name:'World Bank Indicators',kind:'knowledge',purpose:'Statistics of countries and world regions by year since 1960, for figures drawn from real numbers.',
    entry:{countries:'https://api.worldbank.org/v2/country',indicators:'https://api.worldbank.org/v2/source/2/indicator',series:'https://api.worldbank.org/v2/country/all/indicator/{code}'},
    links:{page:'https://data.worldbank.org/indicator/{code}'},sends:'the code of a measure, never the countries that were asked about',credit:{title:'World Bank, CC BY 4.0',href:'https://data.worldbank.org/'},terms:'https://datahelpdesk.worldbank.org/knowledgebase/articles/889392'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='world-bank',kind='api',calls={find};
