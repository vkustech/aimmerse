'use strict';
// Free solid things on the stage. A builder model wrote each one as a signed distance field; here it is marched
// pixel by pixel as a real surface in the stage's own space, lit by the stage's wandering light, and given true
// depth, so it passes behind and in front of the stage's other bodies as they do. The stage decides everything
// else: where the thing stands, how it turns, its clock, the camera and the theme. Nothing here runs by itself.
function makeSolids(gl,{library}){
  const quick=gl.getExtension('KHR_parallel_shader_compile');
  const head=`#version 300 es
precision highp float;precision highp int;
`;
  // A square that covers the thing's bounding sphere as the eye sees it: a plane through the sphere's centre, facing
  // the eye, as large as the cone that touches the sphere. Close to the sphere, or inside it, the whole screen.
  // When it probes where its named parts can be seen, it covers the whole of a tiny target instead.
  const vertex=head+`uniform mat3 VIEW;uniform vec2 LENS;uniform vec3 AT;uniform float FIT,SIZE;uniform int PROBE;
out vec3 ray;
void main(){
  vec2 o=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);
  if(PROBE>0){ray=vec3(0.,0.,1.);gl_Position=vec4(o,0.,1.);return;}
  vec3 c=AT*VIEW;float r=SIZE*FIT*1.03,d=length(c);
  if(c.z<r*1.2){ray=vec3(o/LENS,1.);gl_Position=vec4(o,0.,1.);return;}
  vec3 f=c/d,x=normalize(cross(abs(f.y)>.99?vec3(1.,0.,0.):vec3(0.,1.,0.),f)),y=cross(f,x),v=c+(x*o.x+y*o.y)*(r*d/sqrt(d*d-r*r));
  ray=v;gl_Position=vec4(v.xy*LENS,(v.z-.05)*1.002-.05,v.z);
}`;
  // What every scene program is given: the stage's camera and the thing's place, its clock, its materials.
  const before=head+`in vec3 ray;out vec4 color;
uniform mat3 VIEW,TURN,UNTURN;uniform vec3 AT,RIM;uniform float PXU,FIT,SIZE,T,L,TIME,SHOW,QUALITY,PAPER,ANG;
uniform vec3 MC[8],MM[8],PARTS[8];uniform int NM,PROBE,PAINT;uniform vec4 BOX;uniform sampler2D PIC;
`;
  // The marcher. Its own names begin with _, which scene programs may not use, so the two never collide.
  // _cut is the rising plane that builds the thing from the ground up as it arrives, and takes it down as it leaves.
  const after=`
float _cut;
vec2 _at(vec3 p){vec2 h=map(ANG!=0.?rotY(p,ANG):p);h.x=max(h.x,p.y-_cut);return h;}
// The surface's normal from four taps at the corners of a tetrahedron.
vec3 _normal(vec3 p,float e){vec2 k=vec2(1.,-1.)*.5773*e;return normalize(k.xyy*_at(p+k.xyy).x+k.yyx*_at(p+k.yyx).x+k.yxy*_at(p+k.yxy).x+k.xxx*_at(p+k.xxx).x);}
// A soft shadow towards the light: how nearly the way to it passes the thing.
float _shadow(vec3 p,vec3 l,int n){float s=1.,t=.02*SIZE;for(int i=0;i<12;i++){if(i>=n)break;float h=_at(p+l*t).x;s=min(s,8.*h/t);t+=clamp(h,.01*SIZE,.2*SIZE);if(s<.02||t>2.*SIZE)break;}s=clamp(s,0.,1.);return s*s*(3.-2.*s);}
// How much of the open air a point sees, from a few taps along its normal.
float _occlusion(vec3 p,vec3 n,int taps){float o=0.,w=1.;for(int i=1;i<=4;i++){if(i>taps)break;float h=.05*SIZE*float(i);o+=(h-_at(p+n*h).x)*w;w*=.6;}return clamp(1.-o/(.12*SIZE),0.,1.);}
float _hash(uvec2 u){uint n=u.x*1973u+u.y*9277u;n=(n<<13u)^n;n=n*(n*n*15731u+789221u)+1376312589u;return float(n&0x7fffffffu)/2147483647.;}
// Whether the way from the eye to a named part is free: the part's label is shown only while its part can be seen.
float _seen(vec3 ro,vec3 q){
  vec3 d=q-ro;float len=length(d),t=0.,end=len-.12*SIZE;d/=len;
  float b=dot(ro,d),h=b*b-dot(ro,ro)+SIZE*SIZE;if(h>0.)t=max(t,-b-sqrt(h));
  for(int i=0;i<64;i++){if(t>=end)return 1.;float s=_at(ro+d*t).x;if(s<.002*SIZE)return 0.;t+=s*.9;}
  return 1.;
}
void main(){
  if(PROBE>0){_cut=2.*SIZE;int i=int(gl_FragCoord.x);color=vec4(_seen(UNTURN*(-AT)/FIT,PARTS[min(i,7)]),0.,0.,1.);gl_FragDepth=0.;return;}
  if(SHOW<=.001)discard;
  _cut=mix(-1.04,1.04,SHOW)*SIZE;
  // The eye and the ray in the thing's own space, where the program draws it.
  vec3 ro=UNTURN*(-AT)/FIT,rd=normalize(UNTURN*(VIEW*normalize(ray)));
  float b=dot(ro,rd),h=b*b-dot(ro,ro)+SIZE*SIZE;if(h<0.)discard;
  h=sqrt(h);float t=max(-b-h,0.),far=-b+h;if(far<=0.)discard;
  float px=1./PXU,q=clamp((QUALITY-.5)*2.,0.,1.);int steps=int(mix(36.,72.,q));
  // The first step is shortened by a different amount in each pixel, never past the nearest surface, so that rays
  // that run out of steps do not end in bands.
  t+=_hash(uvec2(gl_FragCoord.xy))*min(abs(_at(ro+rd*t).x),.03*SIZE);
  // Sphere tracing with steps a little longer than safe; when two steps no longer overlap, one step back, then safe.
  // Written fields are rarely exact, so every distance is trusted only to nine tenths.
  float best=1e9,bestT=t,lastR=0.,lastStep=0.,om=1.2;bool hit=false,spent=true;
  for(int i=0;i<72;i++){
    if(i>=steps)break;
    if(t>far){spent=false;break;}
    float d=_at(ro+rd*t).x*.9,r=abs(d),foot=max(t,1e-3)*px;
    if(om>1.&&r+lastR<lastStep){t+=lastR-lastStep;lastStep=lastR;om=1.;continue;}
    if(r/foot<best){best=r/foot;bestT=t;}
    if(d<foot*.5){hit=true;bestT=t;break;}
    lastR=r;lastStep=d*om;t+=lastStep;
  }
  // The silhouette is smooth: a ray that passed within a pixel of the surface covers that pixel in part.
  float a=hit?1.:clamp(1.5-best,0.,1.);
  if(!hit&&spent&&best<4.)a=1.;
  a*=smoothstep(0.,.04,SHOW);
  if(a<.004)discard;
  vec3 p=ro+rd*bestT;float foot=max(bestT,1e-3)*px;
  int m=clamp(int(_at(p).y+.5),0,NM-1);
  vec3 n=_normal(p,max(foot*.7,.0005*SIZE)),own=MC[m],mm=MM[m];
  // A rebuilt picture is painted on: the picture projected straight along z onto the thing as it stands unturned, its
  // own colour where the surface faces the front, the material's colour where it turns away, on the sides and the
  // back, so nothing is smeared round the edges and the back is never a mirror of the front. Sampled at the size of
  // the pixel's footprint, so it is neither blurred nor shimmering.
  float pw=0.;
  if(((PAINT>>m)&1)==1){
    vec3 q=ANG!=0.?rotY(p,ANG):p,nq=ANG!=0.?rotY(n,ANG):n;
    vec2 uv=vec2((q.x-BOX.x)/(BOX.z-BOX.x),(BOX.w-q.y)/(BOX.w-BOX.y)),inner=min(uv,1.-uv);
    pw=smoothstep(.05,.35,nq.z)*smoothstep(0.,.004,min(inner.x,inner.y));
    if(pw>0.){float lod=log2(max(1.,foot*float(textureSize(PIC,0).x)/(BOX.z-BOX.x)));own=mix(own,textureLod(PIC,clamp(uv,0.,1.),lod).rgb,pw);}
  }
  vec3 base=own*own;
  // The stage's key light, which wanders slowly, from the viewer's side.
  vec3 l=normalize(UNTURN*(VIEW*vec3(sin(TIME*.35)*.8,.6,-.75))),e=-rd,hv=normalize(l+e);
  float shade=QUALITY<.7?1.:_shadow(p+n*max(foot*2.,.004*SIZE),l,12),ao=_occlusion(p,n,QUALITY<.7?2:4);
  float gloss=mm.x,metal=mm.y,glow=mm.z,lit=max(dot(n,l),0.)*shade,sky=.3+.35*(1.+n.y),rim=pow(1.-max(dot(n,e),0.),3.);
  float spec=pow(max(dot(n,hv),0.),mix(6.,220.,gloss*gloss))*mix(.05,1.6,gloss)*shade*step(0.,dot(n,l));
  // Metal tints its highlight with its own colour and mirrors a soft studio; other things keep a white highlight.
  vec3 tint=mix(vec3(1.),base*2.+.04,metal);
  vec3 c=base*(1.-.8*metal)*(lit*1.1+sky*ao*mix(.14,.34,PAPER))+tint*spec+tint*metal*ao*(.12+.18*smoothstep(-.2,.8,reflect(rd,n).y));
  // Where the picture is painted the light is gentle: the drawing keeps most of its own tones (about two thirds of
  // its brightness everywhere, the light adding at most half again), so it stays itself and still shows its volume.
  c=mix(c,base*(.62+.5*lit)*mix(.8,1.,ao)+tint*spec*.4,pw*.85);
  // On the dark stage the edges catch the light of the place, as the stage's other bodies do; on paper the thing
  // keeps only its own colours.
  c+=mix(base,RIM,.6)*rim*ao*.75*(1.-PAPER)*(1.-.6*pw);
  // What glows is its own light, unlit: hottest where it faces the eye, thinning and reddening towards its edges, as
  // a flame or a glowing filament does; its edges let what is behind shine through.
  float face=max(dot(n,e),0.);
  c=mix(c,own*(.55+.9*face)+vec3(1.,.95,.85)*pow(face,5.)*.5*(1.-PAPER),glow);
  a*=mix(1.,smoothstep(0.,.6,face),glow*.75);
  // Where the rising plane cuts, a thin bright line, as if the thing were being drawn there.
  float edge=smoothstep(.014*SIZE,0.,abs(p.y-_cut))*(1.-step(.999,SHOW));
  c=mix(c,mix(RIM*.8+.45,base*.25,PAPER),edge*.85);
  color=vec4(c*a,a);
  // Depth exactly as the stage's other solid bodies have it.
  vec3 w=AT+TURN*(p*FIT);float z=max((w*VIEW).z,.06);
  gl_FragDepth=clamp((((z-.05)*1.002-.05)/z)*.5+.5,0.,1.);
}`;
  const shared=gl.createShader(gl.VERTEX_SHADER);gl.shaderSource(shared,vertex);gl.compileShader(shared);
  // Compiler messages count lines of the whole shader; the builder only knows its own program.
  const offset=(before+library+'\n').split('\n').length-1;
  const own=log=>log.replace(/\b0:(\d+):/g,(all,n)=>+n>offset?'line '+(n-offset)+' of the program:':all);
  const hexes=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  // The inverse of the thing's turn, which the stage may give a little off a pure rotation.
  function inverse(m){
    const a=m.slice(0,3),b=m.slice(3,6),c=m.slice(6,9),x=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const r=[x(b,c),x(c,a),x(a,b)],det=a[0]*r[0][0]+a[1]*r[0][1]+a[2]*r[0][2]||1e-9,out=new Array(9);
    for(let j=0;j<3;j++)for(let i=0;i<3;i++)out[j*3+i]=r[i][j]/det;
    return out;
  }
  // One program per scene, shared by every thing made of it: the page may ask for a scene before it is shown, so that
  // it is compiled by the time it arrives. It compiles on another thread where the browser can; the stage asks whether
  // it is ready and never waits for it. A program that fails says why, in the builder's own line numbers.
  const programs=new Map();
  function compiled(code){
    let p=programs.get(code);if(p){p.users++;return p}
    const program=gl.createProgram();let fragment=gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragment,before+library+'\n'+code+'\n'+after);gl.compileShader(fragment);
    gl.attachShader(program,shared);gl.attachShader(program,fragment);gl.linkProgram(program);
    const places={};
    p={program,users:1,state:undefined,error:null,warm:false,at:name=>name in places?places[name]:places[name]=gl.getUniformLocation(program,name),
      poll(){
        if(p.state!==undefined)return p.state;
        if(quick&&!gl.getProgramParameter(program,quick.COMPLETION_STATUS_KHR))return undefined;
        p.state=!!gl.getProgramParameter(program,gl.LINK_STATUS);
        if(!p.state)p.error=own(gl.getShaderInfoLog(fragment)||gl.getShaderInfoLog(shared)||gl.getProgramInfoLog(program)||'the program did not link').trim().slice(0,400);
        gl.detachShader(program,fragment);gl.deleteShader(fragment);fragment=null;
        return p.state;
      },
      release(){if(--p.users>0)return;programs.delete(code);if(fragment){gl.detachShader(program,fragment);gl.deleteShader(fragment);fragment=null}gl.deleteProgram(program);if(p.state===undefined)p.state=false;p.error??='dropped'}};
    programs.set(code,p);return p;
  }
  function prepare(scene){
    const p=compiled(scene.code),mats=scene.materials.slice(0,8),MC=new Float32Array(24),MM=new Float32Array(24);
    mats.forEach(([,colour,gloss,metal,glow],i)=>{MC.set(hexes(colour),i*3);MM.set([gloss,metal,glow],i*3)});
    let gone=false;
    return {scene,MC,MM,count:Math.max(1,mats.length),get program(){return p.program},at:p.at,
      // True once it can be drawn.
      get ready(){return !gone&&p.poll()===true},
      // {error} once it has failed, null while it compiles or when it works.
      get failed(){return gone?{error:'dropped'}:p.poll()===false?{error:p.error}:null},
      // Whether its first draw, in which the driver finishes the program, is still to come.
      get cold(){return !p.warm},set cold(v){p.warm=!v},
      release(){if(!gone){gone=true;p.release()}}};
  }
  // Where a named part is at a moment, in the thing's own space: a thing that spins carries its labels round.
  // How far the thing is turned about y at a moment: whole turns (spin) and a slow rocking to and fro (sway, up to
  // 28 degrees each way), both closing with the loop. The field, the paint and the labels all turn by this.
  const angleOf=(s,L)=>2*Math.PI*(s.spin||0)*L+.49*(s.sway||0)*Math.sin(2*Math.PI*L);
  function partsAt(thing,time){
    const s=thing.scene,L=(((time%s.loop)+s.loop)%s.loop)/s.loop,a=angleOf(s,L),c=Math.cos(a),n=Math.sin(a);
    return s.parts.map(([label,[x,y,z]])=>({label,at:[c*x+n*z,y,c*z-n*x]}));
  }
  // One frame of one thing. frame: view (the stage's 3x3 basis), lens, pxu, at (the thing's place from the eye),
  // turn (its three axes), fit (its scale), time (seconds it has lived), clock (the stage's own, for the light),
  // show (0..1, arriving or leaving), quality (0.5..1), paper (0 or 1), rim (the light its edges catch), picture (the
