// When no picture source can be reached. A file of its own: a service that rests after another test would be waited for here.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {gallery} from '../../main/js/extensions/pictures/index.js';
import {channel} from '../../main/js/core/channel.js';
const answer=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
async function fetching(reply,run){const real=globalThis.fetch;globalThis.fetch=async u=>reply(String(u));try{return await run()}finally{globalThis.fetch=real}}
test('That no picture source can be reached is told once for an outage, to the terminal, the page and the writers, and taken back when one answers',async()=>{
  const tick=ms=>new Promise(r=>setTimeout(r,ms));let down=true;
  await fetching(()=>{if(down)throw Error('getaddrinfo ENOTFOUND');return answer({})},async()=>{
    const events=[],printed=[],asked=[],warn=console.warn;console.warn=(...a)=>printed.push(a.join(' '));let n=0;
    const row=()=>JSON.stringify({see:'red fox',focus:'Fox '+ ++n,say:'Scene number '+n+' of the fox.'})+'\n';
    const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
      if(name==='hand'){if(JSON.parse(input).viewerSays){text(row());text(row())}return ''}
      if(name==='mind')asked.push(JSON.parse(input));return name==='mind'?'':'{}';
    }})};
    const g=gallery({book:'/dev/null/never.json',keys:{contact:'https://example.org/flow'},count:false}),c=channel({models,pictures:g,publish:(e,d)=>events.push([e,d]),brands:async()=>null}),told=()=>events.filter(([e,d])=>e==='pulse'&&d.role==='pictures').map(([,d])=>d.phase);
    try{
      c.connect('en');await tick(10);await c.say('foxes');
      for(let i=0;i<120&&!told().length;i++)await tick(100);
      await g.search('blue whale',AbortSignal.timeout(9000),1);
      assert.deepEqual(told(),['retry'],'once');assert.deepEqual(printed.filter(l=>/Pictures/.test(l)),['Pictures cannot be reached; scenes are drawn as forms until they can.']);
      down=false;assert.deepEqual(await g.search('grey heron',AbortSignal.timeout(9000),1),[]);
      assert.deepEqual(told(),['retry','idle'],'an answer without pictures is an answer');
      down=true;await g.search('brown bear',AbortSignal.timeout(9000),1);assert.equal(printed.filter(l=>/Pictures/.test(l)).length,2,'a new outage is told again');
    }finally{console.warn=warn;c.close();g.close?.()}
  });
});
