// The scale a unit names: "million people", "млрд долларов", "miles de millones de euros", "億円". It is told only where it is
// certain. A unit's own sign (K, mi, t) is a unit, a scale after "per" belongs to what is divided by, and a word that means
// different amounts in the languages it may be in ("billion" in German) is not certain: whoever asks must not rescale by it.
import {fold} from './store.js';
// One table for the fourteen languages the page offers, in the forms that stand in a unit. Several of these in a row are
// multiplied: "mil millones", "тыс. млн", "mille miliardi".
const table={
  en:{1e3:'thousand thousands k',1e6:'million millions mln mn mio m',1e9:'billion billions bn bln b',1e12:'trillion trillions trn'},
  es:{1e3:'mil miles',1e6:'millón millones m',1e9:'millardo millardos',1e12:'billón billones'},
  pt:{1e3:'mil milhares',1e6:'milhão milhões mi',1e9:'bilhão bilhões bi',1e12:'trilhão trilhões tri bilião biliões'},
  fr:{1e3:'mille millier milliers k',1e6:'million millions m',1e9:'milliard milliards md mds mrd',1e12:'billion billions'},
  de:{1e3:'tausend tsd',1e6:'million millionen mio',1e9:'milliarde milliarden mrd',1e12:'billion billionen bio',1e18:'trillion trillionen'},
  it:{1e3:'mille mila migliaia',1e6:'milione milioni mln',1e9:'miliardo miliardi mld mrd',1e12:'bilione bilioni bln'},
  nl:{1e3:'duizend duizenden dzd',1e6:'miljoen miljoenen mln',1e9:'miljard miljarden mld mrd',1e12:'biljoen biljoenen bln'},
  pl:{1e3:'tysiąc tysiące tysięcy tysiącach tys',1e6:'milion miliony milionów milionach mln',1e9:'miliard miliardy miliardów miliardach mld',1e12:'bilion biliony bilionów bilionach bln'},
  tr:{1e3:'bin b',1e6:'milyon mn',1e9:'milyar mr mlr',1e12:'trilyon'},
  ru:{1e3:'тысяча тысячи тысяч тысячах тыс',1e6:'миллион миллионы миллиона миллионов миллионах млн',1e9:'миллиард миллиарды миллиарда миллиардов миллиардах млрд',1e12:'триллион триллионы триллиона триллионов триллионах трлн'},
  uk:{1e3:'тисяча тисячі тисяч тисячах тис',1e6:'мільйон мільйони мільйона мільйонів мільйонах млн',1e9:'мільярд мільярди мільярда мільярдів мільярдах млрд',1e12:'трильйон трильйони трильйона трильйонів трильйонах трлн'},
  // Signs, not words: each is a number, and those side by side are multiplied (十亿, 백만). 兆 is a million or a million millions in Chinese.
  zh:{10:'十',100:'百',1e3:'千',1e4:'万 萬',1e8:'亿 億',0:'兆'},
  ja:{10:'十',100:'百',1e3:'千',1e4:'万',1e8:'億',1e12:'兆'},
  ko:{10:'십',100:'백',1e3:'천',1e4:'만',1e8:'억',1e12:'조'},
};
// Scale words that are the names of units as well count only before "of" or beside money: "miles de toneladas", "US$ mi".
const twins=new Set(['mi','miles']),of=new Set(['de','di','of','von','van']),
  // What may stand before a scale without taking it for its own: "US$ billion", "in Millionen", "в миллионах".
  money=/^(us|usd|eur|gbp|jpy|cny|rub|euros?|dollars?|current|constant|international|\p{Sc})$/u,lead=new Set(['in','en','em','w','в','у']),
  divided=/(^|[^\p{L}])(per|pro|par|por|je|na|на|başına|başı)(?!\p{L})|[每毎당]|あたり|当たり|に対|につき/u;
const books=new Map();
function readings(language){
  if(!books.has(language)){
    const book=new Map();
    // English too, as the writers are told the rows in it; of a language nobody knows, every reading.
    for(const l of Object.hasOwn(table,language||'')?new Set([language,'en']):Object.keys(table))for(const [by,words] of Object.entries(table[l]))for(const w of words.split(' ')){const k=fold(w).normalize('NFC');if(!book.has(k))book.set(k,new Set());book.get(k).add(Number(by))}
    books.set(language,book);
  }
  return books.get(language);
}
const signs=/[十百千万萬亿億兆]+|[십백천만억조]+/u;
const NONE={by:1,sure:true},UNSURE={by:1,sure:false};
// Answers {by,sure}: by what the figure's numbers are to be multiplied, or sure:false where a scale may be meant and cannot be told.
function scaleOf(unit,language){
  const said=String(unit??'').normalize('NFC').trim(),book=readings(language);if(!said)return NONE;
  // "1000 people", "10^6 t": a number of its own.
  if(/^[x×]?\s*['’]?\d/iu.test(said))return UNSURE;
  const only=k=>{const all=book.get(k);return all?.size===1?[...all][0]:0};
  const run=signs.exec(said);
  if(run&&[...run[0]].some(c=>book.has(c))){
    const before=said.slice(0,run.index),after=said.slice(run.index+run[0].length),by=[...run[0]].reduce((n,c)=>n*only(c),1);
    // A small sign alone may begin another word: 千克 is a kilogram, 百分比 a percentage, 만족도 satisfaction.
    const clear=/[万萬亿億억]|兆|백만|천만/u.test(run[0])||/^$|^[^\p{L}]|^([人名元円吨個个台件辆]|美元|ドル|トン|명|달러|원|톤|대|개|유로)/u.test(after);
    return by&&clear&&!divided.test(said)&&/^$|[(（:：,，]\s*$|^\p{Sc}\s*$/u.test(before)?{by,sure:true}:UNSURE;
  }
  const parts=[...said.matchAll(/[\p{L}\p{M}]+|\p{Sc}|[^\p{L}\p{M}\p{Sc}\s.]+/gu)].map(m=>m[0]),keys=parts.map(p=>/\p{L}/u.test(p)?fold(p).normalize('NFC'):p);
  // One letter is a scale only as it is written for one, and only beside money or before what is counted by it: "M€", "$bn", "K
  // people". "m" is a metre, "K" a kelvin. "t" and "T" are never one.
  const word=i=>/^\p{L}/u.test(parts[i]||''),coin=i=>/^\p{Sc}$/u.test(parts[i]||'');
  const letter=i=>keys[i]?.length===1&&word(i),stands=i=>coin(i-1)||coin(i+1)||(parts[i]!=='m'&&word(i+1));
  const at=keys.findIndex((k,i)=>book.has(k)&&!(parts[i]==='m'&&!stands(i)));if(at<0)return NONE;
  let by=1,sure=!keys.slice(0,at).length||keys.slice(0,at).every(k=>money.test(k))||/^[(,:]$/.test(parts[at-1])||lead.has(keys[at-1]);
  if(divided.test(said.toLowerCase())&&(at>0&&!/^[(,:]$/.test(parts[at-1])||/başı/i.test(said)))sure=false;
  for(let i=at,had=false;;i++){
    if(book.has(keys[i])){by*=only(keys[i]);if(letter(i)&&!had&&!stands(i)||twins.has(keys[i])&&!of.has(keys[i+1])&&!coin(i-1)&&!coin(i+1))sure=false;had=true}
    else if(!(of.has(keys[i])&&book.has(keys[i+1])))break;
  }
  return sure&&by?{by,sure:true}:UNSURE;
}
export {scaleOf,table};
