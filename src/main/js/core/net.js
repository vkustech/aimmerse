// How a driver reaches the network. A driver never fetches on its own: the core gives it a fetch that refuses
// every host the driver did not declare in its entries of the table (after the owner's changes), so that no
// extension can ask anyone the table does not name.
// ids: the entries of the table whose hosts this fetch may ask; also(host): hosts the owner named elsewhere
// (the picture hosts of the owner's live sources).
function guard(reach,ids,fetcher=fetch,also=()=>false){
  const list=[].concat(ids);
  return (url,options)=>{
    let host;try{host=new URL(String(url?.url??url)).hostname}catch{return Promise.reject(Error('Not an address'))}
    if(!list.some(id=>reach.owns(id,host))&&!also(host))return Promise.reject(Error(host+' is not declared by '+list.join(', ')));
    return fetcher(url,options);
  };
}
// A JSON answer, or an error that names the host.
const json=async(url,fetcher,signal)=>{
  const res=await fetcher(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)].filter(Boolean)),headers:{Accept:'application/json'}});
  if(!res.ok)throw Error(new URL(url).hostname+' answered '+res.status);
  return res.json();
};
export {guard,json};
