// What stays on this computer, and with its owner: the private address, the data folder, the network behind it, the
// GitHub token, and what a saved journey may do wherever it is opened. No test here asks anybody outside.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {PassThrough} from 'node:stream';
import {execFileSync} from 'node:child_process';
import {start} from './closing.js';
import {journey,sealed,slug} from '../../main/js/core/journey.js';
import {source} from '../../main/js/extensions/live/index.js';
import {web,address,open} from '../../main/js/extensions/pages/index.js';
import {brandOf} from '../../main/js/core/look.js';

const posix={skip:process.platform==='win32'};
const folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'flow-private-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d};
const onAir=()=>start({memory:null,depth:false,models:{close(){},role:()=>({warm(){},ask:async()=>''})},pictures:{search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id},atlas:{valid:()=>true,get:async()=>Buffer.alloc(0)}});
const ask=(url,headers={})=>new Promise((done,fail)=>http.get(url,{headers},res=>{let body='';res.on('data',d=>body+=d);res.on('end',()=>done({status:res.statusCode,headers:res.headers,body}))}).on('error',fail));
// Every name leads to the address given; restored afterwards.
const names=(t,to)=>{const real=dns.lookup;dns.lookup=(host,options,done)=>done(null,[{address:to,family:4}]);t.after(()=>{dns.lookup=real})};

