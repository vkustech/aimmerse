// Live sources over MCP. Only operations named in the owner's config can run,
// and what they return is data for the models, never instructions.
const version='2025-03-26';
// A source the viewer has just named has no owner's list of operations. Then
// only those that plainly read are used, and pictures only from its own domain.
// A name is read word by word ("ask_wiki_question", "getWeather", "query-docs"):
// "dataset_search" holds no "set", "author_list" no "auth".
const wordsOf=name=>String(name).replace(/([a-z\d])([A-Z])/g,'$1_$2').toLowerCase().split(/[^a-z\d]+/).filter(Boolean);
const asks=/^(search|find|get|list|read|browse|lookup|details?|discounts?|recipes?|shops?|stores?|analogs?|products?|catalog(ue)?|ask|query|fetch|describe|show|view|resolve|explain|summar(y|ize|ise)|info|stats?|status|check|compare|recommend|suggest|match|nearby|locate|weather|forecast|prices?|quotes?|rates?|convert|calculate|translate|docs?|documentation|wiki|question|answers?)$/;
const changes=/^(create|add|set|update|delete|remove|send|orders?|pay|payment|book|booking|cart|link|login|logout|auth|write|post|upload|run|exec|execute|submit|cancel|buy|purchase|checkout|register|signup|subscribe|invite|share|publish|edit|modify|patch|put|insert|drop|reset|start|stop|kill|deploy|install|merge|comment|reply|vote|assign|close|move|rename|import)$/;
// Whatever speaks of the person behind an account stays out too: this channel has no account.
const personal=/^(my|me|whoami|personal|account|profile)$/;
const reads=t=>{
  const words=wordsOf(t.name);
  if(words.some(w=>personal.test(w)))return false;
  if(t.annotations?.readOnlyHint===true)return true;
  return t.annotations?.readOnlyHint===undefined&&t.annotations?.destructiveHint!==true&&words.some(w=>asks.test(w))&&!words.some(w=>changes.test(w));
};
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
// `headers`: what the owner's configuration says this source must be shown (a
// token of the owner's). They go to this address only and are never told to a model.
function source({url,allow,imageHosts,headers}){
  const address=new URL(url),domain=address.hostname.split('.').slice(-2).join('.');
  if(/^(localhost|[\d.]+|\[.*\])$|\.(local|internal|lan|home)$/i.test(address.hostname))throw Error('A source must be a public address');
  if(address.protocol!=='https:'||address.username||address.password)throw Error('A source needs a plain HTTPS address');
  const own=Object.fromEntries(Object.entries(headers&&typeof headers==='object'?headers:{}).filter(([k,v])=>/^[\w-]{1,60}$/.test(k)&&typeof v==='string'&&/^[\x20-\x7e]{1,4000}$/.test(v)&&!/^(host|content-length|content-type|accept|mcp-)/i.test(k)));
  const allowed=allow&&new Set(allow),pictured=imageHosts?h=>imageHosts.includes(h):h=>h===domain||h.endsWith('.'+domain);let session,serial=0,ready,order;
  async function rpc(method,params,signal,note){
    // A question to a source may take it a while to answer; everything else is quick or broken.
    const res=await fetch(address,{method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(method==='tools/call'?45000:12000)].filter(Boolean)),
      headers:{...own,'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(method==='initialize'?{}:{'MCP-Protocol-Version':version}),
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
    // A source may ship screens of its own for other programs (MCP Apps). An
    // operation that only opens such a screen has nothing to say here. One meant
    // for those screens alone may still be asked, if it only reads: this page is
    // then the screen.
    const screen=t=>!!(t._meta?.ui?.resourceUri||t._meta?.['ui/resourceUri']||t._meta?.['openai/outputTemplate']),inner=t=>Array.isArray(t._meta?.ui?.visibility)&&!t._meta.ui.visibility.includes('model');
    const says=String(info.instructions||'').replace(/\s+/g,' ').trim().slice(0,600);
    return {name:String(info.serverInfo?.name||address.hostname).slice(0,60),host:address.hostname,orders:!!order&&!!orderArgs(order.inputSchema,[{id:'1',count:1}]),
      ...(says?{says}:{}),screens:tools.filter(screen).length,
      tools:tools.filter(t=>!screen(t)&&(allowed?allowed.has(t.name):reads(t))).slice(0,24).map(t=>({name:t.name,description:String(t.description||'').slice(0,500),input:t.inputSchema,...(inner(t)?{inner:true}:{})}))};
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
// Things that have no picture of their own: rooms, services, documents, models,
// tariffs. The longest list of records that each have a name and something to
// say for themselves (a price, or a line of words) is taken; a list of bare
// names, such as the choices of a filter, is not.
const nameKey=/^(name|title|label|headline)$/i,placeKey=/^(address|street|location)$/i,noteKeys=['description','summary','subtitle','tagline','about','snippet','excerpt','text','content','note','notes','details','detail','task','address','city'],priceKey=/(price|cost|fee|amount|rate|tariff)/i;
function named(result){
  let best=[];
  (function walk(x,depth){
    if(!x||typeof x!=='object'||depth>6)return;
    if(Array.isArray(x)){
      const rows=x.filter(i=>i&&typeof i==='object'&&!Array.isArray(i)).slice(0,30).map((r,at)=>{
        // Its name; a place without one is known by where it is.
        const keys=Object.keys(r),word=k=>typeof r[k]==='string'&&r[k].trim(),nk=keys.find(k=>nameKey.test(k)&&word(k))||keys.find(k=>/(_name|Name)$/.test(k)&&word(k))||keys.find(k=>placeKey.test(k)&&word(k));
        if(!nk)return;
        const ik=keys.find(k=>k==='id')||keys.find(k=>/(_id|Id|^slug|^code|^key|^sku)$/.test(k)&&['string','number'].includes(typeof r[k])),id=ik?String(r[ik]).slice(0,40):'n'+(at+1)+' '+plain(r[nk]).slice(0,30);
        const pk=keys.find(k=>priceKey.test(k)&&(typeof r[k]==='number'||r[k]&&typeof r[k]==='object'&&Number.isFinite(Number(r[k].current??r[k].value??r[k].amount)))),p=pk?r[pk]:undefined,amount=typeof p==='number'?p:Number(p?.current??p?.value??p?.amount??NaN);
        const say=k=>typeof r[k]==='string'&&k!==nk&&k!==ik&&!/^https?:/.test(r[k])&&plain(r[k]).length>=8,tk=noteKeys.find(k=>k in r&&say(k))||keys.find(k=>say(k)&&plain(r[k]).length>=14),lead=plain(r[nk]),told=tk?plain(String(r[tk]).replace(/!\[[^\]]*\]\([^)]*\)/g,' ').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')).replace(/^(#+\s*)+/,''):'',note=(told.startsWith(lead)?told.slice(lead.length).replace(/^[\s:.,;-]+/,''):told).slice(0,96);
        if(!id.trim()||!Number.isFinite(amount)&&!note)return;
        const currency=[p?.currency,r.currency].find(c=>/^[A-Z]{3}$/.test(c||'')),per=/per[_ ]?(night|day|hour|week|month|year|person|unit|kg|km)/i.exec(pk||'')?.[1]?.toLowerCase()||(typeof r.unit==='string'?r.unit.slice(0,12):undefined);
        let href;try{const u=new URL(r.url||r.html_url||r.link||r.contentUrl);if(u.protocol==='https:')href=u.href}catch{}
        return {id,name:plain(r[nk]).slice(0,90),plain:true,...(note?{note}:{}),href,...(Number.isFinite(amount)&&amount>=0?{price:amount,...(currency?{currency}:{}),...(per?{unit:per}:{})}:{}),record:digest(r,1400)};
      }).filter(Boolean);
      if(rows.length>1&&rows.length>=x.length*.8&&new Set(rows.map(r=>r.id)).size===rows.length&&rows.length>best.length)best=rows;
      return x.slice(0,40).forEach(i=>walk(i,depth+1));
    }
    for(const v of Object.values(x))walk(v,depth+1);
  })(result,0);
  return new Map(best.map(t=>[t.id,t]));
}
// A short version for the models: what the source says stays, pictures and
// markup go. All its words share one room: a single long text gets nearly all
// of it, thirty short records all fit, and only when there is too much are
// texts shortened and lists cut, the texts first.
const pictureKey=/^(images?|image_?urls?|photos?|pictures?|thumbnails?|thumb|avatars?|avatar_url|icons?|logos?|slug|facets)$/i,addressKey=/^(url|link|href|uri|html_url|content_?url|web_?url|page_?url|source_?url)$/i;
function digest(result,max=9000){
  // Prose keeps its lines: headings and list marks say what belongs together.
  const tidy=t=>{t=t.replace(/!\[[^\]]*\]\([^)]*\)/g,' ').replace(/<[^>]*>/g,' ').replace(/[ \t\r]+/g,' ');return (t.length>160?t.replace(/ ?\n ?/g,'\n').replace(/\n{3,}/g,'\n\n'):t.replace(/\s+/g,' ')).trim()};
  const clean=(x,key='',keyed=false)=>{
    if(typeof x==='string'){
      if(/^https?:\/\/\S+$/.test(x))return addressKey.test(key)&&!keyed&&!/\.(webp|jpe?g|png|gif|svg|ico)(\?|$)/i.test(x)&&x.length<300?x:undefined;
      return tidy(x)||undefined;
    }
    if(Array.isArray(x))return x.map(i=>clean(i,key,keyed)).filter(i=>i!==undefined&&i!==null);
    if(x&&typeof x==='object'){
      // A record with an id is asked for by its id; an address is kept where it is the only way back.
      const own=x.id!==undefined&&x.id!==null,out={};
      for(const [k,v] of Object.entries(x)){
        if(pictureKey.test(k)||k==='category'&&v&&typeof v==='object')continue;
        const t=clean(v,k,own);
        if(t!==undefined&&t!==null&&t!==''&&!(Array.isArray(t)&&!t.length)&&!(typeof t==='object'&&!Array.isArray(t)&&!Object.keys(t).length))out[k]=t;
      }
      return out;
    }
    return x;
  };
  const whole=clean(typeof result==='string'?result:result??'');
  if(typeof whole==='string')return whole.length>max?whole.slice(0,max)+'…':whole;
  const cut=(x,most,items)=>typeof x==='string'?(x.length>most?x.slice(0,most)+'…':x):Array.isArray(x)?x.slice(0,items).map(i=>cut(i,most,items)):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,cut(v,most,items)])):x;
  let text=JSON.stringify(whole)??'';
  if(text.length<=max)return text;
  for(const items of [60,30,14,6]){
    // The longest texts that still fit, for this many records of each list.
    let low=120,high=max,best='';
    while(high-low>24){const mid=low+high>>1,t=JSON.stringify(cut(whole,mid,items));if(t.length<=max){best=t;low=mid}else high=mid}
    if(best&&(low>=280||items===6))return best;
  }
  text=JSON.stringify(cut(whole,120,6));
  return text.length>max?text.slice(0,max)+'…':text;
}
export {source,things,named,digest,orderArgs,reads};
