// Text from outside is written by strangers: a page made to stall whoever reads it must cost no more than its length.
// Every shape here made a pattern of the readers run for seconds to hours before; each parse now ends at once.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../main/js/core/entrypoints.js';
import {page,sheet,picturesOf,goods} from '../../main/js/extensions/pages/drivers/open-web.js';
import {github} from '../../main/js/extensions/pages/drivers/github.js';
import {things,named} from '../../main/js/extensions/live/index.js';
import {creator,unlink,retag,uncomment,cut,tame} from '../../main/js/core/plain.js';
import {digest} from '../../main/js/core/digest.js';
import {siteColour} from '../../main/js/core/look.js';
import {words} from '../../main/js/core/contract.js';
import {extensionsOf} from '../../main/js/core/extensions.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {photo} from '../../main/js/extensions/pictures/library.js';
import {slug} from '../../main/js/extensions/builders/drivers/mechanisms.js';
import {channel} from './closing.js';

// A reader that takes time with the square of its input needs tens of seconds on these; a second, as the best of three
// runs, tells it from a linear one on any machine, however slow or loaded.
const N=300000,LIMIT=1000,fill=s=>s.repeat(Math.ceil(N/s.length)).slice(0,N),url='https://x.example/';
const shapes=['<','<a ','<a href="x">','<a ><img ','<a href="http:x">abc</a>','<img src=x>','<img src="http:x">','<img src="a.svg">','<!--','<!-- <','<script ','<script>','<script type="application/ld+json">','<style>','<svg ','<main>','<nav ','<title>','<meta name="','<meta property="og:image" ','<meta content="x" ','<head','<table>','<table><tr><td>',
  '<table><caption>','<tr>','<td></td>','<p ','<h1','<br ','</','&','&#','&a','[','![','[[]','[a](','![a](','![a]( ','(·','a (',' ','\n','\n ','\t',',','"','name ','display:','<b display:none>','<item>','<item ','<entry><title>','<link ','<media:content ','<description>','<![CDATA['];
// A table as wide in one row as it is long: columns times rows.
const wide='<table><tr>'+'<td>1</td>'.repeat(9000)+'</tr>'+'<tr><td>a</td><td>1</td></tr>'.repeat(7000)+'</table>',goodsOf='<script type="application/ld+json">['+Array(5000).fill('{"@type":"Product","name":"a","image":"x:"}').join()+']</script>';
const quick=(what,run)=>{let ms=Infinity;for(let i=0;i<3&&ms>=LIMIT/5;i++){const t=performance.now();run();ms=Math.min(ms,performance.now()-t)}assert.ok(ms<LIMIT,what+' took '+Math.round(ms)+' ms')};
// The first run of a pattern is slower than the rest: it is not what is measured.
page({url,text:'<p>one</p>'.repeat(900)});creator('<a>one</a>');

