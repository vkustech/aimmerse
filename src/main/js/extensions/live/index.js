// Live: the owner's sources over MCP (shops, catalogues, documents), the one the viewer names, and the public
// register that finds them. A live source answers with records; only operations that read run on a model's word,
// and an order is prepared only at the viewer's press.
import * as mcp from './drivers/mcp.js';
import * as registry from './drivers/mcp-registry.js';
export {source,things,named,orderArgs,reads} from './drivers/mcp.js';
export {register} from './drivers/mcp-registry.js';
const drivers=[{id:'mcp',kind:'api',declares:mcp.declares,calls:{open:mcp.source}},{id:'mcp-registry',kind:'api',declares:registry.declares,calls:{find:registry.register}}];
export default {id:'live',purpose:'Live sources over MCP that answer with real records, and the register that finds them.',interface:{open:'address -> {tools}',call:'operation,args -> records',find:'word -> [{name,about,address}]'},settings:{},
  usage:{needs:{tool:'an operation of a joined source, with its args',sources:'one plain word for the register'},steps:{place:'a place built from a source\'s records',join:'a source the viewer pressed'},text:['voices.live','voices.hand: the {"need":{"sources":...}} paragraph']},
  drivers,listed:false};
