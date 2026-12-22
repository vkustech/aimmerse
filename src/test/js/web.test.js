import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {address,page,amount,open} from '../../main/js/extensions/pages/index.js';
const F=new Function(fs.readFileSync(join(import.meta.dirname,'../../main/webapp/figures.js'),'utf8')+';return Figures')();
test('only plain addresses of the open web are read',()=>{
  for(const u of ['http://example.com/','https://127.0.0.1/','https://localhost/','https://192.168.1.1/','https://[::1]/','https://[::ffff:10.0.0.1]/','https://2130706433/','https://198.18.0.60/','https://user:pw@example.com/','https://example.com:8443/','https://printer.local/','file:///etc/passwd'])assert.throws(()=>address(u),u);
  assert.equal(address('https://github.com/a/b#x').href,'https://github.com/a/b');
  for(const a of ['10.1.2.3','169.254.169.254','::1','fd00::1'])assert.equal(open(a),false,a);
  assert.equal(open('140.82.121.3'),true);
});
test('a page gives its text, links, numbers and pictures, and no scripts',()=>{
  const p=page({url:'https://x.example/list',text:'<head><title>Coffee &amp; more</title><meta property="og:image" content="/big.jpg"></head><main><script>steal()</script><h1>Harvest</h1><p>'+'Brazil leads. '.repeat(130)+'</p><a href="/one"><img src="/small/one.jpg" alt="One"></a><table><tr><th>Country</th><th>Tonnes</th></tr><tr><td>Brazil</td><td>3,405,267</td></tr><tr><td>Vietnam</td><td>1,956,782</td></tr><tr><td>Colombia</td><td>680,858</td></tr></table></main>'});
  assert.equal(p.title,'Coffee & more');assert.ok(!/steal/.test(p.text));
  assert.deepEqual(p.numbers[0].items[0],['Brazil',3405267]);
  assert.equal(p.pictures[0][1],'https://x.example/big.jpg');assert.deepEqual(p.pictures[1],['One','https://x.example/small/one.jpg','https://x.example/one']);
  assert.equal(amount('12.5 %'),12.5);assert.equal(amount('3.4 million'),3400000);assert.equal(amount('n/a'),undefined);
});
test('tiles fill their frame exactly, in proportion and without overlap',()=>{
  const list=[60,25,9,4,1.5,.5].map((v,i)=>({n:'n'+i,v})),t=F.tiles(list,0,0,3,2);
  assert.ok(Math.abs(t.reduce((s,r)=>s+r.w*r.h,0)-6)<1e-9);
  for(const r of t){assert.ok(Math.abs(r.w*r.h/6-r.i.v/100)<1e-9);assert.ok(r.x>=-1e-9&&r.y>=-1e-9&&r.x+r.w<=3+1e-9&&r.y+r.h<=2+1e-9)}
  t.forEach((a,i)=>t.slice(i+1).forEach(b=>assert.ok(a.x+a.w<=b.x+1e-9||b.x+b.w<=a.x+1e-9||a.y+a.h<=b.y+1e-9||b.y+b.h<=a.y+1e-9)));
});
test('circles never overlap and their areas speak the truth',()=>{
  const p=F.packed([50,30,12,8,5,3,2,1].map((v,i)=>({n:'c'+i,v})),1.5);assert.equal(p.length,8);
  p.forEach((a,i)=>p.slice(i+1).forEach(b=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r-1e-5)));
  assert.ok(Math.abs(p[0].r**2/p[1].r**2-50/30)<1e-9);
});

test('curves follow the strokes of a picture, leave it, and keep to right angles where asked',()=>{
  const L=new Function(fs.readFileSync(join(import.meta.dirname,'../../main/webapp/lines.js'),'utf8').replace(/if\(typeof WorkerGlobalScope[\s\S]*$/,'')+';return Lines')(),w=132,h=88,p=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=128+110*Math.sin((-x*.5+y*.866)*.9);p.set([v,v,v,255],(y*w+x)*4)}
  const s=L.strokes(p,w,h);let off=0,n=0;for(let u=.2;u<.8;u+=.1)for(let v=.2;v<.8;v+=.1){const [a,b]=s.read(u,v);off+=Math.abs(((Math.atan2(b,a)*180/Math.PI+450)%180)-120);n++}
  assert.ok(off/n<6,'mean deviation '+off/n);
  for(const kind of ['silk','vortex','waves','grid']){
    const m=L.fromPixels(p,w,h,kind);assert.equal(m.data.length,(L.N+1)*m.n*4);assert.ok(m.data.every(Number.isFinite));
    for(let i=0;i<m.n;i+=7)assert.ok(m.data[i*(L.N+1)*4+(L.N-1)*4+2]>.2,kind+' '+i+' stays inside');
  }
  const g=L.fromPixels(p,w,h,'grid');
  for(let i=0;i<g.n;i+=11)for(let k=0;k<L.N-1;k++){const at=i*(L.N+1)*4+k*4,dx=Math.abs(g.data[at+4]-g.data[at]),dy=Math.abs(g.data[at+5]-g.data[at+1]);assert.ok(Math.min(dx,dy)<1e-4,'a slanted way')}
});
