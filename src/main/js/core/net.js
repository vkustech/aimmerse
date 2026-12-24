// How a driver reaches the network. A driver never fetches on its own: the core gives it a fetch that refuses
// every host the driver did not declare in its entries of the table (after the owner's changes), so that no
// extension can ask anyone the table does not name.
// ids: the entries of the table whose hosts this fetch may ask; also(host): hosts the owner named elsewhere
// (the picture hosts of the owner's live sources). No entries means no host at all.
// A host alone says too little: another port of it is another program, and without https anyone on the way may answer in
// its place. So a request goes over https and the usual port, unless the table itself, as the owner left it, writes that
// very scheme and port for that host in one of these entries (a service of the owner's own network).
// Redirects are followed here, hop by hop, each hop checked like the first, at most `hops` of them: a declared
// host can never hand a driver on to one it did not declare. A caller that asked for redirect:"manual" gets the
// redirect itself; one that asked for redirect:"error" gets an error instead of a redirect.
const moved=new Set([301,302,303,307,308]);
const said=(address,u)=>{
  // {places} in a host stand for one name each, as they do when the address is filled in.
  let e;try{e=new URL(address.replace(/\{\w+\}/g,'x0x'))}catch{return false}
  return e.protocol===u.protocol&&e.port===u.port&&new RegExp('^'+e.hostname.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll('x0x','[^.]+')+'$').test(u.hostname);
};
// Every request says who is asking (reach.dress): each hop anew, so that the owner's contact goes to a host of a service
// that takes it and is not carried on to another. A name the caller gives itself is left as it is.
const plainly=h=>h&&(typeof h.entries==='function'||Array.isArray(h))?Object.fromEntries(new Headers(h)):{...h};
function guard(reach,ids,fetcher=fetch,also=()=>false,{hops=5}={}){
  const list=[].concat(ids??[]),allowed=host=>list.some(id=>reach.owns(id,host))||also(host);
  const written=u=>list.some(id=>reach.on(id)&&Object.values(reach.get(id).entry||{}).flat().some(a=>said(a,u)));
  const check=at=>{
    let u;try{u=new URL(at)}catch{throw Error('Not an address')}
    if(!allowed(u.hostname))throw Error(u.hostname+' is not declared by '+(list.join(', ')||'this driver'));
    if((u.protocol!=='https:'||u.port)&&!written(u))throw Error(u.protocol+'//'+u.host+' is not declared by '+(list.join(', ')||'this driver')+': only https on its usual port');
  };
  return async(url,options={})=>{
    const wish=options.redirect||'follow';let at=String(url?.url??url),o={...options,headers:plainly(options.headers),redirect:'manual'};
    const said=Object.keys(o.headers).some(k=>k.toLowerCase()==='user-agent');
    for(let hop=0;;hop++){
      check(at);
      const {url:there,agent}=reach.dress(list,at);
      const res=await fetcher(there,said?o:{...o,headers:{'User-Agent':agent,...o.headers}}),to=moved.has(res.status)&&res.headers?.get?.('location');
      if(!to||wish==='manual')return res;
      await res.body?.cancel?.();
      if(wish==='error')throw Error(new URL(at).hostname+' redirects, which is refused here');
      if(hop>=hops)throw Error('More than '+hops+' redirects from '+new URL(String(url?.url??url)).hostname);
      // A 303, or a 301 or 302 after a POST, goes on as a plain GET, as browsers do.
      if(res.status===303||(res.status===301||res.status===302)&&o.method&&o.method!=='GET'&&o.method!=='HEAD'){const {body,...rest}=o;o={...rest,method:'GET'}}
      at=new URL(to,at).href;
    }
  };
}
// A JSON answer, or an error that names the host.
const json=async(url,fetcher,signal)=>{
  const res=await fetcher(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)].filter(Boolean)),headers:{Accept:'application/json'}});
  if(!res.ok)throw Error(new URL(url).hostname+' answered '+res.status);
  return res.json();
};
export {guard,json};
