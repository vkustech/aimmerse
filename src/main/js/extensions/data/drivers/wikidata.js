// One quantity of several named things (how high, how long, how heavy, since when), from Wikidata (CC0, no key). The
// things are named as the English Wikipedia titles its articles, so that one question brings them all; only a name it
// has no article for is searched. Wikimedia's limits hold across all its sites (mediawiki.org, Wikimedia APIs/Rate limits:
// ten questions a minute from a client that names no contact), so every question here goes through the same kind of line
// as the pictures' (library.js), with the same count of a minute kept on disk: a count of its own would break the limit. The owner's contact, if given, goes along and lifts it for all of them.
import {service,wikimediaMost} from '../../pictures/index.js';
import {kept,fold} from '../store.js';
// The quantities by the words people use for them; the second of two is taken where the things lack the first.
const quantities=[[/^(height|tall|tallest|high|highest)$/,['P2048','P2044']],[/^(length|long|longest)$/,['P2043']],[/^(width|wide)$/,['P2049']],[/^(elevation|altitude|height above sea level|summit)$/,['P2044']],[/^(area|surface area|surface|size)$/,['P2046']],
  [/^(population|inhabitants|people)$/,['P1082']],[/^(mass|weight|heavy)$/,['P2067']],[/^(year )?(built|founded|established|inception|founding|opened|opening|age|year)( year)?$|^year of (inception|founding|construction|opening)$/,['P571','P1619']],
  [/^(depth|deep|deepest)$/,['P4511']],[/^diameter$/,['P2386']],[/^radius$/,['P2120']],[/^(speed|velocity)$/,['P2052']],[/^density$/,['P2054']],[/^volume$/,['P2234']],[/^(discharge|flow)$/,['P2225']],[/^(watershed|basin|drainage basin)( area)?$/,['P2053']],[/^prominence$/,['P2660']],
  [/^(melting point|melting temperature)$/,['P2101']],[/^(boiling point|boiling temperature)$/,['P2102']],[/^(span|longest span|main span)$/,['P2787']],[/^(floors|storeys|stories)( above ground)?$/,['P1101']],[/^(capacity|seats)$/,['P1083']],[/^(orbital period|year length)$/,['P2146']],
  [/^(cost|budget|price)$/,['P2130']],[/^(box office|gross)$/,['P2142']],[/^(visitors|visitors per year)$/,['P1174']],[/^(students|number of students)$/,['P2196']],[/^(employees|staff)$/,['P1128']],[/^(duration|running time)$/,['P2047']],[/^wingspan$/,['P2050']],[/^(year of birth|birth year|born)$/,['P569']],[/^(year of death|death year|died)$/,['P570']],[/^(publication|release|publication year|release year|published|released)$/,['P577']]];
