import {studio,row,tick} from './stand-ins.js';
import {nobody} from './shut.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// The rows name places and machines, which are looked up: whoever is asked knows none.
nobody();
// Whatever shape a writer's row has, it neither ends the program nor stops the stream. A whole row with a value of the
// wrong kind in every place there is, and thousands of rows torn, doubled and mixed up, from a seed, so that a failure repeats.
const whole=n=>({see:'rye',by:'X',wiki:'Rye',focus:'f'+n,say:'sentence '+n,door:'d',color:'#aabbcc',river:'silk',from:'web',move:'dive',arrive:'rise',key:'s',near:'x',or:'y',model:'gear',mechanism:'gear',part:'p',form:'ball',close:true,fromSource:true,solid:{build:'x',of:'picture'},
  look:{accent:'#aabbcc',ground:'#aabbcc',theme:'dark',image:{tint:'#aabbcc'}},frame:{text:'left',size:1},world:{air:'#0a0b0c',light:'above',drift:'snow',sky:{fall:[{amount:1,color:'#ffffff'}],wind:{strength:1,from:'left'},sun:{strength:1},haze:1}},
  fig:{kind:'bars',title:'t',unit:'u',items:[['a',1],['b',2]],frames:[{at:'1',items:[['a',1],['b',2]]},{at:'2',items:[['a',1],['b',2]]}],series:[['a',[[1,2],[2,3],[3,4]]]],data:'d1'},list:{title:'t',rows:[['a','b'],['c','d']]},code:{lang:'js',text:'let a=1'},
  map:{at:[1,2],span:10,places:[['a',1,2]],routes:[[[1,2],[2,3]]]},graph:{nodes:[['a','A'],['b','B'],['c','C']],links:[['a','b']]},versus:{see:'x',labels:['a','b'],wiki:'x',from:'web'},dial:{ask:'a',name:'n',min:0,max:3,step:1,stops:['a','b'],unit:'u'},
  transit:{place:'Rome',mode:'subway',stress:['A'],names:['B']},place:{tool:'t',args:{},tabs:[['a',{}]],pages:[['a','https://a.example/x']]},items:['1'],offers:[['a','b']],picture:'m1'});
const odd=[null,0,-1,1e999,'','x',true,[],{},[[]],[null],{a:1},['#aabbcc'],[1,2],['a','b'],'💥'];
const parts=['look','world','fig','list','code','map','graph','versus','dial','transit','place','solid','offers','items','frame'];
const single={card:{facts:[['a','b']],actions:[['a','b']],fig:{kind:'bars',items:[['a',1],['b',2]]},look:{accent:'#aabbcc'}},offer:{label:'a',means:'b'},look:{accent:'#aabbcc'},wants:'x',join:'x',extension:{},sources:{},source:{},open:'basket'};
const places=[];(function walk(v,p){if(v&&typeof v==='object')for(const k of Object.keys(v)){places.push([...p,k]);walk(v[k],[...p,k])}})(whole(0),[]);
const seeded=seed=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
function* wrong(){
  let n=0;
  for(const p of places)for(const v of odd)for(const alone of [false,true]){
    let o=whole(++n);if(alone){if(!parts.includes(p[0]))continue;o={focus:o.focus,say:o.say,see:'rye',[p[0]]:o[p[0]]}}
    let at=o;for(const k of p.slice(0,-1))at=at[k];at[p.at(-1)]=v;yield o;
  }
  for(const [k,b] of Object.entries(single))for(const v of [...odd,b])yield {[k]:v};
}
// The stream's own words about a row that failed go to the terminal only with --debug: they are caught here.
async function stream(t,rowsOf){
  const failed=[];t.mock.method(console,'log',(...a)=>{if(String(a[1]).startsWith('row failed'))failed.push(a.slice(1).join(' '))});
  let sent=0;const s=studio({async hand(r,send){if(!r.viewerSays)return send(row());for(const text of rowsOf()){send(text);if(++sent%500===0)await tick(1)}send('\n'+row({say:'The last row is whole.'}))},async mind(){}});
  const c=s.open({debug:true});c.connect('en');await tick(20);await c.say('go on');await tick(20);
  const last=c.snapshot().steps.some(x=>x.say==='The last row is whole.');c.close();
  return {sent,last,failed:[...new Set(failed)]};
}
test('A value of the wrong kind anywhere in a row neither throws nor stops the stream',async t=>{
  const {sent,last,failed}=await stream(t,function*(){for(const o of wrong())yield JSON.stringify(o)+'\n'});
  assert.ok(sent>3000,sent+' rows');assert.deepEqual(failed,[]);assert.ok(last,'the row after them all is on the screen');
});
test('Thousands of torn rows neither throw nor stop the stream',async t=>{
  const {sent,last,failed}=await stream(t,function*(){
    const next=seeded(24),pick=l=>l[Math.floor(next()*l.length)],all=[...wrong()],tear=['"','{','}','[',']','\\','\n',':',',','',' ','\u0000','null'];
    for(let i=0;i<4000;i++){
      let text=JSON.stringify(pick(all));const at=()=>Math.floor(next()*text.length);
      for(let k=0;k<1+next()*3;k++){const a=at();text=pick([()=>text.slice(0,a),()=>text.slice(0,a)+pick(tear)+text.slice(a),()=>text.slice(0,a)+text.slice(a+1+Math.floor(next()*6)),()=>text.slice(0,a)+text.slice(at())])()}
      yield text+pick(['\n','\n','\n','','\r\n']);
    }
  });
  assert.equal(sent,4000);assert.deepEqual(failed,[]);assert.ok(last,'the row after them all is on the screen');
});
test('A row that fails inside the program is told to the writers, and the stream goes on',async()=>{
  const s=studio({async hand(r,send){send(row({see:'boom'}));send(row({say:'The next one is whole.'}))},async mind(){}},{passed(air,ids){if(ids.length===1&&!this.hit){this.hit=true;throw Error('a fault of ours')}}});
  const c=s.open({});c.connect('en');await tick(30);const said=c.snapshot().steps.map(x=>x.say);c.close();
  assert.ok(said.includes('The next one is whole.'));assert.ok(s.of('mind').some(a=>a.said.viewerTrouble?.some(t=>t.kind==='a row was not understood')));
});
