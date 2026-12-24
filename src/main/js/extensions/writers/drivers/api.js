// Any endpoint that speaks the OpenAI chat API as the writer: a router, a
// gateway, a local server. The same roles as with Codex and Claude. Only the
// address, the key and the names of the models are the owner's; nothing else
// about them or this computer is sent. A lasting role keeps its conversation.
import fs from 'node:fs';
import {clientName} from '../../../core/contact.js';

const writers=new Set(['mind','hand','shape','build','fix']);
function picture(path){
  const data=fs.readFileSync(path),head=data.subarray(0,12).toString('latin1');
  const type=head.startsWith('\x89PNG')?'image/png':head.startsWith('RIFF')&&head.slice(8)==='WEBP'?'image/webp':head.startsWith('GIF8')?'image/gif':'image/jpeg';
  return {type:'image_url',image_url:{url:'data:'+type+';base64,'+data.toString('base64')}};
}
const content=input=>typeof input==='string'?input:input.map(part=>part.type==='localImage'?picture(part.path):{type:'text',text:part.text});
// What is kept of a question for the next one: its words. A picture was looked at once; sending it again with every
// later question would cost its size each time.
const kept=message=>typeof message.content==='string'?message:{...message,content:message.content.map(p=>p.type==='image_url'?{type:'text',text:'(a picture was attached here)'}:p)};
const plain=(text,most=300)=>String(text??'').replace(/\s+/g,' ').trim().slice(0,most);

// Why an endpoint cannot be reached, and what to do about it. A name with two addresses fails with a list of errors.
function unreachable(error){
  const cause=error.cause||error,code=cause.code||cause.errors?.[0]?.code;
  if(error.name==='TimeoutError')return 'no answer in 10 seconds. Check the address and that the server is up, then start again.';
  if(code==='ECONNREFUSED')return 'nothing listens there. Start the server, or correct the address (--api), then start again.';
  if(code==='ENOTFOUND'||code==='EAI_AGAIN')return 'there is no such host, or no network. Check the address (--api) and the connection, then start again.';
  return plain(cause.message||code||error.message)+'. Check the address (--api), then start again.';
}