// texture of the picture it rebuilds, if any).
  function draw(thing,f){
    if(!thing?.ready||!(f.show>.001))return false;
    set(thing,f);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,6);
    gl.depthMask(false);gl.disable(gl.DEPTH_TEST);thing.cold=false;
    return true;
  }
  // One white pixel for a thing that rebuilds no picture.
  let none=null;
  const blank=()=>{
    if(none)return none;
    none=gl.createTexture();gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,none);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    return none;
  };
  function set(thing,f){
    const s=thing.scene,u=thing.at,loop=s.loop,T=((f.time%loop)+loop)%loop;
    gl.useProgram(thing.program);
    gl.uniformMatrix3fv(u('VIEW'),false,f.view);gl.uniformMatrix3fv(u('TURN'),false,f.turn);gl.uniformMatrix3fv(u('UNTURN'),false,inverse(f.turn));
    gl.uniform2fv(u('LENS'),f.lens);gl.uniform3fv(u('AT'),f.at);gl.uniform3fv(u('RIM'),f.rim||[.5,.55,.65]);
    gl.uniform1f(u('PXU'),f.pxu);gl.uniform1f(u('FIT'),f.fit);gl.uniform1f(u('SIZE'),s.size);gl.uniform1f(u('T'),T);gl.uniform1f(u('L'),T/loop);gl.uniform1f(u('ANG'),angleOf(s,T/loop));
    gl.uniform1f(u('TIME'),f.clock||0);gl.uniform1f(u('SHOW'),Math.min(1,f.show));gl.uniform1f(u('QUALITY'),Math.min(1,Math.max(.5,f.quality??1)));gl.uniform1f(u('PAPER'),f.paper||0);
    gl.uniform3fv(u('MC[0]'),thing.MC);gl.uniform3fv(u('MM[0]'),thing.MM);gl.uniform1i(u('NM'),thing.count);
    // The picture it rebuilds, when the stage has it: on a unit of its own, so nothing of the stage's is disturbed.
    const pic=s.picture&&f.picture;
    gl.uniform1i(u('PAINT'),pic?s.picture.paint.reduce((b,i)=>b|1<<i,0):0);
    // The sampler always reads unit 7: left on unit 0 it would read whatever the stage draws into, which no card allows.
    if(pic)gl.uniform4fv(u('BOX'),s.picture.box);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,pic?f.picture:blank());gl.uniform1i(u('PIC'),7);gl.activeTexture(gl.TEXTURE0);
  }
  // Which named parts the eye can see now, found on the graphics card and read back later without waiting for it:
  // one probe in flight at a time, its answer kept on the thing (seen: one number per part, 1 seen, 0 hidden).
  let probeTarget=null,probing=null;
  function probe(thing,f,parts){
    if(!thing?.ready||!parts.length)return;
    if(probing){
      if(gl.getSyncParameter(probing.sync,gl.SYNC_STATUS)!==gl.SIGNALED)return;
      const px=new Uint8Array(32);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,probing.pbo);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,px);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      gl.deleteSync(probing.sync);gl.deleteBuffer(probing.pbo);probing.thing.seen=Array.from({length:probing.n},(_,i)=>px[i*4]>127?1:0);probing=null;return;
    }
    if(!probeTarget){
      const tex=gl.createTexture(),fbo=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,8,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);probeTarget={tex,fbo};
    }
    const was=gl.getParameter(gl.FRAMEBUFFER_BINDING),view=gl.getParameter(gl.VIEWPORT),P=new Float32Array(24);parts.slice(0,8).forEach((p,i)=>P.set(p,i*3));
    gl.bindFramebuffer(gl.FRAMEBUFFER,probeTarget.fbo);gl.viewport(0,0,8,1);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
    set(thing,{...f,show:1});gl.uniform3fv(thing.at('PARTS[0]'),P);gl.uniform1i(thing.at('PROBE'),1);
    gl.drawArrays(gl.TRIANGLES,0,6);gl.uniform1i(thing.at('PROBE'),0);
    // A fresh buffer for each answer: the browser reads a reused one back the slow way.
    const pbo=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo);gl.bufferData(gl.PIXEL_PACK_BUFFER,32,gl.STREAM_READ);gl.readPixels(0,0,8,1,gl.RGBA,gl.UNSIGNED_BYTE,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    probing={thing,pbo,n:Math.min(8,parts.length),sync:gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)};
    gl.bindFramebuffer(gl.FRAMEBUFFER,was);gl.viewport(...view);gl.enable(gl.BLEND);
  }
  // A thing that leaves gives its program back when no other thing uses it, compiled or not.
  function drop(thing){thing?.release?.()}
  return {prepare,draw,drop,partsAt,probe};
}
if(typeof self!=='undefined')self.makeSolids=makeSolids;
