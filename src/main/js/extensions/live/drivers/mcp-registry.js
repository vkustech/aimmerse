// The public register of live sources (MCP), asked by one plain word. Its answers are strangers: only sources
// that can be opened by their address alone are kept.
import {defaults} from '../../../core/entrypoints.js';
// The public register of live sources (MCP): which of them know a subject and
// can be opened by their address alone, without an account. Switched off by the owner, it knows none.
const clean=(s,max=200)=>String(s??'').replace(/\s+/g,' ').trim().slice(0,max);
// web: the open web's reader and its check of addresses, which the core passes; it asks only the register's declared hosts.
async function register(words,signal,reach=defaults(),{get,address}={}){
  if(!reach.on('mcp-registry'))return [];
  const r=await get(reach.entry('mcp-registry','search')+'?limit=40&search='+encodeURIComponent(String(words).slice(0,60)),{allow:h=>reach.owns('mcp-registry',h),signal:AbortSignal.any([signal,AbortSignal.timeout(12000)].filter(Boolean)),accept:'application/json'});
  if(r.status>=400)throw Error('The register of sources answered '+r.status);
  const seen=new Set(),out=[];
  for(const e of JSON.parse(r.text).servers||[]){
    const s=e.server||{},state=e._meta?.['io.modelcontextprotocol.registry/official'];
    if(state&&(state.status!=='active'||state.isLatest===false))continue;
    const remote=(s.remotes||[]).find(x=>x.type==='streamable-http'&&/^https:\/\/[^{}\s]+$/.test(x.url||'')&&!(x.headers||[]).some(h=>h.isRequired));
    if(!remote)continue;
    let url;try{url=address(remote.url).href}catch{continue}
    if(seen.has(url))continue;seen.add(url);
    out.push({name:clean(s.title||s.name,60),about:clean(s.description,200),address:url});
    if(out.length>=8)break;
  }
  return out;
}
// reach: the table of entry points with the owner's changes. The open web switched off reads nothing.
// extensions: the run's registry (extensions.js); its pages setting "most" is how large a page may be, in MB.
export {register};
// What this driver declares for the table of entry points (entrypoints.js), assembled there with all the others.
export const declares=[
  {id:'mcp-registry',provider:'mcp-registry',name:'MCP Registry',kind:'registry',purpose:'Live sources that know a subject and can be opened by their address alone.',
    entry:{search:'https://registry.modelcontextprotocol.io/v0/servers'},sends:'one plain word'}
];
// What this driver is to its extension: its id, its kind and its calls.
export const id='mcp-registry',kind='api',calls={find:register};
