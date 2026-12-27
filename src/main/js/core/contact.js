// Who is asking, as every outside service hears it: the name and version of this program, and the runtime it uses. The
// owner may give one address where they can be reached ("contact" in the configuration). It goes only to a service whose
// entry in the table says that it takes one (`contact`), because its own terms ask for it; nothing is built in.
import fs from 'node:fs';
const client=Object.freeze({name:'aimmerse',version:JSON.parse(fs.readFileSync(new URL('../../../../package.json',import.meta.url),'utf8')).version});
const product=client.name+'/'+client.version,runtime='node/'+process.versions.node.split('.')[0];
// Neither may hold what would end the comment of a User-Agent it is written into: spaces, parentheses, a backslash.
const sound=v=>typeof v==='string'&&/^[\x21-\x7e]{5,200}$/.test(v)&&!/[()<>"\\]/.test(v);
const mail=v=>/^[^@,;:[\]]+@([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(v);
const site=v=>{try{const u=new URL(v);return /^https:\/\//i.test(v)&&u.hostname.includes('.')&&!u.username&&!u.password}catch{return false}};
// The owner's contact out of the configuration, or null; "keys.contact" is its older spelling. The one place where it is
// checked: anything else than an address is refused, never mended, and the reason does not repeat what was given.
function contactOf(config){
  const [where,given]=config?.contact!==undefined&&config?.contact!==null?['"contact"',config.contact]:['"keys.contact"',config?.keys?.contact];
  if(given===undefined||given===null)return null;
  if(!sound(given)||!mail(given)&&!site(given))throw Error(where+' is where you can be reached: an e-mail address or an https address, 5 to 200 plain characters without spaces or brackets');
  return given;
}
// What an entry says of the contact: true, it takes it in the User-Agent; {"query":"<name>"}, as that parameter of the
// address; null, it takes none.
function takes(v,where){
  if(v===undefined||v===null||v===false)return null;
  if(v===true)return true;
  if(typeof v!=='object'||Array.isArray(v)||Object.keys(v).join()!=='query'||typeof v.query!=='string'||!/^[\w.-]{1,30}$/.test(v.query))throw Error(where+' is true, or {"query":"<name of the parameter>"} where a service takes it in the address');
  return Object.freeze({query:v.query});
}
// The name a request carries. entry: the service's entry in the table, or none for a service that takes no contact.
const clientName=(entry,contact)=>product+(contact&&entry?.contact===true?' ('+contact+')':'')+' '+runtime;
// The address a request goes to: as it is, but for a service that takes the contact as a parameter.
function addressed(url,entry,contact){
  if(!contact||!entry?.contact?.query)return url;
  const [,head,hash]=/^([^#]*)(.*)$/s.exec(url);
  return head+(head.includes('?')?'&':'?')+entry.contact.query+'='+encodeURIComponent(contact)+hash;
}
// client: the same name for those who take it in a field of their own (Codex, live sources).
export {contactOf,takes,client,clientName,addressed};
