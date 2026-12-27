import './home.js';
// Where a line may end (webapp/phrases.js), the names along an axis (figures.js), and the parts of a machine that was left early.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import kit from '../../main/js/extensions/builders/drivers/mechanism.cjs';
const read=f=>fs.readFileSync(new URL('../../main/webapp/'+f,import.meta.url),'utf8');
const phrases=intl=>{const g={Intl:intl};g.self=g;vm.createContext(g);vm.runInContext(read('phrases.js'),g);return (say,o)=>g.flowPhrases(say,o)};
// What stands together, as the lines see it: a part that is held belongs to the one before it.
const units=parts=>parts.reduce((all,p)=>{if(p.held&&all.length)all[all.length-1]+=p.gap+p.text;else all.push(p.text);return all},[]);
const long={ja:'「動かない」ページの代わりに、AIの案内役がずっとそばにいて、1984年から（今日まで）19キロメートルを案内する！',zh:'数字都是真实的：2005年每六人中有一人上网，“这段旅程”会得到一个自动播放的文件（19公里）。',th:'ภาษาไทยไม่มีช่องว่างระหว่างคำและประโยคก็ยาวมาก'};
for(const [how,intl] of [['by its own words',Intl],['sign by sign where the browser knows no words',{}]])test('A sentence without spaces is told in parts '+how+', and no mark begins or ends a line wrongly',()=>{
  const of=phrases(intl);
  for(const [lang,say] of Object.entries(long)){
    const all=units(of(say,{lang}));assert.equal(all.join(''),say);assert.ok(all.length>6,lang+': '+all.join('|'));
    for(const p of all){assert.doesNotMatch(p,/^[。、，：」）”！？ーぁっゃゅょ\p{M}]/u,p);assert.doesNotMatch(p,/[「（“]$/u,p);assert.doesNotMatch(p,/\d$/,'a number without its unit: '+p)}
  }
  assert.ok(units(of(long.ja,{lang:'ja'})).some(p=>p.startsWith('1984年')));
});
test('The key words are coloured exactly, and a mark or a bracket at their edge stays with them',()=>{
  const of=phrases(Intl),all=of('この「一つのファイル」は、自分で動く。',{lang:'ja',key:'一つのファイル'});
  assert.equal(all.filter(p=>p.key).map(p=>p.text).join(''),'一つのファイル」');assert.ok(units(all).some(p=>p.startsWith('「一つ')));
  assert.deepEqual([...of('It turns with you, always.',{key:'with you'})].map(p=>[p.text,p.key]),[['It',false],['turns',false],['with',true],['you,',true],['always.',false]]);
});
test('With spaces a line ends at them, but not between a number and its unit or before a dash',()=>{
  const of=phrases(Intl),u=(s,lang)=>units(of(s,{lang}));
  assert.deepEqual(u('Башня – это 330 м стали, в 1889 г. самая высокая','ru'),['Башня –','это','330 м','стали,','в','1889 г.','самая','высокая']);
  assert.deepEqual(u('Il dit : « bonjour » à 5\u00a0km','fr'),['Il','dit :','« bonjour »','à','5\u00a0km']);
  assert.deepEqual(u('높이 330 미터의 탑이 서 있습니다.','ko'),['높이','330 미터의','탑이','서','있습니다.']);
  assert.deepEqual(u('In 1984 a man left','en'),['In','1984','a','man','left']);
});
test('The names along an axis never lie on each other; the first and the last are always there',()=>{
  const g={document:{body:{}},getComputedStyle:()=>({fontFamily:'x'}),OffscreenCanvas:class{getContext(){return {measureText(t){return {width:t.length*parseFloat(this.font.split(' ')[1])*.62}}}}}};
  const F=new Function(...Object.keys(g),read('figures.js')+';return Figures')(...Object.values(g)),px=.01,say={rest:'Rest',whole:'all',percent:n=>n+'%'};
  const row=(fig,w,y)=>{const c=F.layout(fig,{w:w*px,h:300*px,px,say,show:String}),low=Math.min(...c.texts.filter(t=>t.dim).map(t=>t.y+(fig.kind==='scatter'?1e3*(t.ay!==0):0)));
    return c.texts.filter(t=>t.dim&&t.ay===0&&Math.abs(t.y-low)<1e-6).map(t=>{const W=t.text.length*t.size*.62;return {text:t.text,lo:t.x/px+t.ax*W,hi:t.x/px+t.ax*W+W}}).sort((a,b)=>a.lo-b.lo)};
  const years=[2000,2006,2012,2018,2024],fig={kind:'lines',unit:'% of population',series:['South Korea','World','India'].map((name,i)=>({name,points:years.map((x,k)=>[x,i*9+k*20])}))};
  let fewer=0;
  for(const w of [150,180,240,300,420,900]){
    const all=row(fig,w);assert.equal(all[0].text,'2000');assert.equal(all.at(-1).text,'2024');for(let i=1;i<all.length;i++)assert.ok(all[i].lo>=all[i-1].hi+7.9||all.length===2&&all[i].lo>=all[i-1].hi,w+': '+JSON.stringify(all));if(all.length<5)fewer++;
  }
  assert.ok(fewer>1&&row(fig,900).length===5);
  const spread={kind:'scatter',x:'mass',y:'speed',points:[{n:'a',x:1e6,y:1},{n:'b',x:9e6,y:5}]};
  for(const w of [160,240,600]){const all=row(spread,w);assert.ok(all.length>1);for(let i=1;i<all.length;i++)assert.ok(all[i].lo>=all[i-1].hi||all.length===2,w+': '+JSON.stringify(all))}
});
// mechanism.js with a graphics card that only nods, and a worker that answers when the test lets it, by the kit's own rules.
function shop(most){
  const gl=new Proxy({},{get:(_,k)=>/^[A-Z]/.test(k)?1:()=>({})}),posted=[];let made;
  class Worker{constructor(){made=this;this.sent=new Set()}
    postMessage(m){posted.push(m)}
    answer(){const m=posted.shift();if(m.forget){this.sent.clear();return}
      const model=kit.assemble(kit.read(m.text)),fresh=model.parts.map(p=>p.mesh).filter(x=>!this.sent.has(x.key)&&this.sent.add(x.key));
      this.onmessage({data:{id:m.id,model:{...model,parts:model.parts.map(p=>({...p,mesh:{key:p.mesh.key}})),byId:null},meshes:fresh,ms:1}})}}
  const g={MechanismKit:kit},make=new Function('window','Worker',read('mechanism.js')+';return makeMechanisms')(g,Worker);
  return {m:make(gl,{most}),posted,answer:async()=>{made.answer();await new Promise(setImmediate)}};
}
const machine=n=>['{"mechanism":"Wheel","loop":6}','{"id":"base","make":"box","size":['+(80+n)+',8,40]}','{"id":"wheel","make":"box","size":[30,'+(6+n)+',9],"spin":0.2,"label":"Wheel"}'].join('\n');
test('A machine left before its parts came is whole when its scene is reached again',async()=>{
  const {m,answer}=shop(),early=m.prepare(machine(0));early.drop();await answer();assert.equal(early.model,null);
  const again=m.prepare(machine(0));await answer();assert.deepEqual(again.parts.map(p=>p.id),['base','wheel']);assert.ok(again.parts.every(p=>p.mesh.vertices.length));again.drop();assert.equal(m.uploaded,0);
});
test('The parts kept in the page have a limit; past it they are let go here and in the worker together, and come again',async()=>{
  const {m,posted,answer}=shop(5000),held=m.prepare(machine(0));let gone=0;await answer();if(posted[0]?.forget){gone++;await answer()}
  for(let n=1;n<12;n++){const h=m.prepare(machine(n));await answer();h.drop();if(posted[0]?.forget){gone++;assert.equal(m.stocked,0);await answer()}assert.ok(m.stocked<=5000,'kept: '+m.stocked)}
  assert.ok(gone>1,'the limit was never reached');assert.ok(held.parts.every(p=>p.mesh.vertices.length),'one on the stage keeps its own');
  // Two on their way at once: nothing is let go while an answer may still name a part.
  const a=m.prepare(machine(1)),b=m.prepare(machine(1));await answer();assert.ok(!posted.some(q=>q.forget));await answer();assert.equal(a.parts.length,2);assert.equal(b.parts.length,2);
});
