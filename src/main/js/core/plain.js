// Small things every part says the same way: a label that is safe to show, a place in words.
const label=v=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').trim().slice(0,32):undefined;
// The same place as one line of words: "Paris, Texas, United States".
const placeName=spot=>[spot.name,spot.admin1!==spot.name&&spot.admin1,spot.country].filter(Boolean).join(', ');
// ---- marks taken out of fetched text. Whoever wrote that text may have written it to stall this process: a pattern
// such as <[^>]*> tried at every "<" of a page of nothing but "<" costs the square of its length, and no time limit can
// interrupt it. So nothing here looks ahead twice: each step finds the next mark, goes on behind it, and a mark that
// is found nowhere is never looked for again. At most PARSED characters of a page are read at all.
const PARSED=300000;
const known=new Map(),finder=source=>{let r=known.get(source);if(!r){if(known.size>200)known.clear();known.set(source,r=new RegExp(source,'gi'))}return r};
const next=(r,text,from)=>{r.lastIndex=from;return r.exec(text)};
// Every tag that begins with `start` (the source of a pattern, "<" and the name), up to its ">": {at,end,text}.
function* tags(html,start){
  for(let from=0,m;m=next(finder(start),html,from);from=html.indexOf('>',m.index)+1){const end=html.indexOf('>',m.index+m[0].length);if(end<0)return;yield {at:m.index,end:end+1,text:html.slice(m.index,end+1)}}
}
// The same tags, each replaced by `put`.
function retag(html,start,put=' '){let out='',from=0;for(const t of tags(html,start)){out+=html.slice(from,t.at)+put;from=t.end}return out+html.slice(from)}
// Every <name ...>...</name>, up to the first end of the same name: {name,at,end,open,inner}. names: "td|th".
function* blocks(html,names){
  const start='<('+names+')\\b',never=new Set(),all=names.split('|').length;
  for(let from=0,m;never.size<all&&(m=next(finder(start),html,from));){
    from=m.index+m[0].length;const name=m[1].toLowerCase();if(never.has(name))continue;
    const open=html.indexOf('>',from);if(open<0)return;
    const close=next(finder('</'+name+'>'),html,open+1);if(!close){never.add(name);continue}
    from=close.index+close[0].length;yield {name,at:m.index,end:from,open:html.slice(m.index,open+1),inner:html.slice(open+1,close.index)};
  }
}
const block=(html,names)=>blocks(html,names).next().value;
function cut(html,names,put=' '){let out='',from=0;for(const b of blocks(html,names)){out+=html.slice(from,b.at)+put;from=b.end}return out+html.slice(from)}
// Whatever stands between two marks, the marks included: comments.
function between(text,open,close,put=' '){let out='',from=0;for(;;){const a=text.indexOf(open,from),b=a<0?-1:text.indexOf(close,a+open.length);if(b<0)return out+text.slice(from);out+=text.slice(from,a)+put;from=b+close.length}}
const uncomment=html=>between(html,'<!--','-->');
// The value of an attribute of one tag, in either kind of quotes.
const attribute=(tag,name)=>{const m=next(finder('(?<![\\w:-])'+name+'=(?:"([^"]*)|\'([^\']*))'),tag,0);return m?m[1]??m[2]:undefined};
// Links and pictures of Markdown, [words](address) and ![words](address); put(words,address) is what stands there then.
function unlink(text,put,picture=false){
  let out='',from=0,at=0,words=-1,end=-1;const mark=picture?'![':'[';
  while((at=text.indexOf(mark,at))>=0){
    const inside=at+mark.length;
    // The nearest end is the same one for every mark before it: it is looked for once.
    if(words<inside&&(words=text.indexOf(']',inside))<0)break;
    if(text[words+1]!=='('){at=inside;continue}
    if(end<words+2&&(end=text.indexOf(')',words+2))<0)break;
    out+=text.slice(from,at)+put(text.slice(inside,words),text.slice(words+2,end));at=from=end+1;
  }
  return out+text.slice(from);
}
// Fetched records, made safe for whoever reads their texts with patterns later (digest.js): in a long text the tags and the
// pictures of Markdown go, and so does the beginning of one that never ends.
const tame=v=>typeof v==='string'?v.length>300?unlink(retag(v,'<'),()=>' ',true).replace(/<|!(?=\[)/g,' '):v:Array.isArray(v)?v.map(tame):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,tame(x)])):v;
// The name of an author out of a source's own author field, which on Wikimedia Commons is HTML and often goes on about the
// file, the licence or the camera. Only the name is kept; '' when the field names nobody: whoever shows it says so.
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—'};
const words=html=>retag(html,'<').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi,(all,d,h,n)=>d||h?String.fromCodePoint(Math.min(0x10ffff,d?Number(d):parseInt(h,16))):entities[n.toLowerCase()]??' ')
  .replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').replace(/\s+/g,' ').replace(/ ([,.;:)])/g,'$1').replace(/\( /g,'(').trim();
// Words the page itself would not show: a tag that hides them, the words, its end.
function unhide(html){
  let out='',from=0;
  for(const t of tags(html,'<\\w+')){
    if(t.at<from||!/display:\s*none/i.test(t.text))continue;
    const shut='</'+/^<(\w+)/.exec(t.text)[1]+'>',end=html.indexOf('<',t.end);if(end<0)break;
    if(html.slice(end,end+shut.length).toLowerCase()===shut.toLowerCase()){out+=html.slice(from,t.at)+' ';from=end+shut.length}
  }
  return out+html.slice(from);
}
function creator(field){
  const html=unhide(cut(String(field||'').slice(0,20000),'style|script|table'));
  // The first line that says anything; a link that opens it is the name, unless more names follow it.
  const line=retag(html,'<br\\b','\n').split(/<\/(?:p|div|li|tr|h\d)>|\n/i).find(part=>words(part))||'';
  const link=block(line,'a'),after=link?words(line.slice(link.end)):'';
  let name=link&&!words(line.slice(0,link.at))&&words(link.inner)&&!/^(?:[,&+\/;(-]|and\b|und\b|et\b|with\b)/i.test(after)?words(link.inner):words(line);
  // What follows is tried from many places in the name, so it gets a short one: at most 60 characters of it are kept.
  name=name.slice(0,400);
  name=name.replace(/\s+i?\s*(?:The source code of|This (?:file|image|photo|picture|vector|W3C|SVG|work)\b|Original (?:uploader|image)\b|Derivative work\b|Uploaded by\b|Camera location\b|Own work\b|https?:)[^]*$/i,'').replace(/\s*\((?:talk|user|contributions?|[^()]*·[^()]*)\)/gi,'')
    .replace(/^(?:(?:photo(?:graph(?:er|ed)?)?|picture|image|author|created|made|taken)(?:\s+(?:by|credit))?\s*:|(?:photo(?:graph(?:ed)?)?|picture|image|created|made|taken) by|user:|©|\(c\))\s*/i,'').replace(/^User:/i,'').replace(/[\s,;:|(-]+$/,'').trim();
  // Marks in square brackets beside the name (a user, a mail address, a site) and the year before it are no part of it either.
  name=name.replace(/\s*\[[^\]]*(?:\]|$)/g,'').replace(/^(?:1[89]|20)\d\d by /i,'');
  // What was done to the file, by somebody the line does not name any more ("..., cleaned up and colour-corrected by"), is no
  // part of the author's name.
  name=name.replace(/\s*[,;(][^,;(]*\s(?:by|from|with|via)$/i,'').replace(/(?:\s(?:and|\w+ed|up))+\s(?:by|from|with)$/i,'');
  if(name.length>60)name=name.slice(0,61).replace(/[\s,;:(-]+\S*$/,'');
  return /^(?:unknown|anonymous|unidentified|not (?:known|stated|provided)|n\/?a|own work|see (?:below|description|source|file)\b.*|https?:.*|www\..*|wikimedia commons|[\W_]*)(?: (?:author|photographer|artist|maker)s?)?$/i.test(name)?'':name;
}
// ---- characters that nobody sees. A model writes one now and then in the middle of a word ("f", two zero-width spaces,
// "loor"), and a reader that takes text literally refuses the whole answer for it.
// Code and expressions: no such character means anything there, and every kind of space is a space.
const legible=code=>typeof code==='string'?code.replace(/\p{Cf}/gu,'').replace(/[\p{Zs}\u2028\u2029]/gu,' '):code;
// JSON: outside its strings as in code. Inside them words are kept as they are written: only the marks that never belong to
// a word go, and a joiner goes only beside Latin, Greek or Cyrillic letters: Persian, Hindi and emoji are spelled with them.
const hidden=/\p{Cf}|[^\S \t\r\n]/u,within=/[\u00ad\u200b\u2060-\u2064\ufeff]|(?<=[\u0000-\u052f])[\u200c\u200d]|[\u200c\u200d](?=[\u0000-\u052f])/g;
const tidy=json=>hidden.test(json)?json.replace(/"(?:[^"\\\n]|\\.)*"|[^"]+|"/g,part=>part.length>1&&part[0]==='"'?part.replace(within,''):legible(part)):json;
export {legible,tidy,label,placeName,creator,PARSED,tags,retag,blocks,block,cut,uncomment,attribute,unlink,tame};
