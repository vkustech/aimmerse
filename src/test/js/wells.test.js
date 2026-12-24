// Where a photograph comes from: the article the writer names, the open archive, and what both say about a file: who made
// it, under what licence, how large it is, and whether it is a view or a sheet.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {gallery} from '../../main/js/extensions/pictures/index.js';
import {creator} from '../../main/js/core/plain.js';
const answer=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
async function fetching(reply,run){const real=globalThis.fetch,seen=[];globalThis.fetch=async u=>{const url=new URL(String(u));seen.push(url);return reply(url)};try{return await run(seen)}finally{globalThis.fetch=real}}
const file=(name,{w=4000,h=3000,artist='<a href="//commons.wikimedia.org/wiki/User:Ann">Ann Bell</a>',cats='',mime='image/jpeg',index}={})=>({title:'File:'+name,index,imageinfo:[{width:w,height:h,mime,thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/'+encodeURIComponent(name.replaceAll(' ','_'))+'/1920px-'+encodeURIComponent(name.replaceAll(' ','_')),thumbwidth:1920,thumbheight:Math.round(1920*h/w),url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/x.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:'+name,
  extmetadata:{Artist:{value:artist},LicenseShortName:{value:'CC BY-SA 4.0'},Categories:{value:cats}}}]});
const files=list=>({query:{pages:Object.fromEntries(list.map((f,i)=>[i+1,f]))}});
// The archive and the encyclopedia with these files and these articles; what is searched for in the archive is `found`.
const world=(articles,known,found=[])=>u=>{
  const q=u.searchParams,titles=(q.get('titles')||'').split('|');
  if(/^commons/.test(u.host))return answer(files(q.get('generator')?found.map((f,i)=>({...f,index:i+1})):known.filter(f=>titles.includes(f.title))));
  if(/wikipedia/.test(u.host)&&q.get('titles'))return answer({query:{pages:Object.fromEntries([...titles.filter(t=>articles[t]).map((t,i)=>({pageid:i+1,title:t,extract:t+' is a thing.',images:articles[t].map(n=>({title:'File:'+n}))})),...known.filter(f=>titles.includes(f.title)).map(f=>({imagerepository:'shared',...f}))].map((p,i)=>[i+1,p]))}});
  return answer({});
};
const open=(keys={contact:'https://example.org/flow'})=>gallery({book:'/dev/null/never.json',count:false,keys}),soon=()=>AbortSignal.timeout(9000);

