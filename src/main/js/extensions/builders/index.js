// Builders: what a model writes and the page builds from it: shapes drawn from a picture's strokes, solid bodies
// that move (molecules, planets), free solid scenes written as programs, and working mechanisms studied from real
// references first. Each builder checks what was written before anything reaches the page; none reaches the network
// except the study of mechanisms, which reads the encyclopedia through the pictures' polite line.
import * as solids from './drivers/solids.js';
import * as bodies from './drivers/bodies.js';
import * as shape from './drivers/shape.js';
import * as mechanisms from './drivers/mechanisms.js';
export {solids,bodies,shape,mechanisms};
const drivers=[{id:'shape',kind:'model',declares:[],calls:{shape:shape.shape}},{id:'bodies',kind:'model',declares:[],calls:{model:bodies.model}},
  {id:'solids',kind:'model',declares:[],calls:{solidOf:solids.solidOf}},{id:'mechanisms',kind:'model',declares:[],calls:{studio:mechanisms.studio}}];
export default {id:'builders',purpose:'Shapes, solid bodies, solid scenes and mechanisms that a model writes and the page builds.',interface:{shape:'text -> drawing',model:'bodies -> checked bodies',solid:'program -> checked scene',mechanism:'subject -> studied, built and compared mechanism'},settings:{},
  usage:{needs:{},steps:{shape:'shape.js',model:'bodies.js model()',solid:'solids.js solidOf()',mechanism:'mechanisms.js studio'},text:['voices.sculptor','voices.builder','solids.js builderPrompt and mendPrompt','mechanisms.voices.js']},drivers,listed:false};
