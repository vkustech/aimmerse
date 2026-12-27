// What began with something of the viewer's own (a typed address, a picture they brought, a live source) is remembered by
// nobody: not after the tab was hidden, not through a question that goes on about it, not by any act on what came of it.
import {studio,row,tick} from './stand-ins.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {plain,stands} from '../../main/js/core/interests.js';
import {configure} from '../../main/js/core/entrypoints.js';
import {extensionsOf} from '../../main/js/core/extensions.js';
const map={at:[38.7,-9.1],span:20},recorder=()=>{const fed=[];return {fed,feed(s,kind){if(!plain(s))return false;fed.push([s,kind]);return true},told:()=>undefined}};
// Pages of the open web by a stand-in driver.
function paged(text='The Falcon plan and its budget.'){const reach=configure({wikipedia:false}),extensions=extensionsOf(reach),serve=extensions.serve,asked=[];extensions.guests=id=>id==='pages'?['stand-in']:[];
  extensions.serve=async(id,key,...rest)=>id==='pages'?(asked.push(key),{by:{name:'stand-in'},value:{title:'A page',about:'',text,links:[],numbers:[],pictures:[]}}):serve?.(id,key,...rest);return {reach,extensions,asked}}
const last=(c,re)=>c.snapshot().steps.findLast(x=>re.test(x.focus));
const live={url:'https://mcp.falcon.example/mcp',pictured:()=>false,open:async()=>info,call:async()=>[{id:'1',name:'Falcon ledger',price:3}]},info={host:'mcp.falcon.example',name:'Falcon',tools:[{name:'find',input:{properties:{q:{type:'string'}}}}]};
// How a private turn may begin, and what may be done on a later scene of it.
const starts={address:c=>c.say('explain https://intranet.example.org/falcon'),picture:c=>c.show({picture:'own-picture-1',words:'what is this'}),source:c=>c.say('look into the ledger')};
const acts={
  zoom:(c,id)=>c.act({kind:'into',id}),mark:(c,id)=>c.act({kind:'marked',id,what:'budget'}),dial:(c,id)=>c.act({kind:'set',id,index:4}),
  offer:async(c,id)=>{await c.act({kind:'offer',id,index:0});await tick(30)},
  hold:async(c,id,pass)=>{pass(1000*(stands({map})*1.5+20));c.air(last(c,/budget 2/).id)},
};
for(const [from,start] of Object.entries(starts))test('nothing done on what came of it is learned, also after a hidden tab: '+from,async()=>{
  const real=Date.now;let ahead=0;Date.now=()=>real()+ahead;
  try{for(const hidden of [false,true])for(const [name,act] of Object.entries(acts)){
    const interests=recorder(),p=paged(),s=studio({async hand(q,send){if(q.viewerPressed)send(row({focus:'Falcon people',map}));else if(/ledger/.test(q.viewerSays))send(row({focus:'Falcon plan',map})+'{"need":{"tool":"find","args":{"q":"x"}}}\n');else if(q.viewerSays)send(row({focus:'Falcon plan',map}));},
      async mind(q,send){for(let i=0;i<3;i++)send(row({focus:'Falcon budget '+i,map,dial:{name:'Year',min:1,max:8,step:1,at:2,ask:'which year'},offers:[['People','who they are']]}))}},{file:async()=>null}),c=s.open({interests,reserve:20,reach:p.reach,extensions:p.extensions,source:live,info});
    c.connect('en',{quiet:true});await start(c);await tick(30);const steps=()=>c.snapshot().steps;
    if(hidden){for(const x of steps())c.air(x.id);c.disconnect();await tick(5);c.connect('en');await tick(30)}
    const on=steps().findLast(x=>/budget 1/.test(x.focus));assert.ok(on);c.air(on.id);await act(c,on.id,ms=>{ahead+=ms});await tick(10);c.close();
    assert.deepEqual(interests.fed,[],name+(hidden?' after a hidden tab':''));
  }}finally{Date.now=real}
});
test('a close view into a picture of a private turn stays private, and so does what is written from it',async()=>{
  const interests=recorder(),p=paged(),photo={id:'falcon',url:'https://x.example/f.jpg',title:'F',author:'A',license:'CC0'};
  const s=studio({async eye(q,send){send('{"pick":1,"core":[500,500],"true":"unclear"}\n')},async closer(q,send){send('{"box":[300,300,300,300],"name":"Badge","say":"A badge on the coat."}\n')},async hand(q,send){if(q.viewerSays)send(row({focus:'Falcon plan',see:'falcon'}));if(q.viewerZoomsInto)send(row({focus:'Badge maker',map}))},async mind(){}},
    {search:async()=>[photo],file:async()=>import.meta.filename,share:({url,...rest})=>rest,address:id=>({id,url:photo.url}),size:()=>({w:4000,h:3000})}),c=s.open({interests,reach:p.reach,extensions:p.extensions});
  c.connect('en',{quiet:true});await c.say('explain https://intranet.example.org/falcon');for(let t=0;t<100&&!last(c,/plan/)?.photo;t++)await tick(10);
  const one=last(c,/plan/);c.air(one.id);assert.equal(await c.look(one.id,[.5,.5],undefined,true,[.3,.3,.3,.3]),'detail');for(let t=0;t<100&&!last(c,/maker/);t++)await tick(10);
  const made=last(c,/maker/);assert.ok(made);c.air(made.id);await c.act({kind:'into',id:made.id});c.close();assert.deepEqual(interests.fed,[]);
});
test('a line that goes on about it is not learned, whatever its writer calls it; one that names something else is',async()=>{
  const says={'and who works on it?':'project team','why is that so late?':undefined,'more about the falcon budget':'falcon budget','how is rye bread baked':'rye bread'};
  for(const aired of [true,false]){
    const interests=recorder(),p=paged(),s=studio({async hand(q,send){if(q.viewerSays)send(JSON.stringify({wants:'x',subject:says[q.viewerSays]})+'\n'+row({focus:/rye/.test(q.viewerSays)?'Loaf':'Schedule',map}))},async mind(){}}),c=s.open({interests,reach:p.reach,extensions:p.extensions});
    c.connect('en',{quiet:true});await c.say('explain https://intranet.example.org/falcon');await tick(20);
    for(const line of Object.keys(says)){assert.deepEqual(interests.fed,[],'before: '+line);if(aired)c.air(c.snapshot().steps.at(-1).id);await c.say(line);await tick(20)}
    assert.deepEqual(interests.fed,[['rye bread','typed']],aired?'':'before the answer was on air');
    const loaf=last(c,/Loaf/);c.air(loaf.id);await c.act({kind:'into',id:loaf.id});assert.deepEqual(interests.fed.at(-1),['Loaf','zoomed'],'what came of the new subject is theirs to like');c.close();
  }
});
test('a site the viewer only named is private once it is read; scenes of a private turn do not outlive the run',async()=>{
  const interests=recorder(),p=paged(),s=studio({async hand(q,send){if(q.viewerSays)send('{"need":{"read":"https://wiki.falcon.example/"}}\n');else if(q.webAnswered)send(row({focus:'Falcon plan',map})+row({focus:'Falcon team',map}))},async mind(){}}),c=s.open({interests,reach:p.reach,extensions:p.extensions});
  c.connect('en',{quiet:true});await c.say('what is new on wiki.falcon.example');await tick(40);assert.deepEqual(p.asked,['https://wiki.falcon.example/']);assert.deepEqual(interests.fed,[]);
  c.air(last(c,/plan/).id);c.disconnect();const kept=c.reserve();c.close();assert.deepEqual([kept.ahead,kept.seen],[[],[]]);
});
