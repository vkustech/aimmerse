// One warm Codex process for the whole channel. Starting a process per call
// costs seconds; here a role keeps its thread and only pays for new words.
import {spawn} from 'node:child_process';
import readline from 'node:readline';
import {tmpdir} from 'node:os';

function models({cli='codex',debug=false}={}){
  let child,serial=0,ready,closed=false;
  const pending=new Map(),turns=new Map();
  // What has been asked and written since the start, in all and by each role.
  const spent={calls:0,input:0,output:0,roles:{}};
  const count=(name,usage)=>{const r=spent.roles[name]??={calls:0,input:0,output:0},i=usage?.inputTokens||0,o=usage?.outputTokens||0;r.calls++;r.input+=i;r.output+=o;spent.calls++;spent.input+=i;spent.output+=o};
  function post(message){child.stdin.write(JSON.stringify(message)+'\n')}
  function call(method,params){
    return new Promise((resolve,reject)=>{
      const id=++serial;
      pending.set(id,{resolve,reject});
      post({id,method,params});
    });
  }
  function fail(error){
    for(const p of pending.values())p.reject(error);
    for(const t of turns.values())t.fail(error);
    pending.clear();turns.clear();ready=null;
  }
  function boot(){
    if(closed)return Promise.reject(Error('Channel closed'));
    return ready??=(async()=>{
      // An empty working directory: the models get no project files to read.
      const own=child=spawn(cli,['app-server','--stdio'],{stdio:['pipe','pipe','ignore'],cwd:tmpdir()});
      own.on('error',fail);own.stdin.on('error',()=>{});
      own.on('exit',()=>{if(child===own)fail(Error('Model process stopped'))});
      readline.createInterface({input:own.stdout}).on('line',text=>{
        let m;try{m=JSON.parse(text)}catch{return}
        if(m.id!==undefined&&m.method){post({id:m.id,error:{code:-32601,message:'This channel has no tools'}});return}
        if(m.id!==undefined){
          const p=pending.get(m.id);pending.delete(m.id);
          if(p)m.error?p.reject(Error(m.error.message)):p.resolve(m.result);
          return;
        }
        turns.get(m.params?.threadId)?.receive(m);
      });
      await call('initialize',{clientInfo:{name:'flow',title:'Flow',version:'0'},capabilities:{experimentalApi:true}});
      post({method:'initialized'});
    })();
  }
  async function open({model,system,web}){
    await boot();
    const {thread}=await call('thread/start',{model,ephemeral:true,sandbox:'read-only',approvalPolicy:'never',
      baseInstructions:system,developerInstructions:system,...(web?{config:{web_search:'live'}}:{})});
    return thread.id;
  }
  // A role: fixed model and voice. `lasting` roles keep one thread so that the
  // path so far stays in their memory; others take a fresh prepared thread.
  // `model` may be a function: then the model can be changed while the channel runs.
  function role({name,model:named,effort='low',system,lasting=false,prime=false,spare=1,limit=14,web=false}){
    const shelf=[];let current,used=0;
    const which=()=>typeof named==='function'?named():named;
    // A primed thread has already read its instructions, so the first real
    // question is answered in about half the time.
    async function prepare(){
      const thread=await open({model:which(),system,web});
      if(prime)await run(thread,'Reply with {} and nothing else.',{}).catch(()=>{});
      return thread;
    }
    function refill(){while(!closed&&shelf.length<spare)shelf.push(prepare().catch(()=>null))}
    async function take(){
      const prepared=shelf.shift();
      refill();
      // A thread that is still being primed is slower than one that is not.
      // Whoever waits gets an answer; the primed one serves the next question.
      if(prime&&prepared){
        const now=await Promise.race([prepared,new Promise(r=>setTimeout(r,150,'late'))]);
        if(now!=='late')return now||open({model:which(),system});
        shelf.unshift(prepared);
        return open({model:which(),system});
      }
      return await prepared||open({model:which(),system,web});
    }
    async function ask(input,options={}){
      const {signal}=options;
      signal?.throwIfAborted();
      let thread;
      if(lasting){
        if(!current||used>=limit){current=await take();used=0}
        thread=current;used++;
      }else thread=await take();
      signal?.throwIfAborted();
      return run(thread,input,options);
    }
    async function run(thread,input,{signal,text=()=>{},status=()=>{}}){
      const started=performance.now();
      let turnId,first,out='',usage;
      const done=Promise.withResolvers();
      const stop=()=>{
        if(turnId)call('turn/interrupt',{threadId:thread,turnId}).catch(()=>{});
        // An interrupted thread may still be settling; do not reuse it.
        if(lasting&&current===thread)current=null;
        done.reject(signal.reason);
      };
      turns.set(thread,{fail:done.reject,receive(m){
        const p=m.params;
        if(m.method==='item/agentMessage/delta'){
          first??=performance.now()-started;out+=p.delta;
          status('writing',Buffer.byteLength(p.delta));text(p.delta);
        }
        if(m.method==='thread/tokenUsage/updated')usage=p.tokenUsage.last;
        if(m.method==='turn/completed')p.turn.status==='completed'?done.resolve():done.reject(Error(p.turn.error?.message||p.turn.status));
      }});
      signal?.addEventListener('abort',stop,{once:true});
      status('asked',0);
      try{
        const started=call('turn/start',{threadId:thread,effort,input:typeof input==='string'?[{type:'text',text:input}]:input});
        started.then(r=>{turnId=r.turn.id;if(signal?.aborted)stop()},done.reject);
        await done.promise;
        return out;
      }finally{
        signal?.removeEventListener('abort',stop);turns.delete(thread);
        status('idle',0);count(name,usage);
        if(debug)console.log(name.padEnd(5),'first',Math.round(first??-1),'total',Math.round(performance.now()-started),
          'ms, out',usage?.outputTokens??'?','tokens',signal?.aborted?'(interrupted)':'');
      }
    }
    return {ask,warm:refill,forget(){current=null},
      // Another model from now on: what was prepared for the old one is let go.
      retune(){shelf.length=0;current=null;used=0},
      // The next question opens a new conversation: whoever asks must tell the story so far.
      get fresh(){return !lasting||!current||used>=limit},get thread(){return current}};
  }
  return {role,boot,usage:()=>structuredClone(spent),close(){closed=true;child?.kill()}};
}
export {models};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'codex',provider:'codex',settled:true,name:'Codex CLI',kind:'models',purpose:'Writes the channel (--llm codex, the default): the conversation with the viewer goes to the Codex app-server on this computer.',
    entry:null,rule:'A local process, `codex app-server`, started in an empty folder; it reaches OpenAI with its own sign-in and settings.',sends:'the conversation with the viewer, pictures it looks at, and what sources answered'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='codex',kind='model',calls={models};