// The signs of its commonest units, the same in every language; any other unit is asked for by its name.
const signs={Q199:'',Q11573:'m',Q828224:'km',Q174728:'cm',Q174789:'mm',Q3710:'ft',Q253276:'mi',Q712226:'km²',Q25343:'m²',Q35852:'ha',Q232291:'sq mi',Q11570:'kg',Q41803:'g',Q191118:'t',Q100995:'lb',Q25267:'°C',Q4917:'US$',Q4916:'€',Q577:'years',Q573:'days',Q25235:'h',Q7727:'min',Q11574:'s',Q180154:'km/h',Q182429:'m/s',Q794261:'m³/s',Q4243638:'km³',Q25517:'m³'};
// What the properties above are called, so that no question is spent on it.
const titles={P2048:'height',P2044:'elevation above sea level',P2043:'length',P2049:'width',P2046:'area',P1082:'population',P2067:'mass',P571:'year of inception',P1619:'year of opening',P4511:'depth',P2386:'diameter',P2120:'radius',P2052:'speed',P2054:'density',P2234:'volume',P2225:'discharge',P2053:'watershed area',P2660:'topographic prominence',P2101:'melting point',P2102:'boiling point',P2787:'longest span',P1101:'floors above ground',P1083:'maximum capacity',P2146:'orbital period',P2130:'cost',P2142:'box office',P1174:'visitors per year',P2196:'students',P1128:'employees',P2047:'duration',P2050:'wingspan',P569:'year of birth',P570:'year of death',P577:'year of publication'};
const YEAR='year',SEARCHED=3;
// "Architectural height", "total length in km": words that only say how a quantity is meant are left out of it.
const quantityOf=said=>{const bare=said.replace(/\b(architectural|structural|total|overall|full|official|maximum|exact) /g,'').replace(/ (in|of) .*$/,'').trim();for(const w of [said,bare]){const hit=quantities.find(([r])=>r.test(w));if(hit)return hit[1]}};
let line;
const polite=()=>line??=service('Wikimedia',350,undefined,wikimediaMost,{shared:true,ids:['wikidata']});
const yearOf=t=>{const m=/^([+-])(\d+)-/.exec(t?.time||'');return m&&t.precision>=9?(m[1]==='-'?-1:1)*Number(m[2]):undefined};
// The statements of an entity that count: the preferred ones, else the ordinary, never one marked as wrong; newest first.
function statements(entity,property){
  const all=(entity.claims?.[property]||[]).filter(s=>s.rank!=='deprecated'&&s.mainsnak?.datavalue).map((s,i)=>{
    const v=s.mainsnak.datavalue.value,q=s.qualifiers||{},when=yearOf(q.P585?.[0]?.datavalue?.value);
    const value=v.amount!==undefined?Number(v.amount):yearOf(v),unit=v.amount!==undefined?/Q\d+$/.exec(v.unit)?.[0]||'Q199':YEAR;
    return {value,unit,when,part:!!q.P518,rank:s.rank,i};
  }).filter(s=>Number.isFinite(s.value));
  const best=all.filter(s=>s.rank==='preferred');
  return {all,best:(best.length?best:all).toSorted((a,b)=>(b.when??-1e9)-(a.when??-1e9)||a.part-b.part||a.i-b.i)};
}
async function find(words,{things=[],places=[],years,language='en',signal,reach,keep=30,folder,memory,wait,line:given}={}){
  const names=(things.length?things:places).slice(0,12);if(!names.length||years)return null;
  const said=fold(words),key='wikidata '+[said,language,...names.map(fold).sort()].join('|');
  // In a busy minute a question keeps its place in the line though its asker has stopped waiting: one minute later it is
  // answered, and what it brings is there when the same is asked again.
  const limit=AbortSignal.timeout(80000),go=given||polite();
  const once=(query,until)=>go(reach.entry('wikidata','api')+'?'+new URLSearchParams({format:'json',maxlag:'5',...query}),until,0);
  // An answer that did not come in nine seconds usually comes at once when asked again: once, never after a refusal.
  const ask=(query,until=limit)=>once(query,until).catch(error=>{if(until.aborted||!/timeout/i.test(error.message))throw error;return once(query,until)}).catch(error=>{throw limit.aborted?Error('Wikidata did not answer in time'):error});
  return kept(key,async()=>{
    let properties=quantityOf(said),title;
    if(!properties){const p=(await ask({action:'wbsearchentities',search:said.slice(0,60),language:'en',uselang:'en',type:'property',limit:'5'}))?.search?.find(p=>['quantity','time'].includes(p.datatype)&&(fold(p.label)===said||(p.aliases||[]).some(a=>fold(a)===said)));if(!p)return null;properties=[p.id];title=p.label}
    const upper=n=>n.charAt(0).toUpperCase()+n.slice(1),languages=[...new Set(['en',language])].join('|'),props={props:'claims|labels|aliases|sitelinks',sitefilter:'enwiki',languages};
    const found=Object.values((await ask({action:'wbgetentities',sites:'enwiki',titles:names.map(upper).join('|'),...props}))?.entities||{}).filter(e=>e.claims);
    const has=e=>properties.some(p=>statements(e,p).best.length),of=new Map();
    for(const n of names){const e=found.find(e=>fold(e.sitelinks?.enwiki?.title)===fold(n));if(e&&has(e))of.set(n,e)}
    // A name with no article, or whose article is about something else of that name: looked for by its label, a few at most.
    const lost=names.filter(n=>!of.has(n)).slice(0,SEARCHED),hits=[];
    // The first answer is not lost for the sake of these: with the minute's questions used up, what is there is told as it is.
    let cut=false;const soon=AbortSignal.any([signal,limit,AbortSignal.timeout(9000)].filter(Boolean));
    try{for(const n of lost)hits.push([n,((await ask({action:'wbsearchentities',search:n,language:'en',uselang:'en',type:'item',limit:'4'},soon))?.search||[]).filter(s=>fold(s.match?.text)===fold(n)||fold(s.label)===fold(n)).map(s=>s.id)]);
    const ids=[...new Set(hits.flatMap(([,l])=>l))];
    if(ids.length){const more=(await ask({action:'wbgetentities',ids:ids.join('|'),...props},soon))?.entities||{};for(const [n,l] of hits){const id=l.find(id=>more[id]?.claims&&has(more[id]));if(id)of.set(n,more[id])}}}
    catch(error){if(!of.size)throw error;cut=true}
    if(!of.size)return null;
    // One figure holds one quantity in one unit: those most of the things have. No number is ever converted.
    const most=list=>[...list.reduce((m,x)=>m.set(x,(m.get(x)||0)+1),new Map())].sort((a,b)=>b[1]-a[1])[0]?.[0];
    const property=most([...of.values()].map(e=>properties.find(p=>statements(e,p).best.length))),unit=most([...of.values()].flatMap(e=>[...new Set(statements(e,property).best.map(s=>s.unit))]));
    const rows=[],known={},ids2=[],without=names.filter(n=>!of.has(n)),differs=[],others=[];
    for(const [n,e] of of){
      const {all,best}=statements(e,property),s=best.find(s=>s.unit===unit)||all.find(s=>s.unit===unit),label=e.labels?.[language]?.value||e.labels?.en?.value||n;
      if(!s){(best.length?differs:without).push(n);continue}
      if(known[label])continue;
      known[label]=[n,e.labels?.en?.value,e.sitelinks?.enwiki?.title,...[language,'en'].flatMap(l=>(e.aliases?.[l]||[]).map(a=>a.value))].filter(Boolean).filter((x,i,l)=>l.indexOf(x)===i).slice(0,40);
      rows.push([label,s.value,...(s.when!==undefined?[s.when]:[])]);ids2.push([s.value,e.id]);
      const rest=[...new Set(all.filter(x=>x.unit===unit&&x.value!==s.value&&x.when===undefined).map(x=>x.value))];if(rest.length)others.push(label+' '+rest.slice(0,3).join(', '));
    }
    if(!rows.length)return null;
    rows.sort((a,b)=>b[1]-a[1]);ids2.sort((a,b)=>b[0]-a[0]);
    const named=unit!==YEAR&&signs[unit]===undefined?(await ask({action:'wbgetentities',ids:unit,props:'labels',languages:'en'}))?.entities||{}:{};
    const note=[without.length?(cut?'could not be looked up now: ':'no such number for ')+without.join(', '):'',differs.length?'given only in another unit, so left out: '+differs.join(', '):'',others.length?'Wikidata also holds other values: '+others.join('; '):''].filter(Boolean).join('. ');
    return {title:title||titles[property]||said,unit:unit===YEAR?'':signs[unit]??named[unit]?.labels?.en?.value??'',rows,names:known,...(unit===YEAR?{years:true}:{}),...(cut?{partial:true}:{}),
      source:{name:'Wikidata',url:reach.link('wikidata','page',{id:ids2[0][1]}),licence:'CC0',code:property},...(note?{note}:{})};
  },{days:keep,signal,...(folder?{folder}:{}),...(memory?{memory}:{}),wait:wait??30000});
}
export {find,statements};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'wikidata',provider:'wikidata',name:'Wikidata',kind:'knowledge',purpose:'One quantity of several named things (height, length, area, mass, year), for figures drawn from real numbers.',
    entry:{api:'https://www.wikidata.org/w/api.php'},links:{page:'https://www.wikidata.org/wiki/{id}'},
    sends:'the names of the things and of the quantity',contact:true,credit:{title:'Wikidata, CC0',href:'https://www.wikidata.org/'},terms:'https://www.wikidata.org/wiki/Wikidata:Data_access'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='wikidata',kind='api',calls={find};