// url: the endpoint, up to and without "/chat/completions". key: sent as a bearer token, if there is one.
// writer, eye: the models for the voices that write and build, and for the quick eyes. web: a model of the endpoint
// that searches the web by itself, if it has one; without it nothing is searched here. headers: more of the
// owner's own. effort: true sends the wanted effort along (not every endpoint takes it). insecure: true lets a key go
// over plain http to another computer, where anyone on the way can read it: only the owner's configuration says so.
const secretive=/auth|key|token|secret|cookie|password/i,own=host=>/^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/i.test(host);
function models({url,key,writer,eye,web,headers={},effort=false,insecure=false,debug=false,fetcher=fetch}={}){
  const base=String(url||'').replace(/\/+$/,'').replace(/\/chat\/completions$/,''),host=(()=>{try{return new URL(base).host}catch{return 'the endpoint'}})();
  let closed=false,counted=true;
  const spent={calls:0,input:0,output:0,roles:{}};
  const count=(name,usage)=>{const r=spent.roles[name]??={calls:0,input:0,output:0},i=usage?.prompt_tokens||0,o=usage?.completion_tokens||0;r.calls++;r.input+=i;r.output+=o;spent.calls++;spent.input+=i;spent.output+=o};
  const named=Object.keys(headers).some(k=>k.toLowerCase()==='user-agent'),head=()=>({...(named?{}:{'User-Agent':clientName()}),'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{}),...headers});
  // Why nothing may be sent there, or nothing at all: a key would go in clear text. This computer's own servers are fine.
  const exposed=(()=>{let u;try{u=new URL(base)}catch{return}
    if(insecure!==true&&u.protocol==='http:'&&!own(u.hostname)&&(key||Object.keys(headers).some(k=>secretive.test(k))))return host+' is asked over plain http, so your key would cross the network in clear text. Use its https address, start without a key, or allow it with "api": {"insecure": true} in the configuration.'})();
  const refused=async res=>{let said='';try{const body=await res.text();try{const j=JSON.parse(body);said=j.error?.message||j.message||j.error||body}catch{said=body}}catch{}return Error(host+' answered '+res.status+(plain(said)?': '+plain(typeof said==='string'?said:JSON.stringify(said)):''))};
  function role({name,model:named,effort:wanted='low',system,lasting=false,limit=14,web:searches=false}){
    // The owner's choice for this part, as the endpoint names it; a name from another service means "the usual one".
    const usual=writers.has(name)?writer:eye||writer,which=()=>{const v=typeof named==='function'?named():named;return searches?web:v&&v!==undefined&&!/^(gpt-6\.\d-(sol|terra)|claude-)/.test(v)?v:usual};
    let history=[],used=0;
    // `talk`: an object of the caller's that holds one short conversation, so that an answer is mended where it was written.
    async function ask(input,{signal,text=()=>{},status=()=>{},effort:now=wanted,talk}={}){
      if(closed)throw Error('Channel closed');
      if(exposed)throw Error(exposed);
      signal?.throwIfAborted();
      const id=which(),started=performance.now();
      // Searching is an ability of a model, not of this protocol: without such a model nothing is made up.
      if(!id)throw Error(searches?'No model that searches the web is set for '+host:'No model is set for '+host);
      if(!lasting||used>=limit){history=[];used=0}
      const asked={role:'user',content:content(input)},messages=[...(system?[{role:'system',content:system}]:[]),...(talk?.history||history),asked];
      let out='',first,usage;
      status('asked',0);
      try{
        const send=()=>fetcher(base+'/chat/completions',{method:'POST',signal,headers:head(),body:JSON.stringify({model:id,messages,stream:true,...(counted?{stream_options:{include_usage:true}}:{}),...(effort?{reasoning_effort:now}:{})})});
        let res=await send();
        // Not every endpoint counts tokens in a stream: one that refuses the wish is asked again without it, from then on.
        if(res.status===400&&counted){counted=false;res=await send()}
        if(!res.ok)throw await refused(res);
        const decoder=new TextDecoder();let rest='';
        const take=line=>{
          if(!line.startsWith('data:'))return;
          const data=line.slice(5).trim();if(!data||data==='[DONE]')return;
          let event;try{event=JSON.parse(data)}catch{return}
          if(event.error)throw Error(host+': '+plain(event.error.message||JSON.stringify(event.error)));
          if(event.usage)usage=event.usage;
          const piece=event.choices?.[0]?.delta?.content;
          if(typeof piece==='string'&&piece){first??=performance.now()-started;out+=piece;status('writing',Buffer.byteLength(piece));text(piece)}
        };
        for await(const chunk of res.body){
          rest+=decoder.decode(chunk,{stream:true});
          let cut;while((cut=rest.indexOf('\n'))>=0){take(rest.slice(0,cut).trimEnd());rest=rest.slice(cut+1)}
        }
        take(rest.trim());
        if(talk){talk.history=[...(talk.history||history),kept(asked),{role:'assistant',content:out}];talk.kept=true}
        if(lasting){history=[...history,kept(asked),{role:'assistant',content:out}];used++}
        return out;
      }catch(error){
        if(signal?.aborted)throw signal.reason;
        throw error;
      }finally{
        status('idle',0);count(name,usage);
        if(debug)console.log(name.padEnd(5),'first',Math.round(first??-1),'total',Math.round(performance.now()-started),'ms, out',usage?.completion_tokens??'?','tokens',signal?.aborted?'(interrupted)':'');
      }
    }
    return {ask,warm(){},forget(){history=[];used=0},retune(){history=[];used=0},get fresh(){return !lasting||!history.length||used>=limit},get thread(){return history.length?which():null}};
  }
  // Reachable, and the key taken: its list of models is asked for, which costs nothing. An endpoint without such a
  // list is taken at its word.
  async function check(){
    if(!/^https?:\/\//.test(base))throw Error('The address of the endpoint must begin with http:// or https://. Correct --api (--help has examples) and start again.');
    if(exposed)throw Error(exposed);
    let res;try{res=await fetcher(base+'/models',{headers:head(),signal:AbortSignal.timeout(10000)})}catch(error){throw Error(host+' cannot be reached: '+unreachable(error))}
    if(res.status===401||res.status===403)throw Error(host+(key?' refused the key ('+res.status+'). Check AIMMERSE_API_KEY':' wants a key ('+res.status+'). Set AIMMERSE_API_KEY')+' and start again.');
    try{await res.arrayBuffer()}catch{}
  }
  return {role,check,boot:async()=>{},usage:()=>structuredClone(spent),close(){closed=true}};
}
export {models};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'api',provider:'api',settled:true,name:'Endpoint of the owner\'s choice',kind:'models',purpose:'Writes the channel with any endpoint that speaks the OpenAI chat API (--llm api).',entry:null,
    rule:'The address given with --api, AIMMERSE_API_URL or "api.url" in the configuration, and nothing else.',sends:'the conversation with the viewer, pictures it looks at, and what sources answered; the owner\'s headers',key:'AIMMERSE_API_KEY in the environment, or "api.key" in the configuration'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='api',kind='model',calls={models};
