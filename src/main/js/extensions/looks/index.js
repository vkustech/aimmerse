// Looks: depth and outlines of photographs. macOS lifts subjects by itself; elsewhere, and for depth everywhere,
// small open models run in the viewer's page. Their drivers fetch only their own files, once, each checked against
// its SHA-256 before it is kept or served; nothing about the viewer is ever sent.
import * as native from './drivers/native.js';
import * as onnx from './drivers/onnx-runtime.js';
import * as u2net from './drivers/u2net.js';
import * as depth from './drivers/depth-anything.js';
export {outliner,download} from './models.js';
export {lifter} from './drivers/native.js';
const drivers=[{id:'native',kind:'library',declares:[],calls:{lifter:native.lifter}},onnx,u2net,depth];
export default {id:'looks',purpose:'Depth and outlines of photographs, by small models in the viewer\'s page.',interface:{outline:'picture -> mask',depth:'picture -> depth map'},settings:{},
  usage:{needs:{},steps:{},text:[]},drivers,listed:true,
  // How the registry orders its drivers: which may be reordered, and their ids by kind in the built-in order.
  asks:{library:['onnx-runtime','u2net','depth-anything']}};