test('no page, feed or table of a hostile shape takes a reader more than a moment',()=>{
  for(const s of [...shapes.map(fill),...shapes.map(s=>'<table><tr><td>'+fill(s)),wide,goodsOf]){
    const name=JSON.stringify(s.slice(0,40));
    quick('page '+name,()=>page({url,text:s}));
    quick('feed '+name,()=>sheet({url,type:'text/xml',text:'<?xml version="1.0"?><item>'+s+'</item>'}));
    quick('feed without an end '+name,()=>sheet({url,type:'text/xml',text:'<rss>'+s}));
    quick('table file '+name,()=>sheet({url:url+'a.csv',type:'text/csv',text:'a,b\n'+s+'\n'+'a,1\n'.repeat(500)}));
    quick('pictures '+name,()=>picturesOf(s,url));quick('goods '+name,()=>goods(s,url));
  }
});
test('no author field, home page or record of a live source of a hostile shape does either',()=>{
  for(const s of shapes.map(fill)){
    const name=JSON.stringify(s.slice(0,20));
    quick('author '+name,()=>creator(s));quick('author after a name '+name,()=>creator('<a href="x">Ann</a>'+s));
    quick('colour '+name,()=>siteColour(s));quick('colour '+name,()=>siteColour('<meta name="theme-color" content='+s+'>'));
    quick('records '+name,()=>{const v=tame([{id:1,name:'a',description:s},{id:2,name:'b',description:s}]);named(v);things(v,()=>true);digest(v,6000)});
    quick('JSON '+name,()=>sheet({url,type:'application/json',text:JSON.stringify({a:s})}));
  }
  const keys=Object.fromEntries(Array.from({length:9000},(_,i)=>['k'+i,'x']));quick('JSON of many keys',()=>sheet({url,type:'application/json',text:JSON.stringify([{...keys},...Array(9000).fill({k0:'x'})])}));
});
test('no answer of a driver, title of a picture or name of a thing does either',async t=>{
  t.mock.method(console,'warn',()=>{});let title;
  const x=extensionsOf(configure(),{},{get:async()=>({status:200,text:JSON.stringify({items:[{t:title}]})})});
  x.line({for:'facts',id:'strange',name:'Strange',purpose:'Facts of a stranger.',entry:{search:'https://facts.example.org/s?q={words}'},read:{search:{items:'items',title:'t'}}});
  for(const s of [...shapes.map(fill),fill('<')+'>',fill('< >')]){
    const name=JSON.stringify(s.slice(0,20));
    quick('words '+name,()=>{try{words(s,'x')}catch{}});quick('thing '+name,()=>slug(s));
    quick('picture '+name,()=>photo({id:'1',width:2000,height:1500,title:s,creator:s,source:s,license:s,license_version:s,thumbnail:'https://api.openverse.org/v1/images/1/thumb/',foreign_landing_url:'https://a.example/'}));
  }
  // A driver is asked thirty times at most in a session: the shapes that hold a tag that never ends are enough here.
  for(const s of ['<','<a ','< >','</','<!--','&'].map(fill)){title=s;let ms=Infinity;for(let i=0;i<3&&ms>=LIMIT/5;i++){const at=performance.now();await x.need({facts:'frost',from:'strange'});ms=Math.min(ms,performance.now()-at)}assert.ok(ms<LIMIT,'driver '+JSON.stringify(s.slice(0,9))+' took '+Math.round(ms)+' ms')}
});
test('no address a writer has compared with the ones already seen does either',async t=>{
  const {default:https}=await import('node:https'),real=https.get;t.after(()=>{https.get=real});https.get=()=>{throw Error('nothing is read here')};
  // Places side by side, and places parted by a sign that the address is full of: the best of three rounds, each with all of them.
  const site='https://a.example.org/',row=entry=>JSON.stringify({source:{name:'S'+entry.length,purpose:'something to read',entry}})+'\n',entries=[...[2,5,9].map(n=>site+'{words}'.repeat(n)+'!'),...[2,5,9].map(n=>site+'{words}a'.repeat(n)+'!'),site+'{words}-'.repeat(12)+'!'];
  let best=Infinity;
  for(let i=0;i<3&&best>=LIMIT/5;i++){
    let took=0;const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){if(name!=='hand'||!String(input).includes('viewerSays'))return '';const at=performance.now();text(entries.map(row).join(''));took=performance.now()-at;return ''}})};
    const c=channel({models,pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},publish(){},brands:async()=>null});c.connect('en');
    await c.say('see '+site+'a'.repeat(200)+' and '+site+'a-'.repeat(100));c.close();assert.ok(took>0,'the lines were read');best=Math.min(best,took);
  }
  assert.ok(best<LIMIT,'the lines took '+Math.round(best)+' ms');
});
test('no description of a repository does either',async()=>{
  const {default:https}=await import('node:https'),{PassThrough}=await import('node:stream'),real=https.get;let body='';
  https.get=(u,o,cb)=>{const res=Object.assign(new PassThrough(),{statusCode:200,headers:{}}),p=u.pathname;queueMicrotask(()=>{cb(res);res.end(/readme$/.test(p)?body:/releases$/.test(p)?JSON.stringify([{tag_name:'1',body:body.slice(0,N)}]):/commits$|contributors$|issues$/.test(p)?'[]':'{"full_name":"a/b","default_branch":"m"}')});return {on(){},destroy(){}}};
  try{for(const s of shapes){body=fill(s);const t=performance.now();await github(new URL('https://github.com/a/b'),AbortSignal.timeout(5000));const ms=performance.now()-t;assert.ok(ms<LIMIT*2,JSON.stringify(s)+' took '+Math.round(ms)+' ms')}}finally{https.get=real}
});
test('what the linear steps leave is what the patterns before them left',()=>{
  const some=['a<b>c</b>d <i','<<b>>x','x<!-- a --><!-- b','<script>1</script ><SCRIPT a>2</Script>3<script>4','<table><tr><td>[a](b) ![c](d "e") [[f](g)] [h] (i) ![j](','<br><BR/><broken>'];
  for(const s of some){
    assert.equal(retag(s,'<'),s.replace(/<[^>]*>/g,' '));assert.equal(uncomment(s),s.replace(/<!--[\s\S]*?-->/g,' '));
    assert.equal(cut(s,'script|style'),s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi,' '));assert.equal(retag(s,'<br\\b','\n'),s.replace(/<br\b[^>]*>/gi,'\n'));
    assert.equal(unlink(s,()=>' ',true),s.replace(/!\[[^\]]*\]\([^)]*\)/g,' '));assert.equal(unlink(s,w=>w),s.replace(/\[([^\]]*)\]\([^)]*\)/g,'$1'));
  }
});
