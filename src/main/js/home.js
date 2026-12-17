// Where Flow keeps what it learns between runs: the private address, the last
// steps, pictures and maps already fetched, machines already built. Never in
// the package itself, which may be read-only once installed.
import {join} from 'node:path';
import {homedir} from 'node:os';
let dir=null;
const fallback=()=>process.env.AIMMERSE_HOME||join(process.env.XDG_CACHE_HOME||join(homedir(),'.cache'),'aimmerse');
const home=(...parts)=>join(dir??=fallback(),...parts);
home.use=folder=>{dir=folder||fallback()};
export {home};
