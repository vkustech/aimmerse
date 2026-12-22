import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {models} from '../../main/js/extensions/writers/drivers/anthropic.js';

// The API answers as a stream of events; here a made-up one, without network.
const events=(text,stop='end_turn',extra={})=>[
  ['message_start',{type:'message_start',message:{id:'msg_1',type:'message',role:'assistant',model:'m',content:[],stop_reason:null,usage:{input_tokens:5,output_tokens:0},...extra}}],
  ['content_block_start',{type:'content_block_start',index:0,content_block:{type:'text',text:''}}],
  ...text.match(/.{1,4}/gs).map(t=>['content_block_delta',{type:'content_block_delta',index:0,delta:{type:'text_delta',text:t}}]),
  ['content_block_stop',{type:'content_block_stop',index:0}],
  ['message_delta',{type:'message_delta',delta:{stop_reason:stop},usage:{output_tokens:7}}],
  ['message_stop',{type:'message_stop'}]
].map(([name,data])=>'event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n').join('');
async function asking(replies,run){
  const real=globalThis.fetch,key=process.env.ANTHROPIC_API_KEY,seen=[];
  process.env.ANTHROPIC_API_KEY='test-key';
  globalThis.fetch=async(url,init)=>{
    const body=JSON.parse(init.body),headers=new Headers(init.headers);seen.push({url:String(url),body,beta:headers.get('anthropic-beta')});
    return new Response(replies(body,seen.length),{status:200,headers:{'content-type':'text/event-stream'}});
  };
  try{return await run(seen)}finally{globalThis.fetch=real;if(key===undefined)delete process.env.ANTHROPIC_API_KEY;else process.env.ANTHROPIC_API_KEY=key}
}

test('Claude writes the same roles as Codex, a stronger one for writing and a quick one for looking',()=>asking(()=>events('{"say":"hello"}'),async seen=>{
  const writer=models(),mind=writer.role({name:'mind',model:'gpt-6.2-sol',system:'You write.',lasting:true}),eye=writer.role({name:'eye',model:'gpt-6.1-terra',system:'You look.'});
  const streamed=[];
  assert.equal(await mind.ask('{"viewer":"silent"}',{text:t=>streamed.push(t)}),'{"say":"hello"}');
  assert.ok(streamed.length>1,'the words arrive while they are written');
  const picture=join(fs.mkdtempSync(join(tmpdir(),'claude-test-')),'p.png');
  fs.writeFileSync(picture,Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000','hex'));
  await eye.ask([{type:'text',text:'Which one?'},{type:'localImage',path:picture}]);
  await mind.ask('{"viewer":"still silent"}');
  const [first,look,second]=seen;
  assert.equal(first.body.model,'claude-opus-5-5');assert.equal(look.body.model,'claude-haiku-5-5');
  assert.equal(first.body.system,'You write.');assert.deepEqual(first.body.output_config,{effort:'low'});
  assert.match(first.beta||'',/server-side-fallback/);assert.equal(first.body.fallbacks,'default');assert.equal(look.body.fallbacks,undefined);
  assert.equal(look.body.messages[0].content[1].type,'image');assert.equal(look.body.messages[0].content[1].source.media_type,'image/png');
  assert.equal(second.body.messages.length,3,'a lasting role remembers what it wrote');assert.equal(second.body.messages[1].role,'assistant');
}));

test('a web search that pauses on the server is taken up again',()=>asking((body,n)=>n===1?events('Looking',`pause_turn`,{container:{id:'cnt_1'}}):events(' found it'),async seen=>{
  const scout=models().role({name:'scout',system:'Search.',web:true});
  assert.equal(await scout.ask('{"find":"barreleye fish"}'),'Looking found it');
  assert.equal(seen.length,2);assert.equal(seen[0].body.tools[0].type,'web_search_20260318');
  assert.equal(seen[1].body.container,'cnt_1');assert.equal(seen[1].body.messages.at(-1).role,'assistant','the paused turn is sent back unchanged');
}));

test('a model name of Claude\'s own is kept',async()=>{
  const {chosen}=await import('../../main/js/extensions/writers/drivers/anthropic.js');
  assert.equal(chosen('eye','claude-sonnet-5-5'),'claude-sonnet-5-5');assert.equal(chosen('hand','gpt-6.2-sol'),'claude-opus-5-5');assert.equal(chosen('words'),'claude-haiku-5-5');
});
