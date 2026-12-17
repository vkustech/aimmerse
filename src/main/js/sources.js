// Live sources over MCP. Only operations named in the owner's config can run,
// and what they return is data for the models, never instructions.
const version='2025-03-26';
// A source the viewer has just named has no owner's list of operations. Then
// only those that plainly read are used, and pictures only from its own domain.
const reads=t=>t.annotations?.readOnlyHint===true||t.annotations?.readOnlyHint===undefined&&t.annotations?.destructiveHint!==true&&
  /(^|[_.-])(search|find|get|list|read|browse|lookup|details?|discounts?|recipes?|shops?|stores?|analogs?|products?|catalog(ue)?)([_.-]|$)/i.test(t.name)&&
  !/(create|add|set|update|delete|remove|send|order|pay|book|cart|link|login|auth|write|post|upload|run|exec)/i.test(t.name);
// The one operation that may prepare an order: it turns gathered things into a
// link. Models never see it. It runs only when the viewer presses the button.
const prepares=t=>/(cart|basket|order|checkout)/i.test(t.name)&&/(link|share|url)/i.test(t.name)&&!/(pay|delete|remove|cancel)/i.test(t.name);
// Fits the gathered things into whatever shape the operation asks for.
function orderArgs(schema,items){
  for(const [key,list] of Object.entries(schema?.properties||{})){
    const props=list.type==='array'&&list.items?.properties;
    if(!props)continue;
    const id=Object.keys(props).find(k=>/(^|_)(id|sku)$/i.test(k)),count=Object.keys(props).find(k=>/^(q|qty|quantity|count|amount)$/i.test(k));
    if(!id)continue;
    return {[key]:items.slice(0,list.maxItems||50).map(i=>({[id]:/int|num/.test(String(props[id].type))?Number(i.id):String(i.id),...(count?{[count]:i.count}:{})}))};
  }
}
function source({url,allow,imageHosts}){
  const address=new URL(url),domain=address.hostname.split('.').slice(-2).join('.');
  if(/^(localhost|[\d.]+|\[.*\])$|\.(local|internal|lan|home)$/i.test(address.hostname))throw Error('A source must be a public address');
  if(address.protocol!=='https:'||address.username||address.password)throw Error('A source needs a plain HTTPS address');
  const allowed=allow&&new Set(allow),pictured=imageHosts?h=>imageHosts.includes(h):h=>h===domain||h.endsWith('.'+domain);let session,serial=0,ready,order;
  async function rpc(method,params,signal,note){
    const res=await fetch(address,{method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(12000)].filter(Boolean)),
      headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(method==='initialize'?{}:{'MCP-Protocol-Version':version}),
        ...(session?{'Mcp-Session-Id':session}:{})},body:JSON.stringify({jsonrpc:'2.0',...(note?{}:{id:++serial}),method,params})});
    if(res.status===404)ready=session=undefined;
    if(!res.ok){await res.body?.cancel();throw Error('Source answered '+res.status)}
    if(method==='initialize')session=res.headers.get('mcp-session-id');
    const text=await res.text();
    if(note)return;
    if(text.length>2e6)throw Error('Source answer too large');
    const stream=res.headers.get('content-type')?.includes('text/event-stream');
    const rows=stream?text.split(/\r?\n\r?\n/).map(b=>b.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).join('\n')).filter(Boolean):[text];
    const answer=rows.map(r=>JSON.parse(r)).find(r=>r.id===serial||r.result);
    if(!answer||answer.error)throw Error('Source refused: '+(answer?.error?.message||'no answer'));
    return answer.result;
  }
  const open=()=>ready??=(async()=>{
    const info=await rpc('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'flow',version:'0.1'}});
    await rpc('notifications/initialized',{},undefined,true);
    const {tools}=await rpc('tools/list',{});
    order=tools.find(prepares);
    return {name:String(info.serverInfo?.name||address.hostname).slice(0,60),host:address.hostname,orders:!!order&&!!orderArgs(order.inputSchema,[{id:'1',count:1}]),
      tools:tools.filter(t=>allowed?allowed.has(t.name):reads(t)).slice(0,24).map(t=>({name:t.name,description:String(t.description||'').slice(0,500),input:t.inputSchema}))};
  })().catch(error=>{ready=undefined;throw error});
  return {open,pictured,url:address.href,
    get orderOperation(){return order},
    // Returns a link on the source's own domain, for the viewer to finish there.
    async order(items,signal){
      await open();
      const args=order&&orderArgs(order.inputSchema,items);
      if(!args)throw Error('This source cannot prepare an order');
      const result=await rpc('tools/call',{name:order.name,arguments:args},signal);
      if(result.isError)throw Error('Source: '+String(result.content?.[0]?.text||'failed').slice(0,160));
      for(const [link] of JSON.stringify(result).replaceAll('\\/','/').matchAll(/https:\/\/[^\s"'<>\\]+/g)){
        const host=new URL(link).hostname;
        if(host===domain||host.endsWith('.'+domain))return link;
      }
      throw Error('The source returned no link');
    },
    async call(name,args,signal){
      const {tools}=await open();
      if(!tools.some(t=>t.name===name)||JSON.stringify(args||{}).length>2000)throw Error('Operation not allowed: '+name);
      const result=await rpc('tools/call',{name,arguments:args||{}},signal);
      if(result.isError)throw Error('Source: '+String(result.content?.[0]?.text||'failed').slice(0,160));
      if(result.structuredContent)return result.structuredContent;
      const text=(result.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');
      try{return JSON.parse(text)}catch{return text}
    }};
}
// Whatever a source returns, find the real things in it: records with an id, a
// name and a picture of their own. Nothing here knows any particular shop.
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&quot;/g,'"').replace(/&laquo;/g,'«').replace(/&raquo;/g,'»').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
function things(result,pictured){
  const out=new Map();
  const picture=v=>{
    let best;
    (function walk(x,key,depth){
      if(best?.rank===3||depth>5)return;
      if(typeof x==='string'){
        let u;try{u=new URL(x)}catch{return}
        if(u.protocol!=='https:'||!pictured(u.hostname)||!/\.(webp|jpe?g|png)$/i.test(u.pathname))return;
        const rank=/large|big|full|original/i.test(key)?3:/medium|image|photo|url/i.test(key)?2:1;
        if(!best||rank>best.rank)best={url:u.href,rank};
      }else if(Array.isArray(x))x.slice(0,1).forEach(i=>walk(i,key,depth+1));
      else if(x&&typeof x==='object')for(const [k,i] of Object.entries(x))walk(i,k,depth+1);
    })(v,'',0);
    return best?.url;
  };
  (function walk(x,depth){
    if(!x||typeof x!=='object'||depth>7||out.size>=30)return;
    if(Array.isArray(x))return x.forEach(i=>walk(i,depth+1));
    const name=x.name||x.title;
    if((typeof x.id==='number'||typeof x.id==='string')&&typeof name==='string'){
      const image=picture(x.images||x.image||x.photo||x.picture||{});
      if(image){
        const p=x.price,amount=typeof p==='number'?p:Number(p?.current??p?.value??NaN);
        let href;try{const u=new URL(x.url);if(u.protocol==='https:')href=u.href}catch{}
        out.set(String(x.id),{id:String(x.id),name:plain(name).slice(0,90),image,href,
          ...(Number.isFinite(amount)&&/^[A-Z]{3}$/.test(p?.currency||x.currency||'')?{price:amount,currency:p?.currency||x.currency,
            ...(typeof x.unit==='string'?{unit:x.unit.slice(0,12)}:{})}:{})});
        return;
      }
    }
    for(const v of Object.values(x))walk(v,depth+1);
  })(result,0);
  return out;
}
// A short version for the models: facts stay, addresses and markup go.
function digest(result,max=9000){
  const trim=(x,depth=0)=>{
    if(typeof x==='string')return /^https?:/.test(x)?undefined:x.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,depth>4?330:420);
    if(Array.isArray(x))return x.slice(0,6).map(i=>trim(i,depth+1)).filter(i=>i!==undefined);
    if(x&&typeof x==='object'){
      const out={};
      for(const [k,v] of Object.entries(x)){if(/^(images?|slug|url|facets|category)$/i.test(k))continue;const t=trim(v,depth+1);if(t!==undefined&&t!==null&&t!=='')out[k]=t}
      return out;
    }
    return x;
  };
  const text=JSON.stringify(trim(result));
  return text.length>max?text.slice(0,max)+'…':text;
}
export {source,things,digest,orderArgs};