// First in this file: without a contact nine questions a minute are all there are, and it counts them.
test('a search that is overloaded does not hold up what needs no search; what is left of a minute is spread for the scenes further on',()=>fetching(u=>u.searchParams.get('generator')?answer({error:{code:'cirrussearch-too-busy-error'}}):world({G:['Korb.jpg'],H:[],I:[],J:[],K:[]},[file('Korb.jpg')])(u),async seen=>{
  const g=open({});try{
    const t=Date.now(),list=await g.search('spinning wheel',soon(),1,'G');assert.deepEqual(list.map(p=>p.title),['Korb'],'what the article has, for want of better');assert.ok(Date.now()-t<5000);
    g.passed(1,[2,3]);const far=g.article('H',AbortSignal.timeout(1500),9);far.catch(()=>{});await assert.rejects(far);
    assert.equal((await g.article('I',soon(),2)).title,'I');
  }finally{g.close()}
}));
test('A credit is the name of the author and nothing else',()=>{
  // As the archive has it for "Fred the Oyster" and his drawing, and as five of six plays had no author at all.
  assert.equal(creator('<a href="//commons.wikimedia.org/wiki/User:Fred_the_Oyster" title="User:Fred the Oyster">Fred the Oyster</a>\n<table class="vcard"><tr><td>i</td></tr></table>'),'Fred the Oyster');
  assert.equal(creator('<a href="//commons.wikimedia.org/wiki/User:Fred_the_Oyster">Fred the Oyster</a> <span typeof="mw:File"><a><span title="i">i</span></a></span> The source code of this <a>SVG</a> is <a>valid</a>. This vector image was created with Inkscape.'),'Fred the Oyster');
  assert.equal(creator('Fred the Oyster i The source code of this SVG is valid . This vector image was created with Inkscape'),'Fred the Oyster');
  assert.equal(creator('<bdi><a href="https://en.wikipedia.org/wiki/en:Johannes_Vermeer" title="w:en:Johannes Vermeer"><span title="Dutch painter (1632–1675)">Johannes Vermeer</span></a></bdi>'),'Johannes Vermeer');
  assert.equal(creator('<a>NASA</a>, <a class="mw-redirect">ESA</a>, J. Hester and A. Loll (Arizona State University)'),'NASA, ESA, J. Hester and A. Loll (Arizona State University)');
  assert.equal(creator('<a rel="nofollow" href="https://www.flickr.com/people/1">Berthold Werner</a> from Lisbon, Portugal'),'Berthold Werner');
  assert.equal(creator('Photo by: M&#252;ller &amp; Sons<br>Uploaded by somebody'),'Müller & Sons');
  assert.equal(creator('<a>Aconcagua</a> (<a>talk</a>)'),'Aconcagua');
  for(const nobody of ['','<a>https://publicdomainq.net/miso-0018849/</a>','Unknown author<span style="display: none;">Unknown author</span>','<i>Anonymous</i>','Own work','Wikimedia Commons',undefined])assert.equal(creator(nobody),'',String(nobody));
  assert.ok(creator('A very long name of an institution that goes on and on, with its address, its city and its country').length<=60);
});
test('the article the writer names shows its own pictures, those of the part that is asked for, with author, licence and real size, for two questions',()=>fetching(
  world({Bread:['Korb.jpg','Risen bread dough in tin.jpg','Breaddough1.jpg','Tiny dough.jpg','Dough only here.jpg','Dough not free.jpg']},[file('Korb.jpg'),file('Risen bread dough in tin.jpg'),file('Breaddough1.jpg',{artist:'Unknown author'}),file('Tiny dough.jpg',{w:500,h:400}),{...file('Dough not free.jpg'),imagerepository:'local'}]),async seen=>{
  const g=open();try{
    const list=await g.search('bread dough',soon(),1,'Bread');
    assert.deepEqual(list.map(p=>[p.title,p.author,p.license]),[['Risen bread dough in tin','Ann Bell','CC BY-SA 4.0'],['Breaddough1','','CC BY-SA 4.0'],['Korb','Ann Bell','CC BY-SA 4.0']],'the basket last, and neither the tiny one nor those the archive does not have');
    assert.equal(seen.length,2,seen.map(String).join('\n'));assert.deepEqual(Object.keys(g.share(list[0])).sort(),['author','href','id','license','ratio','title']);
  }finally{g.close()}
}));
test('scenes that wait for their turn share a question: what is wanted while it stands in the line travels in it',()=>fetching(async u=>{await new Promise(r=>setTimeout(r,60));return world({A:[],B:[],C:[],D:[]},[])(u)},async seen=>{
  const g=open();try{
    const first=g.article('A',soon(),1);await new Promise(r=>setTimeout(r,70)); // it is being asked now
    const rest=[];for(const t of ['B','C','D']){rest.push(g.article(t,soon(),2));await new Promise(r=>setTimeout(r,70))}
    assert.deepEqual((await Promise.all([first,...rest])).map(a=>a.title),['A','B','C','D']);
    // A may have stood in the line behind an earlier question itself: then all four share one.
    assert.ok(['A,B|C|D','A|B|C|D'].includes(seen.map(u=>u.searchParams.get('titles')).join()),seen.join());
  }finally{g.close()}
}));
test('the files of one scene travel with the article of the next',()=>fetching(async u=>{await new Promise(r=>setTimeout(r,60));return world({Red:['Red one.jpg','Red two.jpg'],Blue:[]},[file('Red one.jpg'),file('Red two.jpg')])(u)},async seen=>{
  const g=open();try{
    const red=g.search('red',soon(),1,'Red');while(!seen.length)await new Promise(r=>setTimeout(r,5));const blue=new Promise(r=>setTimeout(r,80)).then(()=>g.article('Blue',soon(),2));
    assert.equal((await red)[0].title,'Red one');assert.equal((await blue).title,'Blue');
    assert.deepEqual(seen.filter(u=>u.searchParams.get('titles')).map(u=>u.searchParams.get('titles')),['Red','File:Red one.jpg|File:Red two.jpg|Blue']);
  }finally{g.close()}
}));
test('when the minute is used up between an article and its files, its own picture does not wait for them; its author follows',()=>{
  let free;
  return fetching(async u=>{
    const t=u.searchParams.get('titles')||'';if(/^File:/.test(t)){await new Promise(r=>free=r);return answer({query:{pages:{1:{...file('Castle.jpg'),imagerepository:'shared'}}}})}
    return answer({query:{pages:{1:{pageid:1,title:'Castle',extract:'A castle.',pageimage:'Castle.jpg',original:{source:'https://upload.wikimedia.org/wikipedia/commons/a/ab/Castle.jpg',width:2000,height:1500},images:[{title:'File:Castle.jpg'},{title:'File:Moat.jpg'}]}}}});
  },async seen=>{
    const g=open();try{
      const list=await g.search('castle',soon(),1,'Castle');assert.equal(list.length,1);assert.deepEqual([list[0].author,list[0].license,list[0].href],['','','https://commons.wikimedia.org/wiki/File:Castle.jpg']);assert.equal('later' in g.share(list[0]),false);
      const credit=g.credit(list[0],soon(),1);free();const told=await credit;assert.deepEqual([told.id===list[0].id,told.author,told.license],[true,'Ann Bell','CC BY-SA 4.0']);
      assert.equal(seen.length,2,'and costs no question of its own');
    }finally{g.close()}
  });
});
test('a name nobody wants any more is not asked for, and one who leaves takes nothing from another',()=>fetching(world({E:[],F:[]},[]),async seen=>{
  const g=open();try{
    const left=new AbortController(),gone=g.article('E',left.signal,1);gone.catch(()=>{});left.abort();await assert.rejects(gone);await new Promise(r=>setTimeout(r,120));assert.equal(seen.length,0);
    const other=new AbortController(),leaves=g.article('F',other.signal,1),stays=g.article('F',soon(),1);leaves.catch(()=>{});other.abort();await assert.rejects(leaves);assert.equal((await stays).title,'F');
  }finally{g.close()}
}));
test('a drawing stands behind photographs unless a drawing is asked for; prints, maps, paintings and what a museum shows are marked as sheets that nobody cuts up',()=>fetching(
  world({},[],[file('Sextant plate.jpg',{cats:'Engravings of instruments|PD-Art (PD-old-100)'}),file('Sextant at sea.jpg',{cats:'Sextants|Taken with Canon'}),file('Old sextant.jpg',{cats:'Albumen prints of photographs'})]),async()=>{
  const g=open();try{
    const list=await g.search('sextant',soon(),1),of=t=>list.find(p=>p.title===t);
    assert.deepEqual(list.map(p=>p.title),['Sextant at sea','Old sextant','Sextant plate']);assert.deepEqual(list.map(p=>!!p.flat),[false,false,true]);
    assert.equal(g.share(of('Sextant plate')).flat,true);assert.equal('flat' in g.share(of('Sextant at sea')),false);
    assert.equal(g.flat(of('Sextant plate').id),true);assert.equal(await g.mask(of('Sextant plate').id),null);assert.equal(g.flat(of('Sextant at sea').id),false);
    assert.equal((await g.search('sextant engraving',soon(),1))[0].title,'Sextant plate');
  }finally{g.close()}
}));
test('one file of the archive is one picture, whatever address and size it came by',()=>{
  const g=open();try{
    const a='https://upload.wikimedia.org/wikipedia/commons/a/ab/Red_fox_(1).jpg',b='https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Red_fox_%281%29.jpg/1920px-Red_fox_%281%29.jpg';
    assert.equal(g.name(a),g.name(b));assert.notEqual(g.name(a),g.name(a.replace('commons','en')));
  }finally{g.close()}
});
