'use strict';
// Mechanisms on the stage: real parts with depth, light and motion. Meshes are
// made off this thread by mechanism.cjs in a worker; here they are uploaded,
// lit by a studio computed in the shader, cut open, and drawn with thin lines
// where surfaces fold, so that shapes read at once on a dark ground or on paper.
function makeMechanisms(gl,{kit=window.MechanismKit,worker:workerUrl='kit.js',most=48e6}={}){
  const K=kit,TAU=Math.PI*2;
  // ---- shaders
  const head=`#version 300 es
precision highp float;precision highp int;
`;
  const lens=`uniform mat4 MV;uniform vec2 LENS;
vec4 clip(vec3 v){return vec4(v.xy*LENS,(v.z-.05)*1.002-.05,v.z);}
float depthOf(vec3 v){return (((v.z-.05)*1.002-.05)/v.z)*.5+.5;}
`;
  const solidVS=head+lens+`layout(location=0) in vec3 P;layout(location=1) in vec3 N;layout(location=2) in float O;
out vec3 vp,vn,lp;out float ao;
void main(){vec4 v=MV*vec4(P,1.);vp=v.xyz;vn=mat3(MV)*N;lp=P;ao=O;gl_Position=clip(v.xyz);}`;
  // Depth from the key light, for one soft shadow.
  const depthVS=head+`layout(location=0) in vec3 P;uniform mat4 MV,LIGHT;out vec3 vp;void main(){vec4 v=MV*vec4(P,1.);vp=v.xyz;gl_Position=LIGHT*vec4(v.xyz,1.);}`;
  // The cut: a plane, or a wedge of two, removes what lies on their positive side.
  const cutting=`uniform vec4 CUT1,CUT2;uniform int CUTS;
bool removed(vec3 p){float a=dot(CUT1.xyz,p)-CUT1.w,b=dot(CUT2.xyz,p)-CUT2.w;return CUTS==1?a>0.:CUTS==2?a>0.&&b>0.:false;}
float hash3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
uniform float SHOW,GRAIN;
// Parts condense: grains of light first, then the surface between them.
float born(vec3 l,out float edge){float n=noise(l*GRAIN)*.7+noise(l*GRAIN*3.1)*.3,s=SHOW*1.12-.06;edge=smoothstep(.08,0.,s-n)*step(.001,SHOW)*(1.-step(.999,SHOW));return n-s;}
`;
  const solidFS=head+lens+cutting+`in vec3 vp,vn,lp;in float ao;out vec4 color;
uniform float WEAVE,WAVE;uniform vec3 BASE,AXIS,CENTRE,RIM1,RIM2,EMBER;uniform vec4 MAT;uniform int KIND;uniform float FOCUS,QUIET,PAPER,TONE,PX,UNITS;
uniform highp sampler2DShadow SHADOW;uniform mat4 LIGHT;uniform float SOFT;
const vec3 KEY=vec3(-.42,.78,-.46),FILL=vec3(.86,.28,-.42),BACK=vec3(-.35,.45,.82);
// A bright soft studio, computed: a large key box above in front, a cool fill
// card on the right, a warm rim strip behind, a grey floor and ceiling.
vec3 sky(vec3 d,float r){
  float w=mix(.0,.8,r);
  vec3 c=mix(vec3(.10,.10,.11),vec3(.30,.31,.33),smoothstep(-.6,.8,d.y));
  c+=vec3(.22,.22,.23)*smoothstep(-.1,-.9,d.z);
  c+=vec3(1.,.97,.92)*smoothstep(cos(.62+w),cos(.36),dot(d,normalize(KEY)))*mix(3.2,.9,r);
  c+=vec3(.70,.80,1.)*smoothstep(cos(.55+w),cos(.25),dot(d,normalize(FILL)))*mix(1.1,.35,r);
  c+=mix(vec3(1.,.72,.42),RIM1,.35)*smoothstep(cos(.5+w),cos(.2),dot(d,normalize(BACK)))*mix(1.6,.5,r);
  c+=RIM2*smoothstep(cos(.7+w),cos(.35),dot(d,normalize(vec3(.92,.05,.40))))*mix(.9,.3,r);
  vec3 paper=mix(vec3(.55,.55,.57),vec3(1.1,1.09,1.07),smoothstep(-.6,.8,d.y))+vec3(1.)*smoothstep(cos(.6+w),cos(.36),dot(d,normalize(KEY)))*mix(1.5,.4,r);
  return mix(c,paper,PAPER);
}
vec3 film(vec3 c){c=c*(1.+c*.12)/(1.+c*.62);c=pow(max(c,0.),vec3(.4545));return mix(c,c*c*(3.-2.*c),.28);}
float lightAt(vec3 p,vec3 n){
  float nl=max(dot(n,normalize(KEY)),0.);vec4 q=LIGHT*vec4(p+n*SOFT*(2.+3.*(1.-nl)),1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)return 1.;
  float sum=0.;vec2 k=vec2(SOFT*.0006/max(SOFT,1e-6));
  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)sum+=texture(SHADOW,vec3(s.xy+vec2(i,j)*1.6/1024.,s.z-.003));
  return sum/25.;
}
void main(){
  if(removed(vp))discard;
  float edge;if(born(lp,edge)>0.)discard;
  vec3 V=normalize(-vp),n=normalize(vn),base=BASE;
  float metal=MAT.x,rough=MAT.y,aniso=MAT.z,occ=mix(1.,ao,.85);int kind=KIND;bool cap=!gl_FrontFacing;
  if(cap){
    // Looking through the cut into a closed solid: the first surface met is the
    // inside of its far side, and nothing can lie between; it is filled flat as a section.
    if(CUTS==0)discard;
    vec3 ray=vp/vp.z;
    float t1=(CUT1.w)/dot(CUT1.xyz,ray),t2=CUTS==2?(CUT2.w)/dot(CUT2.xyz,ray):-1.;
    bool ok1=t1>0.&&(CUTS==1||dot(CUT2.xyz,ray*t1)-CUT2.w>=-1e-4),ok2=CUTS==2&&t2>0.&&dot(CUT1.xyz,ray*t2)-CUT1.w>=-1e-4;
    n=ok1&&(!ok2||t1>t2)?-CUT1.xyz:-CUT2.xyz;
    float y=dot(base,vec3(.2126,.7152,.0722));
    base=mix(vec3(y),base,.5)*.45+mix(vec3(.42,.36,.30),vec3(.46,.44,.42),PAPER);
    float hatch=step(.82,fract((gl_FragCoord.x+gl_FragCoord.y)/(7.*PX)));
    base*=1.-.16*hatch;metal=0.;rough=.9;aniso=0.;kind=0;occ=1.;
  }
  if(dot(n,V)<0.)n=-n;
  vec3 lpos=lp*UNITS;
  // Wood shows its growth rings, stone its grain; both stay quiet.
  if(kind==1){float g=fract(length(lpos.xy)*1.3+noise(lpos*vec3(1.2,1.2,.15))*1.8);base*=.78+.3*smoothstep(.15,.0,abs(g-.5)-.3)+.12*noise(lpos*vec3(9.,9.,.8));}
  if(kind==4)base*=.86+.22*noise(lpos*7.)+.08*noise(lpos*31.);
  // Turned metal is brushed round its own axis: highlights stretch across it.
  vec3 r=vp-CENTRE,t=cross(AXIS,r);float tl=length(t);
  vec3 nb=n;
  if(aniso>0.&&tl>1e-5){t/=tl;vec3 an=cross(cross(t,V),t);nb=normalize(mix(n,normalize(an+n*.2),aniso*.6));}
  float NV=max(dot(n,V),1e-3);
  vec3 F0=mix(vec3(.04),base,metal),F=F0+(1.-F0)*pow(1.-NV,5.)*(1.-rough*.8);
  vec3 R=reflect(-V,nb),L=normalize(KEY),H=normalize(L+V);
  float sh=lightAt(vp,n),NL=max(dot(n,L),0.)*sh,NH=max(dot(nb,H),0.),a=max(rough*rough,.008),D=a*a/(3.14159*pow(NH*NH*(a*a-1.)+1.,2.));
  // Diffuse: key with its shadow, a cool fill, a dome; contact darkness in corners.
  vec3 dome=mix(vec3(.10,.10,.11),vec3(.26,.27,.29),n.y*.5+.5);
  dome=mix(dome,mix(vec3(.45,.45,.47),vec3(.85,.85,.85),n.y*.5+.5),PAPER);
  vec3 lit=vec3(1.,.9,.74)*NL*mix(1.05,.6,PAPER)+vec3(.62,.70,.85)*max(0.,dot(n,normalize(FILL)))*.32+dome;
  vec3 diffuse=base*(1.-metal)*lit*occ;
  vec3 spec=sky(R,rough)*F*mix(occ,1.,.4)*mix(.55+.45*sh,1.,rough)+F*min(D,60.)*NL*.05;
  // Enamel: colour under a clear glossy coat.
  if(kind==3){float fc=.04+.96*pow(1.-NV,5.);spec=spec*.4+sky(reflect(-V,n),.04)*fc*mix(.5+.5*sh,1.,.3);}
  float rim=pow(1.-NV,3.)*(1.-PAPER*.85);
  vec3 c=diffuse+spec+mix(RIM2,RIM1,step(n.x,0.))*rim*mix(.25,.45,metal)*occ;
  if(cap)c=base*(dome*1.6+vec3(1.)*NL*.6);
  // Brighter by half again and more: the stage's tone curve keeps highlights soft.
  c*=1.6;
  // Matter is the river's own: the surface is granular, its threads run over it,
  // and a slow tide loosens the body into grains and lets it close again.
  if(WEAVE>0.&&!cap&&kind!=2){
    float u=lpos.y*.95+.55*sin(lpos.x*.42+WAVE*.55)+.45*sin(lpos.z*.5-WAVE*.4)+.3*sin(lpos.y*.23+WAVE*.3);
    float wd=fwidth(u),thread=(1.-smoothstep(.55*PX,1.35*PX,abs(fract(u)-.5)/max(wd,1e-4)))*(1.-smoothstep(.24,.5,wd));
    // On a flat face the threads thin out to a quarter: they gather where the form turns.
    thread*=mix(.25,1.,smoothstep(.0008,.004,length(fwidth(n))*PX));
    float run=pow(.5+.5*sin(lpos.x*.35+lpos.z*.3-WAVE*1.9+floor(u)*1.9),5.);
    float tide=.5+.5*sin(lpos.y*.13-WAVE*.5+1.8*sin(lpos.x*.11)+1.8*sin(lpos.z*.13));
    float crest=smoothstep(.55,.95,tide),round1=smoothstep(.0,.02,fwidth(dot(n,V))),fray=WEAVE*round1*smoothstep(.34,.06,NV)*(.5+.5*crest)*(1.-.6*FOCUS);
    vec3 at=mat3(.80,.36,-.48,-.60,.48,-.64,0.,.80,.60)*lpos*3.1;float g=fract(sin(dot(floor(at),vec3(12.9898,78.233,37.719)))*43758.5453),from=length(fract(at)-.5);
    if(from<.5*smoothstep(g,g+.30,fray)&&thread<.4)discard;
    float glint=smoothstep(.34,.10,from)*smoothstep(.45,1.,g)*(.25+.75*crest);
    c*=mix(1.,.62,WEAVE*(1.-FOCUS))*(1.+WEAVE*.16*(fract(g*7.3)-.5));
    // The scene's own light lies on everything in it.
    vec3 air=(RIM1+RIM2)*.5;air/=max(dot(air,vec3(.2126,.7152,.0722)),.05);c=mix(c,dot(c,vec3(.2126,.7152,.0722))*min(air,vec3(2.2)),.30*WEAVE);
    // Lit faces stay below the river's own light: nothing here burns out.
    c/=1.+WEAVE*1.5*max(0.,dot(c,vec3(.2126,.7152,.0722))-.28);
    c+=(c*.9+(RIM1+RIM2)*.10+.03)*glint*WEAVE;
    c+=(mix(RIM2,RIM1,.5+.5*sin(u*.7))+.12)*thread*(.55+1.5*run)*WEAVE;
  }
  if(cap)c*=1.-.35*WEAVE;
  // Attention: the part in a beat is lit, the rest a little quieter.
  c*=1.-.32*QUIET*(1.-FOCUS);c+=(RIM1+RIM2+.2)*FOCUS*(.08+.4*rim)*.5;
  c+=EMBER*edge*2.;
  float alpha=1.;
  // Glass: one sees through it; only its reflections and edges are there.
  if(kind==2){float fr=.06+.94*pow(1.-NV,4.);alpha=clamp(.10+fr*.85,0.,1.);c=sky(R,.02)*fr*.9+base*.04;}
  if(TONE>0.)c=film(c);
  color=vec4(c,alpha);
}`;
  const lineVS=head+lens+`layout(location=0) in vec3 P;out vec3 vp,lp;
void main(){vec4 v=MV*vec4(P,1.);vp=v.xyz;lp=P;gl_Position=clip(v.xyz*.9975);}`;
  const lineFS=head+lens+cutting+`in vec3 vp,lp;out vec4 color;uniform vec4 INK;uniform float QUIET,FOCUS;
void main(){if(removed(vp))discard;float e;if(born(lp,e)>0.)discard;float a=INK.w*(1.-.3*QUIET*(1.-FOCUS));color=vec4(INK.rgb*a,a);}`;
  // Grains travel through the mechanism as small lit bodies of the river.
  const grainVS=head+lens+`layout(location=0) in vec4 G;layout(location=1) in vec4 C;uniform float UNIT,PXU;out vec4 c;out float turn,shape,seed;
void main(){vec4 v=MV*vec4(G.xyz,1.);gl_Position=clip(v.xyz);gl_PointSize=clamp(G.w*UNIT*PXU/max(v.z,.05),1.5,96.);shape=floor(C.a/2.);c=vec4(C.rgb,C.a-shape*2.);
  seed=fract(G.x*7.31+G.y*3.17+G.z*5.11);turn=seed*6.283;}`;
  // Each grain is a small lit body: a bean with its crease, a broken chip, a round grain, a spark.
  const grainFS=head+`in vec4 c;in float turn,shape,seed;out vec4 color;uniform float PAPER,TONE;uniform vec3 RIM1;
vec3 film(vec3 c){c=c*(1.+c*.12)/(1.+c*.62);c=pow(max(c,0.),vec3(.4545));return mix(c,c*c*(3.-2.*c),.28);}
void main(){
  vec2 d=gl_PointCoord*2.-1.;d.y=-d.y;
  float cs=cos(turn),sn=sin(turn);d=mat2(cs,-sn,sn,cs)*d;int k=int(shape+.5);
  vec2 e=k==0?d*vec2(1.,1.4):d;
  float r=dot(e,e),lim=1.;
  if(k==4){float a=atan(e.y,e.x);lim=.55+.3*sin(a*3.+seed*20.)+.15*sin(a*5.+seed*41.);lim*=lim;}
  if(r>lim)discard;r/=lim;
  vec3 n=vec3(e/sqrt(lim),sqrt(max(0.,1.-r)));
  float lit=.32+.95*max(0.,dot(n,normalize(vec3(-.4,.7,.6))))+.4*pow(max(0.,dot(n,normalize(vec3(-.2,.4,.9)))),24.);
  vec3 col=c.rgb*c.rgb*lit;
  if(k==0)col*=1.-.75*smoothstep(.16,.02,abs(e.x+.12*e.y*e.y))*smoothstep(.95,.5,abs(e.y));
  if(k==4)col*=.8+.4*step(.5,fract(seed*7.+e.x*2.));
  if(k==2)col+=vec3(1.,.8,.5)*(1.-r)*1.5;
  col+=RIM1*pow(1.-n.z,2.)*.3*(1.-PAPER);
  if(TONE>0.)col=film(col);
  float a=c.a*smoothstep(1.,.8,r);color=vec4(col*a,a);
}`;
  function program(vs,fs){
    const p=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(p,s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.warn(gl.getShaderInfoLog(s))}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.warn(gl.getProgramInfoLog(p));
    const at=new Map();return {p,u:n=>{if(!at.has(n))at.set(n,gl.getUniformLocation(p,n));return at.get(n)}};
  }
  const solidP=program(solidVS,solidFS),lineP=program(lineVS,lineFS),grainP=program(grainVS,grainFS),depthP=program(depthVS,head+lens+cutting+`in vec3 vp;out vec4 o;void main(){if(removed(vp))discard;o=vec4(1.);}`);
  // One shadow map of 1024 for the key light, compared in hardware and filtered.
  const shadowTex=gl.createTexture(),shadowFbo=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,1024,1024);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTex,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  // ---- small 4x4 maths
  const M=K.M,hexes=h=>h.slice(1).match(/../g).map(v=>(parseInt(v,16)/255)**2.2);
  const materials=Object.fromEntries(Object.entries(K.MATERIALS).map(([k,[c,metal,rough,aniso,kind]])=>[k,{c,metal,rough,aniso,kind,glass:kind===2}]));
  // The colour asked for tints the material; its lightness stays believable.
  // Metals keep their own colour, a colour asked for only tints them; paint, plastic,
  // wood and stone take it fully.
  const colourOf=p=>{const m=materials[p.mat]||materials.steel,own=hexes(m.c),c=hexes(p.color||m.c);return m.metal>.3?own.map((v,i)=>v+(c[i]*(own[0]+own[1]+own[2])/Math.max(.05,c[0]+c[1]+c[2])-v)*.3):c};
  // ---- worker
  // The worker sends each part once, whoever asked for it. So every part is kept as it comes, also when the scene that asked
  // is gone by then: the next one that needs it finds it here. Past `most` bytes all of it goes at once, here and in the
  // worker, which then sends anew what is asked for; a mechanism on the stage holds its own parts and loses nothing.
  let worker=null,serial=0,stocked=0;const waiting=new Map(),stock=new Map();
  const weigh=m=>[m.pos,m.tri,m.vertices,m.index,m.lines].reduce((n,a)=>n+(a?.byteLength||(a?.length||0)*8),0);
  const keep=m=>{if(m&&stock.get(m.key)!==m){stocked+=weigh(m)-(stock.has(m.key)?weigh(stock.get(m.key)):0);stock.set(m.key,m)}};
  // Only when no answer is on its way: one that names a part must find it.
  const lighten=()=>{if(stocked<=most||waiting.size)return;stock.clear();stocked=0;worker?.postMessage({forget:true})};
  try{worker=new Worker(workerUrl);worker.onmessage=({data})=>{for(const m of data.meshes)keep(m);const w=waiting.get(data.id);waiting.delete(data.id);w?.(data)};worker.onerror=()=>{worker=null}}catch{worker=null}
  const assemble=text=>new Promise(done=>{
    if(!worker){const model=K.assemble(K.read(text));done({model,meshes:[],own:true});return}
    const id=++serial;waiting.set(id,done);worker.postMessage({id,text});
  });
  // ---- GPU meshes, shared by every mechanism that uses the same part
  const uploaded=new Map();
  function upload(m){
    if(uploaded.has(m.key)){const u=uploaded.get(m.key);u.users++;return u}
    const vao=gl.createVertexArray(),vb=gl.createBuffer(),ib=gl.createBuffer(),la=gl.createVertexArray(),lb=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,m.vertices,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.index,gl.STATIC_DRAW);
    gl.bindVertexArray(la);gl.bindBuffer(gl.ARRAY_BUFFER,lb);gl.bufferData(gl.ARRAY_BUFFER,m.lines,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
    gl.bindVertexArray(null);
    // Each part gets its own array over the shared buffers, with its own contact darkness.
    const own=new Map();
    const u={vao,la,vb,ib,count:m.index.length,lines:m.lines.length/3,users:1,key:m.key,
      part(id,ao){let o=own.get(id);if(o&&o.ao===ao)return o.vao;if(o){gl.deleteVertexArray(o.vao);gl.deleteBuffer(o.ob)}
        if(!ao)return vao;const v=gl.createVertexArray(),ob=gl.createBuffer();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,vb);
        gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
        gl.bindBuffer(gl.ARRAY_BUFFER,ob);gl.bufferData(gl.ARRAY_BUFFER,ao,gl.STATIC_DRAW);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.FLOAT,false,4,0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bindVertexArray(null);own.set(id,{vao:v,ob,ao});return v},
      forget(id){const o=own.get(id);if(o){gl.deleteVertexArray(o.vao);gl.deleteBuffer(o.ob);own.delete(id)}},
      drop(){for(const id of [...own.keys()])this.forget(id);gl.deleteVertexArray(vao);gl.deleteVertexArray(la);gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteBuffer(lb);uploaded.delete(m.key)}};
    uploaded.set(m.key,u);return u;
  }
  const release=u=>{if(u&&--u.users<=0)u.drop()};
  const grainBuffer=gl.createBuffer(),grainVao=gl.createVertexArray();
  gl.bindVertexArray(grainVao);gl.bindBuffer(gl.ARRAY_BUFFER,grainBuffer);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);gl.bindVertexArray(null);
  let grainData=new Float32Array(8*8192);
  // ---- one mechanism: written line by line, assembled as it comes
  function prepare(source,{onChange=()=>{}}={}){
    let text='',sentAt=0,pending=null,done=false,dropped=false,model=null,fitScale=null,fitCentre=null;
    const born=new Map(),gpu=new Map(),meshes=new Map();
    let resolveReady;const ready=new Promise(r=>resolveReady=r);
    const handle={ready,get model(){return model},get facts(){return model?.facts||[]},get loop(){return model?.spec.loop||12},get title(){return model?.spec.title||''},
      serial:++serial,get beats(){return model?.spec.beats||[]},get credit(){return model?.spec.credit||''},write,end,drop,matrices,anchors,points,beat,state,get parts(){return model?.parts||[]},timing:{}};
    function write(delta){text+=delta;if(/\n/.test(delta))schedule()}
    function end(){done=true;schedule(true)}
    function schedule(now){
      if(pending){pending.again=true;return}
      const go=()=>{
        const started=performance.now();pending={again:false};
        assemble(text).then(({model:raw,meshes:fresh,ms})=>{
          if(dropped)return;
          for(const m of fresh)meshes.set(m.key,m);
          for(const p of raw.parts){if(!(p.mesh.vertices))p.mesh=meshes.get(p.mesh.key)||stock.get(p.mesh.key);if(p.mesh)meshes.set(p.mesh.key,p.mesh)}
          lighten();
          raw.parts=raw.parts.filter(p=>p.mesh);
          const t=performance.now();
          model=K.complete(raw);handle.timing={worker:ms,complete:performance.now()-t,total:performance.now()-started};
          // New parts arrive with their own moment of birth.
          for(const p of model.parts){if(!born.has(p.id))born.set(p.id,performance.now()/1000);if(!gpu.has(p.mesh.key))gpu.set(p.mesh.key,upload(p.mesh))}
          // The size of the whole is eased, so that the first parts do not jump.
          fitScale??=model.scale;fitCentre??=model.centre;
          const again=pending.again;pending=null;onChange(handle);
          if(again)schedule();else if(done)resolveReady(handle);
        });
      };
      if(now||performance.now()-sentAt>150){sentAt=performance.now();go()}else setTimeout(()=>{if(!pending)go();else pending.again=true},150);
    }
    if(typeof source==='string'){text=source;end()}
    function state(time){return model.motion.state(time)}
    // Which beat holds the stage now, and how strongly each part is in it.
    function beat(time){
      const b=handle.beats;if(!b.length)return null;const loop=handle.loop,t=((time%loop)+loop)%loop;
      const i=b.findLastIndex(x=>x[0]<=t);if(i<0)return null;const next=b[i+1]?.[0]??loop;
      const k=Math.min(1,(t-b[i][0])/.5)*Math.min(1,(next-t)/.5);
      return {index:i,say:b[i][1],part:b[i][2],strength:Math.max(0,k)};
    }
    function normal(){
      const s=model.scale,c=model.centre;
      fitScale+=(s-fitScale)*.08;fitCentre=fitCentre.map((v,i)=>v+(c[i]-v)*.08);
      return M.mul([fitScale,0,0,0,0,fitScale,0,0,0,0,fitScale,0,0,0,0,1],M.move(fitCentre.map(v=>-v)));
    }
    // Part matrices in the thing's own units, for the crowd and for labels.
    function matrices(time,out=new Float32Array(model.parts.length*16)){
      const s=state(time),N=normal();model.parts.forEach((p,i)=>out.set(M.mul(N,s.W.get(p.id)),i*16));return out;
    }
    let pointCache;
    function points(count=16384){
      if(pointCache?.count===count&&pointCache.n===model.parts.length)return pointCache.data;
      pointCache={count,n:model.parts.length,data:K.points(model,count)};return pointCache.data;
    }
    // A visible place on each named part, facing the viewer, never in the cut.
    function anchors(time,toward=[0,0,1]){
      const s=state(time),N=normal(),out=[];
      for(const p of model.parts){
        if(!p.label)continue;
        p.anchorPts??=K.sample(p.mesh,80,7);
        const W=M.mul(N,s.W.get(p.id)),cut=cutFor(p,time);
        let best=null,score=-1e9;const mid=M.point(W,p.anchorPts.reduce((a,q)=>[a[0]+q[0]/80,a[1]+q[1]/80,a[2]+q[2]/80],[0,0,0]));
        for(const q of p.anchorPts){
          const w=M.point(W,q);if(cut&&cut.some(c=>c.removes(w)))continue;
          const d=w[0]*toward[0]+w[1]*toward[1]+w[2]*toward[2],near=Math.hypot(w[0]-mid[0],w[1]-mid[1],w[2]-mid[2]),v=d-near*.6;
          if(v>score){score=v;best=w}
        }
        if(best)out.push({id:p.id,label:p.label,at:best});
      }
      return out;
    }
    // Cuts in the thing's own units at this moment.
    function shown(p){
      if(p.shownN===model.parts.length)return p.isShown;p.shownN=model.parts.length;
      const L=model.spec.loop||12,at=t=>[...model.motion.state(t).W.get(p.id)||[]],a=at(0);
      return p.isShown=!!p.label||model.spec.beats.some(b=>[b[2],b.part].some(n=>n&&(n===p.id||n===p.base)))||[.13,.31,.47,.66,.83].some(k=>at(k*L).some((v,i)=>Math.abs(v-a[i])>1e-3*(i>11?model.size:1)));
    }
    function cutFor(p,time,only){
      const list=only?[only]:model.spec.cuts.filter(c=>!c.parts||c.parts.includes(p.id)||c.parts.includes(p.base));if(!list.length)return null;
      const c=list[0],loop=handle.loop,t=((time%loop)+loop)%loop,open=keyed(c.open,t),s=fitScale??model.scale,centre=fitCentre??model.centre;
      // By default the plane passes through the middle of the parts it opens.
      if(c.middleN!==model.parts.length){c.middle=undefined;c.middleN=model.parts.length}
      c.middle??=(()=>{const ps=model.parts.filter(q=>!c.parts||c.parts.includes(q.id)||c.parts.includes(q.base));let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
        for(const q of ps){const m=q.mesh;for(const x of [m.lo[0],m.hi[0]])for(const y of [m.lo[1],m.hi[1]])for(const z of [m.lo[2],m.hi[2]]){const w=M.point(q.rest,[x,y,z]);lo=lo.map((v,i)=>Math.min(v,w[i]));hi=hi.map((v,i)=>Math.max(v,w[i]))}}
        return ps.length?lo.map((v,i)=>(v+hi[i])/2):model.centre})();
      const through=(c.through||c.middle).map((v,i)=>(v-centre[i])*s),reach=model.size*s*.75;
      const planes=[c.normal,c.wedge].filter(Boolean).map(n=>({n,d:n[0]*through[0]+n[1]*through[1]+n[2]*through[2]+(1-open)*reach}));
      const removes=w=>planes.every(q=>q.n[0]*w[0]+q.n[1]*w[1]+q.n[2]*w[2]>q.d);
      return [{planes,removes,open}];
    }
    function drop(){if(dropped)return;dropped=true;if(model)for(const p of model.parts)uploaded.get(p.mesh.key)?.forget(handle.serial+':'+p.id);for(const u of gpu.values())release(u);gpu.clear();pointCache=null}
    Object.assign(handle,{cutFor,normal,born,shown});
    return handle;
  }
  function keyed(k,t){if(t<=k[0][0])return k[0][1];for(let i=1;i<k.length;i++)if(t<=k[i][0]){const u=Math.min(1,Math.max(0,(t-k[i-1][0])/Math.max(1e-3,k[i][0]-k[i-1][0]))),e=u*u*u*(u*(u*6-15)+10);return k[i-1][1]+(k[i][1]-k[i-1][1])*e}return k.at(-1)[1]}
  // ---- drawing. view/lens/at/turn/fit are the stage's own terms: what is
  // drawn here shares depth with the river and the rest of the stage.
  const identity=[1,0,0,0,1,0,0,0,1];
  function viewOf({view=identity,at=[0,0,-3],turn=identity,fit=1}){
    const V=view,T=turn,dotc=(c,v)=>V[c*3]*v[0]+V[c*3+1]*v[1]+V[c*3+2]*v[2];
    const col=i=>[T[i*3],T[i*3+1],T[i*3+2]].map(v=>v*fit);
    const R=[0,1,2].map(i=>{const c=col(i);return [dotc(0,c),dotc(1,c),dotc(2,c)]});
    return [...R[0],0,...R[1],0,...R[2],0,dotc(0,at),dotc(1,at),dotc(2,at),1];
  }
  // Yaw turns the thing so that we see more of its right side, pitch so that we see it from above.
  const angles=(y,p)=>M.mul(M.turn([1,0,0],p),M.turn([0,1,0],-y));
  function turnOf(h,o){
    if(o.angles)return angles(...o.angles);
    const free=h.model.spec.view||[.45,.3],pic=h.picture?.view||free,r=o.rise??1,e=r*r*(3-2*r);
    return angles(pic[0]+(free[0]-pic[0])*e,pic[1]+(free[1]-pic[1])*e);
  }
  // The outline of the whole at rest, seen from given angles, in the thing's own
  // units: [left, bottom, width, height]. The stage fits it to a box of a photograph.
  function extent(h,ang){
    const R=angles(...ang),N=h.normal(),st=h.state(0);let lo=[1e9,1e9],hi=[-1e9,-1e9];
    for(const p of h.model.parts){p.mapPts??=K.sample(p.mesh,260,3);const W=M.mul(R,M.mul(N,st.W.get(p.id)));for(const q of p.mapPts){const v=M.point(W,q);lo=[Math.min(lo[0],v[0]),Math.min(lo[1],v[1])];hi=[Math.max(hi[0],v[0]),Math.max(hi[1],v[1])]}}
    return [lo[0],lo[1],hi[0]-lo[0],hi[1]-lo[1]];
  }
  // A beat moves the view a little towards its part. The mechanism's own turn:
  // at rise 0 it lies as the photograph shows it, at rise 1 it stands free.
  function leanOf(h,time,o={}){
    const N=h.normal(),st=h.state(time),beat=h.beat(time),focusOn=beat?.part&&beat.strength>0?beat.part:null,quiet=focusOn?beat.strength:0;let lean=M.id();
    if(focusOn){const p=h.model.byId.get(focusOn);if(p){const c=M.point(M.mul(N,st.W.get(p.id)),[(p.mesh.lo[0]+p.mesh.hi[0])/2,(p.mesh.lo[1]+p.mesh.hi[1])/2,(p.mesh.lo[2]+p.mesh.hi[2])/2]),k=1+.05*quiet;lean=M.mul(M.move(c.map(v=>-v*.10*quiet)),[k,0,0,0,0,k,0,0,0,0,k,0,0,0,0,1])}}
    return M.mul(lean,turnOf(h,o));
  }
  function draw(h,o){
    const model=h.model;if(!model||!model.parts.length)return;
    // The stage's own vertex array is given back at the end.
    const keepVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const time=o.time||0,now=performance.now()/1000,S=viewOf(o),N=h.normal(),st=h.state(time),paper=o.paper||0,tone=o.tone?1:0;
    const rim=o.light||[[.55,.42,.30],[.30,.45,.62]],rim1=rim[0],rim2=rim[1]||rim[0],ember=rim[2]||[.9,.7,.4];
    const beat=h.beat(time),focusOn=beat?.part&&beat.strength>0?beat.part:null,quiet=focusOn?beat.strength:0;
    const lean=leanOf(h,time,o);h.lean=lean;
    const SV=M.mul(S,M.mul(lean,N)),px=Math.max(1,gl.getParameter(gl.VIEWPORT)[3]/900);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    // A view that mirrors (the stage's looks along +z with x right) turns which side is front.
    const det=S[0]*(S[5]*S[10]-S[9]*S[6])-S[4]*(S[1]*S[10]-S[9]*S[2])+S[8]*(S[1]*S[6]-S[5]*S[2]);gl.frontFace(det<0?gl.CCW:gl.CW);
    const vh=gl.getParameter(gl.VIEWPORT)[3];
    gl.useProgram(solidP.p);
    gl.uniform2fv(solidP.u('LENS'),o.lens);gl.uniform1f(solidP.u('PAPER'),paper);gl.uniform1f(solidP.u('TONE'),tone);gl.uniform1f(solidP.u('PX'),px);
    gl.uniform3fv(solidP.u('RIM1'),rim1);gl.uniform3fv(solidP.u('RIM2'),rim2);gl.uniform3fv(solidP.u('EMBER'),ember);gl.uniform1f(solidP.u('QUIET'),quiet);
    gl.uniform1f(solidP.u('GRAIN'),16/model.size);gl.uniform1f(solidP.u('UNITS'),60/model.size);gl.uniform1f(solidP.u('WEAVE'),o.weave||0);gl.uniform1f(solidP.u('WAVE'),o.wave||0);
    const show=o.show??1;
    const setCut=(prog,p,MV)=>{
      const c=h.cutFor(p,time);
      if(!c){gl.uniform1i(prog.u('CUTS'),0);return}
      // Planes go to view space: n.v > d removes.
      const P=c[0].planes,L=M.mul(S,lean),inv=M.invert(L);
      const sc=Math.hypot(L[0],L[1],L[2]);
      const toView=q=>{const n=M.dir(L,q.n).map(v=>v/sc),pt=M.point(L,q.n.map(v=>v*q.d));return [...n,n[0]*pt[0]+n[1]*pt[1]+n[2]*pt[2]]};
      gl.uniform1i(prog.u('CUTS'),P.length);gl.uniform4fv(prog.u('CUT1'),toView(P[0]));gl.uniform4fv(prog.u('CUT2'),P[1]?toView(P[1]):[0,0,1,1e9]);
    };
    const draws=[];
    for(const p of model.parts){
      const u=uploaded.get(p.mesh.key);if(!u)continue;
      const MV=M.mul(SV,st.W.get(p.id)),age=now-(h.born.get(p.id)||0),m=materials[p.mat];
      let s=Math.min(show,Math.min(1,Math.max(0,age/1.1)));if(s<=0)continue;
      // A loose part that the cut has left in empty air goes with the cut: the bolts of an opened cover. What moves or
      // is named is what the cut was made to show (the pins of a lock stand before its section), and stays.
      if(!h.shown(p)&&!model.spec.cuts.some(c=>!c.parts||c.parts.includes(p.id)||c.parts.includes(p.base))){
        const c=model.spec.cuts.map(c=>h.cutFor({...p,id:'\u0000',base:'\u0000'},time,c)).find(Boolean),W=M.mul(N,st.W.get(p.id)),m=p.mesh;
        if(c&&[0,1,2,3,4,5,6,7].every(k=>c[0].removes(M.point(W,[k&1?m.hi[0]:m.lo[0],k&2?m.hi[1]:m.lo[1],k&4?m.hi[2]:m.lo[2]]))))continue;
      }
      draws.push({p,u,MV,s,m,vao:u.part(h.serial+':'+p.id,p.ao)});
    }
    // The key light's view of the solids: an orthographic box round the whole.
    const L=M.mul(S,lean),c=M.point(L,[0,0,0]),R=Math.hypot(SV[0],SV[1],SV[2])*model.size*.9,kz=(()=>{const k=[-.42,.78,-.46],l=Math.hypot(...k);return k.map(v=>-v/l)})();
    const kx=(()=>{const x=[kz[2],0,-kz[0]],l=Math.hypot(...x)||1;return x.map(v=>v/l)})(),ky=[kz[1]*kx[2]-kz[2]*kx[1],kz[2]*kx[0]-kz[0]*kx[2],kz[0]*kx[1]-kz[1]*kx[0]];
    const row=(a)=>-(a[0]*c[0]+a[1]*c[1]+a[2]*c[2])/R,LIGHT=[kx[0]/R,ky[0]/R,kz[0]/R,0,kx[1]/R,ky[1]/R,kz[1]/R,0,kx[2]/R,ky[2]/R,kz[2]/R,0,row(kx),row(ky),row(kz),1];
    const keepFb=gl.getParameter(gl.FRAMEBUFFER_BINDING),keepVp=gl.getParameter(gl.VIEWPORT);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFbo);gl.viewport(0,0,1024,1024);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);
    gl.useProgram(depthP.p);gl.uniformMatrix4fv(depthP.u('LIGHT'),false,LIGHT);
    for(const d of draws){if(d.m.glass)continue;gl.uniformMatrix4fv(depthP.u('MV'),false,d.MV);setCut(depthP,d.p,d.MV);gl.bindVertexArray(d.vao);gl.drawElements(gl.TRIANGLES,d.u.count,gl.UNSIGNED_INT,0)}
    gl.bindFramebuffer(gl.FRAMEBUFFER,keepFb);gl.viewport(...keepVp);gl.enable(gl.BLEND);
    gl.useProgram(solidP.p);gl.uniformMatrix4fv(solidP.u('LIGHT'),false,LIGHT);gl.uniform1f(solidP.u('SOFT'),2*R/1024);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.uniform1i(solidP.u('SHADOW'),7);gl.activeTexture(gl.TEXTURE0);
    gl.vertexAttrib1f(2,1);
    const one=({p,u,MV,s,m,vao})=>{
      gl.uniformMatrix4fv(solidP.u('MV'),false,MV);
      gl.uniform3fv(solidP.u('BASE'),colourOf(p));gl.uniform4fv(solidP.u('MAT'),[m.metal,m.rough,m.aniso,0]);gl.uniform1i(solidP.u('KIND'),m.kind||0);
      const ax=M.dir(MV,[0,0,1]),l=Math.hypot(...ax)||1;gl.uniform3fv(solidP.u('AXIS'),ax.map(v=>v/l));gl.uniform3fv(solidP.u('CENTRE'),M.point(MV,[0,0,0]));
      gl.uniform1f(solidP.u('SHOW'),s);gl.uniform1f(solidP.u('FOCUS'),focusOn&&(p.id===focusOn||p.base===focusOn)?quiet:0);
      setCut(solidP,p,MV);
      gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,u.count,gl.UNSIGNED_INT,0);
    };
    for(const d of draws)if(!d.m.glass)one(d);
    // Lines where surfaces fold, a shade darker than the parts, or ink on paper.
    gl.useProgram(lineP.p);gl.uniform2fv(lineP.u('LENS'),o.lens);gl.uniform1f(lineP.u('GRAIN'),16/model.size);gl.uniform1f(lineP.u('QUIET'),quiet);
    for(const d of draws){
      // Lines of an opened part would show its far side through the section: the section reads by itself.
      if(!d.u.lines||h.cutFor(d.p,time))continue;
      const c=colourOf(d.p),k=paper?.05:.16;
      gl.uniformMatrix4fv(lineP.u('MV'),false,d.MV);gl.uniform1f(lineP.u('SHOW'),d.s);gl.uniform1f(lineP.u('FOCUS'),focusOn&&(d.p.id===focusOn||d.p.base===focusOn)?quiet:0);
      gl.uniform4fv(lineP.u('INK'),[...c.map(v=>v*k+(paper?.02:.004)),paper?.55:.62]);
      setCut(lineP,d.p,d.MV);gl.bindVertexArray(d.u.la);gl.drawArrays(gl.LINES,0,d.u.lines);
    }
    // Grains, then glass over everything, without writing depth.
    drawGrains(h,o,SV,time,paper,tone,rim1,vh);
    gl.useProgram(solidP.p);gl.depthMask(false);
    for(const d of draws)if(d.m.glass)one(d);
    gl.depthMask(true);gl.bindVertexArray(keepVao);gl.frontFace(gl.CCW);
    h.last={S,SV,time,lens:o.lens};
  }
  function drawGrains(h,o,SV,time,paper,tone,rim1,vh){
    const model=h.model;if(!model.spec.streams.length)return;
    gl.useProgram(grainP.p);gl.uniform2fv(grainP.u('LENS'),o.lens);gl.uniformMatrix4fv(grainP.u('MV'),false,SV);
    const unit=Math.hypot(SV[0],SV[1],SV[2]);gl.uniform1f(grainP.u('UNIT'),unit);gl.uniform1f(grainP.u('PXU'),vh*o.lens[1]/2);
    gl.uniform1f(grainP.u('PAPER'),paper);gl.uniform1f(grainP.u('TONE'),tone);gl.uniform3fv(grainP.u('RIM1'),rim1);
    gl.bindVertexArray(grainVao);gl.bindBuffer(gl.ARRAY_BUFFER,grainBuffer);
    for(const s of model.spec.streams){
      const g=K.grains(s,time,model.spec.loop),n=Math.min(g.length,8192);if(!n)continue;
      for(let i=0;i<n;i++){const q=g[i];grainData.set([q.p[0],q.p[1],q.p[2],q.size,...q.color,Math.min(.999,q.fade*(o.show??1))+q.shape*2],i*8)}
      gl.bufferData(gl.ARRAY_BUFFER,grainData.subarray(0,n*8),gl.STREAM_DRAW);
      gl.drawArrays(gl.POINTS,0,n);
    }
  }
  // ---- names beside the parts, with leader lines that cross no other body
  function labels(h,{width,height,project,limit=5}){
    if(!h.model||!h.last)return [];
    const time=h.last.time;
    // A coarse map of the screen: which part is nearest in each cell. Only a
    // part that is itself seen somewhere gets a name, anchored where it is seen.
    const cell=Math.max(6,Math.round(Math.min(width,height)/72)),cols=Math.ceil(width/cell),rows=Math.ceil(height/cell),owner=new Int16Array(cols*rows).fill(-1),near=new Float32Array(cols*rows).fill(1e9);
    const st=h.state(time),N=h.normal(),lean=h.lean||M.id(),seen=[];let lo=[1e9,1e9],hi=[-1e9,-1e9];
    const area=h.model.parts.reduce((a,p)=>a+p.mesh.total,0)||1;
    h.model.parts.forEach((p,i)=>{p.mapPts??=K.sample(p.mesh,Math.round(Math.min(3000,Math.max(160,9000*p.mesh.total/area))),3);const W=M.mul(N,st.W.get(p.id)),cut=h.cutFor(p,time),list=[];
      for(const q of p.mapPts){const w=M.point(W,q);if(cut&&cut[0].removes(w))continue;const s=project(M.point(lean,w));if(!s)continue;list.push(s);
        lo=[Math.min(lo[0],s[0]),Math.min(lo[1],s[1])];hi=[Math.max(hi[0],s[0]),Math.max(hi[1],s[1])];
        const x=Math.floor(s[0]/cell),y=Math.floor(s[1]/cell);for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=cols||Y>=rows)continue;const k=Y*cols+X,d=s[2]+(Math.abs(dx)+Math.abs(dy))*.01;if(d<near[k]){near[k]=d;owner[k]=i}}}
      seen.push(list)});
    // At most five names: the part of the present beat first, then the most visible.
    const beat=h.beat(time),now=beat?.part,list=[];
    h.model.parts.forEach((p,i)=>{
      if(!p.label)return;
      const mine=seen[i].filter(s=>{const x=Math.floor(s[0]/cell),y=Math.floor(s[1]/cell);return x>=0&&y>=0&&x<cols&&y<rows&&owner[y*cols+x]===i});
      if(mine.length<4)return;
      const c=mine.reduce((a,s)=>[a[0]+s[0]/mine.length,a[1]+s[1]/mine.length],[0,0]),s=mine.reduce((b,q)=>Math.hypot(q[0]-c[0],q[1]-c[1])<Math.hypot(b[0]-c[0],b[1]-c[1])?q:b);
      list.push({p,i,s,weight:(p.id===now||p.base===now?1e6:0)+mine.length});
    });
    list.sort((a,b)=>b.weight-a.weight);
    const out=[];
    for(const {p,i,s} of list.slice(0,limit)){
      // The side whose straight leader crosses the fewest other bodies.
      let best=null,cost=1e9;
      for(const side of [-1,1]){
        const room=p.label.length*7.5+14,x=Math.min(width-room,Math.max(room,side<0?lo[0]-28:hi[0]+28)),y=s[1];
        let hit=0;const steps=Math.ceil(Math.hypot(x-s[0],y-s[1])/(cell*.5));
        for(let j=2;j<steps;j++){const X=Math.floor((s[0]+(x-s[0])*j/steps)/cell),Y=Math.floor((s[1]+(y-s[1])*j/steps)/cell);const g=owner[Y*cols+X];if(g>=0&&g!==i)hit++}
        const v=hit*100+Math.abs(x-s[0])*.05+(side>0?0:1);if(v<cost){cost=v;best={side,x}}
      }
      out.push({id:p.id,text:p.label,anchor:s,at:[best.x,s[1]],side:best.side,crossing:Math.floor(cost/100),now:p.id===now||p.base===now});
    }
    // In each column names keep the order of their anchors, apart by a line,
    // and leaders that would still cross swap places.
    const cross=(a,b,c,d)=>{const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0};
    for(const side of [-1,1]){
      const col=out.filter(l=>l.side===side).sort((a,b)=>a.anchor[1]-b.anchor[1]);
      for(let k=0;k<col.length;k++)col[k].at[1]=Math.max(col[k].anchor[1],k?col[k-1].at[1]+22:24);
      const over=col.length?col.at(-1).at[1]-(height-24):0;if(over>0)for(const l of col)l.at[1]-=over;
      for(let pass=0;pass<4;pass++)for(let a=0;a<col.length;a++)for(let b=a+1;b<col.length;b++)if(cross(col[a].anchor,col[a].at,col[b].anchor,col[b].at)){const y=col[a].at[1];col[a].at[1]=col[b].at[1];col[b].at[1]=y}
    }
    return out;
  }
  // ---- a camera of its own, for pictures off the stage
  function camera({yaw=.5,pitch=.32,distance=3.4,aspect=1,fov=34}={}){
    const t=Math.tan(fov*Math.PI/360),cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    // The thing turns; the camera looks along -z as the stage does.
    return {view:[1,0,0,0,1,0,0,0,-1],lens:[1/(t*aspect),1/t],at:[0,0,-distance],turn:identity,fit:1,angles:[yaw,pitch]};
  }
  function project(o,w,h){
    return v=>{const V=o.view,T=o.turn||identity,p=[0,1,2].map(i=>o.at[i]+(T[i]*v[0]+T[3+i]*v[1]+T[6+i]*v[2])*o.fit),x=V[0]*p[0]+V[1]*p[1]+V[2]*p[2],y=V[3]*p[0]+V[4]*p[1]+V[5]*p[2],z=V[6]*p[0]+V[7]*p[1]+V[8]*p[2];
      if(z<.05)return null;return [(x/z*o.lens[0]*.5+.5)*w,(.5-y/z*o.lens[1]*.5)*h,z]};
  }
  // Several small pictures in one: views and moments for a model to judge.
  async function snapshot(h,{size=512,shots=[{yaw:.6,pitch:.35,time:0},{yaw:.6,pitch:.35,time:3,cut:true}],names=true,ground=[.11,.115,.125],cols:across=2}={}){
    await h.ready;
    const cols=Math.min(across,shots.length),rows=Math.ceil(shots.length/cols),W=size*cols,H=size*rows;
    const fbo=gl.createFramebuffer(),tex=gl.createTexture(),depth=gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    gl.clearColor(...ground,1);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const all=[];const cuts=h.model.spec.cuts;
    for(const [i,s] of shots.entries()){
      const x=(i%cols)*size,y=(rows-1-Math.floor(i/cols))*size;gl.viewport(x,y,size,size);gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,size,size);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);
      const cam=camera({yaw:s.yaw,pitch:s.pitch,distance:s.distance||5});
      // A shot without the cut shows the closed outside.
      const keep=h.model.spec.cuts;h.model.spec.cuts=s.cut===false?[]:s.cut===true&&!keep.length?[{parts:null,normal:[0,0,1],wedge:null,through:null,open:[[0,1]]}]:keep;
      h.born.forEach((v,k)=>h.born.set(k,-1e6));
      draw(h,{...cam,time:s.time,show:1,tone:true,light:[[.75,.55,.38],[.42,.58,.78]],paper:s.paper||0});
      if(names)all.push({i,x:(i%cols)*size,y:Math.floor(i/cols)*size,list:labels(h,{width:size,height:size,project:project(cam,size,size)}),s});
      h.model.spec.cuts=keep;
    }
    const px=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteTexture(tex);gl.deleteRenderbuffer(depth);
    const c=new OffscreenCanvas(W,H),x=c.getContext('2d'),img=x.createImageData(W,H);
    for(let r=0;r<H;r++)img.data.set(px.subarray((H-1-r)*W*4,(H-r)*W*4),r*W*4);
    x.putImageData(img,0,0);
    x.font='600 13px system-ui,sans-serif';x.lineWidth=1;
    for(const {x:ox,y:oy,list,s} of all){
      x.fillStyle='rgba(255,255,255,.55)';x.fillText((s.cut?'cut open, ':'')+'t = '+s.time.toFixed(1)+' s',ox+10,oy+20);
      for(const l of list){
        x.strokeStyle='rgba(255,255,255,.6)';x.beginPath();x.moveTo(ox+l.anchor[0],oy+l.anchor[1]);x.lineTo(ox+l.at[0],oy+l.at[1]);x.stroke();
        x.fillStyle='#fff';x.beginPath();x.arc(ox+l.anchor[0],oy+l.anchor[1],2.2,0,TAU);x.fill();
        x.textAlign=l.side<0?'right':'left';x.fillText(l.text,ox+l.at[0]+(l.side<0?-4:4),oy+l.at[1]+4);x.textAlign='left';
      }
    }
    return c.convertToBlob({type:'image/png'});
  }
  // A shape for the crowd: grains on the surfaces that follow the moving parts.
  // What a cut has taken away stays as a faint ghost of grains, and while a part
  // is spoken about, a share of the crowd streams to it.
  function crowd(h,time){
    const model=h.model;if(!model||!model.parts.length)return null;
    const parts=model.parts,n=parts.length,count=16384;let c=h.crowd;
    const make=(w,hh,data)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,hh,0,gl.RGBA,gl.FLOAT,data);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);return t};
    if(!c||c.n!==n){
      c?.drop();const data=h.points(count),from=new Int32Array(n).fill(-1),many=new Int32Array(n);
      for(let i=0;i<count;i++){const k=data[i*8+3];if(from[k]<0)from[k]=i;many[k]++}
      const points=make(256,count*2/256,data),rows=make(7,n,null);
      c=h.crowd={n,count,from,many,points,rows,data:new Float32Array(n*28),flow:{part:null,k:0,at:time},drop(){gl.deleteTexture(points);gl.deleteTexture(rows)}};
    }
    const N=h.normal(),st=h.state(time),beat=h.beat(time),want=beat?.part||null,f=c.flow,dt=Math.min(.1,Math.abs(time-f.at));f.at=time;
    // The grains return before they gather at another part.
    if(f.part===want&&want)f.k=Math.min(1,f.k+dt/1.5);else{f.k=Math.max(0,f.k-dt/.9);if(!f.k)f.part=want}
    let start=0,long=0;
    parts.forEach((p,i)=>{
      const on=f.part&&(p.id===f.part||p.base===f.part),cut=h.cutFor(p,time)?.[0].planes;
      if(on&&c.many[i]){if(!long)start=c.from[i];if(start+long===c.from[i])long+=c.many[i]}
      c.data.set(M.mul(N,st.W.get(p.id)),i*28);
      c.data.set([...colourOf(p).map(v=>v*v*1.1+.02),on?1:0],i*28+16);
      c.data.set(cut?[...cut[0].n,cut[0].d]:[0,0,0,1],i*28+20);c.data.set(cut?.[1]?[...cut[1].n,cut[1].d]:[0,0,0,-1],i*28+24);
    });
    gl.bindTexture(gl.TEXTURE_2D,c.rows);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,7,n,gl.RGBA,gl.FLOAT,c.data);
    return {points:c.points,rows:c.rows,count,unit:60/model.size,lean:leanOf(h,time,{rise:1}),focus:[start,long,long?f.k:0]};
  }
  const crowdShape=L=>`uniform sampler2D MPTS${L},MMAT${L};uniform float MCOUNT${L},MUNIT${L},MWEAVE${L};uniform mat4 MLEAN${L};uniform vec3 MFOC${L};vec3 hue${L}=vec3(0.);
vec4 grain${L}(int i,float a,float h,out vec3 own){
  ivec2 t=ivec2((i*2)%256,(i*2)/256);vec4 q=texelFetch(MPTS${L},t,0);int k=int(q.w+.5);
  mat4 m=mat4(texelFetch(MMAT${L},ivec2(0,k),0),texelFetch(MMAT${L},ivec2(1,k),0),texelFetch(MMAT${L},ivec2(2,k),0),texelFetch(MMAT${L},ivec2(3,k),0));
  vec4 look=texelFetch(MMAT${L},ivec2(4,k),0),c1=texelFetch(MMAT${L},ivec2(5,k),0),c2=texelFetch(MMAT${L},ivec2(6,k),0);
  vec3 w=(m*vec4(q.xyz,1.)).xyz,nn=normalize(mat3(m)*texelFetch(MPTS${L},t+ivec2(1,0),0).xyz+1e-6);own=look.rgb;
  bool gone=dot(c1.xyz,w)>c1.w&&dot(c2.xyz,w)>c2.w;vec3 l=q.xyz*MUNIT${L};float tide=.5+.5*sin(l.y*.13-TIME*.5+1.8*sin(l.x*.11)+1.8*sin(l.z*.13));tide=smoothstep(.5,.95,tide)*MWEAVE${L};
  float away=gone?.012+.10*h*h*(1.+.4*sin(TIME*.8+h*60.)):.005+(.09*pow(h,7.)+tide*.11*h*h)*(1.+.5*sin(TIME*1.1+h*80.));
  return vec4((MLEAN${L}*vec4(w+nn*away,1.)).xyz,gone?(h<.5?.34:0.):min(1.,mix(.55+.4*tide,1.,look.w))*(.55+.45*a));}
vec4 S${L}(float a,float b,uint n){
  // Ribbons of the river wind round the machine, behind it and before it.
  if(MODE==1){
    float band=floor(b*3.),f=fract(b*3.),turn=a*6.28319+TIME*(.17+.05*band)*(band==1.?-1.:1.)+band*2.1;
    float R=.98+.34*f+.08*sin(a*18.85+TIME*.7+f*5.),y=(band-1.)*.60+.17*sin(a*12.566-TIME*.6+band*1.7+f*2.6)+(f-.5)*.20;
    vec3 p=vec3(cos(turn)*R,y,sin(turn)*R*.8);hue${L}=mix(TONE${L}[1],TONE${L}[3],f);
    return vec4(p,(.07+.36*smoothstep(.5,-.6,p.z))*smoothstep(0.,.1,f)*smoothstep(1.,.85,f)*MWEAVE${L}*1.5);
  }
  if(MCOUNT${L}<1.)return vec4(cos(b*6.283)*(2.2+3.*a),sin(b*6.283)*(1.6+2.*a),-4.+8.*hash(n*3u+1u),.12);
  float h=hash(n*13u+5u);vec3 own,its;vec4 p=grain${L}(int(min(floor(b*MCOUNT${L}),MCOUNT${L}-1.)),a,h,own);
  float e=h<.46?smoothstep(h*1.25,h*1.25+.42,MFOC${L}.z):0.;
  if(e>0.){vec4 q=grain${L}(int(MFOC${L}.x+floor(fract(b*7919.+a*31.)*MFOC${L}.y)),a,h*.6,its);q.w=q.w<.4?q.w*.45:max(q.w,.75);
    p=mix(p,q,e);p.xyz+=swirl(p.xyz*2.3+float(n%97u)*.05,TIME*.7)*.30*sin(3.14159*e);own=mix(own,its,e);}
  hue${L}=own;return p;}
vec3 C${L}(float a,float b,float c){return mix(hue${L},TONE${L}[2],.22+.25*a)*(.22+1.15*c);}`;
  function close(){for(const u of [...uploaded.values()])u.drop();gl.deleteTexture(shadowTex);gl.deleteFramebuffer(shadowFbo);worker?.terminate();worker=null;gl.deleteBuffer(grainBuffer);gl.deleteVertexArray(grainVao);for(const p of [solidP,lineP,grainP])gl.deleteProgram(p.p)}
  return {prepare,draw,labels,camera,project,snapshot,crowd,crowdShape,close,extent,angles,get uploaded(){return uploaded.size},get stocked(){return stocked}};
}
if(typeof window!=='undefined')window.makeMechanisms=makeMechanisms;
