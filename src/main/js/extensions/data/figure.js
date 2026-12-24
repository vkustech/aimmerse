// Holds a figure to rows that were really fetched. A model writes the figure, or only names the rows by their id; what
// reaches the page carries the fetched values and no others. A value that is off is replaced, one with no row behind it
// has the whole figure refused, with a reason the writer can mend it by.
//
// A table: {title,unit,rows:[[label,value,year?]],names:{label:[other names]},credit}.
import {fold} from './store.js';
import {scaleOf} from './scales.js';
const amounts=['bars','treemap','rings','bubbles','radial','share'],MOST=40,LINES=4;
const yearIn=t=>{const m=/(?:^|[^\p{N}])((?:1[5-9]|20)\d\d)(?![\p{N}])/u.exec(String(t??''));return m?Number(m[1]):undefined};
const labels=t=>[...new Set(t.rows.map(r=>r[0]))],yearsOf=t=>[...new Set(t.rows.map(r=>r[2]).filter(y=>y!==undefined))];
class Refused extends Error{}
const no=why=>{throw new Refused(why)};
// A fetched number in the scale of the figure: as it was fetched where the scale is one, else without the dust of the division.
const scaled=(v,scale)=>scale===1?v:Number((v/scale).toPrecision(12)),digits=v=>{const s=String(v);return /e-/.test(s)?12:(s.split('.')[1]||'').length};
// The same number, as exactly as it is written: 5.5 for 5.536, 5540000 for 5536146, but not 5 million for it.
function agrees(v,row,scale,exact){
  // A year is no amount: 1890 is not 1889 rounded.
  if(exact)return v===row;
  const real=row/scale,d=digits(v);
  if(Math.abs(v-real)<=.5*10**-d*(1+1e-9)&&(d||Math.abs(real)>=1||v===real))return true;
  const zeros=/0+$/.exec(String(Math.abs(v)))?.[0].length||0;
  return !d&&zeros>0&&Math.abs(v-real)<=.5*10**zeros&&Math.abs(v-real)<=.005*Math.abs(real);
}
// Rows whose numbers are years themselves: when something was built, opened, born.
const ofYears=t=>t.years===true||/^years?$/i.test(t.unit||'')&&/^(year|date) of\b/i.test(t.title||'')||!t.unit&&/^year of\b/i.test(t.title||'');
// By what the numbers of a figure in this unit are to be multiplied to compare them with the rows, or sure:false where that
// cannot be told: then they are compared as they are.
function between(unit,t,language){
  if(ofYears(t)||String(unit).trim()===String(t.unit).trim()||fold(unit)&&fold(unit)===fold(t.unit))return {by:1,sure:true};
  const s=scaleOf(unit,language);return s.sure?{by:s.by/scaleOf(t.unit,'en').by,sure:true}:s;
}
// The power of ten that every number is off by, if it is one and the same: a scale that was not understood, no wrong numbers.
function shifted(pairs){
  const powers=pairs.map(([v,real])=>v&&real&&v/real>0?Math.round(Math.log10(real/v)):0);
  return powers[0]&&powers.every((p,i)=>p===powers[0]&&agrees(pairs[i][0],pairs[i][1],10**p))?powers[0]:0;
}
// Which label of the table a name in the figure means: itself or one of its other names, with or without what stands in brackets.
function labelled(t,name){
  const of=n=>{const k=fold(n);if(!k)return;const hit=labels(t).filter(l=>fold(l)===k);if(hit.length)return hit[0];const other=labels(t).filter(l=>(t.names?.[l]||[]).some(a=>fold(a)===k));return other.length===1?other[0]:undefined};
  return of(name)??of(String(name).replace(/\s*\([^)]*\)/g,''));
}
// What a figure shows, so that the same one is known when it comes again: the measure, the kind of view, whose numbers and
// of which years. Of a line only its ends count: the same years with some left out are the same line.
function viewOf(fig,t,rows){
  const names=[...new Set(rows.map(r=>fold(r[0])))].sort(),years=[...new Set(rows.map(r=>r[2]))].sort((a,b)=>a-b),lines=/^lines?$/.test(fig.kind);
  const said=[...new Set(rows.map(r=>r[0]))],span=years.filter(y=>y!==undefined);
  return {key:JSON.stringify([t.source?.name,t.source?.code,t.title,lines?'lines':fig.kind,Array.isArray(fig.frames),names,lines?[years[0],years.at(-1)]:years]),
    // The same in a few words, for whoever writes on.
    about:[t.title,lines?'lines':fig.kind,said.slice(0,6).join(', ')+(said.length>6?' and '+(said.length-6)+' more':''),span.length?span[0]+(span.length>1?' to '+span.at(-1):''):''].filter(Boolean).join('; ').slice(0,260)};
}
function check(fig,t,language){
  const unit=typeof fig.unit==='string'&&fig.unit.trim()?fig.unit:t.unit,{by:scale,sure}=between(unit,t,language),exact=ofYears(t),all=labels(t),years=yearsOf(t),titled=years.length>1?yearIn(fig.title):undefined,fixes=[];
  let right=0,seen=0;const used=new Set();
  const list=()=>all.slice(0,12).join(', ')+(years.length>1?', years '+Math.min(...years)+' to '+Math.max(...years):'');
  // The one row a name and a year stand for.
  function row(name,year,v){
    let label=labelled(t,name);
    if(!label){const y=yearIn(name);if(y!==undefined&&years.includes(y)){year??=y;const rest=String(name).replace(String(y),' ');label=fold(rest)?labelled(t,rest):all.length===1?all[0]:undefined}}
    if(!label)no('"'+String(name).slice(0,48)+'" is not among the fetched rows ('+list()+')');
    const own=t.rows.filter(r=>r[0]===label),dated=year===undefined?own:own.filter(r=>r[2]===undefined||r[2]===year);
    if(!dated.length)no('there is no row for "'+label+'" in '+year+' (years '+Math.min(...own.map(r=>r[2]))+' to '+Math.max(...own.map(r=>r[2]))+')');
    if(dated.length===1)return dated[0];
    const of=dated.find(r=>r[2]===titled)||dated.filter(r=>agrees(v,r[1],scale,exact)).at(-1);
    return of||no('"'+label+'" has rows for several years: write the year with the name, or use lines');
  }
  function value(name,year,v){
    if(typeof v!=='number'||!Number.isFinite(v))no('"'+String(name).slice(0,48)+'" has no plain number; parts within parts are not among the fetched rows');
    const r=row(name,year,v);seen++;used.add(r);
    if(agrees(v,r[1],scale,exact)){right++;return v}
    const real=scaled(r[1],scale);fixes.push([v,real]);return real;
  }
  const flat=(items,year)=>{
    if(!Array.isArray(items)||!items.length)no('the figure has no items');if(items.length>MOST)no('more than '+MOST+' items; use lines for many years');
    return items.map(i=>{if(!Array.isArray(i))no('an item is a name and a number');const y=typeof i[2]==='number'&&years.includes(i[2])?i[2]:year;return [String(i[0]??''),value(String(i[0]??''),y,i[1])]});
  };
  const {data,...out}=fig;let result;
  if(fig.kind==='line'||fig.kind==='lines'){
    const inside=fold(t.title);let series=fig.series??(fig.items?[['',fig.items]]:undefined);
    if(series===undefined){
      if(years.length<3)no('lines need at least three years, and the rows have '+(years.length||'none')+'; use bars');
      series=all.map(l=>[l]);
    }
    if(!Array.isArray(series)||!series.length)no('the figure has no series');
    // More than can be told apart are not cut off in silence: the sentence may be about the one that is missing.
    if(series.length>LINES)no('lines show at most '+LINES+' names, and these are '+series.length+' ('+list()+'): choose those the sentence is about, "series":[["'+all[0]+'"],["'+all[1]+'"]] (a name alone gets all its years), or use bars');
    result={...out,series:series.map(s=>{
      const name=String(s?.[0]??''),k=fold(name);
      // With one place in the rows a line may go unnamed or by the measure's name; by any other name it would be a false one.
      const label=labelled(t,name)??(all.length===1&&(!k||inside.includes(k)||k===fold(fig.title))?all[0]:undefined);
      if(!label)no('the line "'+name.slice(0,48)+'" is not among the fetched rows ('+list()+')');
      // A name alone stands for all its years.
      const points=s?.[1]===undefined?t.rows.filter(r=>r[0]===label&&r[2]!==undefined).map(r=>[r[2],scaled(r[1],scale)]):s[1];
      if(!Array.isArray(points)||!points.length)no('the line "'+name.slice(0,48)+'" has no points');
      return [name,points.map(p=>{if(!Array.isArray(p)||typeof p[0]!=='number')no('a point is a year and a number');return [p[0],value(label,p[0],p[1])]})];
    })};
  }else if(amounts.includes(fig.kind)){
    if(Array.isArray(fig.frames))result={...out,frames:fig.frames.map(f=>{const y=yearIn(f?.at);if(years.length>1&&y===undefined)no('each moment is a year of the rows: "at":"'+years[0]+'"');return {...f,items:flat(f?.items,y)}})};
    else{
      let items=fig.items;
      if(items===undefined){
        // Named by its rows alone: each thing's newest number, or one place year by year.
        const single=all.length===1&&years.length>1;
        items=(single?t.rows.map(r=>[String(r[2]),scaled(r[1],scale)]):all.map(l=>{const own=t.rows.filter(r=>r[0]===l),r=own.find(r=>r[2]===titled)||own.at(-1);return [l,scaled(r[1],scale),r[2]]}));
        if(single)out.ordered=true;
      }
      result={...out,items:flat(items)};
    }
  }else no('a figure of kind "'+String(fig.kind).slice(0,20)+'" cannot be drawn from these rows; use bars, lines, radial, bubbles, rings, treemap or share');
  // No number agrees, and it is the scale that is not understood: nothing is put right by a guess, neither here nor in the sentence.
  const off=!right&&!exact&&shifted(fixes);
  if(!right&&seen&&(off||!sure))no('none of its numbers is that of the rows'+(off?': all are 10^'+Math.abs(off)+' times too '+(off>0?'small':'large'):'')+' in the unit "'+String(unit).slice(0,40)+'", and the rows are in "'+(t.unit||'plain numbers')+'"; write the numbers as they are in the rows with that unit, or name the scale first in it, as a whole word ("million ...")');
  // Another unit was meant (feet for metres): with the fetched numbers goes their own unit, and what the sentence says in the
  // other one stays as it is.
  const other=!right&&seen&&scale===1;result.unit=other||!sure?t.unit:unit;
  const by=fixes[0]&&fixes[0][0]/fixes[0][1];
  if(other&&fold(t.unit)&&fold(unit)!==fold(t.unit)&&Math.abs(by-1)>.05&&fixes.every(([v,real])=>Math.abs(v/real/by-1)<.02))fixes.length=0;
  if(!result.title)result.title=t.title;
  return {fig:result,fixes,right,view:viewOf(fig,t,[...used])};
}
// Two amounts of the same things against each other: each axis is held to a table of its own.
function against(fig,tables,language){
  const items=Array.isArray(fig.items)?fig.items.filter(Array.isArray):[];if(items.length<4)no('a scatter needs at least four things');
  const axis=(k,unit,skip)=>{
    let best;for(const t of tables)if(t!==skip)try{const got=check({kind:'bars',unit:unit||t.unit,items:items.map(i=>[i[0],i[k]])},t,language);if(!best||got.right>best.got.right)best={t,got}}catch(error){if(!(error instanceof Refused))throw error}
    return best?.got.right*2>=items.length?best:no('the numbers of its '+(k===1?'x':'y')+' axis are not those of any fetched rows; a scatter needs a need line for each axis');
  };
  const x=axis(1,fig.x),y=axis(2,fig.y,x.t),{data,frames,...out}=fig;
  return {fig:{...out,items:items.map((i,n)=>[i[0],x.got.fig.items[n][1],y.got.fig.items[n][1]])},fixes:[...x.got.fixes,...y.got.fixes],view:{key:'scatter '+x.got.view.key+y.got.view.key,about:'scatter of '+x.got.view.about+' against '+y.t.title},tables:[x.t,y.t]};
}
// raw: the figure as the writer gave it. tables: the rows it may rest on, newest last. Answers {fig,credit,fixes,view}, the
// figure ready to be read like any other, or {refused} with the reason.
// language: that of the figure, if it is known; it tells what the scale words in its unit mean.
function held(raw,tables,language){
  if(!raw||typeof raw!=='object'||!tables.length)return {refused:'there are no fetched rows'};
  const code=/^[a-z]{2}$/.test(language)?language:undefined;let best,why;
  if(raw.kind==='scatter')try{const s=against(raw,tables,code);return {fig:s.fig,fixes:s.fixes,view:s.view,credit:s.tables[0].credit}}catch(error){if(error instanceof Refused)return {refused:error.message};throw error}
  for(const t of [...tables].reverse())try{const got=check(raw,t,code);if(!best||got.right>best.right)best={...got,credit:t.credit}}catch(error){if(!(error instanceof Refused))throw error;why??=error.message}
  return best?{fig:best.fig,fixes:best.fixes,view:best.view,credit:best.credit}:{refused:why};
}
// The rows as a writer is told them: short, and few enough to read. A long run of years is thinned; the figure that
// names the rows by their id is drawn from all of them.
const brief=v=>Number.isInteger(v)?v:Math.abs(v)>=1e5?Math.round(v):Number(v.toPrecision(5));
function known(t,most=80){
  const years=yearsOf(t),all=labels(t);
  if(years.length<2||t.rows.length===all.length)return {rows:t.rows.map(([l,v,y])=>[l,brief(v),...(y===undefined?[]:[y])])};
  const each=Math.max(3,Math.floor(most/all.length));let thinned=false;
  const rows=Object.fromEntries(all.map(l=>{const own=t.rows.filter(r=>r[0]===l),n=own.length,pick=n<=each?own:own.filter((_,i)=>i===n-1||i===0||Math.floor(i*(each-1)/(n-1))!==Math.floor((i-1)*(each-1)/(n-1)));if(n>each)thinned=true;return [l,pick.map(r=>[r[2],brief(r[1])])]}));
  return {rows,...(thinned?{more:'every year is there; these are some of them'}:{})};
}
export {held,known,labelled,agrees};
