// Claude as the writer, through the Anthropic API: the same roles as with
// Codex. A lasting role keeps its conversation, so the path so far stays in its
// memory; the conversation is cached, so only new words are paid in full.
import fs from 'node:fs';

// Which Claude plays which part: the voices that write and build, and the
// quick eyes that look at pictures, read pages and name things.
const writers=new Set(['mind','hand','shape','build','fix']);
const chosen=(name,model)=>/^claude-/.test(model||'')?model:writers.has(name)?'claude-opus-5-5':'claude-haiku-5-5';
const kinds={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif'};
function image(path){
  const data=fs.readFileSync(path),head=data.subarray(0,12).toString('latin1');
  const type=head.startsWith('\x89PNG')?'image/png':head.startsWith('RIFF')&&head.slice(8)==='WEBP'?'image/webp':head.startsWith('GIF8')?'image/gif':data[0]===0xff&&data[1]===0xd8?'image/jpeg':kinds[(/\.\w+$/.exec(path)?.[0]||'').toLowerCase()]||'image/jpeg';
  return {type:'image',source:{type:'base64',media_type:type,data:data.toString('base64')}};
}
const content=input=>typeof input==='string'?input:input.map(part=>part.type==='localImage'?image(part.path):{type:'text',text:part.text});

function models({debug=false}={}){
  let client,closed=false;
  const spent={calls:0,input:0,output:0,roles:{}};
  const count=(name,usage)=>{const r=spent.roles[name]??={calls:0,input:0,output:0},i=(usage?.input_tokens||0)+(usage?.cache_read_input_tokens||0)+(usage?.cache_creation_input_tokens||0),o=usage?.output_tokens||0;r.calls++;r.input+=i;r.output+=o;spent.calls++;spent.input+=i;spent.output+=o};
  // The SDK is loaded only when Claude is the writer.
  const connect=async()=>client??=new (await import('@anthropic-ai/sdk')).default();
  function role({name,model:named,effort='low',system,lasting=false,limit=14,web=false}){
    const which=()=>chosen(name,typeof named==='function'?named():named);
    let history=[],used=0;
    // `talk`: an object of the caller's that holds one short conversation, so that an answer is mended where it was written.
    async function ask(input,{signal,text=()=>{},status=()=>{},effort:wanted=effort,talk}={}){
      if(closed)throw Error('Channel closed');
      signal?.throwIfAborted();
      const api=await connect(),started=performance.now(),id=which(),opus=/^claude-opus-/.test(id);
      if(!lasting||used>=limit){history=[];used=0}
      const messages=[...(talk?.history||history),{role:'user',content:content(input)}];
      let out='',first,usage,container;
      status('asked',0);
      try{
        // A web search may pause the turn on the server; it is taken up again, a few times at most.
        for(let round=0;round<5;round++){
          const stream=api.beta.messages.stream({
            model:id,max_tokens:32000,system,messages,
            cache_control:{type:'ephemeral'},
            output_config:{effort:wanted},
            ...(web?{tools:[{type:'web_search_20260318',name:'web_search',max_uses:3}]}:{}),
            ...(container?{container}:{}),
            // A declined request is taken up by another model in the same call.
            ...(opus?{betas:['server-side-fallback-2026-07-01'],fallbacks:'default'}:{})
          },{signal});
          for await(const event of stream){
            if(event.type==='content_block_delta'&&event.delta.type==='text_delta'){
              first??=performance.now()-started;out+=event.delta.text;
              status('writing',Buffer.byteLength(event.delta.text));text(event.delta.text);
            }
          }
          const message=await stream.finalMessage();
          usage=message.usage;if(message.container?.id)container=message.container.id;
          messages.push({role:'assistant',content:message.content});
          if(message.stop_reason!=='pause_turn')break;
        }
        if(talk){talk.history=messages;talk.kept=true}
        if(lasting){history=messages;used++}
        return out;
      }catch(error){
        if(signal?.aborted)throw signal.reason;
        throw error;
      }finally{
        status('idle',0);count(name,usage);
        if(debug)console.log(name.padEnd(5),'first',Math.round(first??-1),'total',Math.round(performance.now()-started),
          'ms, out',usage?.output_tokens??'?','tokens',signal?.aborted?'(interrupted)':'');
      }
    }
    return {ask,warm(){},forget(){history=[];used=0},retune(){history=[];used=0},get fresh(){return !lasting||!history.length||used>=limit},get thread(){return history.length?which():null}};
  }
  // Signed in or not: one free question to the API before anything is written.
  async function check(){
    try{await (await connect()).models.retrieve('claude-opus-5-5',{timeout:10000,maxRetries:0})}
    catch(error){
      const sign='Sign in with: ant auth login   (or set ANTHROPIC_API_KEY), then start again.';
      if(/authentication method/i.test(error.message))throw Error('Claude has no sign-in and no key on this computer. '+sign);
      if(error.status===401||error.status===403)throw Error('Anthropic refused the sign-in or the key ('+error.status+'). '+sign);
      if(error.status)throw Error('Anthropic answered '+error.status+' when asked for the model. Try again later'+(process.env.ANTHROPIC_BASE_URL?', or check ANTHROPIC_BASE_URL':'')+'.');
      if(/^APIConnection/.test(error.constructor.name))throw Error('Claude cannot be reached. Check the connection'+(process.env.ANTHROPIC_BASE_URL?' and ANTHROPIC_BASE_URL':'')+', then start again.');
      throw Error('Claude cannot be asked: '+String(error.message).split('\n')[0].slice(0,200)+' '+sign);
    }
  }
  return {role,check,boot:connect,usage:()=>structuredClone(spent),close(){closed=true}};
}
export {models,chosen};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'anthropic',provider:'anthropic',settled:true,name:'Anthropic API',kind:'models',purpose:'Writes the channel with Claude (--llm claude).',entry:{api:'https://api.anthropic.com'},
    rule:'Through the Anthropic SDK; ANTHROPIC_BASE_URL in the environment points it at a gateway instead.',sends:'the conversation with the viewer, pictures it looks at, and what sources answered',key:'ANTHROPIC_API_KEY in the environment, or the sign-in of `ant auth login`'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='anthropic',kind='model',calls={models};
