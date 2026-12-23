// How a driver reaches the network. A driver never fetches on its own: the core gives it a fetch that refuses
// every host the driver did not declare in its entries of the table (after the owner's changes), so that no
// extension can ask anyone the table does not name.
// ids: the entries of the table whose hosts this fetch may ask; also(host): hosts the owner named elsewhere
// (the picture hosts of the owner's live sources). No entries means no host at all.
// Redirects are followed here, hop by hop, each hop checked like the first, at most `hops` of them: a declared
// host can never hand a driver on to one it did not declare. A caller that asked for redirect:"manual" gets the
// redirect itself; one that asked for redirect:"error" gets an error instead of a redirect.
const moved=new Set([301,302,303,307,308]);
function guard(reach,ids,fetcher=fetch,also=()=>false,{hops=5}={}){
  const list=[].concat(ids??[]),allowed=host=>list.some(id=>reach.owns(id,host))||also(host);
  const check=at=>{let host;try{host=new URL(at).hostname}catch{throw Error('Not an address')}if(!allowed(host))throw Error(host+' is not declared by '+(list.join(', ')||'this driver'));};
  return async(url,options={})=>{
    const wish=options.redirect||'follow';let at=String(url?.url??url),o={...options,redirect:'manual'};
    for(let hop=0;;hop++){
      check(at);
      const res=await fetcher(at,o),to=moved.has(res.status)&&res.headers?.get?.('location');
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
