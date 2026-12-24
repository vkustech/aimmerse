// Small things every part says the same way: who is asking, a label that is safe to show, a place in words.
const headers={'User-Agent':'FlowChannel/0.1 (local interactive viewer; Node.js)'};
const label=v=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').trim().slice(0,32):undefined;
// The same place as one line of words: "Paris, Texas, United States".
const placeName=spot=>[spot.name,spot.admin1!==spot.name&&spot.admin1,spot.country].filter(Boolean).join(', ');
// The name of an author out of a source's own author field, which on Wikimedia Commons is HTML and often goes on about the
// file, the licence or the camera. Only the name is kept; '' when the field names nobody: whoever shows it says so.
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—'};
const words=html=>html.replace(/<[^>]*>/g,' ').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi,(all,d,h,n)=>d||h?String.fromCodePoint(Math.min(0x10ffff,d?Number(d):parseInt(h,16))):entities[n.toLowerCase()]??' ')
  .replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').replace(/\s+/g,' ').replace(/ ([,.;:)])/g,'$1').replace(/\( /g,'(').trim();
function creator(field){
  const html=String(field||'').replace(/<(style|script|table)\b[^]*?<\/\1>/gi,' ').replace(/<(\w+)[^>]*display:\s*none[^>]*>[^<]*<\/\1>/gi,' ');
  // The first line that says anything; a link that opens it is the name, unless more names follow it.
  const line=html.split(/<br\b[^>]*>|<\/(?:p|div|li|tr|h\d)>|\n/i).find(part=>words(part))||'';
  const link=/^(?:\s|<(?!a\b)[^>]*>)*<a\b[^>]*>([^]*?)<\/a>([^]*)$/i.exec(line);
  let name=link&&words(link[1])&&!/^(?:[,&+\/;(-]|and\b|und\b|et\b|with\b)/i.test(words(link[2]))?words(link[1]):words(line);
  name=name.replace(/\s+i?\s*(?:The source code of|This (?:file|image|photo|picture|vector|W3C|SVG|work)\b|Original (?:uploader|image)\b|Derivative work\b|Uploaded by\b|Camera location\b|Own work\b|https?:)[^]*$/i,'').replace(/\s*\((?:talk|user|contributions?|[^()]*·[^()]*)\)/gi,'')
    .replace(/^(?:(?:photo(?:graph(?:er|ed)?)?|picture|image|author|created|made|taken)(?:\s+(?:by|credit))?\s*:|(?:photo(?:graph(?:ed)?)?|picture|image|created|made|taken) by|user:|©|\(c\))\s*/i,'').replace(/^User:/i,'').replace(/[\s,;:|(-]+$/,'').trim();
  if(name.length>60)name=name.slice(0,61).replace(/[\s,;:(-]+\S*$/,'');
  return /^(?:unknown|anonymous|unidentified|not (?:known|stated|provided)|n\/?a|own work|see (?:below|description|source|file)\b.*|https?:.*|www\..*|wikimedia commons|[\W_]*)(?: (?:author|photographer|artist|maker)s?)?$/i.test(name)?'':name;
}
export {headers,label,placeName,creator};