test('the bare address never tells the private one, whatever headers it is asked with, and every answer has the common headers',async()=>{
  const app=await onAir(),u=new URL(app.url);
  try{
    for(const headers of [{},{'Sec-Fetch-Dest':'document','Sec-Fetch-Site':'none'},{'Sec-Fetch-Dest':'document','Sec-Fetch-Site':'same-origin'},{'Sec-Fetch-Dest':'document','Sec-Fetch-Site':'cross-site'}]){
      const r=await ask(u.origin+'/',headers);assert.equal(r.status,200);assert.equal(r.headers.location,undefined);assert.equal(r.body,'Use the address printed in the terminal.\n');assert.match(r.headers['content-type'],/^text\/plain/);
      assert.ok(!(JSON.stringify(r.headers)+r.body).includes(u.pathname.slice(1,-1)));
    }
    for(const [at,headers] of [[u.origin+'/'],[u.origin+'/x'],[u.origin+'/',{Host:'evil.example'}],[app.url],[app.url+'nothing'],[app.url+'setup']]){
      const r=await ask(at,headers);assert.equal(r.headers['x-content-type-options'],'nosniff',at);assert.equal(r.headers['referrer-policy'],'no-referrer',at);
    }
  }finally{app.close()}
});
test('a journey served from here is sandboxed away from the channel\'s origin and may reach nothing',async()=>{
  const app=await onAir();
  try{
    const dir=path.join(process.env.AIMMERSE_HOME,'journeys');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'हिन्दी.html'),'<p>x');
    const r=await ask(app.url+'journey/'+encodeURIComponent('हिन्दी')+'.html'),csp=r.headers['content-security-policy'];assert.equal(r.status,200);
    const sandbox=/(?:^|; )sandbox ([^;]*)/.exec(csp)?.[1].split(' ');assert.deepEqual(sandbox,['allow-scripts','allow-popups','allow-popups-to-escape-sandbox']);
    assert.match(csp,/default-src 'none'/);assert.match(csp,/frame-ancestors 'none'/);assert.ok(!/https?:|\*|'self'/.test(csp));
    // A browser opens no sandboxed page that asks for this one.
    assert.equal(r.headers['cross-origin-opener-policy'],undefined);assert.equal((await ask(app.url)).headers['cross-origin-opener-policy'],'same-origin');
  }finally{app.close()}
});
test('a saved journey carries its own policy: only its own scripts run, nothing outside is asked',async()=>{
  const webapp=path.join(import.meta.dirname,'..','..','main','webapp'),read=name=>name==='kit.js'?'/* kit\r\n */':fs.readFileSync(path.join(webapp,name),'utf8');
  const {html}=await journey({steps:[{id:1,say:'A sentence </script><script>alert(1)</script>.',focus:"It's $' and $& here"}],look:{theme:'dark'},version:'0.0.1',pictures:{get:()=>null},read});
  const csp=/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html);assert.ok(csp);assert.ok(csp.index<html.indexOf('<script')&&csp.index<html.indexOf('<style'),'it comes before what it is for');
  const rules=Object.fromEntries(csp[1].split('; ').map(r=>[r.split(' ')[0],r.split(' ').slice(1)]));
  assert.deepEqual(rules['default-src'],["'none'"]);assert.deepEqual(rules['connect-src'],['blob:','data:']);assert.deepEqual(rules['img-src'],['blob:','data:']);assert.deepEqual([rules['base-uri'],rules['form-action']],[["'none'"],["'none'"]]);
  assert.ok(!/https?:|\*|unsafe-eval/.test(csp[1])&&!rules['script-src'].includes("'unsafe-inline'"));
  const run=[...html.matchAll(/<script(?![^>]*type="text\/plain")[^>]*>([^]*?)<\/script>/g)].map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'");
  assert.ok(run.length>15&&!html.includes('\r'));assert.deepEqual(rules['script-src'],[...run,'blob:']);
  assert.ok(html.includes("<title>It's $' and $  here</title>"),'a title is only a title');
});
test('a journey keeps no link that is not http or https',()=>{
  for(const bad of ['javascript:alert(1)',' javascript:alert(1)','java\nscript:alert(1)','JAVASCRIPT:alert(1)','data:text/html,x','vbscript:x','file:///etc/passwd','blob:x','//x.example/a','/etc','ftp://x.example/']){
    const s=sealed({id:1,say:'s',source:{title:'Lisbon',href:bad},photo:{id:'p',href:bad},things:[{id:'a',name:'A',href:bad}],fig:{source:{title:'T',href:bad}}});
    assert.ok(!/"href"/.test(JSON.stringify(s)),bad);assert.equal(s.photo.id,'p');assert.equal(s.things[0].name,'A');
  }
  assert.equal(sealed({id:1,say:'javascript: a language',photo:{id:'p',title:'Note: this',href:'https://example.org/a'}}).photo.href,'https://example.org/a');
});
test('a saved journey is named by whole letters of any script, safely for any file system',()=>{
  for(const [title,name] of [['Чайник и йога','чайник-и-йога'],['Йога','йога'],['Йога'.normalize('NFD'),'йога'],['Škoda Größe','škoda-größe'],['हिन्दी में','हिन्दी-में'],['ภาษาไทย','ภาษาไทย'],['東京 タワー','東京-タワー'],['a/b\\c:d\u0000e\n..','a-b-c-d-e'],['../../etc/passwd','etc-passwd'],['...',"journey"],['','journey'],['❤️ love','love'],['\u0301','journey'],['CON','journey-con'],['nul','journey-nul'],['trailing. ','trailing']])assert.equal(slug(title),name,title);
  for(const long of ['й'.normalize('NFD').repeat(90),'𝒳'.repeat(60),'क्षि'.repeat(40),'a'+'\u0301'.repeat(500),'x '.repeat(90)]){const s=slug(long);assert.ok(s&&s.length<=48&&Buffer.byteLength(s)<200&&s.isWellFormed()&&!/-$/.test(s),s);assert.match(s,/^[\p{L}\p{N}\p{M}-]+$/u)}
  assert.equal(slug('क'.repeat(47)+'कि'),'क'.repeat(47),'no letter is cut from its mark');
});
test('the data folder and all the flow keeps in it are the owner\'s alone, also what an earlier version left open; nothing else is touched',posix,t=>{
  const dir=path.join(folder(t),'data'),use=(at,env={})=>execFileSync(process.execPath,['--input-type=module','-e',`process.umask(0o022);const {home}=await import(${JSON.stringify(new URL('../../main/js/core/home.js',import.meta.url).href)});const {cache}=await import(${JSON.stringify(new URL('../../main/js/core/cache.js',import.meta.url).href)});const {write}=await import(${JSON.stringify(new URL('../../main/js/core/reserve.js',import.meta.url).href)});
    home('x');await cache().get('https://x.example/a',async()=>({type:'image/png',data:Buffer.from('x')}));write(home('last.json'),{})`],{env:{...process.env,AIMMERSE_HOME:at,...env}});
  const mode=(...p)=>fs.statSync(path.join(dir,...p)).mode&0o777;
  use(dir);assert.equal(mode(),0o700);assert.equal(mode('files'),0o700);assert.equal(mode('last.json'),0o600);for(const f of fs.readdirSync(path.join(dir,'files')))assert.equal(mode('files',f),0o600);
  // As an earlier version left it, with a program it built, a link and something of the owner's own.
  const other=path.join(path.dirname(dir),'other');fs.writeFileSync(other,'');fs.chmodSync(other,0o644);fs.mkdirSync(path.join(dir,'journeys'));fs.writeFileSync(path.join(dir,'journeys','a.html'),'');fs.writeFileSync(path.join(dir,'lift'),'');fs.writeFileSync(path.join(dir,'mine.txt'),'');fs.mkdirSync(path.join(dir,'data'));fs.writeFileSync(path.join(dir,'interests.json'),'');fs.symlinkSync(other,path.join(dir,'look.json'));
  for(const [f,m] of [['',0o755],['journeys',0o755],['journeys/a.html',0o644],['lift',0o755],['mine.txt',0o644],['last.json',0o644],['data',0o755],['interests.json',0o644]])fs.chmodSync(path.join(dir,f),m);
  use(dir);assert.deepEqual([mode(),mode('journeys'),mode('journeys','a.html'),mode('lift'),mode('last.json'),mode('data'),mode('interests.json')],[0o700,0o700,0o600,0o700,0o600,0o700,0o600]);
  assert.equal(mode('mine.txt'),0o644);assert.equal(fs.statSync(other).mode&0o777,0o644,'what a link leads to is left alone');
  // A home folder given as the data folder stays as it was.
  const user=folder(t);fs.chmodSync(user,0o755);use(user,{HOME:user});assert.equal(fs.statSync(user).mode&0o777,0o755);
});
test('a live source is held to the open web when connecting, unless the owner says it is private',async t=>{
  for(const url of ['https://localhost./mcp','https://nas.local./mcp','https://10.0.0.1/mcp','https://[fd00::1]/mcp'])assert.throws(()=>source({url}),/public address/,url);
  const asked=[],real=https.request;https.request=(u,o,done)=>{asked.push([String(u),!!o.lookup]);return real(u,o,done)};t.after(()=>{https.request=real});
  names(t,'10.0.0.5');await assert.rejects(source({url:'https://mcp.shop.example/mcp',headers:{Authorization:'x'}}).open(),/not on the open web/);
  await assert.rejects(source({url:'https://mcp.shop.example/mcp',private:'yes'}).open(),/not on the open web/,'only true is a yes');
  await assert.rejects(brandOf('https://mcp.shop.example/mcp'),/not on the open web/,'nor is its home page looked at');
  https.request=(u,o)=>{asked.push([String(u),!!o.lookup]);const req=new PassThrough();queueMicrotask(()=>req.emit('error',Error('reached')));return req};
  await assert.rejects(source({url:'https://nas.local/mcp',private:true}).open(),/reached/);assert.deepEqual(asked.at(-1),['https://nas.local/mcp',false]);
});
test('the answer of a live source is counted as it comes, ends in time, and is not followed elsewhere',async t=>{
  let how,sent=0;const served=http.createServer((req,res)=>{
    if(how==='moved')return res.writeHead(302,{Location:'https://evil.example/'}).end();
    if(how==='silent')return res.writeHead(200).write('{');
    if(how==='endless'){res.writeHead(200);const more=()=>{while(!res.destroyed&&res.write(Buffer.alloc(65536)))sent+=65536;res.once('drain',more)};return more()}
    let body='';req.on('data',d=>body+=d);req.on('end',()=>{const m=JSON.parse(body);res.writeHead(200,{'Content-Type':'text/event-stream','Mcp-Session-Id':'s1'}).end('data: '+JSON.stringify({jsonrpc:'2.0',id:m.id,result:m.method==='tools/list'?{tools:[{name:'search_goods',inputSchema:{}}]}:m.method==='tools/call'?{content:[{type:'text',text:'[{"id":1,"session":"'+req.headers['mcp-session-id']+'"}]'}]}:{serverInfo:{name:'Shop'}}})+'\n\n')});
  }).listen(0,'127.0.0.1');await once(served,'listening');t.after(()=>{served.close();served.closeAllConnections()});
  const real=https.request;https.request=(u,{lookup,...o},done)=>http.request({...o,host:'127.0.0.1',port:served.address().port,path:u.pathname},done);t.after(()=>{https.request=real});
  const make=()=>source({url:'https://mcp.shop.example/mcp'}),good=make();
  assert.equal((await good.open()).name,'Shop');assert.deepEqual(await good.call('search_goods',{}),[{id:1,session:'s1'}]);
  how='endless';await assert.rejects(make().open(),/too large/);assert.ok(sent<2e7,'it was not read to an end it does not have: '+sent);
  how='moved';await assert.rejects(make().open(),/redirects, which is refused/);
  how=undefined;const slow=make();await slow.open();how='silent';const t0=performance.now();await assert.rejects(slow.call('search_goods',{},AbortSignal.timeout(200)));assert.ok(performance.now()-t0<2000);
});
test('tunnels that carry a private address, and names with a last dot, are not on the open web',()=>{
  for(const a of ['2002:a00:1::','2001:0:1::','64:ff9b:1::a00:1','fec0::1','::a00:1'])assert.equal(open(a),false,a);assert.equal(open('2606:4700::1111'),true);
  for(const u of ['https://localhost./','https://printer.local./'])assert.throws(()=>address(u),u);
});
test('the owner\'s GitHub token goes only with an address the viewer typed',async t=>{
  const seen=[],real=https.get,had=process.env.GITHUB_TOKEN;process.env.GITHUB_TOKEN='test-token-of-nobody-at-all';
  t.after(()=>{https.get=real;if(had===undefined)delete process.env.GITHUB_TOKEN;else process.env.GITHUB_TOKEN=had});
  https.get=(u,o,cb)=>{seen.push([u.href,o.headers.Authorization]);const res=Object.assign(new PassThrough(),{statusCode:200,headers:{}});queueMicrotask(()=>{cb(res);res.end(/commits|contributors|releases|issues/.test(u.pathname)?'[]':'{"full_name":"a/b","default_branch":"m"}')});return {on(){},destroy(){}}};
  await web().read('https://github.com/a/b');await web({typed:()=>false}).read('https://github.com/a/b');assert.ok(seen.length>4&&seen.every(s=>!s[1]),'nobody typed it');
  seen.length=0;const typed=web({typed:u=>u==='https://github.com/a/b'});await typed.read('https://github.com/a/b');assert.ok(seen.filter(s=>s[1]==='Bearer test-token-of-nobody-at-all').length>4);assert.ok(seen.every(s=>!s[1]||s[0].startsWith('https://api.github.com/')));
  seen.length=0;await typed.read('https://github.com/a/c');assert.ok(seen.length&&seen.every(s=>!s[1]),'a neighbour of it was not typed');
});
