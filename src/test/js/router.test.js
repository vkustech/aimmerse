// An endpoint of the owner's choice as the writer: what is sent to it, what is read from it, what is refused.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {clientName} from '../../main/js/core/contact.js';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {models} from '../../main/js/extensions/writers/drivers/api.js';
import {closing} from './closing.js';

// A stand-in endpoint: it remembers what it was asked and answers as `reply` says.
async function endpoint(reply){
  const asked=[];
  const server=http.createServer(async(req,res)=>{
    let raw='';for await(const part of req)raw+=part;
    const seen={method:req.method,path:req.url,auth:req.headers.authorization,extra:req.headers['x-team'],agent:req.headers['user-agent'],body:raw?JSON.parse(raw):null};asked.push(seen);
    await reply(seen,res,asked.length);
  });
  closing(server).listen(0,'127.0.0.1');await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port+'/v1',asked,close:()=>new Promise(r=>server.close(r))};
}
const stream=(res,pieces,usage)=>{res.writeHead(200,{'Content-Type':'text/event-stream'});for(const p of pieces)res.write('data: '+JSON.stringify({choices:[{delta:{content:p}}]})+'\n\n');if(usage)res.write('data: '+JSON.stringify({choices:[],usage})+'\n\n');res.end('data: [DONE]\n\n')};

test('An endpoint of the owner\'s choice is asked as the OpenAI chat API wants, with their key and nothing about them',async()=>{
  const e=await endpoint((seen,res)=>stream(res,['{"say":','"Hello"}'],{prompt_tokens:12,completion_tokens:5}));
  const picture=path.join(os.tmpdir(),'router-'+process.pid+'.png');fs.writeFileSync(picture,Buffer.from('89504e470d0a1a0a0000','hex'));
  try{
    const m=models({url:e.url+'/',key:'k-123',writer:'big/writer',eye:'small/eye',headers:{'X-Team':'mine'}}),heard=[],states=[];
    const hand=m.role({name:'hand',model:()=>'gpt-6.2-sol',system:'You write.',lasting:true});
    assert.equal(await hand.ask('First',{text:t=>heard.push(t),status:s=>states.push(s)}),'{"say":"Hello"}');
    assert.deepEqual(heard,['{"say":','"Hello"}']);assert.deepEqual([states[0],states.at(-1)],['asked','idle']);
    const first=e.asked[0];
    assert.equal(first.path,'/v1/chat/completions');assert.equal(first.auth,'Bearer k-123');assert.equal(first.extra,'mine');
    assert.equal(first.body.model,'big/writer','a name from another service means the owner\'s usual writer');
    assert.deepEqual(first.body.messages,[{role:'system',content:'You write.'},{role:'user',content:'First'}]);assert.equal(first.body.stream,true);
    assert.ok(!('reasoning_effort' in first.body)&&!('max_tokens' in first.body),'nothing is sent that an endpoint might not take');
    // The agent is the name of this program and its runtime; a user named like one of them is no leak.
    const {agent,...sent}=first,me=os.userInfo().username;
    assert.ok(!JSON.stringify(sent).includes(me)&&!JSON.stringify(first).includes(os.homedir())&&agent===clientName(),'something about this computer was sent');
    // A picture goes as the picture itself; a lasting role remembers the words, not the picture.
    await hand.ask([{type:'text',text:'Look'},{type:'localImage',path:picture}]);
    const second=e.asked[1].body.messages;
    assert.deepEqual(second.slice(0,3),[{role:'system',content:'You write.'},{role:'user',content:'First'},{role:'assistant',content:'{"say":"Hello"}'}]);
    assert.equal(second[3].content[1].image_url.url.slice(0,22),'data:image/png;base64,');
    await hand.ask('Third');
    assert.deepEqual(e.asked[2].body.messages[3].content,[{type:'text',text:'Look'},{type:'text',text:'(a picture was attached here)'}],'the picture was sent a second time');
    assert.equal(hand.thread,'big/writer');hand.forget();assert.equal(hand.fresh,true);
    // The quick eye is the eye; a model the owner chose in the settings is used as named.
    await m.role({name:'eye',model:()=>'gpt-6.1-terra'}).ask('See');assert.equal(e.asked[3].body.model,'small/eye');
    await m.role({name:'mind',model:()=>'other/model:free'}).ask('Think');assert.equal(e.asked[4].body.model,'other/model:free');
    assert.deepEqual(m.usage().roles.hand,{calls:3,input:36,output:15});assert.equal(m.usage().calls,5);
    await m.check();assert.equal(e.asked.at(-1).path,'/v1/models');assert.equal(e.asked.at(-1).method,'GET');
    m.close();await assert.rejects(hand.ask('After'),/closed/);
  }finally{fs.rmSync(picture,{force:true});await e.close()}
});

