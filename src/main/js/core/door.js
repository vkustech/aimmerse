// The address the browser is opened with. Whoever may list the processes of this computer can read the arguments of the
// command that opens it, so the private address never stands there: a one-time address does, which leads to the private one
// once, within a minute. Read afterwards, it leads nowhere. It is made only when a browser is to be opened.
import {randomBytes} from 'node:crypto';
const LIFE=60000;
function door({now=Date.now}={}){
  let key=null,until=0;
  return {
    // The path of a new one; one made before it is worth nothing any more.
    make(){key='/open/'+randomBytes(18).toString('base64url');until=now()+LIFE;return key},
    // Whether this is that path, still unused and in time. Asking uses it up; a wrong one uses up nothing.
    opens(path){if(!key||path!==key)return false;key=null;return now()<until}
  };
}
export {door,LIFE};
