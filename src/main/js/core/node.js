// Loaded before everything else: on a Node.js older than package.json allows the rest fails somewhere in the middle
// with an error that says nothing. Here it is said in one sentence instead.
import {readFileSync} from 'node:fs';
const wanted=/(\d+)\.(\d+)/.exec(JSON.parse(readFileSync(new URL('../../../../package.json',import.meta.url),'utf8')).engines.node);
const tooOld=version=>{const [major,minor]=version.split('.').map(Number);return major<+wanted[1]||major===+wanted[1]&&minor<+wanted[2]};
const told=version=>'aimmerse needs Node.js '+wanted[0]+' or newer; this is '+version+'. Install a newer one from nodejs.org, then start again.';
if(tooOld(process.versions.node)){console.error(told(process.versions.node));process.exit(1)}
export {tooOld,told};