test('Nothing is searched without a model that searches, and an endpoint\'s refusals are told as they are',async()=>{
  let mode='plain';
  const e=await endpoint((seen,res,n)=>{
    if(seen.path.endsWith('/models')){res.writeHead(mode==='locked'?401:404).end();return}
    if(mode==='counting'&&seen.body.stream_options){res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:{message:'Unknown field stream_options'}}));return}
    if(mode==='refusing'){res.writeHead(429,{'Content-Type':'application/json'}).end(JSON.stringify({error:{message:'Too many requests,  slow   down'}}));return}
    if(mode==='breaking'){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: '+JSON.stringify({choices:[{delta:{content:'Half'}}]})+'\n\n');res.end('data: '+JSON.stringify({error:{message:'upstream went away'}})+'\n\n');return}
    stream(res,['ok']);
  });
  try{
    const bare=models({url:e.url,writer:'w'});
    await assert.rejects(bare.role({name:'scout',web:true,model:()=>'gpt-6.1-terra'}).ask('find'),/No model that searches the web/);
    assert.equal(e.asked.length,0,'a search was sent to a model that cannot search');
    assert.equal(await bare.role({name:'eye'}).ask('see'),'ok');assert.equal(e.asked[0].body.model,'w','without an eye of its own the writer looks');assert.equal(e.asked[0].auth,undefined,'a key was sent though none was given');
    const searching=models({url:e.url,writer:'w',web:'w:online',effort:true});
    await searching.role({name:'scout',web:true,model:()=>'gpt-6.1-terra',effort:'medium'}).ask('find');
    assert.equal(e.asked.at(-1).body.model,'w:online');assert.equal(e.asked.at(-1).body.reasoning_effort,'medium');
    // An endpoint that does not count tokens in a stream is asked again without that wish, and never with it again.
    mode='counting';const plainly=models({url:e.url,writer:'w'}),before=e.asked.length;
    assert.equal(await plainly.role({name:'hand'}).ask('a'),'ok');assert.equal(e.asked.length-before,2);
    assert.equal(await plainly.role({name:'hand'}).ask('b'),'ok');assert.equal(e.asked.length-before,3);assert.ok(!('stream_options' in e.asked.at(-1).body));
    mode='refusing';await assert.rejects(models({url:e.url,writer:'w'}).role({name:'hand'}).ask('a'),/127\.0\.0\.1:\d+ answered 429: Too many requests, slow down/);
    mode='breaking';await assert.rejects(models({url:e.url,writer:'w'}).role({name:'hand'}).ask('a'),/upstream went away/);
    // Whoever stops listening is not answered: the viewer spoke again.
    mode='plain';const stop=new AbortController();stop.abort(Error('The viewer spoke'));
    await assert.rejects(models({url:e.url,writer:'w'}).role({name:'hand'}).ask('a',{signal:stop.signal}),/The viewer spoke/);
    mode='locked';await assert.rejects(models({url:e.url,writer:'w',key:'bad'}).check(),/refused the key \(401\)/);
    mode='plain';await models({url:e.url,writer:'w'}).check();
    await assert.rejects(models({url:'ftp://x/v1',writer:'w'}).check(),/must begin with http/);
    await assert.rejects(models({url:'http://127.0.0.1:9/v1',writer:'w'}).check(),/cannot be reached/);
  }finally{await e.close()}
});
test('a key goes over plain http to this computer only, unless the configuration allows more',async()=>{
  const asked=[],fetcher=async u=>{asked.push(u);return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\n')},of=o=>models({writer:'w',key:'k-123',fetcher,...o});
  const far=of({url:'http://models.example.org/v1'});
  await assert.rejects(far.check(),/models\.example\.org is asked over plain http.*"insecure": true/);await assert.rejects(far.role({name:'hand'}).ask('x'),/clear text/);
  await assert.rejects(of({url:'http://192.168.1.5:8000/v1'}).check(),/clear text/,'a network at home is a network');
  await assert.rejects(of({url:'http://localhost.example.org/v1'}).check(),/clear text/);
  await assert.rejects(of({url:'http://models.example.org/v1',insecure:'yes'}).check(),/clear text/,'only true is a yes');
  await assert.rejects(of({url:'http://models.example.org/v1',key:undefined,headers:{'X-Api-Key':'k'}}).check(),/clear text/,'a key in a header is a key');
  assert.deepEqual(asked,[],'nothing was sent');
  for(const fine of [{url:'https://models.example.org/v1'},{url:'http://localhost:11434/v1'},{url:'http://127.0.0.1:1/v1'},{url:'http://[::1]:1/v1'},{url:'http://models.example.org/v1',key:undefined,headers:{'X-Team':'mine'}},{url:'http://models.example.org/v1',insecure:true}])await of(fine).check();
  assert.equal(asked.length,6);
});
