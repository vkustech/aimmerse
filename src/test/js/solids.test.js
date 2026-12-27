import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import './home.js';
import {solidOf,refusal,library,functions,builderPrompt,mendPrompt,examples} from '../../main/js/extensions/builders/drivers/solids.js';
import {channel} from './closing.js';
import {still} from '../../main/js/core/journey.js';
import {nobody} from './shut.js';
// A machine named in a scene is looked up: the encyclopedia knows none.
nobody();

const good=examples[0];
const withMap=map=>({...good,map});
const refused=(map,why)=>{assert.equal(solidOf(withMap(map)),undefined,map.slice(0,80));if(why)assert.match(refusal(withMap(map)),why)};
const body='return vec2(sdSphere(p,.5),0.);';

test('Both examples of the builder prompt are accepted as they stand',()=>{
  for(const e of examples){
    assert.equal(refusal(e),undefined);
    const s=solidOf(JSON.stringify(e));
    assert.ok(s&&s.map===e.map&&s.code.includes('vec2 map(vec3 p){'));
    assert.ok(e.map.length<1800,'an example stays short');
    assert.ok(builderPrompt.includes(JSON.stringify(e)),'the prompt shows the example exactly');
  }
  assert.match(solidOf(examples[1]).code,/^float flick\(float l\)\{.*\}\nvec2 map\(vec3 p\)\{\nfloat f=flick/s);
});

test('Every forbidden word and form is refused',()=>{
  for(const bad of ['#define R 1.\n'+body,'// a ball\n'+body,'/* a ball */'+body,'vec4 c=texture(x,p.xy);'+body,'float c=textureLod(x,p.xy,0.).x;'+body,'float c=texelFetch(x,ivec2(0),0).x;'+body,
    'if(p.x>0.)discard;'+body,'float c=gl_FragCoord.x;'+body,'uniform float k;'+body,'while(true){}'+body,'do{}while(false);'+body,'struct S{float a;};'+body,
    'layout(location=0) float k;'+body,'precision lowp float;'+body,'out float k;'+body,'in float k=1.;'+body,'float _a=1.;'+body,'float a__b=1.;'+body,
    'float sdSphere(vec3 p,float r){return 0.;}\n'+body,'float main(){return 0.;}\n'+body,'float f(vec3 q){out float k;return 0.;}\n'+body])refused(bad);
  assert.equal(refusal(withMap('float f(vec3 q,out float k){k=1.;return length(q);}\nfloat k;return vec2(f(p,k)-.5,0.);')),undefined,'out is fine in a parameter list');
});

test('Brackets, loops, return, length and characters are checked',()=>{
  refused('float d=sdSphere(p,.5);{'+body,/balance/);
  refused('float d=(sdSphere(p,.5);'+body,/balance/);
  refused('}{'+body,/closes before/);
  const loop=n=>'for(int i=0;i<'+n+';i++){p.x+=.01;}';
  assert.equal(refusal(withMap(loop(4)+loop(4)+loop(16)+body)),undefined);
  refused(loop(4)+loop(4)+loop(4)+loop(4)+body,/at most 3/);
  refused(loop(17)+body,/at most 16/);
  refused('int n=4;for(int i=0;i<n;i++){p.x+=.01;}'+body,/plain number/);
  refused('for(int i=1;i<4;i++){p.x+=.01;}'+body,/must read/);
  refused('for(int i=0;i<4;i+=1){p.x+=.01;}'+body,/must read/);
  refused('for(int i=0;i<4;i++){i=0;}'+body,/counter/);
  refused('for(int i=0;i<4;i++){for(int j=0;j<4;j++){p.x+=.01;}}'+body,/inside another/);
  refused('vec2 r=vec2(sdSphere(p,.5),0.);',/return/);
  refused('float f(vec3 q){return length(q);}\nvec2 r=vec2(f(p),0.);',/return/);
  refused('float d=0.;'+' '.repeat(6001-body.length-11)+body,/6000/);
  assert.equal(refusal(withMap(' '.repeat(6000-body.length)+body)),undefined,'6000 characters are still fine');
  refused('float d=0.;// é\n'+body);
  refused('float dé=0.;'+body,/ASCII/);
  // A word GLSL keeps for itself, or the name of one of its functions, may name nothing in a program.
  refused('vec2 patch=p.xy;'+body,/keeps for itself/);refused('float floor=1.;'+body,/GLSL function/);refused('float sample(vec3 q){return 0.;}\n'+body,/keeps for itself/);
});

test('Numbers, materials and parts are kept inside their ranges',()=>{
  const s=solidOf({loop:99,size:7,map:body,materials:[...Array(12)].map((_,i)=>['m'+i,i?'#AABBCC':'red',2,-1,'x']),parts:[...Array(12)].map((_,i)=>['<b>part</b> '+i,[9,-9,.5]]).concat([['bad',[1,2]],['',[0,0,0]]])});
  assert.equal(s.loop,30);assert.equal(s.size,2);
  assert.equal(s.materials.length,8);assert.deepEqual(s.materials[0],['m0','#9fb4c8',1,0,0]);assert.deepEqual(s.materials[1],['m1','#aabbcc',1,0,0]);
  assert.equal(s.parts.length,8);assert.deepEqual(s.parts[0],['b part /b 0',[2,-2,.5]]);
  const t=solidOf({loop:1,size:.01,map:body});
  assert.equal(t.loop,4);assert.equal(t.size,.3);assert.deepEqual(t.materials,[['','#9fb4c8',.4,0,0]]);assert.deepEqual(t.parts,[]);
  assert.equal(solidOf({map:body}).loop,12);
  assert.equal(solidOf('not json'),undefined);assert.equal(solidOf([1]),undefined);assert.equal(solidOf({}),undefined);
});

test('The prompt lists exactly the functions the library defines',()=>{
  const listed=[...builderPrompt.matchAll(/^(?:float|vec2|vec3) (\w+)\(/gm)].map(m=>m[1]);
  const defined=[...library.matchAll(/^(?:float|vec2|vec3) (\w+)\(/gm)].map(m=>m[1]);
  assert.deepEqual(listed,defined);assert.deepEqual(functions,defined);
  for(const name of ['sdSphere','sdBox','sdRoundBox','sdEllipsoid','sdCylinder','sdCapsule','sdCone','sdTorus','sdPlane','sdHexPrism','opUnion','opSubtract','opIntersect','opSmoothUnion','opSmoothSubtract','opSmoothIntersect','rotX','rotY','rotZ','mirrorX','repeat','around','ease','pingpong','pick'])assert.ok(defined.includes(name),name);
  // Every function of the library is one documented line that balances.
  for(const line of library.split('\n').filter(l=>/^(?:float|vec2|vec3) /.test(l))){
    let depth=0;for(const c of line)depth+=c==='('||c==='{'?1:c===')'||c==='}'?-1:0;assert.equal(depth,0,line);
    assert.match(line,/\{.*return .*;\}$/,line);
  }
  assert.match(mendPrompt(examples[0],"ERROR: line 3: 'x' : undeclared identifier"),/undeclared identifier[\s\S]*"map":"vec3 q=mirrorX/);
  assert.match(mendPrompt('{"map":"x"}','Brackets do not balance'),/\{"map":"x"\}/);
});

test('The examples call only the library, GLSL built-ins and their own helpers',()=>{
  const builtins=new Set(['vec2','vec3','vec4','float','int','bool','mat2','mat3','length','abs','min','max','clamp','mix','sin','cos','tan','asin','acos','atan','floor','fract','mod','smoothstep','step','normalize','dot','cross','sqrt','pow','exp','log','sign','reflect','round']);
  for(const e of examples){
    const own=[...e.map.matchAll(/^(?:float|vec2|vec3) (\w+)\(/gm)].map(m=>m[1]);
    for(const [,name] of e.map.matchAll(/\b([A-Za-z_]\w*)\s*\(/g))assert.ok(functions.includes(name)||builtins.has(name)||own.includes(name),name);
  }
  // The library itself uses only built-ins and its own functions.
  for(const [,name] of library.matchAll(/\b([A-Za-z_]\w*)\s*\(/g))assert.ok(functions.includes(name)||builtins.has(name),name);
});

test('The page renderer is a classic script with one global and its shader balances',()=>{
  const source=fs.readFileSync(new URL('../../main/webapp/solid.js',import.meta.url),'utf8'),context={};context.self=context;
  vm.runInNewContext(source,context);
  assert.equal(typeof context.makeSolids,'function');
  // A stub of WebGL2 that only records the shader text, to read the assembled fragment shader.
  const sources=[],gl=new Proxy({},{get:(o,k)=>k==='shaderSource'?(s,t)=>sources.push(t):k==='getExtension'?()=>null:k==='getProgramParameter'?()=>true:typeof k==='string'&&/^[A-Z_0-9]+$/.test(k)?k:()=>({})});
  const solids=context.makeSolids(gl,{library}),thing=solids.prepare(solidOf(examples[1]));
  assert.equal(thing.ready,true);assert.equal(thing.failed,null);
  const fragment=sources[1];
  for(const [o,c] of [['(',')'],['{','}'],['[',']']])assert.equal(fragment.split(o).length,fragment.split(c).length,o+c);
  assert.ok(fragment.indexOf('vec2 map(vec3 p)')>fragment.indexOf('vec2 pick(')&&fragment.indexOf('vec2 map(vec3 p)')<fragment.indexOf('vec2 _at('));
  assert.ok(/gl_FragDepth=clamp\(\(\(\(z-\.05\)\*1\.002-\.05\)\/z\)\*\.5\+\.5,0\.,1\.\)/.test(fragment),'depth as the stage computes it');
  assert.ok(!/\b_\w*/.test(examples.map(e=>e.map).join('')),'the marcher\'s names never meet a program\'s');
  solids.drop(thing);assert.equal(thing.ready,false);
});

// The channel with made-up writers: Hand answers the viewer with one step, the solid builder with what it is given.
const tick=(ms=5)=>new Promise(r=>setTimeout(r,ms));
function studio(step,builds,first){
  const asked=[],told=[],handed=[];let mind=0;
  const models={close(){},role:({name})=>({warm(){},async ask(input,{text=()=>{}}={}){
    // What each model was handed: its words, and the pictures given with them.
    const words=typeof input==='string'?input:input.find(p=>p.type==='text')?.text||'';let out='';
    if(name==='solid'){asked.push(words);handed.push(typeof input==='string'?[]:input.filter(p=>p.type==='localImage').map(p=>p.path));const b=builds.shift();out=typeof b==='string'?b:JSON.stringify(b)}
    else if(name==='hand'||name==='mind'){
      const r=words[0]==='{'?JSON.parse(words):{};if(Array.isArray(r.viewerTrouble))told.push(...r.viewerTrouble);
      out=name==='hand'&&r.viewerShows&&first?JSON.stringify(first)+'\n':name==='hand'&&r.viewerSays?JSON.stringify({focus:'Thing',say:'A thing to see from all sides.',color:'#a06040',...step})+'\n':name==='mind'?Array.from({length:Math.min(2,r.writeNext||0)},()=>JSON.stringify({focus:'Words '+ ++mind,say:'Another sentence.',color:'#806040'})+'\n').join(''):'';
    }
    text(out);return out;
  }})};
  const pictures={search:async()=>[],article:async()=>null,close(){},trust(){},name:u=>u,adopt:p=>p.id,address:id=>({id}),file:async p=>'/pictures/'+p.id+'.png'};
  const events=[],c=channel({models,pictures,publish:(e,d)=>events.push([e,d]),brands:async()=>null});
  return {asked,told,handed,events,c,thing:()=>c.snapshot().steps.find(s=>s.focus==='Thing')};
}
const until=async(test,ms=3000)=>{for(let t=0;t<ms/10;t++){if(test())return true;await tick(10)}return false};

test('A step with "solid" asks the builder, and the page gets the scene without its source text',{timeout:8000},async()=>{
  const s=studio({solid:'oak chair: four legs, a seat, a curved back',fig:{kind:'bars',items:[['a',1],['b',2]]}},[examples[0]]);
  s.c.connect('en');await s.c.say('build a chair');
  assert.ok(await until(()=>s.thing()?.solidScene),'no scene came: '+JSON.stringify([s.asked.length,s.thing()]));
  const step=s.thing();
  assert.equal(step.solid,'oak chair: four legs, a seat, a curved back');assert.equal(step.fig,undefined,'one built thing in a step');
  assert.equal(step.solidScene.map,undefined);assert.match(step.solidScene.code,/^vec2 map\(vec3 p\)\{/);assert.equal(step.solidScene.spin,1);
  assert.equal(s.asked.length,1);assert.match(s.asked[0],/^Build: oak chair[\s\S]*It illustrates: A thing to see[\s\S]*Language of part labels/);
  assert.ok(s.events.some(([e,d])=>e==='patch'&&d.patch.solidScene),'the scene was not sent to the page');
  // A saved journey carries the scene, and says only that one was asked for.
  const kept=still(JSON.parse(JSON.stringify(step)));
  assert.deepEqual(kept.solidScene,step.solidScene);assert.equal(kept.solid,true);
  s.c.close();
});
test('"solid" gives way to a map, a machine or a work of art',{timeout:8000},async()=>{
  const s=studio({solid:'a chair',mechanism:'coffee grinder: burrs'},[]);
  s.c.connect('en');await s.c.say('build');assert.ok(await until(()=>s.thing()));
  assert.equal(s.thing().solid,undefined);assert.equal(s.asked.length,0);s.c.close();
});
test('A refused program goes back once with the reason and the mended one is shown',{timeout:8000},async()=>{
  const s=studio({solid:'a chair'},[{...examples[0],map:'if(p.x>0.)discard;return vec2(0.);'},examples[0]]);
  s.c.connect('en');await s.c.say('build a chair');
  assert.ok(await until(()=>s.thing()?.solidScene),'the mended scene did not come');
  assert.equal(s.asked.length,2);assert.match(s.asked[1],/^Your program could not be built: Refused: no discard[\s\S]*"map":"if\(p\.x>0\.\)discard/);
  s.c.close();
});
test('A program refused twice is dropped, the step goes on, and the writers hear why',{timeout:8000},async()=>{
  const s=studio({solid:'a chair'},['not json at all',{...examples[0],map:'float a=1.;'}]);
  s.c.connect('en');await s.c.say('build a chair');
  assert.ok(await until(()=>s.thing()&&s.thing().solid===null),'the solid was not dropped');
  const step=s.thing();assert.equal(step.solidScene,null);assert.equal(s.asked.length,2);
  s.c.air(step.id);
  assert.ok(await until(()=>s.told.some(t=>t.kind==='a solid could not be built'&&t.what==='Thing'&&/return/.test(t.detail))),'the writers did not hear: '+JSON.stringify(s.told));
  s.c.close();
});
test('A program the graphics card cannot compile is mended once, then dropped',{timeout:8000},async()=>{
  const s=studio({solid:'a chair'},[examples[0],examples[1],examples[0]]);
  s.c.connect('en');await s.c.say('build a chair');
  assert.ok(await until(()=>s.thing()?.solidScene));const id=s.thing().id;
  s.c.unbuilt(id,"ERROR: line 3 of the program: 'x' : undeclared identifier");
  assert.ok(await until(()=>s.thing().solidScene?.loop===examples[1].loop),'the mended scene did not come');
  assert.match(s.asked[1],/graphics card could not compile it: ERROR: line 3[\s\S]*"map":"vec3 q=mirrorX/);
  s.c.unbuilt(id,'ERROR: again');
  assert.ok(await until(()=>s.thing().solid===null&&s.thing().solidScene===null),'a second failure did not drop it');
  assert.equal(s.asked.length,2,'a scene is mended only once');
  s.c.close();
});

test('A rebuilt picture: its box and painted materials are kept within the scene, sway is clamped',()=>{
  const face=examples[3],s=solidOf(face);
  assert.deepEqual(s.picture,{box:[-.75,-1,.75,1],paint:[0,1,2]});assert.equal(s.sway,.7);assert.equal(s.spin,0);
  assert.ok(builderPrompt.includes('Rebuilding a picture')&&builderPrompt.includes(JSON.stringify(face)));
  assert.deepEqual(solidOf({...face,picture:{box:[-.75,-1,.75,1],paint:[0,2,7,-1,1.5,2]},sway:3}).picture.paint,[0,2]);
  assert.equal(solidOf({...face,sway:3}).sway,1);
  // What it is drawn in: the stage's own matter unless the builder names one of the four.
  assert.equal(solidOf(face).matter,undefined);for(const m of ['woven','grains','threads','surface'])assert.equal(solidOf({...face,matter:m}).matter,m);assert.equal(solidOf({...face,matter:'plastic'}).matter,undefined);
  assert.ok(examples.every(e=>e.matter!=='surface')&&/"woven" \(the default\)/.test(builderPrompt));assert.equal(solidOf({...face,sway:0}).sway,undefined);
  for(const bad of [{box:[-.75,-1,.75]},{box:[-.75,-1,.75,9]},{box:[.5,-1,.5,1],paint:[0]},{box:[-.75,-1,.75,1],paint:[]},{box:[-.75,-1,.75,1],paint:[5]},'x'])
    assert.equal(solidOf({...face,picture:bad}).picture,undefined,JSON.stringify(bad));
  assert.match(mendPrompt(s,'it failed'),/"sway":0\.7,"picture":\{"box":\[-0\.75,-1,0\.75,1\]/);
});
test('The viewer asks for their own picture in 3D: it stays on the screen, and the builder is handed that picture',{timeout:8000},async()=>{
  const s=studio({},[examples[3]],{focus:'Portrait',say:'A drawn face with green eyes.',color:'#e0a070',solid:{build:'the drawn face: head, ears, neck, collar',of:'picture'}});
  s.c.connect('en');await s.c.show({picture:'own0001',words:'make it 3D'});
  const step=()=>s.c.snapshot().steps.find(x=>x.focus==='Portrait');
  assert.ok(await until(()=>step()?.solidScene),'no scene came: '+JSON.stringify(step()));
  assert.equal(step().photo.id,'own0001','the picture stays');assert.equal(step().solid,'the drawn face: head, ears, neck, collar');assert.equal(step().solidOf,'picture');
  assert.deepEqual(s.handed[0],['/pictures/own0001.png']);assert.match(s.asked[0],/Rebuild the attached picture/);
  assert.deepEqual(step().solidScene.picture,{box:[-.75,-1,.75,1],paint:[0,1,2]});
  // A saved journey carries the scene with its picture, and the picture itself.
  const kept=still(JSON.parse(JSON.stringify(step())));assert.deepEqual(kept.solidScene,step().solidScene);assert.equal(kept.photo.id,'own0001');
  s.c.close();
});
test('"of":"picture" without a picture to rebuild is words alone, and paints nothing',{timeout:8000},async()=>{
  const s=studio({solid:{build:'a drawn face',of:'picture'}},[examples[3]]);
  s.c.connect('en');await s.c.say('a face in 3D');
  assert.ok(await until(()=>s.thing()?.solidScene));
  assert.equal(s.thing().solid,'a drawn face');assert.ok(!s.thing().solidOf,JSON.stringify(s.thing()));
  assert.deepEqual(s.handed[0],[]);assert.doesNotMatch(s.asked[0],/attached picture/);
  assert.equal(s.thing().solidScene.picture,undefined,'a scene built from words paints no picture');
  s.c.close();
});
test('Characters that nobody sees do not cost a program',()=>{
  const map=examples[0].map,scene=solidOf({...examples[0],map:map.replace('float seat','flo\u200bat\u00a0seat')});assert.equal(scene.map,map);
});
