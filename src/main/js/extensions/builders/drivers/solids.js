// Free solid things: a chair, a rocket, a heart, a house cut open. A builder model writes each one as a small
// program, a signed distance field in GLSL; the page marches it as real surfaces in the stage's own space. This
// file owns what the server must guarantee: that such a program is safe to hand to the graphics card, the library
// of shapes it may call, and the words that teach a model to write one.
const text=(v,max)=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):undefined;
const share=(v,a,b,d)=>typeof v==='number'&&Number.isFinite(v)?Math.min(b,Math.max(a,v)):d;
const hex=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v.toLowerCase():undefined;

// The shapes and operations a scene program may call. Each is a well-known exact (or nearly exact) distance
// formula, kept short so that a mistake would be seen when reading it. Space is x right, y up, z towards the
// viewer; every shape is centred on the origin unless its arguments say otherwise.
const library=`const float PI=3.14159265,TAU=6.28318531;
// A ball of radius r.
float sdSphere(vec3 p,float r){return length(p)-r;}
// A box with half sizes b.
float sdBox(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
// A box with half sizes b whose edges are rounded by r; the rounding stays inside b.
float sdRoundBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
// An egg-like ellipsoid with radii r along x, y and z. Nearly exact.
float sdEllipsoid(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/max(k1,1e-6);}
// A cylinder standing along y: radius r, half height h, flat ends.
float sdCylinder(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
// A rod with round ends from point a to point b, radius r.
float sdCapsule(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-8),0.,1.);return length(pa-ba*h)-r;}
// A cone standing along y, cut flat at both ends: half height h, radius r1 at the bottom, r2 at the top.
float sdCone(vec3 p,float h,float r1,float r2){vec2 q=vec2(length(p.xz),p.y),k1=vec2(r2,h),k2=vec2(r2-r1,2.*h);vec2 ca=vec2(q.x-min(q.x,q.y<0.?r1:r2),abs(q.y)-h),cb=q-k1+k2*clamp(dot(k1-q,k2)/dot(k2,k2),0.,1.);float s=cb.x<0.&&ca.y<0.?-1.:1.;return s*sqrt(min(dot(ca,ca),dot(cb,cb)));}
// A ring lying flat in the x-z plane: R from the centre to the middle of the tube, r the tube's radius.
float sdTorus(vec3 p,float R,float r){vec2 q=vec2(length(p.xz)-R,p.y);return length(q)-r;}
// Everything on one side of a plane: n points out of the solid, the plane lies at distance h behind the origin.
float sdPlane(vec3 p,vec3 n,float h){return dot(p,normalize(n))+h;}
// A six-sided prism standing along y: r from the axis to the middle of a side, half height h.
float sdHexPrism(vec3 p,float r,float h){const vec3 k=vec3(-.8660254,.5,.57735);vec3 q=abs(p.xzy);q.xy-=2.*min(dot(k.xy,q.xy),0.)*k.xy;vec2 d=vec2(length(q.xy-vec2(clamp(q.x,-k.z*r,k.z*r),r))*sign(q.y-r),q.z-h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
// Both shapes.
float opUnion(float a,float b){return min(a,b);}
// Shape a with shape b taken out of it.
float opSubtract(float a,float b){return max(a,-b);}
// Only what lies in both shapes.
float opIntersect(float a,float b){return max(a,b);}
// Both shapes, joined by a fillet of radius k.
float opSmoothUnion(float a,float b,float k){k=max(k,1e-4);float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
// Shape a with shape b taken out of it, the cut edge rounded by k.
float opSmoothSubtract(float a,float b,float k){k=max(k,1e-4);float h=clamp(.5-.5*(a+b)/k,0.,1.);return mix(a,-b,h)+k*h*(1.-h);}
// What lies in both shapes, the edge rounded by k.
float opSmoothIntersect(float a,float b,float k){k=max(k,1e-4);float h=clamp(.5-.5*(b-a)/k,0.,1.);return mix(b,a,h)+k*h*(1.-h);}
// The point p as a part turned by a radians about the x axis sees it: measure that part at rotX(p-c,a).
vec3 rotX(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y+s*p.z,c*p.z-s*p.y);}
// The same about the y axis; a positive a turns the part from x towards -z, anticlockwise seen from above.
vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
// The same about the z axis; a positive a turns the part from x towards y.
vec3 rotZ(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.y,c*p.y-s*p.x,p.z);}
// Left and right made the same: whatever is built at positive x appears mirrored at negative x.
vec3 mirrorX(vec3 p){return vec3(abs(p.x),p.yz);}
// One coordinate repeated every s, 2n+1 copies centred on zero; write p.x=repeat(p.x,.2,3.).
float repeat(float x,float s,float n){return x-s*clamp(floor(x/s+.5),-n,n);}
// n copies around the y axis, like spokes or petals; the first copy lies along +x.
vec3 around(vec3 p,float n){float s=TAU/n,r=length(p.xz),a=r<1e-7?0.:atan(p.z,p.x);a-=s*floor(a/s+.5);return vec3(r*cos(a),p.y,r*sin(a));}
// A gentle start and stop: 0 at x<=0, 1 at x>=1, smooth between.
float ease(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
// There and back: 0 at x=0, 1 at x=.5, 0 again at x=1, smoothly; pingpong(L) closes every loop.
float pingpong(float x){return .5-.5*cos(TAU*x);}
// The nearer of two results vec2(distance,material): how differently coloured parts are put together.
vec2 pick(vec2 a,vec2 b){return a.x<b.x?a:b;}
`;
const functions=[...library.matchAll(/^(?:float|vec2|vec3) (\w+)\(/gm)].map(m=>m[1]);

// Words that would reach beyond the shape: the screen, other programs, the page's own state, or a stall.
const forbidden=[[/#/,'"#": no preprocessor lines'],[/\/\/|\/\*/,'no comments'],[/\btexture\w*\b|\btexelFetch\b/,'no textures'],[/\bdiscard\b/,'no discard'],[/\bgl_\w*/,'nothing that starts with gl_'],
  [/\buniform\b/,'no uniforms'],[/\bwhile\b/,'no while loops'],[/\bdo\b/,'no do loops'],[/\bstruct\b/,'no structs'],[/\blayout\b/,'no layout'],[/\bprecision\b/,'no precision lines'],[/\b_\w*|\w*__\w*/,'no names that begin with _ or contain __']];
const types='float|vec[234]|ivec[234]|bvec[234]|mat[234]|int|bool|void';
// Words GLSL ES 3.00 keeps for itself, and the names of its functions: neither may name a variable or a helper.
const reserved=new Set('attribute varying coherent volatile restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine common partition active asm class union enum typedef template this goto inline noinline public static extern external interface long short double half fixed unsigned superp input output hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2 fvec3 fvec4 sampler3DRect filter sizeof cast namespace using switch case default centroid flat smooth lowp mediump highp invariant const in out inout break continue return if else for true false'.split(' '));
const builtins=new Set('radians degrees sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh pow exp log exp2 log2 sqrt inversesqrt abs sign floor trunc round roundEven ceil fract mod modf min max clamp mix step smoothstep isnan isinf length distance dot cross normalize faceforward reflect refract matrixCompMult outerProduct transpose determinant inverse lessThan lessThanEqual greaterThan greaterThanEqual equal notEqual any all not dFdx dFdy fwidth'.split(' '));
// Where the brackets that open at i close, or -1.
function closing(s,i){const open=s[i],shut={'(':')','{':'}','[':']'}[open];let depth=0;for(let k=i;k<s.length;k++){if(s[k]===open)depth++;else if(s[k]===shut&&!--depth)return k}return -1}
// A program is its own helper functions, then the body of map. Helpers are read off the front one by one.
function split(map){
  const helpers=[];let rest=map;
  for(;;){
    const m=rest.match(new RegExp('^\\s*('+types+')\\s+([A-Za-z]\\w*)\\s*\\('));if(!m)break;
    const open=m[0].length-1,shut=closing(rest,open);if(shut<0)throw Error('A helper function\'s parameters are not closed');
    const brace=rest.slice(shut+1).search(/\S/)+shut+1;if(rest[brace]!=='{')throw Error('The helper '+m[2]+' needs a body in braces');
    const end=closing(rest,brace);if(end<0)throw Error('The helper '+m[2]+' is not closed');
    helpers.push({name:m[2],params:rest.slice(open+1,shut),body:rest.slice(brace,end+1),text:rest.slice(0,end+1).trim()});rest=rest.slice(end+1);
  }
  return {helpers,body:rest.trim()};
}
// Why a scene program cannot go to the graphics card, or nothing when it can.
function fault(map){
  if(typeof map!=='string'||!map.trim())return 'map is missing';
  if(map.length>6000)return 'map is longer than 6000 characters';
  if(/[^\x20-\x7e\n\t]/.test(map))return 'map may contain only printable ASCII characters';
  for(const [re,why] of forbidden)if(re.test(map))return 'Refused: '+why;
  for(const [,name] of map.matchAll(new RegExp('\\b(?:'+types+')\\s+([A-Za-z]\\w*)','g'))){
    if(reserved.has(name))return 'Refused: "'+name+'" is a word GLSL keeps for itself; name it otherwise';
    if(builtins.has(name))return 'Refused: "'+name+'" is the name of a GLSL function; name the variable otherwise';
  }
  {const word=[...map.matchAll(/\b[A-Za-z_]\w*\b/g)].map(m=>m[0]).find(w=>reserved.has(w)&&!['const','in','out','inout','break','continue','return','if','else','for','true','false','switch','case','default','highp','mediump','lowp','flat','smooth'].includes(w));if(word)return 'Refused: "'+word+'" is a word GLSL keeps for itself'}
  let round=0,curly=0,square=0;
  for(const c of map){round+=c==='('?1:c===')'?-1:0;curly+=c==='{'?1:c==='}'?-1:0;square+=c==='['?1:c===']'?-1:0;if(round<0||curly<0||square<0)return 'A bracket closes before it opens'}
  if(round||curly||square)return 'Brackets do not balance';
  let parts;try{parts=split(map)}catch(e){return e.message}
  const {helpers,body}=parts;
  for(const h of helpers){
    if(functions.includes(h.name)||['map','main','T','L','PI','TAU'].includes(h.name))return 'Refused: a helper may not be called '+h.name+', that name is taken';
    if(/\b(?:in|out|inout)\b/.test(h.body))return 'Refused: in, out and inout belong only in a helper\'s parameter list';
  }
  if(/\b(?:in|out|inout)\b/.test(body))return 'Refused: in, out and inout belong only in a helper\'s parameter list';
  if(!body)return 'map has no body after its helpers';
  if(!/\breturn\b/.test(body))return 'map must return vec2(distance,material)';
  // Loops only of one plain counted kind, few, short and never nested, so that no pixel can stall the screen.
  const heads=[...map.matchAll(/\bfor\b/g)];
  if(heads.length>3)return 'Refused: at most 3 for loops';
  const loops=[];
  for(const h of heads){
    const m=map.slice(h.index).match(/^for\s*\(\s*int\s+([A-Za-z]\w*)\s*=\s*0\s*;\s*(\w+)\s*<\s*(\w+)\s*;\s*(?:(\w+)\s*\+\+|\+\+\s*(\w+))\s*\)/);
    if(!m||m[2]!==m[1]||(m[4]||m[5])!==m[1])return 'Refused: a loop must read for(int i=0;i<N;i++) with a number N';
    if(!/^\d+$/.test(m[3]))return 'Refused: a loop\'s bound must be a plain number, not '+m[3];
    if(+m[3]>16)return 'Refused: a loop may run at most 16 times';
    const after=h.index+m[0].length,first=after+map.slice(after).search(/\S/),end=map[first]==='{'?closing(map,first):map.indexOf(';',first);
    loops.push({name:m[1],from:h.index,to:end});
  }
  for(const l of loops)if(loops.some(o=>o!==l&&o.from>l.from&&o.from<l.to))return 'Refused: no loop inside another loop';
  for(const name of new Set(loops.map(l=>l.name))){
    const changes=map.match(new RegExp('\\b'+name+'\\s*(?:[-+*/%]?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)\\s*'+name+'\\b','g'))||[];
    if(changes.length>2*loops.filter(l=>l.name===name).length)return 'Refused: never change a loop\'s counter '+name+' or use its name for anything else';
  }
}
// A program in the form the page compiles: the helpers, then map itself.
const codeOf=map=>{const {helpers,body}=split(map);return helpers.map(h=>h.text).join('\n')+(helpers.length?'\n':'')+'vec2 map(vec3 p){\n'+body+'\n}'};
function read(raw){
  if(typeof raw==='string'){try{raw=JSON.parse(raw.trim().replace(/^```\w*\s*|\s*```$/g,''))}catch{return {why:'The reply is not one JSON object'}}}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {why:'The reply is not one JSON object'};
  const why=fault(raw.map);if(why)return {why};
  const size=Math.round(share(raw.size,.3,2,1.5)*100)/100;
  const materials=(Array.isArray(raw.materials)?raw.materials:[]).filter(Array.isArray).slice(0,8).map(([name,colour,gloss,metal,glow])=>[text(String(name??''),24)||'',hex(colour)||'#9fb4c8',share(gloss,0,1,.4),share(metal,0,1,0),share(glow,0,1,0)]);
  const parts=(Array.isArray(raw.parts)?raw.parts:[]).filter(p=>Array.isArray(p)&&text(p[0],32)&&Array.isArray(p[1])&&p[1].length===3&&p[1].every(Number.isFinite)).slice(0,8).map(([label,at])=>[text(label,32),at.map(v=>Math.round(Math.min(size,Math.max(-size,v))*1000)/1000)]);
  const kept=materials.length?materials:[['','#9fb4c8',.4,0,0]],picture=pictureOf(raw.picture,size,kept.length),sway=Math.round(share(raw.sway,0,1,0)*100)/100;
  return {scene:{loop:Math.round(share(raw.loop,4,30,12)*100)/100,size,spin:Math.round(share(raw.spin,0,2,0)),...(sway?{sway}:{}),...(matters.includes(raw.matter)?{matter:raw.matter}:{}),materials:kept,map:raw.map,code:codeOf(raw.map),parts,...(picture?{picture}:{})}};
}
// Where a rebuilt picture lies in the scene and which materials wear it: box is [left, bottom, right, top] of the whole
// picture in the scene's x and y as seen from the front, paint the materials coloured by it. Anything else: none.
function pictureOf(raw,size,count){
  if(!raw||typeof raw!=='object'||!Array.isArray(raw.box)||raw.box.length!==4||!raw.box.every(v=>Number.isFinite(v)&&Math.abs(v)<=size*2))return;
  const [x0,y0,x1,y1]=raw.box.map(v=>Math.round(v*1000)/1000),paint=[...new Set((Array.isArray(raw.paint)?raw.paint:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<count))];
  if(x1-x0<.05||y1-y0<.05||!paint.length)return;
  return {box:[x0,y0,x1,y1],paint};
}
// What a thing is drawn in: the stage's own matter (woven threads and grains, or either alone), or a lit surface.
const matters=['woven','grains','threads','surface'];
// The scene the page may build, or nothing.
const solidOf=raw=>read(raw).scene;
// Why a reply cannot be built, in words the builder can act on, or nothing when it can.
const refusal=raw=>read(raw).why;

const examples=[
  {loop:20,size:1.2,spin:1,materials:[['oak frame','#6f4426',.35,0,0],['oak seat','#9a6a3c',.4,0,0]],
    map:'vec3 q=mirrorX(p);float y=max(p.y,0.);vec3 b=q;b.z+=.1*y*y;vec3 c=b;c.z-=.25*q.x*q.x-.036;'+
      'float seat=sdRoundBox(p-vec3(0.,-.04,0.),vec3(.45,.035,.44),.02);'+
      'float legs=sdRoundBox(q-vec3(.38,-.5,.37),vec3(.035,.45,.035),.012);'+
      'legs=min(legs,sdRoundBox(b-vec3(.38,-.05,-.37),vec3(.035,.9,.035),.012));'+
      'legs=min(legs,sdCapsule(q,vec3(.38,-.62,.37),vec3(.38,-.62,-.37),.018));'+
      'legs=min(legs,sdCapsule(p,vec3(-.38,-.72,.37),vec3(.38,-.72,.37),.016));'+
      'float back=sdRoundBox(c-vec3(0.,.72,-.37),vec3(.38,.09,.022),.018);'+
      'back=min(back,sdRoundBox(c-vec3(0.,.36,-.37),vec3(.38,.03,.018),.012));'+
      'back=min(back,sdRoundBox(vec3(repeat(c.x,.19,1.),c.y-.52,c.z+.37),vec3(.018,.14,.012),.008));'+
      'return pick(vec2(opSmoothUnion(legs,back,.02),0.),vec2(seat,1.));',
    parts:[['seat',[0,-.04,.445]],['back rest',[0,.8,-.43]],['leg',[.38,-.6,.41]]]},
  {loop:16,size:1.4,spin:1,materials:[['hull','#d8dce1',.6,.3,0],['red paint','#b8322a',.5,0,0],['steel','#44484e',.7,.9,0],['glass','#24557d',.9,0,0],['flame','#ffae42',0,0,1]],
    map:'float flick(float l){return .03*sin(TAU*l*37.)+.02*sin(TAU*l*23.+1.);}\n'+
      'float f=flick(L);'+
      'float hull=sdCylinder(p-vec3(0.,-.05,0.),.22,.5);'+
      'float nose=sdCone(p-vec3(0.,.67,0.),.23,.22,.015);'+
      'vec3 a=around(p,4.);'+
      'float fins=opIntersect(sdRoundBox(a-vec3(.3,-.42,0.),vec3(.12,.16,.014),.008),sdPlane(a,vec3(.64,.768,0.),.0768));'+
      'float glass=sdSphere(p-vec3(0.,.18,.17),.075);'+
      'float ring=sdTorus(rotX(p-vec3(0.,.18,.2),1.5707963),.08,.016);'+
      'float bell=opSubtract(sdCone(p-vec3(0.,-.63,0.),.08,.14,.1),sdCone(p-vec3(0.,-.66,0.),.07,.12,.08));'+
      'float fire=sdEllipsoid(p-vec3(0.,-.95-f,0.),vec3(.09+f*.5,.24+f*2.,.09+f*.5));'+
      'vec2 r=pick(vec2(hull,0.),vec2(opUnion(nose,fins),1.));r=pick(r,vec2(opUnion(bell,ring),2.));r=pick(r,vec2(glass,3.));'+
      'return pick(r,vec2(fire,4.));',
    parts:[['nose cone',[0,.8,.12]],['porthole',[0,.18,.25]],['fin',[.4,-.45,0]],['nozzle',[0,-.68,.13]],['flame',[0,-1.05,.08]]]},
  {loop:6,size:1.15,spin:0,materials:[['heart muscle', '#8a2626', 0.45, 0, 0], ['cut muscle', '#9c3a3a', 0.25, 0, 0], ['aorta', '#b3322e', 0.5, 0, 0], ['veins and pulmonary artery', '#3f5d8e', 0.5, 0, 0], ['valves', '#e3cba6', 0.3, 0, 0]],
    map:'float b=.03*pow(max(0.,sin(TAU*L*6.)),3.);'+
      'vec3 v=rotZ(p-vec3(.04,-.2,0.),.5);'+
      'float vent=opSmoothUnion(sdEllipsoid(v,vec3(.46-b,.66-b,.44-b)),sdSphere(v-vec3(0.,.22,0.),.44-b),.2);'+
      'float ra=sdEllipsoid(p-vec3(-.4,.32,.02),vec3(.27,.26,.28));'+
      'float la=sdEllipsoid(p-vec3(.26,.38,-.22),vec3(.3,.2,.24));'+
      'float body=opSmoothUnion(opSmoothUnion(vent,ra,.1),la,.1);'+
      'float lv=sdEllipsoid(rotZ(p-vec3(.2,-.2,-.02),.5),vec3(.19-b,.42-b,.2-b));'+
      'float rv=sdEllipsoid(rotZ(p-vec3(-.21,-.1,.06),.5),vec3(.15-b,.36-b,.19-b));'+
      'float atria=min(sdEllipsoid(p-vec3(-.4,.32,.02),vec3(.19,.18,.2)),sdEllipsoid(p-vec3(.26,.38,-.22),vec3(.22,.13,.16)));'+
      'float ways=min(sdCapsule(p,vec3(.22,.33,-.18),vec3(.07,.13,-.06),.08),sdCapsule(p,vec3(-.4,.3,.02),vec3(-.33,.14,.05),.08));'+
      'float wall=opSubtract(body,opSmoothUnion(min(lv,rv),min(atria,ways),.04));'+
      'float cut=-sdBox(p-vec3(0.,-.25,.6),vec3(1.3,.75,.55));'+
      'vec2 r=vec2(max(wall,cut),cut>wall?1.:0.);'+
      'float ao=opSmoothUnion(sdCapsule(p,vec3(.02,.28,-.02),vec3(0.,.84,-.04),.12),sdCapsule(p,vec3(0.,.84,-.04),vec3(.3,.94,-.15),.11),.08);'+
      'ao=opSmoothUnion(ao,sdCapsule(p,vec3(.3,.94,-.15),vec3(.42,.7,-.28),.1),.08);'+
      'ao=opSmoothUnion(ao,sdCapsule(p,vec3(.42,.7,-.28),vec3(.42,.05,-.32),.095),.06);'+
      'float pa=opSmoothUnion(sdCapsule(p,vec3(0.,.42,.1),vec3(.12,.66,.14),.1),sdCapsule(p,vec3(.12,.66,.14),vec3(.46,.7,0.),.07),.06);'+
      'pa=opSmoothUnion(pa,sdCapsule(p,vec3(.12,.66,.14),vec3(-.22,.72,.02),.07),.06);'+
      'float vc=min(sdCapsule(p,vec3(-.44,.4,-.02),vec3(-.44,1.,-.06),.1),sdCapsule(p,vec3(-.42,.1,-.22),vec3(-.4,-.42,-.3),.1));'+
      'float valves=min(sdTorus(rotX(p-vec3(.14,.22,-.11),.6),.085,.016),sdTorus(rotX(p-vec3(-.36,.2,.04),.3),.085,.016));'+
      'r=pick(r,vec2(ao,2.));'+
      'r=pick(r,vec2(min(pa,vc),3.));'+
      'return pick(r,vec2(valves,4.));',
    parts:[['left ventricle', [0.24, -0.3, 0.05]], ['right ventricle', [-0.22, -0.12, 0.05]], ['right atrium', [-0.46, 0.36, 0.05]], ['left atrium', [0.42, 0.42, -0.1]], ['aorta', [0.3, 1.04, -0.15]], ['pulmonary artery', [0.4, 0.72, 0.07]], ['vena cava', [-0.44, 0.9, 0.06]]]},
  // A rebuilt drawing: a face drawn in felt pen on a sheet of 600 by 800 pixels, the head an oval centred at (300,330)
  // and 340 by 400 wide, the eyes at (235,300) and (365,300), a beard on the lower face, the neck from 520 to 610,
  // an orange collar and shoulders from 600 at the neck, curving out to the bottom edge between 100 and 500.
  {loop:10,size:1.15,spin:0,sway:.7,materials:[['skin','#e9c9ac',.2,0,0],['beard','#7b5236',.1,0,0],['collar','#e2792c',.15,0,0]],
    map:'vec3 q=mirrorX(p);'+
      'float head=sdEllipsoid(p-vec3(0.,.175,0.),vec3(.425,.5,.36));'+
      'head=opSmoothUnion(head,sdEllipsoid(p-vec3(0.,.13,.33),vec3(.05,.08,.07)),.04);'+
      'head=opSmoothUnion(head,sdEllipsoid(q-vec3(.42,.18,0.),vec3(.06,.12,.05)),.03);'+
      'head=opSmoothSubtract(head,sdSphere(q-vec3(.1625,.25,.37),.08),.04);'+
      'float neck=sdCylinder(p-vec3(0.,-.4,-.02),.13,.17);'+
      'float beard=sdEllipsoid(p-vec3(0.,-.02,.06),vec3(.37,.3,.33));'+
      'float coat=opIntersect(sdEllipsoid(p-vec3(0.,-1.05,-.02),vec3(.5,.5,.24)),-(p.y+1.));'+
      'vec2 r=vec2(opSmoothUnion(head,neck,.06),0.);r=pick(r,vec2(beard,1.));'+
      'return pick(r,vec2(coat,2.));',
    picture:{box:[-.75,-1,.75,1],paint:[0,1,2]},
    parts:[['eyes',[.1625,.25,.33]],['beard',[0,-.15,.38]],['collar',[.3,-.62,.2]]]},
  // A rebuilt thing that is not a face: a car drawn from the side on a sheet of 900 by 900 pixels, the body from
  // (90,520) to (820,620), the cabin from x 340 to 680 between y 400 and 500, the wheels at (250,630) and (660,630)
  // with a radius of 72. Its length runs along x, its width along z; the wheels stand at both sides.
  {loop:10,size:1.2,spin:0,sway:.7,materials:[['blue paint','#2f6fc4',.3,.1,0],['tyres','#2a2a2a',.1,0,0]],
    map:'vec3 q=vec3(p.x,p.y,abs(p.z));'+
      'float body=sdRoundBox(p-vec3(.01,-.29,0.),vec3(.9,.13,.37),.06);'+
      'float cabin=sdRoundBox(p-vec3(.145,0.,0.),vec3(.42,.14,.3),.08);'+
      'float wheel=sdCylinder(rotX(vec3(abs(p.x-.012)-.501,p.y+.44,q.z-.3),1.5707963),.176,.07);'+
      'return pick(vec2(opSmoothUnion(body,cabin,.08),0.),vec2(wheel,1.));',
    picture:{box:[-1.1,-1.1,1.1,1.1],paint:[0,1]},
    parts:[['cabin',[.15,.1,.3]],['wheel',[.513,-.44,.37]]]}];

// One line for each function, read off the library itself, so the prompt and the engine never disagree.
const signatures=[...library.matchAll(/^\/\/ (.+)\n(float|vec2|vec3) (\w+)\(([^)]*)\)/gm)].map(([,say,type,name,args])=>type+' '+name+'('+args+')  '+say).join('\n');
const builderPrompt=`You build one solid thing as a small program, seen in real 3D and lit on a stage: a chair, a rocket, a heart, a house cut open. Reply with one JSON object on one line, no fences:
{"loop":12,"size":1.6,"spin":0,"materials":[["name","#rrggbb",gloss,metal,glow],...],"map":"...","parts":[["label",[x,y,z]],...]}
loop       length of the motion in seconds, 4 to 30.
sway       optional, 0 to 1: the whole thing rocks slowly about the y axis, by up to 28 degrees each way, once in a loop, with its paint and labels, so that its depth is felt while its front stays towards the viewer. About 0.7 for a rebuilt picture.
picture    only when you rebuild an attached picture: {"box":[left,bottom,right,top],"paint":[material indices]}. See "Rebuilding a picture".
matter     optional: what the thing is drawn in. The stage's own matter is the rule: "woven" (the default) draws fine threads of light round the form along its level curves and grains of light fixed to its surface, over a faint veil of its colour, so the eye reads the volume from how they bend and gather; "grains" or "threads" use one of the two alone. "surface" is a lit, solid skin, only for a thing whose very material is the point (glass, polished metal, a gem), and even then low in gloss.
spin       whole turns about the y axis in one loop, 0, 1 or 2; the engine turns the thing and its labels together. 1 for a thing that is to be seen from all sides; 0 for one that moves by itself or whose cut-open side must face the viewer. Never turn the whole thing in map yourself.
size       radius of a sphere around the origin that holds the whole thing, at most 2. Nothing outside it is seen.
materials  1-8. Colours true to the material: oak, brass, red paint, skin, glass. Never neon unless the thing glows. gloss 0-1 is how tight and strong the highlight is, metal 0-1 tints the highlight with the colour and darkens the rest, glow 0-1 adds the colour unlit, for flames, lamps and screens.
map        GLSL ES 3.00: the body of vec2 map(vec3 p), which returns vec2(distance to the surface, material index from 0). It may be preceded by its own small helper functions.
parts      up to 8 named points on the outer surface of the thing, on the side that faces the viewer, [x,y,z] where the part is when L is 0, labels in the requested language. Name the parts the explanation is about, spread over the thing so that the labels do not crowd. Parts that move by themselves in map are not followed: name the still ones.
Space: x is right, y is up, z towards the viewer; the thing stands upright and faces the viewer, its middle at the origin. Use real proportions: one unit is whatever makes the whole fill the sphere. Time: T is seconds from 0 to loop, L is T/loop from 0 to 1. PI and TAU are given.
The engine gives you these, and only these, besides GLSL's own functions (length, abs, min, max, clamp, mix, sin, cos, atan, floor, fract, smoothstep, normalize, dot, cross):
${signatures}
How to build well. First the few large clear volumes that make the thing recognisable, then the details. Round edges a little with sdRoundBox and join touching parts of one material with opSmoothUnion, so that nothing looks like raw primitives. Of a thing that works, build the working parts; leave out housings, base plates and backgrounds that would hide them, or cut them open, unless the housing is itself the subject. Give each material its own result and join them with pick. To show an inside, cut the thing open: opSubtract a box from the shell and build what is inside it. Motion is slow and continuous and closes the loop: drive it with L through sin(TAU*L*n), pingpong(L) or TAU*L*n for whole numbers n, never with T alone; a flicker is sin(TAU*L*37.). A still thing needs no motion. Use at most about 40 shapes in all, so it stays fast. Keep distances honest: scale a shape only through its own arguments, never by multiplying p, and bend or twist only a little. Never name a variable like a GLSL function (floor, step, length, mix, max) or a word GLSL keeps for itself (patch, sample, filter, input, output, half).
What is hollow has walls: take a smaller copy of the shell out of it, so a chamber, a room or a pipe has a real thickness. To cut a thing open, keep what lies behind a cutting box and give the cut face its own material, a little lighter than the outside, as the heart below does: float cut=-sdBox(...); vec2 r=vec2(max(shell,cut),cut>shell?1.:0.). Then put what is inside in that opening. Pipes and vessels run outside or behind, never through an opening that is to be seen. A thing that glows (a flame, a filament, a screen) needs only glow 1: the engine makes its edges soft and see-through.
Refused, and sent back: # lines, comments, texture, texelFetch, discard, anything beginning with gl_, uniform, while, do, struct, layout, precision, names that begin with _ or contain __, the words in, out and inout outside a helper's parameter list, helpers named like the engine's functions, more than 3 loops, a loop inside a loop, any loop that is not exactly for(int i=0;i<N;i++) with a plain number N of at most 16, a loop counter changed in the loop or used for anything else, unbalanced brackets, a map without return, more than 6000 characters, anything but plain ASCII. A program that is refused or does not compile comes back to you once with the reason, to be mended.
Rebuilding a picture. When a picture is attached, look at it closely: you give its subject volume, you do not invent a new one. Build the few large volumes the picture implies, each matched to the outline it has in the picture: a round mass as an ellipsoid, a block or a body as a rounded box, a limb, a stem or a leg as a capsule, a wheel as a short cylinder, a roof as two slabs; then the few smaller forms that give it its character where they are drawn (a nose, a door, a fin, a leaf); nothing that is not in the picture. The side the picture shows faces the viewer: a thing drawn from the side has its length along x and its width along z. Then state "box", the place of the whole picture's frame in your x and y as seen from the front, so that every feature of the picture falls exactly on its volume: a point at pixel (u,v) of a picture W by H lies at x=left+u/W*(right-left), y=top-v/H*(top-bottom); keep the box in the picture's own proportions. The picture is painted straight along z onto the front of the materials in "paint" and fades to their own colours where the surface turns away, so give each painted material the colour the picture shows for it: the engine uses it for the sides and the back. Where the picture shows only its paper or its backdrop, nothing is painted. The picture is flat, its subject is not: give each volume the depth the real thing has, so that it holds when seen from the side. A head is nearly as deep as it is wide, a torso about half as deep as wide, a ball is a ball; only what is thin in the world (a leaf, a sheet, a wing) stays thin. The subject fills the sphere of "size", not the sheet: where the picture has empty margins the box reaches beyond the thing. Name at most three parts, each on the thing itself and none over the eyes or the mouth: the picture speaks for itself. spin 0, sway about 0.7, gloss low, and no cut-open parts.
Five complete replies: a still chair seen from all sides, a rocket that turns with its flame, a heart cut open that beats once a second, a drawn face and a drawn car rebuilt from their pictures (each drawing is described in words above its reply only here: you will see yours).
${examples.map((e,i)=>(i===4?'For a felt-pen drawing of 900 by 900 pixels of a blue car seen from the side: the body from (90,520) to (820,620), the cabin from x 340 to 680 between y 400 and 500, the wheels at (250,630) and (660,630) with a radius of 72:\n':i===3?'For a felt-pen drawing of 600 by 800 pixels: a bald head as an oval centred at (300,330), 340 wide and 400 high, large green eyes at (235,300) and (365,300), a brown beard over the lower face, the neck from 520 to 610, an orange collar and shoulders from 600 at the neck, curving out to the bottom between 100 and 500:\n':'')+JSON.stringify(e)).join('\n')}
Never use tools.`;
// The second chance: the program as it was (a built scene, or the raw reply that was refused) and what went wrong.
const mendPrompt=(scene,error)=>`Your program could not be built: ${String(error||'it failed').replace(/\s+/g,' ').trim().slice(0,600)}
It was:
${typeof scene==='string'?scene.trim().slice(0,8000):JSON.stringify(scene&&typeof scene==='object'?{loop:scene.loop,size:scene.size,spin:scene.spin,sway:scene.sway,matter:scene.matter,picture:scene.picture,materials:scene.materials,map:scene.map,parts:scene.parts}:null)}
Mend exactly that and reply with the whole corrected JSON object on one line, no fences.`;
export {solidOf,refusal,library,functions,builderPrompt,mendPrompt,examples,codeOf};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='solids',kind='model',calls={solidOf};
export const declares=[];
