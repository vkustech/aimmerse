// The scenes that were ready and never seen are kept between runs (last.json): the next start with nothing said shows
// them at once, while the writers get ready, and the stream goes on from them. The last scenes that were seen are kept
// as words only, for the writers to know what has been told; the page never gets them again.
import fs from 'node:fs';
import {dirname} from 'node:path';
import {known,tongue,written} from './languages.js';
const DAYS=7,AHEAD=9,TOLD=3;
// Words that tie a sentence to the moment it was written.
// Words that stand by themselves, language by language. "hier" is "here" in German and Dutch, "nu" is a nude in French,
// "ora" is an hour in Italian: such a word counts only in company that settles it. No quantifier stands in another and
// a match starts only where a word does, so the time grows with the text and no faster.
const words=[
  String.raw`hoy|ahora|ayer|anoche|(?<!(?:la|una|cada|otra|media|de) )mañana|est[ae] (?:mañana|tarde|noche|semana|fin de semana|mes|año|primavera|verano|otoño|invierno|momento|instante)`,
  String.raw`hoje|agora|ontem|amanhã|[nd]?(?:est|ess)[ae] (?:manhã|tarde|noite|semana|fim de semana|mês|ano|primavera|verão|outono|inverno|momento|instante)`,
  String.raw`aujourd['’]hui|maintenant|demain|avant-hier|d['’]hier|hier(?=,| (?:soir|matin|encore|après-midi))|en ce moment|(?:ce (?:matin|soir|week-end|mois|printemps)|cet (?:après-midi|été|automne|hiver)|cette (?:nuit|semaine|année))(?!-là)`,
  String.raw`heut(?:e|ig\p{L}*)|jetzt|(?:vor)?gestern|übermorgen|(?<!(?:am|jeden|jedem|einem|einen|den|dem|der|ein|guten|nächsten|elke|iedere|de|een) )morgen|im moment|in diesem (?:moment|augenblick)|diese[rsnm]? (?:morgen|abend|nacht|woche|wochenende|monats?|jahr(?:es)?|frühling|frühjahr|sommer|herbst|winter)s?`,
  String.raw`oggi|adesso|proprio ora|ora (?:è|sono|si)|ieri|domani|stamattina|stamani|stasera|stanotte|quest['’](?:anno|estate|autunno|inverno)|quest[ao] (?:mattina|sera|notte|settimana|fine settimana|weekend|mese|primavera|inverno|momento|istante)`,
  String.raw`vandaag|gisteren|van(?:ochtend|morgen|middag|avond|nacht)|(?:juist|precies|net) nu|nu (?:is|zijn|staat|ligt|valt|waait|schijnt|gaat|komt|bloeit|bloeien)|op dit moment|deze (?:ochtend|avond|nacht|week|maand|lente|zomer|herfst|winter)|dit (?:weekend|jaar|voorjaar|najaar)`,
  String.raw`dziś|dzisiaj|dzisiejsz\p{L}*|teraz|wczoraj\p{L}*|jutro|jutrzejsz\p{L}*|w tej chwili|(?:w )?tym (?:tygodniu|miesiącu|roku)|(?:w )?ten weekend|tego (?:ranka|wieczoru|tygodnia|miesiąca|roku|lata)|tej (?:nocy|wiosny|jesieni|zimy)`,
  String.raw`bugün\p{L}*|şimdi\p{L}*|şu an(?:da|ki)?|dün(?:kü|den)?|yarın(?:ki|dan|a)?|bu (?:sabah|akşam|gece|hafta sonu|hafta|ay|yıl|sene|ilkbahar|sonbahar|bahar|yaz|güz|kış)(?:ki|nın|nin|ın|in|un|ün)?`,
  String.raw`сьогодн\p{L}*|зараз|щойно|[ву]чора\p{L}*|цього (?:ранку|вечора|тижня|місяця|року|літа)|цієї (?:ночі|миті|весни|осені|зими)|цими вихідними`,
];
// Korean words take their particles without a space, so only their beginning is a boundary. Chinese and Japanese have
// none at all: what stands before or after tells 现在 (now) from 出现在 (appears in), 本周 (this week) from 日本周边.
const signs=[
  String.raw`(?<!\p{L})(?:오늘|지금|방금|어제|어젯밤|내일|올해|올(?:봄|여름|가을|겨울)|이번 (?:달|주(?![인제자요])|봄|여름|가을|겨울))`,
  String.raw`今[天日晚夜早晨朝晩年月週春夏秋冬]|(?<![出体體实實実呈表发發発展重浮])[现現]在|此刻|刚刚|刚才|昨[天日晚夜晩]|明[天早晚晩]|明日(?!香)|(?<![日基])本[周週月日]|这个?(?:周末|周|星期|月|春天|夏天|秋天|冬天)`,
  String.raw`今(?:は|も|こそ|まさに|、)|たった今|この(?:瞬間|週末|春|夏|秋|冬)`,
];
const moment=new RegExp([/\b(today|tonight|tomorrow|yesterday|right now|just now|at this hour|this (?:morning|afternoon|evening|night|week|weekend|month|year|season|winter|spring|summer|autumn|fall))\b|(?<!\p{L})(?:сегодня\p{L}*|завтра|вчера|сейчас|этим утром|только что|этим вечером|этой ночью|(?:на )?этой недел[еи]|эту неделю|в эти выходные|в этом (?:месяце|году)|этого (?:месяца|года)|этой (?:зимой|весной|осенью)|этим летом)(?!\p{L})/iu.source,'(?<!\\p{L})(?:'+words.join('|')+')(?!\\p{L})',...signs].join('|'),'iu');
const own=p=>!!p&&(p.own===true||String(p.id).startsWith('own'));
// What may outlive the run at all, seen or not: nothing of a place, a shop or a live source, no picture the viewer brought.
const lasting=s=>!s.place&&!s.card&&!s.brief&&!s.things&&!s.source?.live&&!own(s.photo)&&!own(s.versus?.photo)&&!moment.test([s.focus,s.say,...(s.photo?.tour||[]).map(t=>t.say)].join(' '));
// One that has its photograph and waits for something to be built is a plain picture.
const building=s=>s.mech&&!s.mechanism||s.build&&!s.model||s.solid&&!s.solidScene||s.form&&!s.shape;
const settle=s=>{if(s.done||!s.photo||!building(s))return s;const {mech,part,lead,machine,build,solid,solidOf,form,insured,...plain}=s;return {...plain,done:true}};
// Nothing of it is still being made, and there is something to show. One whose photograph alone was still looked for
// when the run ended is shown with what was made in its place.
const complete=s=>!!s.say&&(!!s.done||s.photo===undefined)&&!!(s.photo||s.shape||s.model||s.map||s.fig||s.solidScene||s.mechanism)&&(!s.form||!!s.shape)&&(!s.build||!!s.model)&&(!s.solid||!!s.solidScene)&&(!s.mech||!!s.mechanism);
// A way on that opens a live source belongs to the run that found the source.
const offersOf=s=>{const left=(s.offers||[]).filter(o=>!/^join\b/i.test(o.means||''));return left.length?left:undefined};
// A scene is kept in the language it carries, unless its script is another one's. One that carries none is kept only if its
// sentence tells: brought back to a page of another language it would be foreign there.
const languageOf=(s,page)=>known(s.language)&&tongue(s.say,s.language)===s.language?s.language:written(s.say,page);
const pictured=s=>[s.photo?.id,s.versus?.photo?.id].filter(Boolean);
// seen, ahead: scenes; brief: how a scene is told to the writers; address: where a picture comes from.
// rest: kept scenes of other languages, as they lie in the file; they stay there until they expire.
function pack({seen=[],ahead=[],rest=[],language='en'},{version,brief,address}){
  const kept=[];
  for(const one of ahead){
    const s=settle(one);if(kept.length>=AHEAD)break;if(!lasting(s)||!complete(s))continue;
    const own=languageOf(s,language);if(!own)continue;
    const addresses=pictured(s).map(address);if(addresses.every(Boolean))kept.push({...s,photo:s.photo||null,done:true,addresses,offers:offersOf(s),language:own});
  }
  return {version,ahead:[...kept,...rest],seen:seen.filter(s=>s.say&&lasting(s)).slice(-TOLD).map(s=>({...brief(s),made:s.made}))};
}
// language: only scenes in it come back. adopt: takes a picture's address back, or throws; stored: whether its file is still on this disk.
function unpack(raw,{version,language='en',adopt,stored=()=>true,now=Date.now()}){
  const none={ahead:[],seen:[],rest:[]};if(!raw||typeof raw!=='object'||raw.version!==version||!Array.isArray(raw.ahead)||!Array.isArray(raw.seen))return none;
  const young=s=>s&&typeof s==='object'&&typeof s.say==='string'&&now-s.made>=0&&now-s.made<DAYS*864e5;
  const fresh=raw.ahead.filter(young),here=s=>s.language===language;
  return {seen:raw.seen.filter(young).slice(-TOLD),rest:fresh.filter(s=>!here(s)).slice(0,AHEAD*2),
    ahead:fresh.filter(here).filter(s=>{try{return lasting(s)&&complete(s)&&Array.isArray(s.addresses)&&s.addresses.length===pictured(s).length&&s.addresses.every(a=>{adopt(a);return stored(a)})}catch{return false}}).slice(0,AHEAD).map(({addresses,...s})=>s)};
}
const read=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}};
// Written aside and put in place at once: two instances on one folder may replace each other's list, never tear it.
let count=0;
function write(file,data){
  const part=file+'.'+process.pid+'.'+(++count)+'.part';
  try{fs.mkdirSync(dirname(file),{recursive:true,mode:0o700});fs.writeFileSync(part,JSON.stringify(data),{mode:0o600});fs.renameSync(part,file)}catch{try{fs.rmSync(part,{force:true})}catch{}}
}
export {pack,unpack,read,write};
