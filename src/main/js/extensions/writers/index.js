// Writers: the models that write the channel, chosen with --llm: the Codex CLI (a local process), Claude through
// the Anthropic SDK, or any endpoint that speaks the OpenAI chat API. Each brings the same roles; what they are told
// is the core's (voices.js), and only the owner chooses who writes, never a model.
import * as codex from './drivers/codex.js';
import * as anthropic from './drivers/anthropic.js';
import * as api from './drivers/api.js';
export {codex,anthropic,api};
const drivers=[{id:'codex',kind:'model',declares:codex.declares,calls:{models:codex.models}},{id:'anthropic',kind:'model',declares:anthropic.declares,calls:{models:anthropic.models}},{id:'api',kind:'model',declares:api.declares,calls:{models:api.models}}];
export default {id:'writers',purpose:'The models that write the channel: Codex, Claude, or any endpoint of the OpenAI chat API.',interface:{role:'{name,model,system,effort,lasting,web} -> {ask,forget,retune}; ask may name another effort for one question',usage:'-> {calls,input,output,roles}',check:'-> reachable or a reason'},settings:{},
  usage:{needs:{},steps:{},text:['voices.mind','voices.hand','voices.eye','voices.scout']},drivers,listed:false};
