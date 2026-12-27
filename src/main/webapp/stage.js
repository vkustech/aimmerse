'use strict';
// Whether the page keeps still. The system may ask for less motion (prefers-reduced-motion); then the river slows, a
// picture stays whole and nothing turns by itself. The viewer may overrule that for this page: "full" moves as it was
// made to, "calm" keeps still whatever the system says. The choice is kept in this browser. Everything that moves asks
// here (matches, as a media query answers), and the styles follow data-motion on the root.
// A saved journey may say that it is to be shown in full motion (motion: "full", as the pages of the site do: they are
// there to show what moves). Then the system's wish is not followed until the viewer asks for less on the page itself.
self.flowCalm=(()=>{
  const asked=matchMedia('(prefers-reduced-motion: reduce)'),heard=new Set(),shown=self.FLOW_JOURNEY?.motion==='full';let chosen=null;
  try{const v=localStorage.getItem('motion');if(v==='full'||v==='calm')chosen=v}catch{}
  const me={get asked(){return asked.matches},get chosen(){return chosen},get shown(){return shown},get matches(){return chosen?chosen==='calm':!shown&&asked.matches},
    choose(v){chosen=v==='full'||v==='calm'?v:null;try{if(chosen)localStorage.setItem('motion',chosen);else localStorage.removeItem('motion')}catch{}tell()},
    addEventListener(kind,f){heard.add(f)},removeEventListener(kind,f){heard.delete(f)}};
  const tell=()=>{document.documentElement.dataset.motion=me.matches?'calm':'full';for(const f of heard)f(me)};
  asked.addEventListener?.('change',tell);tell();return me;
})();
// The endless river. One crowd of vertices is never created or destroyed: it
// only moves from being one thing to being the next. Geometry is computed on
// the graphics card from a point's number, so the stream has no length limit.
function makeStage(canvas,helpers){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl)return null;
  const quick=gl.getExtension('KHR_parallel_shader_compile');
  const deep=!!gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');
  const calm=self.flowCalm;
  const FOV=46*Math.PI/180,TAN=Math.tan(FOV/2),FOCUS=2.7,GAP=10.5,SPINE=12,STEP=3;
  // ---- vectors
  const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>add(a,b,-1);
  const len=a=>Math.hypot(...a),unit=a=>{const l=len(a)||1;return a.map(v=>v/l)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const mix=(a,b,t)=>a+(b-a)*t,mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
  const clamp=(v,a=0,b=1)=>Math.min(Math.max(v,a),b),smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
  const frame=f=>{const r=unit(cross(f,[0,1,0]));return {r,u:cross(r,f),f}};
  // ---- shaders
  const common=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
float hash(uint n){n=(n<<13u)^n;n=n*(n*n*15731u+789221u)+1376312589u;return float(n&0x7fffffffu)/2147483647.;}
vec3 hue(vec3 c,float a){const vec3 k=vec3(.57735);return max(c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a)),0.);}
vec3 swirl(vec3 p,float t){return vec3(sin(p.y*1.3+t)+sin(p.z*.7-t*.6),sin(p.z*1.1+t*.8)+sin(p.x*.9+1.7),sin(p.x*1.2-t*.7)+sin(p.y*.8+2.1))*.5;}
// How a picture is treated, in linear light: exposure, contrast around middle grey
// with a soft shoulder, saturation, duotone, still grain. The photograph and the
// vertices that sample it use this same function, so they never differ.
uniform float MELT,DRIFT;
float drip(float x){return pow(.5+.5*sin(x*9.3+sin(x*4.1+DRIFT*.11)*2.2),3.)*.8+pow(.5+.5*sin(x*23.+DRIFT*.07),6.)*.4;}
vec3 sag(vec3 p,vec2 box){if(MELT<=0.)return p;float v=clamp(.5-p.y/box.y,0.,1.2);p.y-=MELT*box.y*(.03*v+.40*v*v*drip(p.x/box.x+.5));p.x+=MELT*box.x*.018*sin(v*7.+DRIFT*.3)*v;return p;}
vec3 treat(vec3 c,vec4 fx,vec3 tint,vec3 shade,float grain,vec2 at){
  c*=exp2(fx.z*1.6);
  vec3 k=.18*exp2(log2(max(c,1e-4)/.18)*fx.y);
  c=mix(c,k/(1.+max(k-.7,0.)*.9),clamp(abs(fx.y-1.)*4.,0.,1.));
  float y=dot(c,vec3(.2126,.7152,.0722));
  c=max(mix(vec3(y),c,fx.x),0.);
  c=mix(c,mix(shade,tint,smoothstep(0.,1.,sqrt(clamp(y,0.,1.)))),fx.w);
  return c*(1.+(hash(uint(at.x*1531.)*7919u+uint(at.y*1213.)*104729u)-.5)*grain*.5);
}
`;
  const lens=`uniform mat3 VIEW;uniform vec2 LENS;uniform float PXU;
vec4 see(vec3 p,out float depth){vec3 v=p*VIEW;depth=v.z;return vec4(v.xy*LENS,(v.z-.05)*1.002-.05,v.z);}
`;
  const riverSource=common+lens+`uniform float T,ARC,SPEED,LIGHT;uniform int MODE;uniform vec3 EYE,SP[${SPINE}],TONE[4];uniform vec3 FLOW,VEL,AIR;uniform float W[6],DRIFTA;uniform int WEATHER;uniform vec4 SKA[3],SKB[3],STK;uniform vec3 BLOWN,SLANT,STC;uniform float HAZY;
out vec4 ink;
vec3 spine(float s){s=clamp(s,0.,${SPINE-1}.-.001);int i=int(s);float f=s-float(i);
  vec3 p0=SP[max(i-1,0)],p1=SP[i],p2=SP[min(i+1,${SPINE-1})],p3=SP[min(i+2,${SPINE-1})];
  return .5*((2.*p1)+(-p0+p2)*f+(2.*p0-5.*p1+4.*p2-p3)*f*f+(-p0+3.*p1-3.*p2+p3)*f*f*f);}
void main(){
  float depth;
  if(MODE==2){
    // Speed itself: when the viewer travels, near dust draws out into light.
    uint n=uint(gl_VertexID/2);float tail=float(gl_VertexID%2),h=hash(n*11u+5u);
    vec3 box=vec3(13.,9.,13.);
    vec3 p=mod(vec3(hash(n*11u),hash(n*11u+1u),hash(n*11u+2u))*box-EYE,box)-box*.5;
    float far=length(p),fast=length(VEL);
    p+=VEL*tail*(.05+.07*h);
    gl_Position=see(p,depth);
    float a=smoothstep(.5,2.,far)*smoothstep(6.4,3.6,far)*smoothstep(1.1,4.5,fast)*(1.-tail);
    ink=vec4(hue(mix(TONE[1],TONE[2],h),(h-.5)*1.4)*a*.85,a);
    return;
  }
  if(MODE==3){
    // Rain: short strokes falling through the space round the viewer.
    uint n=uint(gl_VertexID/2);float tail=float(gl_VertexID%2),h=hash(n*13u+5u);vec3 box=vec3(15.,11.,15.);
    // A composed sky: whatever falls fast is drawn out along its own way, wind and all (how far it has fallen and
    // been blown comes counted, so the fall may change from moment to moment without a jump).
    if(WEATHER==9){
      vec3 p=mod(vec3(hash(n*13u),hash(n*13u+1u),hash(n*13u+2u))*box+vec3(0.,-STK.x*(.7+.5*h),0.)+BLOWN*STK.w*(.6+.8*h)-EYE,box)-box*.5;float far=length(p);
      gl_Position=see(p+SLANT*STK.y*(.7+.6*h)*tail,depth);
      ink=vec4((STC.r<0.?mix(AIR,vec3(1.),.45):STC)*smoothstep(.6,2.,far)*smoothstep(7.4,4.,far)*(1.-.8*tail)*STK.z*DRIFTA,.1);
      return;
    }
    vec3 p=mod(vec3(hash(n*13u),hash(n*13u+1u),hash(n*13u+2u))*box+vec3(.6,-9.-4.*h,0.)*T-EYE,box)-box*.5;float far=length(p);
    gl_Position=see(p+vec3(-.02,.30+.16*h,0.)*tail,depth);
    ink=vec4(mix(AIR,vec3(1.),.45)*smoothstep(.6,2.,far)*smoothstep(7.4,4.,far)*(1.-.8*tail)*.55*DRIFTA,.1);
    return;
  }
  if(MODE==0){
    // Dust: an endless lattice around the viewer. A grain leaving one side returns on the other.
    uint n=uint(gl_VertexID);float h=hash(n*7u+3u);
    vec3 box=vec3(22.,15.,22.);
    vec3 home=vec3(hash(n*7u),hash(n*7u+1u),hash(n*7u+2u))*box-FLOW*T*(.16+.22*h);
    // Some of the grains are what lives in this place: they rise, fall, glow or hang.
    float part=WEATHER==1?.085:WEATHER==2?.42:WEATHER==4?.24:WEATHER==5?.40:WEATHER==6?.20:WEATHER==7?.012:WEATHER==8?.30:0.,seed=hash(n*7u+11u);bool own=WEATHER>0&&seed<part*DRIFTA;
    // A composed sky has up to two kinds of thing in the air, and a haze: each grain belongs to one of them or to none.
    int layer=0;vec4 la=vec4(0.),lc=vec4(0.),lk=vec4(0.);
    if(WEATHER==9){float a=SKA[0].x*DRIFTA,b=SKB[0].x*DRIFTA;layer=seed<a?1:seed<a+b?2:seed<a+b+HAZY*.012*DRIFTA?3:0;own=layer>0;
      if(layer==1){la=SKA[0];lc=SKA[1];lk=SKA[2];}else if(layer==2){la=SKB[0];lc=SKB[1];lk=SKB[2];}}
    if(own){vec3 go=WEATHER==1?vec3(0.,.50+.95*h,0.):WEATHER==2?vec3(.10,-.42-.34*h,.03):WEATHER==4?vec3(.14,.55+.90*h,0.):WEATHER==5?vec3(.10,.02,.03):WEATHER==6?vec3(.06,.10+.08*h,.02):WEATHER==7?vec3(.12,0.,0.):vec3(0.);
      home+=go*T+(WEATHER==8?FLOW*T*(.16+.22*h):vec3(0.))+vec3(sin(T*(.7+h)+seed*900.),0.,cos(T*(.6+h)+seed*700.))*(WEATHER==1?.13:WEATHER==2?.26:WEATHER==4?.20:.08);
      if(layer==1||layer==2)home+=vec3(0.,-la.y*(.6+.8*h),0.)+BLOWN*lk.z*(.55+.9*h)+vec3(sin(T*(.7+h)+seed*900.),0.,cos(T*(.6+h)+seed*700.))*(la.w*.3-.08);
      if(layer==3)home+=BLOWN*.3+vec3(.12,0.,0.)*T;}
    // In a wind the dust of the air goes with it too, each grain by its lightness: the whole air is seen to move.
    if(WEATHER==9&&!own)home+=BLOWN*.32*(.35+h);
    // What falls is gathered round the viewer: weather is felt when one stands in it, not when it is seen far off.
    vec3 room=layer==1||layer==2?vec3(11.,8.,11.):box,p=mod(home-EYE,room)-room*.5;
    p+=swirl((p+EYE)*.35,T*.22)*(layer==1||layer==2?.15:.5);
    gl_Position=see(p,depth);
    float far=length(p);
    float a=smoothstep(.35,1.6,far)*smoothstep(10.5,6.,far);
    float blur=abs(depth-${FOCUS.toFixed(1)})/max(depth,.2);
    float size=PXU*(.0035+.006*h*h)/max(depth,.1);
    float wide=size+min(blur,1.6)*PXU*.0035;
    float big=!own?1.:WEATHER==1?1.2+3.4*h*h:WEATHER==2?1.5+.8*h:WEATHER==4?1.2+2.6*h*h*h:WEATHER==5?.8:WEATHER==6?1.2:WEATHER==7?34.:.6+2.2*pow(h,12.);
    if(layer==1||layer==2)big=mix(.6,4.6,la.z)*(.55+.9*h*h);else if(layer==3)big=34.;
    gl_PointSize=min(clamp(wide*big,1.,PXU*(own&&(WEATHER==7||layer==3)?.5:own?.06:.03)),300.);
    a*=clamp(size*size/(wide*wide),.03,1.)*(.35+.65*h);
    float wink=.75+.5*pow(.5+.5*sin(T*(1.+2.*h)+h*60.),12.);
    ink=vec4(hue(mix(h>.5?TONE[1]:TONE[3],TONE[2],h*h),(hash(n*7u+5u)-.5)*.9)*a*LIGHT*1.15*wink,a);
    if(own){
      float near=smoothstep(.35,1.6,far)*smoothstep(10.5,6.,far);vec3 pale=mix(AIR,vec3(1.),.6);
      if(WEATHER==1)ink=vec4(pale*near*(.40+.45*h),-1.);
      else if(WEATHER==2)ink=vec4(mix(pale,vec3(1.),.5)*near*(.42+.4*h)/(1.+blur*.35),.3);
      else if(WEATHER==4)ink=vec4(mix(vec3(1.4,.34,.05),vec3(1.5,.85,.30),h)*near*(.8+1.3*pow(.5+.5*sin(T*(3.+5.*h)+seed*800.),2.)),.2);
      else if(WEATHER==5)ink=vec4(mix(pale,TONE[2],.6)*near*(.16+.26*h),.1);
      else if(WEATHER==6)ink=vec4(mix(vec3(.95,.92,.45),TONE[2],.35)*near*(.26+.4*wink*h),.1);
      else if(WEATHER==7||layer==3)ink=vec4(pale*near*.030,.0);
      else if(layer==1||layer==2){
        // Its own colour or the pale of the air; a thing that glows flickers like an ember; one that is drawn out
        // as a streak leaves only a faint point where the streak is.
        float flick=mix(1.,.4+1.6*pow(.5+.5*sin(T*(3.+5.*h)+seed*800.),2.),lk.x);
        ink=vec4((lc.r<0.?pale:lc.rgb)*near*lc.a*(.45+.55*h)*flick*(1.-.85*lk.y)/(1.+blur*.35*(1.-lk.x)),mix(.3,.15,lk.x));}
      else ink=vec4(mix(vec3(1.),vec3(.75,.85,1.2),seed*900.-floor(seed*900.))*near*(.35+1.1*pow(h,5.))*wink,.2);
    }
  }else{
    // Silk: long threads in sheets that follow the way ahead and behind.
    uint k=uint(gl_InstanceID);float sheet=floor(float(k)/52.),q=fract(float(k)/52.);
    float s=float(gl_VertexID)/139.*${SPINE-1}.;
    float arc=ARC+s*${STEP}.;
    vec3 c=spine(s),d=normalize(spine(min(s+.2,${SPINE-1}.))-spine(max(s-.2,0.))+1e-5);
    vec3 r=normalize(cross(d,vec3(0.,1.,0.))),u=cross(r,d);
    float hs=hash(uint(sheet)*31u+5u),w=T*(.10+.05*hs);
    float turn=sheet*1.2566+sin(arc*.085+sheet*2.1)*.7+sin(arc*.031-w+sheet)*.55;
    float span=.9+.5*sin(arc*.13-w*2.+sheet*1.7);
    float bend=turn+(q-.5)*span;
    float far=2.5+1.35*hs+.55*sin(arc*.21-w*3.+q*3.2+sheet*4.)+.18*sin(arc*.9-T*.5+q*9.+sheet);
    vec3 silk=r*cos(bend)+u*sin(bend)*.74;silk*=far;
    float id=float(k),h1=hash(k*3u+1u),pi2=6.2831853,line=id/364.;
    // Vortex: everything winds around the way and tightens ahead.
    float va=line*pi2*3.+arc*.42+T*.42+sin(arc*.11)*.8,vr=2.15+1.5*fract(line*7.)+.4*sin(arc*.35-T*.6+line*20.);
    vec3 vortex=(r*cos(va)+u*sin(va)*.8)*vr;
    // Waves: two fields above and below, crossed by two sources.
    float side=mod(id,2.)*2.-1.,wx=(line-.5)*13.;
    float wy=.32*sin(length(vec2(wx-2.,arc*.9-T*1.1))*2.1)+.32*sin(length(vec2(wx+2.4,arc*.9+T*.7))*2.4);
    vec3 waves=r*wx+u*(side*(2.05+.05*wx*wx*.25)+wy);
    // Lattice: straight runs on a hexagonal grid, with turns at right places.
    float gx=floor(line*28.),gy=mod(id,13.);vec2 g=vec2((gx-13.5)*.62+mod(gy,2.)*.31,(gy-6.45)*.54);
    float hop=step(.5,fract(arc*.11+h1*3.));g+=hop*vec2(.31,.54)*(mod(id,2.)*2.-1.);
    g*=1.+1.9/max(length(g),.35)*step(length(g),1.9);
    vec3 lattice=r*g.x+u*g.y*.8;
    // Rings: each thread closes around the way and comes towards the viewer.
    // (every ring is closed at a place of its own: joined all at one angle, their ends would draw a line across the page)
    float ra=s/${SPINE-1}.*pi2+h1*pi2,rk=mod(line*${(SPINE-1)*STEP}.+T*1.3,${(SPINE-1)*STEP}.),rr=2.3+1.1*sin(rk*.5+T*.3)+.25*sin(ra*3.+rk);
    vec3 rc=spine(rk/${STEP}.),rd=normalize(spine(min(rk/${STEP}.+.2,${SPINE-1}.))-spine(max(rk/${STEP}.-.2,0.))+1e-5),r2=normalize(cross(rd,vec3(0.,1.,0.)));
    vec3 rings=rc-c+(r2*cos(ra)+cross(r2,rd)*sin(ra)*.8)*rr;
    // Storm: the same silk, torn by its own wind.
    vec3 storm=silk*(1.+.12*sin(T+line*9.))+swirl((silk+d*arc)*.75+line*3.,T*1.3)*1.15+swirl((silk+d*arc)*1.9,T*2.1)*.35;
    float reach=mix(s*${STEP}.,rk,W[4]);
    vec3 p=c+silk*W[0]+vortex*W[1]+waves*W[2]+lattice*W[3]+rings*W[4]+storm*W[5];
    gl_Position=see(p,depth);
    // Its light goes round a ring and meets itself where the ring closes.
    arc=mix(arc,ARC+rk+2.*sin(ra),W[4]);
    float pulse=pow(.5+.5*sin(arc*.8-T*(.9+.4*hs)+hash(k)*6.283),6.);
    // The river is not hollow where its subject stands: it runs on behind it, far and quiet, so what comes apart at
    // the subject's edge comes apart into the river and not into a dark gap. Distance takes its light away, as air does.
    float a=smoothstep(.5,2.6,length(p))/(1.+.19*max(length(p)-5.5,0.))*smoothstep(${((SPINE-1)*STEP).toFixed(1)}*.97,${((SPINE-1)*STEP).toFixed(1)}*.55,reach)*mix(sin(3.1416*clamp(q,.02,.98)),.75,W[1]+W[3]+W[4]);
    vec3 body=mix(TONE[1],TONE[3],.5+.5*sin(sheet*2.4+q*2.+arc*.06));
    body=hue(body,.75*sin(sheet*1.9+arc*.05-T*.09)+.35*sin(q*6.+T*.21+arc*.12));
    // Light runs along the threads, now and then a whole sheet answers.
    float run=pow(.5+.5*sin(arc*.33-T*2.2+h1*6.283),40.),swell=.5+.5*sin(T*.37+sheet*2.1);
    ink=vec4((mix(body,TONE[2],.08+.2*q+.5*pulse)*(.17+.62*pulse*(.5+swell)+SPEED*.18)+mix(body,vec3(1.),.6)*run*1.1)*a*LIGHT,a);
  }
}`;
  const inkSource=common+`in vec4 ink;out vec4 color;uniform bool DOTS;uniform float COVER;
void main(){float a=1.;if(DOTS){vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;a=(1.-r)*(1.-r*.35);
  // A bubble is a thin skin with one glint.
  if(ink.a<0.){float q=sqrt(r);a=smoothstep(.62,.90,q)*smoothstep(1.,.93,q)*.9+.05+smoothstep(.22,.0,length(d-vec2(-.38,-.42)))*.9;}}color=vec4(ink.rgb*a,max(ink.a,0.)*a*COVER);}`;
  // Every kind of thing the crowd can be. xyz is where, w is how bright.
  // A thing lifted off its background: only its own pixels attract vertices.
  const cutShape=L=>`vec4 S${L}(float a,float b,uint n){vec4 t=textureLod(IMG${L},vec2(a,1.-b),2.);
  float lum=dot(t.rgb,vec3(.3,.55,.15))/max(t.a,.05);
  return vec4(sag(vec3((a-.5)*BOX${L}.x,(b-.5)*BOX${L}.y,(lum-.5)*.26+.02),BOX${L}),smoothstep(.35,.75,t.a));}
vec3 C${L}(float a,float b,float c){vec4 t=textureLod(IMG${L},vec2(a,1.-b),1.);vec3 p=t.rgb/max(t.a,.05);return treat(p*p,FX${L},TINT${L},SHADE${L},GRAIN${L},vec2(a,b))*1.1*c;}`;
  // In a layered picture most vertices gather on the thing in front.
  const photoShape=(L)=>`uniform vec4 PART${L},FORE${L},REAR${L};uniform vec2 LIFT${L};uniform bool DEEP${L};
vec2 find${L}(float a,float b){vec2 q=CUT${L}.xy+vec2(a,1.-b)*CUT${L}.zw;
  if(!DEEP${L}||fract(a*977.+b*131.)>.62)return q;
  for(int i=0;i<4;i++){vec2 r=PART${L}.xy+fract(vec2(a,b)*vec2(float(i)*17.3+5.1,float(i)*11.9+7.7)+float(i)*.37)*PART${L}.zw;if(textureLod(IMG${L},r,1.).a>.3)return r;}
  return q;}
vec4 S${L}(float a,float b,uint n){
  if(DEEP${L}){vec2 at=find${L}(a,b);float up=textureLod(IMG${L},at,1.).a;
    if(up>.1){vec2 o=(at-PART${L}.xy)/PART${L}.zw-.5;return vec4(sag(vec3(vec2(o.x,-o.y)*FORE${L}.zw,LIFT${L}.x+LIFT${L}.y*max(0.,(up-.15)/.85)+.014),FORE${L}.zw)+vec3(FORE${L}.xy,0.),1.);}}
  float lum=dot(textureLod(IMG${L},CUT${L}.xy+vec2(a,1.-b)*CUT${L}.zw,4.).rgb,vec3(.3,.55,.15));
  vec2 q=vec2(a,b)-.5,m=(.5-abs(q))*BOX${L};
  float w=sin(a*17.+b*9.)*.5+sin(b*23.-a*11.)*.5,in1=smoothstep(.04,.46,min(m.x,m.y)+w*.07),h=hash(n*13u+7u);
  vec2 out1=normalize(q*vec2(1.,1.)+1e-4)*(1.-in1)*(h*h*1.1-.10);
  vec3 o=vec3(q*BOX${L}+out1,(lum-.5)*.2+.012+(1.-in1)*(hash(n*13u+8u)-.35)*.9);float w1=mix(.30*step(.55,h),1.,in1);
  if(DEEP${L})return vec4(sag(vec3(o.xy*REAR${L}.y,o.z+REAR${L}.z),BOX${L}*REAR${L}.y)+vec3(0.,REAR${L}.x,0.),w1);
  return vec4(sag(o,BOX${L}),w1);}
vec3 C${L}(float a,float b,float c){vec4 p=textureLod(IMG${L},find${L}(a,b),1.5);return treat(p.rgb*p.rgb,FX${L},TINT${L},SHADE${L},GRAIN${L},vec2(a,b))*1.05*c*(DEEP${L}&&p.a>.1?1.+1.8*REAR${L}.w:1.);}`;
  const tone=L=>`vec3 C${L}(float a,float b,float c){c=clamp(c,0.,1.);vec3 body=mix(TONE${L}[1],TONE${L}[3]*1.35,.8*smoothstep(.42,.9,b));
  return (c<.55?mix(body*.3,body,c/.55):mix(body,TONE${L}[2],(c-.55)/.45*.85))*(.2+1.05*c);}`;
  const bodies={
    none:L=>`vec4 S${L}(float a,float b,uint n){float y=b*6.283;return vec4(cos(y)*(2.2+3.*a),sin(y)*(1.6+2.*a),-4.+8.*hash(n*3u+1u),.22);}`+tone(L),
    photo:photoShape,cut:cutShape,
    words:L=>`vec4 S${L}(float a,float b,uint n){ivec2 at=ivec2(int(n%256u),int((n/256u)%256u));return texelFetch(IMG${L},at,0);}
vec3 C${L}(float a,float b,float c){return mix(TONE${L}[2],vec3(1.),.3)*c*.62;}`,
    bars:L=>`vec4 S${L}(float a,float b,uint n){float k=DATA${L}[7].w,i=min(floor(b*k),k-1.),f=fract(b*k),v=DATA${L}[int(i)].x;
  float gap=min(.46,1.5/k);return vec4(-1.15+a*2.3,(k*.5-.5-i)*gap+(f-.5)*gap*.36-.04,(hash(n)-.5)*.16,a<=v?(.5+.35*f+.4*smoothstep(v-.02,v,a)):0.);}`+tone(L),
    line:L=>`float at${L}(float x){float y=DATA${L}[0].y;for(int i=0;i<7;i++){vec4 p=DATA${L}[i],q=DATA${L}[i+1];if(float(i+1)<DATA${L}[7].w&&x>=p.x)y=mix(p.y,q.y,clamp((x-p.x)/max(q.x-p.x,1e-4),0.,1.));}return y;}
vec4 S${L}(float a,float b,uint n){float y=at${L}(a),e=b<.22?1.:pow((b-.22)/.78,.8);
  return vec4((a-.5)*2.3,-.72+y*1.34*e+(b<.22?(b-.11)*.06:0.),(hash(n)-.5)*.1+(e-1.)*.35,b<.22?1.:.10+.28*e*e);}`+tone(L),
    // Numbers as shapes: each grain belongs to a mark, as many as its area deserves.
    marks:L=>`uniform sampler2D FMRK${L},FLUT${L};uniform float FN${L};vec3 own${L}=vec3(0.);
vec4 S${L}(float a,float b,uint n){
  float h=hash(n*13u+5u),slot=b*1024.,v=hash(n*29u+3u); // not the slot's own remainder: that goes hand in hand with a and would lay the grains in stripes
  if(FN${L}<1.)return vec4(cos(b*6.283)*(2.2+3.*a),sin(b*6.283)*(1.6+2.*a),-4.+8.*h,.12);
  int i=int(texelFetch(FLUT${L},ivec2(int(slot),0),0).x+.5);
  vec4 A=texelFetch(FMRK${L},ivec2(0,i),0),B=texelFetch(FMRK${L},ivec2(1,i),0),C=texelFetch(FMRK${L},ivec2(2,i),0);own${L}=texelFetch(FMRK${L},ivec2(3,i),0).rgb;
  int t=int(A.x+.5);bool rim=h<.36;float k=fract(h*97.);vec2 p;
  if(t==0){vec2 s=vec2(a,v)*2.-1.;if(rim){if(k<B.z/(B.z+B.w))s.y=sign(s.y);else s.x=sign(s.x);}p=B.xy+s*B.zw;}
  else if(t==1){float r=sqrt(mix(B.x*B.x,B.y*B.y,a)),w=mix(B.z,B.w,v);if(rim){if(k<.55)r=B.y;else if(k<.85)r=B.x;else w=k<.92?B.z:B.w;}p=r*vec2(sin(w),cos(w));}
  else if(t==2){float r=rim?1.:sqrt(a),w=v*6.28319;p=B.xy+B.z*r*vec2(cos(w),sin(w));}
  else if(t==3){vec2 d=B.zw-B.xy,q=normalize(vec2(-d.y,d.x)+1e-6);p=B.xy+d*fract(a+TIME*.05)+q*(v*2.-1.)*C.x*(1.+5.*pow(h,6.));}
  else{float u=fract(a+TIME*.045),s=u*u*(3.-2.*u);p=vec2(mix(B.x,B.z,u),mix(B.y,B.w,s)+(v-.5)*mix(C.x,C.y,s));}
  float z=.012+A.y*.10+.05*pow(h,7.)+.007*sin(TIME*.9+p.x*5.+p.y*4.);
  return vec4(p,z,(rim?.80:.36)*min(1.,A.w*1.25)*(1.+.7*A.y)*(1.-.6*A.z));}
vec3 C${L}(float a,float b,float c){return mix(own${L},vec3(1.),.10+.18*a)*(.2+1.15*c);}`,
    // The Earth. Each vertex knows what it stands for: whole part is the kind.
    map:L=>`vec4 S${L}(float a,float b,uint n){return texelFetch(IMG${L},ivec2(int(n%320u),int((n/320u)%300u)),0);}
vec3 C${L}(float a,float b,float c){int k=int(floor(c));float v=fract(c),live=.5;vec3 t=TONE${L}[1];
  // The map rests: no grain of it shimmers. Water is a calmer, deeper tone of the ground.
  if(k==0)return mix(vec3(.02,.05,.09),vec3(.05,.13,.22),v)*(1.-.6*PAPER);
  if(k==1)return mix(mix(vec3(.07,.12,.09),vec3(.80,.80,.62),v),t*v*1.6,.22)*(1.-.45*PAPER);
  if(k==2)return mix(vec3(.22,.15,.10),vec3(1.05,.98,.88),v*v);
  if(k==3)return vec3(.10,.46,.92)*(.45+.7*v)*(.8+.5*live);
  if(k==4)return mix(vec3(.42,.20,.06),vec3(1.15,.82,.44),v)*(.75+.65*pow(live,6.));
  if(k==5)return mix(vec3(.13,.19,.32),vec3(.92,.97,1.08),v)*(.85+.5*pow(live,14.));
  if(k==6)return vec3(1.,.62,.70)*(.35+.75*v);
  if(k==7){float head=pow(1.-fract(TIME*.13-v),7.);return mix(TONE${L}[2],vec3(1.,.95,.75),.5)*(.34+2.4*head);}
  if(k==8)return mix(vec3(.40,.56,.80),vec3(1.10,1.12,1.18),v*v)*(.45+.6*v);
  return mix(vec3(.02,.10,.05),vec3(.10,.42,.18),v)*(1.-.45*PAPER);}`,
    model:L=>`vec4 S${L}(float a,float b,uint n){float k=DATA${L}[7].w,f=b*k;int i=int(min(floor(f),k-1.));vec4 o=BALLS${L}[i];
  float h=hash(n*17u+3u),y=1.-2.*fract(f),w=a*6.2832+TIME*(.25+.5*h)*(h>.5?1.:-1.),q=sqrt(max(0.,1.-y*y));vec3 d=vec3(cos(w)*q,y,sin(w)*q);
  float far=1.03+.05*h+.55*pow(h,9.)+LOOSE${L}*(1.5+5.*h*h);
  vec3 p=o.xyz+d*o.w*far,z=p-FLASH${L}.xyz;p+=normalize(z+1e-3)*FLASH${L}.w*(.1+.75*h*h)*exp(-dot(z,z)*1.5);
  return vec4(p,o.w>0.?clamp(.35+.5*pow(h,3.)+FLASH${L}.w*.6*exp(-dot(z,z)),0.,1.):0.);}
vec3 C${L}(float a,float b,float c){float k=DATA${L}[7].w;vec3 t=HUES${L}[int(min(floor(b*k),k-1.))];return mix(t,vec3(1.),c*c*.55)*(.25+1.1*c);}`,
    share:L=>`vec4 S${L}(float a,float b,uint n){float i=min(floor(b*100.),99.),x=mod(i,10.),y=floor(i/10.),r=.048*sqrt(fract(b*100.)),t=a*6.2832;
  return vec4((x-4.5)*.142+cos(t)*r-(WIDE?.36:0.),(4.5-y)*.142+sin(t)*r+.10,sin(TIME*.8+x*.5+y*.4)*.03,i<DATA${L}[0].x*100.-.5?.92:.13);}`+tone(L),
    form:(L,g)=>`vec4 S${L}(float a,float b,uint n){float t=TIME*${g.tempo.toFixed(4)};
  return vec4((${g.glsl[0]}-(${g.centre[0].toFixed(5)}))*${g.scale.toFixed(5)},(${g.glsl[1]}-(${g.centre[1].toFixed(5)}))*${g.scale.toFixed(5)},(${g.glsl[2]}-(${g.centre[2].toFixed(5)}))*${g.scale.toFixed(5)},clamp((${g.glsl[3]})*${(g.gain||1).toFixed(3)},0.,1.));}`+tone(L)
  };
  const flatKind=k=>k==='photo'||k==='cut'||k==='mech'||k==='marks';
  // A mechanism draws its own solids, and the crowd condenses on their surfaces.
  bodies.mech=L=>mechs?mechs.crowdShape(L):bodies.none(L);
  // A free solid thing is drawn as real surfaces by its own program; the crowd stays the river's dust around it.
  bodies.solid=bodies.none;
  const crowdSource=(F,G)=>common+lens+helpers+`
uniform float TIME,M,PAPER;uniform int MODE;uniform uint SEED;uniform vec4 FX0,FX1;uniform vec3 TINT0,TINT1,SHADE0,SHADE1;uniform float GRAIN0,GRAIN1;
uniform vec3 AT0,AT1;uniform mat3 TURN0,TURN1;uniform float FIT0,FIT1,VEIL0,VEIL1,ROUND0,ROUND1;
uniform sampler2D IMG0,IMG1;uniform vec4 CUT0,CUT1;uniform vec2 BOX0,BOX1;uniform vec3 TONE0[4],TONE1[4];uniform vec3 DOOR;uniform vec4 CLEAR[16];uniform float LEAK;uniform bool WIDE;uniform vec4 DATA0[8],DATA1[8];uniform bool FLOW0,FLOW1;uniform int WAY;uniform vec4 BALLS0[28],BALLS1[28];uniform vec3 HUES0[28],HUES1[28];uniform vec4 FLASH0,FLASH1;uniform float LOOSE0,LOOSE1;
out vec4 ink;
${bodies[F.kind]('0',F.shape)}
${bodies[G.kind]('1',G.shape)}
// A globe is a body (R its radius, 0 for whatever is not one): a grain that the body hides from the eye is not drawn. The
// last five degrees to the limb fade, so it has no hard line. What stands above the ground (a peak, a route) is seen a
// little past the limb, as far as its height carries it.
float seen(vec3 p,vec3 at,float R){if(R<=0.)return 1.;vec3 q=p-at;return smoothstep(-.005,.08,(dot(q,normalize(-p))+sqrt(max(dot(q,q)-R*R,0.)))/R);}
float part(float m,float h){float e=clamp(m*1.75-h*.75,0.,1.);return e*e*(3.-2.*e);}
vec3 place(float a,float b,uint n,float h,out float c,out vec3 tint){
  // The order in which grains leave: at random, as a front, from the heart out.
  float first=WAY==1?fract(b*.9+h*.1):WAY==3?abs(b-.5)*1.7+h*.15:WAY==4?fract(a*.85+h*.15):h;
  float a0=FLOW0?fract(a+TIME*.011):a,a1=FLOW1?fract(a+TIME*.011):a;
  // A thing may form the way it is: built from the ground up, fallen from above,
  // swept in from the side, opened from its heart. Then the grains arrive in
  // the order of where they belong in it.
  vec4 g=vec4(0.);
  if(WAY>=5){g=S1(a1,b,n);first=(WAY==5?g.y*.5+.5:WAY==6?.5-g.y*.5:WAY==7?g.x*.38+.5:length(g.xy)*.6)*.84+h*.16;}
  float e=part(M,clamp(first,0.,1.));
  vec4 f=e<1.?S0(a0,b,n):vec4(0.);if(WAY<5&&e>0.)g=S1(a1,b,n);
  ${flatKind(F.kind)?'':'f.xyz=sag(f.xyz,vec2(2.4,1.7));'}${flatKind(G.kind)?'':'g.xyz=sag(g.xyz,vec2(2.4,1.7));'}
  vec3 l0=vec3(1.),l1=vec3(1.);
  if(FLOW0)l0=vec3(.5+.75*clamp(f.z*.75+.5,0.,1.));
  if(FLOW1)l1=vec3(.5+.75*clamp(g.z*.75+.5,0.,1.));
  if(FLOW0)f.w*=smoothstep(0.,.02,a0)*smoothstep(1.,.98,a0);
  if(FLOW1)g.w*=smoothstep(0.,.02,a1)*smoothstep(1.,.98,a1);
  vec3 p0=AT0+TURN0*(f.xyz*FIT0),p1=AT1+TURN1*(g.xyz*FIT1);
  float v0=VEIL0*seen(p0,AT0,ROUND0),v1=VEIL1*seen(p1,AT1,ROUND1);
  vec3 p=mix(p0,p1,e);
  // One map into the next, closer or further: no grain flies; each fades where it is and the next comes up in place.
  if(WAY==9){float s=step(.5,e),f2=abs(1.-2.*e);c=mix(f.w*v0,g.w*v1,s)*f2;tint=(s<.5?C0(a0,b,f.w)*l0*v0:C1(a1,b,g.w)*l1*v1)*f2;return mix(p0,p1,s);}
  float loose=sin(3.14159*e);
  vec3 mid=mix(AT0,AT1,e);
  if(WAY==1){float w=loose*(3.2+2.5*h);vec3 q=p-mid,ax=normalize(AT1-AT0+vec3(0.,.001,0.));q=q*cos(w)+cross(ax,q)*sin(w)+ax*dot(ax,q)*(1.-cos(w));p=mid+q*(1.+.35*loose);}
  else if(WAY==2)p=mix(p,mid+swirl(vec3(e*9.+h*2.,h*7.,float(n%89u)*.05),TIME*.6)*(.28+.5*h),loose*.86);
  else if(WAY==3)p+=normalize(p-mid+1e-3)*loose*(.5+2.2*h*h);
  else if(WAY==4)p+=vec3(sin(e*9.+b*12.),cos(e*8.+b*9.)*1.2,sin(e*7.+a*9.))*loose*.75;
  else if(WAY==5)p-=TURN1[1]*loose*(.45+.6*h);
  else if(WAY==6)p+=TURN1[1]*loose*(.6+.8*h);
  else if(WAY==7)p-=TURN1[0]*loose*(.7+.9*h);
  else if(WAY==8)p=mix(p,AT1+TURN1[2]*.3,loose*(.45+.3*h));
  p+=swirl(p*.8+float(n%97u)*.02,TIME*.5)*loose*(.35+.9*h)*(WAY==0?1.:.4);
  c=mix(f.w*v0,g.w*v1,e);
  tint=mix(e<1.?C0(a0,b,f.w)*l0*v0:vec3(0.),e>0.?C1(a1,b,g.w)*l1*v1:vec3(0.),e)*(1.-loose*.35);
  tint=hue(tint,loose*(h-.5)*.35);
  return p;
}
void main(){
  float depth,c;vec3 tint;
  if(MODE==0){
    uint n=uint(gl_VertexID);
    float a=float(n*3242174889u)/4294967296.,b=float(n*2447445414u)/4294967296.,h=hash(n*5u+1u);
    vec3 p=place(a,b,n,h,c,tint);
    // A few grains always evaporate from whatever the crowd is.
    float drift=hash(n*5u+2u);
    if(drift>.93){float l=fract(h*7.+TIME*.06);p+=swirl(p*1.7+drift*9.,TIME*.4)*l*.5+vec3(0.,.22,0.)*l;tint*=(1.-l)*1.6;}
    // The next subject already draws some of the crowd to its place.
    if(drift>.895&&drift<.93&&LEAK>0.){float l=fract(h*9.+TIME*.11),q=l*9.+h*40.;l=smoothstep(0.,.8,l)*min(1.,LEAK*1.35);
      // On its way a grain is unseen, or the stream would lie across half the scene: it shows as it comes near.
      p=mix(p,DOOR+(TURN1*vec3(cos(q),sin(q),sin(q*.7)*.4))*(.085*(1.-l)+.016+.03*h),l);float near=smoothstep(.72,.97,l);tint=mix(tint,TONE1[2]*.7,l)*near;c=max(c,l)*near;}
    gl_Position=see(p,depth);
    float size=PXU*(.0062+.0040*h)/max(depth,.1),blur=abs(depth-${FOCUS.toFixed(1)})/max(depth,.2);
    float wide=size+max(blur-.35,0.)*PXU*.004;
    gl_PointSize=clamp(wide,1.,PXU*.035);
    float a2=smoothstep(.3,1.3,depth)*clamp(size*size/(wide*wide),.04,1.);
    // No grain lies on a word: the sentence and every name are kept clear.
    vec2 on=gl_Position.xy/max(gl_Position.w,1e-3)*.5+.5;for(int i=0;i<16;i++){if(CLEAR[i].z<=0.)break;vec2 far=abs(on-CLEAR[i].xy)/CLEAR[i].zw;far*=far;far*=far;
      // Never along a straight line: round each word the grains thin out one by one, over about half its own size.
      float r=sqrt(sqrt(far.x+far.y));if(r<1.02+.62*hash(n*11u+7u))c=0.;}
    if(c<.004)gl_Position=vec4(2.,2.,2.,1.);
    ink=vec4(tint*a2*.62,a2*min(c*2.,1.));
  }else{
    float b=(float(gl_InstanceID)+.5)/240.,a=float(gl_VertexID)/219.;uint n=uint(gl_InstanceID)*977u;
    float h=hash(uint(gl_InstanceID)*3u);
    vec3 p=place(a,b,n,h,c,tint);float c2;vec3 t2;
    vec3 q=place(min(a+1./219.,1.),b,n,h,c2,t2);
    gl_Position=see(p,depth);
    // A formula may jump between its parts. A thread must not bridge the gap.
    float a2=smoothstep(.5,1.6,depth)*(1.-smoothstep(.07,.16,distance(p,q)))*min(c*3.,1.);
    ink=vec4(tint*a2*.34,a2*.5);
  }
}`;
  // A curtain (SPLIT 0..1, -1 without one): right of the split the pane shows a second picture, cut to the same shape (CUT2),
  // standing on a depth of its own (DEPTHS2, if HAS2). At the split itself both lie flat, so no wall joins them.
  const photoSource=common+lens+`uniform vec3 AT;uniform mat3 TURN;uniform vec2 BOX;uniform vec4 CUT;uniform sampler2D IMG;uniform float TIME,BREATH,HIGH,BUMP;uniform vec2 CORE;uniform sampler2D DEPTHS;uniform float RELIEF;uniform int RMODE;
uniform float SPLIT,HAS2,APART;uniform vec4 CUT2;uniform sampler2D IMG2,DEPTHS2;
out vec2 uv;out vec2 uv2;out vec2 pane;out float away;out vec2 lean;out vec2 slope;
void main(){
  int cell=gl_VertexID/6,v=gl_VertexID%6;vec2 o=vec2(v==1||v==2||v==4?1.:0.,v==2||v==4||v==5?1.:0.);
  pane=(vec2(cell%144,cell/144)+o)/vec2(144.,108.);
  vec2 q=mix(CORE,vec2(pane.x,1.-pane.y),1.-BREATH);
  // Two things compared stand each whole in its own share of the pane; one place at two times lies one upon the other.
  vec2 q2=q;if(APART>0.){q2.x=(q.x-SPLIT)/max(1.-SPLIT,.02);q.x/=max(SPLIT,.02);}
  uv=CUT.xy+q*CUT.zw;uv2=CUT2.xy+q2*CUT2.zw;
  float right=SPLIT<0.?0.:step(SPLIT,pane.x),seam=SPLIT<0.?1.:smoothstep(0.,.035,abs(pane.x-SPLIT));
  float lum=dot(mix(textureLod(IMG,uv,5.).rgb,textureLod(IMG2,uv2,5.).rgb,right),vec3(.3,.55,.15)),rim=smoothstep(0.,.2,min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y)));
  // The body rises gently from its outline: a steep start would fold the mesh into teeth.
  float hi=HIGH>0.?clamp((textureLod(IMG,uv,4.6).a-.34)/.66,0.,1.):0.,up=hi*hi*(3.-2.*hi)*HIGH;
  // Where the picture's own depth is known, it stands as it was in front of the camera: near things nearer.
  // Brightness, which stood in for depth, steps aside. What lies behind a lifted figure stays flat at the cut
  // (the depth there is the figure's); the figure itself takes its depth only inside its outline.
  // The depth is read as coarsely as the mesh can follow it: finer, and combs and railings would ripple.
  // A lifted figure is measured from its own middle, so it keeps its size and only gains a body. Its depth runs on past
  // its outline, within a narrow range: a step there would fall between the points of the mesh and saw teeth into the edge.
  float deep=0.;
  if(RELIEF>0.){float hold=RMODE==1?rim*(1.-smoothstep(.25,.6,textureLod(IMG,uv,3.).a)):RMODE==2?1.:rim;
    float mid=RMODE==2?textureLod(DEPTHS,CUT.xy+CUT.zw*.5,4.).r:.5;
    float near=mix(textureLod(DEPTHS,uv,2.).r,mix(.5,textureLod(DEPTHS2,uv2,2.).r,HAS2),right);
    deep=(RMODE==2?clamp(near-mid,-.10,.22):mix(mid,near,seam)-mid)*RELIEF*BOX.y*hold;}
  vec3 p=AT+TURN*sag(vec3((pane-.5)*BOX,(lum-.5)*BUMP*rim*(1.-min(1.,RELIEF*5.))+up+deep),BOX);
  gl_Position=see(p,away);
  // For the ink: how the eye's line leans across the picture here, and how steep a step in depth is per step of picture.
  vec3 sight=normalize(p);lean=vec2(dot(sight,TURN[0]),dot(sight,TURN[1]))/max(.25,abs(dot(sight,TURN[2])));
  slope=RELIEF*BOX.y*vec2(CUT.z/BOX.x,-CUT.w/BOX.y);
}`;
  const photoInk=common+`in vec2 uv;in vec2 uv2;in vec2 pane;in float away;in vec2 lean;in vec2 slope;uniform int BANDED;uniform vec2 BAND;uniform float RIM,SHED;uniform float SPLIT,HAS2,APART;uniform sampler2D IMG2,DEPTHS2;uniform sampler2D IMG;uniform float SHOW,TIME,VEIL,SOFT,RATIO,SHADOW,PAPER,GRAIN;uniform vec4 FX;uniform vec3 TINT,SHADE;uniform int EDGE;uniform bool CUTOUT,RAISED,CLEAR;uniform float SOLO,TIDY,DROP,SWELL,LITA;uniform vec4 LIT;uniform int LAYER,ARRIVE;uniform sampler2D MASK;uniform vec2 CORE;uniform vec3 WRAP;uniform sampler2D DEPTHS;uniform float RELIEF,LIGHTED,HOLD;uniform vec4 TORCH;uniform float REEL,NIGHT;uniform sampler2D DARK;out vec4 color;
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);uvec2 u=uvec2(ivec2(i)+4096);
  float a=hash(u.x*1619u+u.y*31337u),b=hash((u.x+1u)*1619u+u.y*31337u),c=hash(u.x*1619u+(u.y+1u)*31337u),d=hash((u.x+1u)*1619u+(u.y+1u)*31337u);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
// A picture shown larger than its pixels is enlarged along curves through them, not along straight lines between
// them: edges stay edges and flat colour stays smooth, with no little squares and no haze (nine reads for sixteen pixels).
vec3 crisp(sampler2D t,vec2 at){vec2 size=vec2(textureSize(t,0)),p=at*size,c=floor(p-.5)+.5,f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,a=(c-1.)/size,b=(c+w2/w12)/size,d=(c+2.)/size;
  vec3 r=(textureLod(t,vec2(a.x,a.y),0.).rgb*w0.x+textureLod(t,vec2(b.x,a.y),0.).rgb*w12.x+textureLod(t,vec2(d.x,a.y),0.).rgb*w3.x)*w0.y
    +(textureLod(t,vec2(a.x,b.y),0.).rgb*w0.x+textureLod(t,vec2(b.x,b.y),0.).rgb*w12.x+textureLod(t,vec2(d.x,b.y),0.).rgb*w3.x)*w12.y
    +(textureLod(t,vec2(a.x,d.y),0.).rgb*w0.x+textureLod(t,vec2(b.x,d.y),0.).rgb*w12.x+textureLod(t,vec2(d.x,d.y),0.).rgb*w3.x)*w3.y;
  return clamp(r,0.,1.);}
void main(){
  vec2 q=pane*vec2(RATIO,1.);
  float n=n2(q*5.+TIME*.05)*.5+n2(q*13.-TIME*.07)*.3+n2(q*41.)*.2;
  vec2 m=min(pane,1.-pane)*vec2(RATIO,1.);
  float edge=min(m.x,m.y);
  // The border: soft and wandering, torn, an inked line, or clean.
  // A sheet that is held by the river's threads at two of its corners comes apart at the other two, and less deep than a photograph does.
  float thin=TIDY>0.?.55:APART>0.?.4:1.;
  float rim=EDGE==1||EDGE==2?smoothstep(0.,.025,edge-.03-n*.13):EDGE==3?smoothstep(0.,.03,edge-.006):smoothstep(0.,.36*thin,edge/(.5*min(RATIO,1.))-.03-n*.22*thin);rim*=rim*(3.-2.*rim);
  // What only gives its light to the air behind a scene has no border at all: it fades round, from its middle outwards.
  if(EDGE==4)rim=1.-smoothstep(.1,1.,length(pane*2.-1.));
  // A photograph does not end in haze: at its edge it comes apart into the grains it is made of.
  if(EDGE==0){
    vec2 k=q*330.;uvec2 cell=uvec2(ivec2(floor(k))+4096);uint id=cell.x*1619u+cell.y*31337u;float g=hash(id),size=.30+.22*hash(id*7u+3u);
    vec2 off=vec2(hash(id*3u+1u),hash(id*5u+2u))-.5;
    // Round grains of different sizes, thinning out towards the edge; whole further in.
    float grain=smoothstep(size,size-.16,length(fract(k)-.5-off*.3))*step(g,rim*1.15);
    rim=max(smoothstep(.72,.97,rim),grain);
  }
  // A painting or a plate ends like a sheet cut by hand: a crisp, slightly uneven edge, no haze.
  // Where the threads hold it, that clean edge; where they let go, the edge it would have without them.
  float held=1.;
  if(HOLD!=0.){vec2 hp=HOLD>0.?pane:vec2(1.-pane.x,pane.y);float d=(hp.x*RATIO+hp.y)/(RATIO+1.);held=1.-smoothstep(.12,.30,min(d,1.-d)+(n-.5)*.06);}
  float jag=n2(q*46.)*.55+n2(q*130.)*.45;rim=mix(rim,smoothstep(0.,.0045,edge-.0025-jag*.0095),TIDY*held);
  if(CUTOUT||RAISED||NIGHT>0.)rim=1.; // a thing has its own outline
  float reach=ARRIVE==5?pane.y*1.2:ARRIVE==6?(1.-pane.y)*1.2:ARRIVE==7?pane.x*1.2:distance(pane,vec2(CORE.x,1.-CORE.y));
  float born=smoothstep(0.,.46,SHOW*1.74-reach*.55-n*.55);
  float a=rim*born*smoothstep(.5,1.7,away);
  if(a<.004)discard;
  // A relief seen from the side shows what a camera never saw: the wall between a near thing and what is behind it.
  // There the picture would be pulled like rubber. It is cut instead: a wall that would stretch is not drawn, so the
  // near thing stands free and the river shows in the gap; a wall turned away from the eye is behind its thing anyway.
  vec2 steep=vec2(0.);
  // Which side of a curtain this is: a hair's width of blend, so its edge is not stepped.
  float side=SPLIT<0.?0.:smoothstep(SPLIT-.7*fwidth(pane.x),SPLIT+.7*fwidth(pane.x),pane.x);
  // (A lifted figure has its own outline, and nothing of it is cut by its depth.)
  if(RELIEF>0.&&!CUTOUT&&!RAISED){
    vec2 e=3./vec2(textureSize(DEPTHS,0));
    steep=vec2(textureLod(DEPTHS,uv+vec2(e.x,0.),2.).r-textureLod(DEPTHS,uv-vec2(e.x,0.),2.).r,textureLod(DEPTHS,uv+vec2(0.,e.y),2.).r-textureLod(DEPTHS,uv-vec2(0.,e.y),2.).r);
    if(side>.5){vec2 f=3./vec2(textureSize(DEPTHS2,0));steep=HAS2*vec2(textureLod(DEPTHS2,uv2+vec2(f.x,0.),2.).r-textureLod(DEPTHS2,uv2-vec2(f.x,0.),2.).r,textureLod(DEPTHS2,uv2+vec2(0.,f.y),2.).r-textureLod(DEPTHS2,uv2-vec2(0.,f.y),2.).r);}
    if(SPLIT>=0.)steep*=smoothstep(0.,.035,abs(pane.x-SPLIT));
    float pull=1.+dot(steep/(2.*e)*slope,lean);
    if(pull<=0.)discard;
    a*=1.-smoothstep(1.55,2.5,pull);if(a<.004)discard;
  }
  vec3 c=textureLod(IMG,uv,SOFT).rgb;if(SOFT<.1){c=texture(IMG,uv).rgb;vec2 fine=fwidth(uv)*vec2(textureSize(IMG,0));float large=1.-smoothstep(.55,.95,max(fine.x,fine.y));if(large>0.&&!CUTOUT)c=mix(c,crisp(IMG,uv),large);}
  // A film in the picture's frame (REEL: how far it has come in over the still). It lies where a curtain's second picture
  // would, and has no coarser copies: shown smaller than it is, each pixel is the mean of four places; larger, it is
  // enlarged as a photograph is. All coarse reads stay with the still.
  if(REEL>0.){vec2 wide=fwidth(uv2),fine=wide*vec2(textureSize(IMG2,0));float dense=max(fine.x,fine.y);vec3 f;
    if(dense>1.2){vec2 d=wide*.25,e=vec2(d.x,-d.y);f=(textureLod(IMG2,uv2+d,0.).rgb+textureLod(IMG2,uv2-d,0.).rgb+textureLod(IMG2,uv2+e,0.).rgb+textureLod(IMG2,uv2-e,0.).rgb)*.25;}
    else f=mix(textureLod(IMG2,uv2,0.).rgb,crisp(IMG2,uv2),1.-smoothstep(.55,.95,dense));
    c=mix(c,f,REEL);}
  if(SPLIT>=0.)c=mix(c,SOFT<.1?texture(IMG2,uv2).rgb:textureLod(IMG2,uv2,SOFT).rgb,side);
  // On paper a pale thing would vanish: it gets a thin soft shadow of its own outline.
  if(CUTOUT&&SHADOW>0.){float s=textureLod(IMG,uv,3.5).a;a=born*smoothstep(.5,1.7,away)*smoothstep(.05,.6,s)*.26*SHADOW;if(a<.004)discard;color=vec4(0.,0.,0.,a);return;}
  if(CUTOUT){vec4 t=texture(IMG,uv);a=born*smoothstep(.5,1.7,away)*(CLEAR?t.a:smoothstep(.02,.98,t.a));if(a<.004)discard;c=t.rgb/max(t.a,CLEAR?.004:.02)*(CLEAR?1.:mix(.95,1.,PAPER));}
  // A black ground is not a black box: it gives way to the night of the stage, and only its own lights stay.
  if(NIGHT>0.&&!RAISED&&!CUTOUT){float ground=NIGHT>1.5?1.:textureLod(DARK,uv,0.).r,lum=max(c.r,max(c.g,c.b));a*=mix(1.,smoothstep(.02,.112,lum),ground)*smoothstep(0.,.06,edge);if(a<.004)discard;}
  // With an outline the picture has two depths: the subject, and all behind it.
  if(RAISED)a*=smoothstep(.02,.15,texture(IMG,uv).a);else if(LAYER==2)a*=smoothstep(.35,.75,texture(MASK,uv).r);
  a*=SOLO;if(a<.004)discard;
  // What brings its own outline (CLEAR: a mark, a logo) also keeps its own colours: it is drawn as its file has it.
  c=CLEAR?c*c:treat(c*c,FX,TINT,SHADE,GRAIN,uv);
  // Among several things the one under the hand is lit, and the others step back a little.
  if(LITA>0.){vec2 dd=abs(uv-LIT.xy)/LIT.zw;float on=1.-smoothstep(.92,1.2,max(dd.x,dd.y));c*=mix(1.-.30*LITA,1.+.20*LITA,on);}
  if(DROP>0.){float d=textureLod(IMG,uv-vec2(.012,.02),2.).a;if(DROP>.31)d=max(d,smoothstep(.25,.6,texture(IMG,uv).a));c*=1.-DROP*d;} // past the usual lift (a thing brought near) the shadow also lies on the very place the thing left
  // The thing that has come near carries a thin light along its outline: it is told from all that is behind it.
  if(RAISED&&RIM>0.){float e=textureLod(IMG,uv,1.).a;c+=RIM*.5*(1.-smoothstep(.15,.23,e))*smoothstep(.04,.15,e)*vec3(1.,.95,.84);}
  // A picture come apart (drawLayers): what stays behind the thing parts into planes by the picture's own depth. A plane
  // keeps what lies in its band; the farthest also keeps the place of what lies nearer, as the shade those things leave
  // on it and never as themselves. And each takes the shadow of the nearer ones, a little down and to the right of them.
  if(BANDED>0){float f=.035,d=textureLod(DEPTHS,uv,1.).r,over=smoothstep(BAND.y-f,BAND.y+f,d),under=1.-smoothstep(BAND.x-f,BAND.x+f,d);
    if(BANDED==1){a*=(1.-over)*(1.-under);if(a<.004)discard;}
    else{vec3 behind=textureLod(IMG,uv,5.).rgb;c=mix(c,behind*behind*.4,over);}
    float shed=smoothstep(BAND.y-f,BAND.y+f,textureLod(DEPTHS,uv-vec2(.014,.022),3.).r);c*=1.-SHED*shed*(1.-over);}
  if(RAISED&&SWELL>0.){
    // Its own volume takes the light, which wanders slowly.
    vec2 e=3./vec2(textureSize(IMG,0));float du=textureLod(IMG,uv+vec2(e.x,0.),2.).a-textureLod(IMG,uv-vec2(e.x,0.),2.).a,dv=textureLod(IMG,uv+vec2(0.,e.y),2.).a-textureLod(IMG,uv-vec2(0.,e.y),2.).a;
    vec3 nn=normalize(vec3(-du*7.,dv*7.,1.)),l=normalize(vec3(sin(TIME*.35)*.8,.6,.75));
    float turnAway=pow(1.-nn.z,1.6);c*=mix(1.,.46+.64*max(dot(nn,l),0.),SWELL);c=mix(c,c*.55+WRAP*.10,min(1.,turnAway*1.5)*.7*SWELL);
  }
  // A picture with depth takes a little of the slow, wandering light, as a relief does: slopes that face it gain a
  // touch, those that turn from it lose a touch. It is a sheen, never a new lighting: the picture keeps its own.
  if(RELIEF>0.&&!CUTOUT){
    vec3 nn=normalize(vec3(-steep.x*5.,steep.y*5.,1.)),l=normalize(vec3(sin(TIME*.35)*.8,.6,.75));
    c*=1.+clamp(dot(nn,l)-l.z,-.3,.3)*.3*LIGHTED;
    // Under the viewer's hand the light is theirs: it rakes across the relief from where they point, as a lamp held
    // close to a carving would. Only slopes answer it; a flat stretch stays as it was, so nothing looks spotlit.
    if(TORCH.z>0.){vec2 to=(TORCH.xy-gl_FragCoord.xy)/TORCH.w;vec3 lamp=normalize(vec3(to,.3)),fine=normalize(vec3(-steep.x*14.,steep.y*14.,1.));
      c*=1.+clamp(dot(fine,lamp)-lamp.z,-.6,.9)*1.6*exp(-dot(to,to))*TORCH.z*min(1.,RELIEF*6.);}
  }
  if(EDGE==2&&!CUTOUT&&!RAISED)c*=mix(.18,1.,smoothstep(0.,.05,edge-.03-n*.13));
  // A border that lights up suits the dark; on paper the picture only fades.
  float spark=(smoothstep(.0,.3,born)*(1.-smoothstep(.35,.95,born))+.5*(1.-smoothstep(.15,.8,rim)))*(1.-PAPER);
  c=mix(c,c*1.35+.01,spark*.4);
  // The curtain's edge: a thin line of light with a faint glow on each side; on paper a dark hairline.
  if(SPLIT>=0.){float d=abs(pane.x-SPLIT)/max(fwidth(pane.x),1e-5),line=1.-smoothstep(.5,1.6,d),glow=exp(-d/7.)*.22;
    c=mix(c*(1.-.28*exp(-d/2.2)*(1.-line)),vec3(mix(1.,.08,PAPER)),line*.92)+vec3(.95,.92,.85)*glow*(1.-PAPER);}
  color=vec4(c*VEIL*a,a);
}`;
  // Spheres and rods drawn as exact surfaces: each pixel finds its own normal
  // and depth, so bodies pass behind and through each other as real ones do.
  const solidSource=common+lens+`uniform bool ROD;uniform vec4 A[60],B[60];uniform vec3 CA[60],CB[60];
out vec2 q;out vec3 mid,axis,across;out float rad,span;flat out vec3 ca,cb;flat out float alive,seed;
void main(){
  vec2 o=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);
  int i=gl_InstanceID;vec3 a=A[i].xyz*VIEW,v;float d;ca=CA[i];cb=CB[i];rad=A[i].w;alive=B[i].w;seed=fract(float(i)*.618);
  if(ROD){vec3 b=B[i].xyz*VIEW;axis=b-a;span=length(axis);axis/=max(span,1e-4);mid=(a+b)*.5;across=normalize(cross(axis,normalize(mid)));
    v=mid+axis*o.y*span*.5+across*o.x*rad;q=vec2(o.x,o.y*.5+.5);}
  else{mid=a;axis=vec3(0.);across=vec3(0.);span=0.;vec3 f=normalize(a),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x);v=a+(x*o.x+y*o.y)*rad*1.06-f*rad*.2;q=o*1.06;}
  gl_Position=vec4(v.xy*LENS,(v.z-.05)*1.002-.05,v.z);
}`;
  const solidInk=`#version 300 es
precision highp float;in vec2 q;in vec3 mid,axis,across;in float rad,span;flat in vec3 ca,cb;flat in float alive,seed;
uniform bool ROD;uniform float SHOW,HEAT,PAPER,FINE,TIME;uniform vec3 GLOW;out vec4 color;
void main(){
  // A graph is not a thing with weight: its links are threads of light with a spark running the way they lead,
  // its parts are fine rings round a small light. Nothing is shaded, nothing hides anything.
  if(FINE>.5){
    float a,white;vec3 c;
    if(ROD){float x=abs(q.x),core=smoothstep(.2,.04,x),halo=exp(-x*x*7.)*.22,run=exp(-pow((q.y-fract(TIME*.14+seed))/.06,2.));
      c=mix(ca,cb,smoothstep(.1,.9,q.y));a=core*(.5+1.3*run)+halo*(.5+2.4*run);white=.18+.6*run*core;}
    else{float d=length(q),ring=smoothstep(.055,.0,abs(d-.92))*.62,core=smoothstep(.3,.1,d),glow=exp(-d*d*4.5)*.34;
      c=ca;a=ring+core+glow*(1.+HEAT*2.2);white=core*.72+HEAT*.25;}
    // On the dark stage it is light, brightest at the core; on paper the same drawing is ink, darkest at the core.
    a=min(1.,a*mix(1.,1.6,PAPER))*alive*SHOW;if(a<.012)discard;
    color=vec4(mix(mix(c,vec3(1.),white),mix(c*c*.5,vec3(.05,.06,.08),min(1.,white+.2)),PAPER)*a,a*mix(.22,1.,PAPER));gl_FragDepth=gl_FragCoord.z;return;
  }
  vec3 n,at,base;float edge;
  if(ROD){float x=clamp(q.x,-1.,1.),z=sqrt(max(0.,1.-x*x));vec3 front=normalize(cross(across,axis));if(front.z>0.)front=-front;n=across*x+front*z;at=mid+axis*(q.y-.5)*span+n*rad;
    base=mix(ca,cb,smoothstep(.47,.53,q.y));edge=smoothstep(1.,.86,abs(q.x));}
  else{float d=dot(q,q);if(d>1.)discard;vec3 f=normalize(mid),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x);n=x*q.x+y*q.y-f*sqrt(1.-d);at=mid+n*rad;base=ca;edge=smoothstep(1.,.93,d);}
  float a=alive*SHOW*edge;if(a<.02)discard;
  vec3 l=normalize(vec3(-.45,.75,-.6)),e=-normalize(at),h=normalize(l+e);
  float lit=max(0.,dot(n,l)*.62+.38),rim=pow(1.-max(0.,dot(n,e)),2.6),shine=pow(max(0.,dot(n,h)),60.),sky=.5+.5*n.y;
  base*=base;
  vec3 c=base*(.10+1.05*lit*lit)+base*mix(vec3(.10,.12,.18),vec3(.28,.30,.34),sky)*.5+mix(base,GLOW,.6)*rim*.85+vec3(1.)*shine*.75+base*HEAT*1.7;
  c=mix(c,base*(.42+.62*lit)+mix(base,GLOW,.4)*rim*.25+vec3(1.)*shine*.5+base*HEAT*1.2,PAPER);
  color=vec4(c*a,a);
  float z=at.z;gl_FragDepth=clamp((((z-.05)*1.002-.05)/z)*.5+.5,0.,1.);
}`;
  // Curves that leave the picture. They come forward or fall back as they go, so
  // that the canvas opens into the space around it.
  const strokeSource=common+lens+`uniform vec3 AT,TONE[4];uniform mat3 TURN;uniform vec2 OFF,SCALE;uniform float TIME,SHOW,GROW,LIGHT,WAVY,AIRY,ALONG,LOOP,WOVEN;uniform vec3 AIR;uniform sampler2D LN;out vec4 ink;
void main(){
  int k=gl_VertexID,i=gl_InstanceID;vec4 a=texelFetch(LN,ivec2(k,i),0),b=texelFetch(LN,ivec2(min(k+1,110),i),0),o=texelFetch(LN,ivec2(112,i),0);
  // Neighbours share their movement: o.a runs round the border once.
  float t=float(k)/111.,far=a.z,h=hash(uint(i)*7u+3u),free=smoothstep(.0,.5,far),u=o.a*6.28319;
  vec2 d=b.xy-a.xy,n=normalize(vec2(-d.y,d.x)+1e-6),q=a.xy+WAVY*n*free*(.034*sin(TIME*.55+t*7.+u*3.)+.016*sin(TIME*.8-t*13.+u*8.));
  vec3 p=AT+TURN*vec3((q-OFF)*SCALE,.015+free*far*mix(.22*sin(u*3.+TIME*.11),.42*sin(u*3.+TIME*.11)+.24*sin(u*7.+1.3-TIME*.17)+.05,WAVY));
  float depth;gl_Position=see(p,depth);
  float grown=smoothstep(GROW*1.12,GROW*1.12-.12,t),run=pow(.5+.5*sin(t*7.-TIME*1.25+u*5.+h*1.2),12.);
  // On the picture itself nothing is drawn; at its edge the stroke goes on.
  // A frame runs whole round the picture; other strokes fade as they leave it.
  float edge=smoothstep(-.001,.030,far),away=mix((1.-smoothstep(.45,1.,t))*(1.-.45*smoothstep(.3,1.3,far)),1.-smoothstep(.5,1.75,far),ALONG);
  vec3 c=mix(o.rgb,mix(TONE[1],TONE[2],.5),.22+.45*free);c=mix(c,AIR*1.7+.08,AIRY*(.10+.25*free));
  float v=edge*away*grown*SHOW*LIGHT*smoothstep(.4,1.2,depth);
  // A frame that waits for its picture is being woven: each thread is drawn round by a point of light, the end of it
  // fading long after, some one way and some the other, without end. When the picture is here the threads come to rest
  // and hold it by two corners (how strongly each point holds is the fourth number of the point).
  if(LOOP>0.){float way=mod(float(i),2.)*2.-1.,d=fract((TIME*(.050+.018*h)+u*.37+h-t)*way),trail=pow(1.-d,1.5),head=exp(-d*70.);
    v*=mix(a.w,.34+2.3*trail+3.4*head,WOVEN);c=mix(c,vec3(1.),.55*head*WOVEN);}
  ink=vec4(c*(.24+.34*h*h+.95*run*(1.-.7*WOVEN))*v,v*.3);
}`;
  // The marks themselves: exact shapes with a lit border, the river's threads in them.
  const markSource=common+lens+`uniform vec3 AT;uniform mat3 TURN;uniform float FIT,PXW;uniform sampler2D FMRK;out vec2 q;flat out vec4 A,B,C,D;
void main(){
  int i=gl_InstanceID,v=gl_VertexID;A=texelFetch(FMRK,ivec2(0,i),0);B=texelFetch(FMRK,ivec2(1,i),0);C=texelFetch(FMRK,ivec2(2,i),0);D=texelFetch(FMRK,ivec2(3,i),0);
  vec2 o=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.),c,s;int t=int(A.x+.5);
  if(t==0){c=B.xy;s=B.zw;}else if(t==1){c=vec2(0.);s=vec2(B.y);}else if(t==2){c=B.xy;s=vec2(B.z);}
  else if(t==3){c=(B.xy+B.zw)*.5;s=abs(B.zw-B.xy)*.5+C.x;}else{c=(B.xy+B.zw)*.5;s=vec2((B.z-B.x)*.5,abs(B.w-B.y)*.5+max(C.x,C.y)*.5);}
  q=c+o*(s+PXW*2.);float depth;gl_Position=see(AT+TURN*(vec3(q,A.y*.10)*FIT),depth);
}`;
  const markInk=common+`in vec2 q;flat in vec4 A,B,C,D;uniform float PXW,SHOW,TIME,PAPER;out vec4 color;
void main(){
  int t=int(A.x+.5);float d;
  if(t==0){float r=min(min(B.z,B.w),PXW*4.);vec2 e=abs(q-B.xy)-B.zw+r;d=length(max(e,0.))+min(max(e.x,e.y),0.)-r;}
  else if(t==1){float r=length(q),a=atan(q.x,q.y),m=(B.z+B.w)*.5;d=max(max(B.x-r,r-B.y),(abs(mod(a-m+9.42478,6.28319)-3.14159)-(B.w-B.z)*.5)*r);}
  else if(t==2)d=length(q-B.xy)-B.z;
  else if(t==3){vec2 g=B.zw-B.xy,p=q-B.xy;d=length(p-g*clamp(dot(p,g)/max(dot(g,g),1e-9),0.,1.))-C.x;}
  else{float w=B.z-B.x,u=clamp((q.x-B.x)/w,0.,1.),s=u*u*(3.-2.*u),k=(B.w-B.y)*6.*u*(1.-u)/w;d=max((abs(q.y-mix(B.y,B.w,s))-mix(C.x,C.y,s)*.5)/sqrt(1.+k*k),max(B.x-q.x,q.x-B.z));}
  float aa=max(length(vec2(dFdx(q.x),dFdy(q.y))),1e-6),fill=1.-smoothstep(-.6*aa,.6*aa,d);if(fill<=0.)discard;
  float edge=1.-smoothstep(aa*.9,aa*2.4,-d),x=q.x/PXW,y=q.y/PXW,u=y/15.+.8*sin(x/74.+TIME*.5)+.45*sin(x/31.-TIME*.36+B.x*9.),wd=fwidth(u);
  float thread=t==3?0.:(1.-smoothstep(.5,1.3,abs(fract(u)-.5)/max(wd,1e-4)))*(1.-smoothstep(.2,.45,wd)),run=pow(.5+.5*sin(x/46.-TIME*1.7+floor(u)*1.9),5.);
  vec3 ink=D.rgb,c=t==3?ink*1.05:ink*(.27+.34*A.y)+ink*thread*(.10+.34*run)+ink*edge*(.50+.7*A.y);
  c=mix(c,t==3?ink*.8:vec3(.90)-(vec3(.90)-ink)*(.40+.2*edge),PAPER)*(1.-.5*A.z*(1.-PAPER));
  float alpha=fill*A.w*(t==3?1.:.94);color=vec4(c*alpha,alpha)*SHOW;
}`;
  const quadSource=`#version 300 es
out vec2 uv;void main(){uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(uv*2.-1.,0.,1.);}`;
  const blurSource=`#version 300 es
precision highp float;in vec2 uv;out vec4 color;uniform sampler2D IMG;uniform vec2 D;uniform float CUTOFF,MATTE;
void main(){vec3 s=vec3(0.);float w[5]=float[](.227,.194,.121,.054,.016);
  for(int i=-4;i<=4;i++){vec4 t=texture(IMG,uv+D*float(i)*1.4);s+=max(t.rgb*(1.-MATTE*clamp(t.a*1.6,0.,1.))-CUTOFF,0.)*w[abs(i)];}color=vec4(s,1.);}`;
  const finalSource=`#version 300 es
precision highp float;in vec2 uv;out vec4 color;uniform sampler2D IMG,GLOW,WIDE;uniform float TIME,RUSH,RATIO,PIC,PAPER,GLOWK,TOPL,SLOW,BACK,WAVE;uniform vec4 SHEET;uniform vec3 FIELD[9],GROUND,WARM,PAPERC,INKC;uniform vec4 TEXT,SPOTS[12];uniform float WORDS;uniform vec2 AIM;uniform vec4 SUN;uniform vec3 SUNC;uniform float FLASH,DIM,CLOUDS;
float lump(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453),b=fract(sin(dot(i+vec2(1.,0.),vec2(127.1,311.7)))*43758.5453),c=fract(sin(dot(i+vec2(0.,1.),vec2(127.1,311.7)))*43758.5453),d=fract(sin(dot(i+vec2(1.,1.),vec2(127.1,311.7)))*43758.5453);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+TIME*7.)*43758.5453);}
// A sheet laid over the scene from the right: where its edge runs at a height.
// The edge is never straight: it sways like something soft held at both ends,
// flexes while it moves, and leans towards the hand.
float sheetEdge(float y){
  float sway=.030*sin(y*2.6+WAVE*.37)+.014*sin(y*6.1-WAVE*.53+1.7)+.006*sin(y*13.+WAVE*.71);
  float belly=.052*sin(y*3.14159);
  return SHEET.x-belly*(.55+SHEET.y)-sway*(.5+SHEET.y*1.6)-SHEET.w*.045*exp(-pow((y-SHEET.z)/.2,2.));
}
vec3 film(vec3 c){c=c*(1.+c*.12)/(1.+c*.62);c=pow(max(c,0.),vec3(.4545));return mix(c,c*c*(3.-2.*c),.28);}
void main(){
  vec2 d=uv-AIM;vec3 c;
  float spread=RUSH*.0032*min(dot(d,d),.5);
  c.r=texture(IMG,uv-d*spread).r;c.g=texture(IMG,uv).g;c.b=texture(IMG,uv+d*spread).b;
  vec2 q=(uv-vec2(.5,.54))*vec2(RATIO,1.);
  float cover=texture(IMG,uv).a,cv=clamp(cover,0.,1.);
  // Where a picture is, its edges get back the little that drawing it in space took from them: a touch, so that
  // nothing rings; threads, grains and the air are left as they are.
  {vec2 e=1./vec2(textureSize(IMG,0));vec3 near=(texture(IMG,uv+vec2(e.x,0.)).rgb+texture(IMG,uv-vec2(e.x,0.)).rgb+texture(IMG,uv+vec2(0.,e.y)).rgb+texture(IMG,uv-vec2(0.,e.y)).rgb)*.25;
    c=max(c+(c-near)*.4*smoothstep(.6,1.,cv)*PIC,0.);}
  // A soft shade only where words are, so that they read on any picture.
  vec2 t=max(abs(uv-TEXT.xy)-TEXT.zw,0.)*vec2(RATIO,1.);
  float shade=TEXT.z>0.?exp(-dot(t,t)*46.)*WORDS:0.;
  // Small words in colour (prices, the next subject) get their own quiet patch.
  for(int i=0;i<12;i++){vec4 b=SPOTS[i];if(b.z<=0.)break;vec2 e=max(abs(uv-b.xy)-b.zw,0.)*vec2(RATIO,1.);shade=max(shade,.72*exp(-dot(e,e)*700.));}
  vec3 bloom=(texture(GLOW,uv).rgb*.34+texture(WIDE,uv).rgb*.36)*GLOWK;
  // The light of the place: from the surface above, from a fire below, or all round.
  float up=TOPL>0.?uv.y:1.-uv.y,an=atan(uv.x-.5+.06*sin(SLOW*.05),1.28-up),shaft=pow(.5+.5*sin(an*21.+1.7*sin(SLOW*.11))*sin(an*9.-SLOW*.07),3.)*smoothstep(.15,1.,up);
  vec2 g=clamp(uv,0.,.999)*2.,gf=fract(g);gf=gf*gf*(3.-2.*gf);int gi=int(g.x)+(int(g.y))*3;vec3 air=mix(mix(FIELD[gi],FIELD[gi+1],gf.x),mix(FIELD[gi+3],FIELD[gi+4],gf.x),gf.y);
  vec3 place=air*(1.15-.8*smoothstep(0.,.95,length(q))*(1.-.45*abs(TOPL)))*(1.+abs(TOPL)*(2.3*up*up-.62))+air*shaft*1.5*max(TOPL,0.);
  // The whole scene can step back, for something that stands in front of all of it.
  c*=1.-.8*BACK;
  vec3 dark=c+place*(1.-cv)+WARM*.05*exp(-dot(q,q)*2.6)*(1.-cv);
  // Under the words a picture may be no brighter than they can be read on: a dark one
  // gives way a little, a white one a great deal.
  // It is the picture itself, darkened as a whole: how much is read from what lies round about, not from each point, or
  // every tone would come out the same grey. Only what still shines through the words afterwards is held down.
  if(shade>.004){float mean=0.;for(int i=0;i<12;i++){float an=float(i)*2.4,ro=.012+.0065*float(i);vec4 m=texture(IMG,uv+vec2(cos(an)/RATIO,sin(an))*ro);mean+=dot(m.rgb,vec3(.3,.55,.15));}
    mean=mean/12.+dot(place,vec3(.3,.55,.15))*(1.-cv);float k=min(.55,.062/max(mean,.001));vec3 low=dark*k;float y=dot(low,vec3(.3,.55,.15));low*=1./(1.+max(y-.10,0.)*7.);dark=mix(dark,low,shade);}
  // Light blooms around points. A photograph keeps its own light and detail.
  dark+=bloom*(1.-.8*BACK)*(1.-.82*clamp(cover*1.1-.25,0.,1.)*PIC)*(1.-.5*shade)*mix(1.,min(1.,.12/max(dot(bloom,vec3(.3,.55,.15)),.001)),shade);
  // The sky of the place. Its sun is a small disc in a wide glow with slow rays, where the sky says it stands: it
  // lights the air, hardly the picture. An overcast takes light and colour away; lightning gives the whole air a
  // cold light for an instant.
  if(SUN.z>0.){vec2 sv=(uv-SUN.xy)*vec2(RATIO,1.);float r2=dot(sv,sv),an2=atan(sv.y,sv.x);
    float rays=pow(.5+.5*sin(an2*14.+SLOW*.03)*sin(an2*5.-SLOW*.02),4.)*exp(-r2*2.2)*.22;
    dark+=SUNC*SUN.z*(smoothstep(.0009,.0004,r2)*1.4+exp(-r2*14.)*.42+exp(-r2*2.2)*.09+rays*.8)*(1.-cv*.85)*(1.-.6*shade);}
  // A covered sky is seen, not only felt as less light: pale masses of cloud lie over the upper part of the air and
  // go with the wind, thick where the sky is closed, torn where it is half open; under them the light is flatter.
  if(DIM>0.){
    // Their edges are drawn out and torn by the wind itself: one field bends the next, down to fine wisps.
    vec2 cp=vec2(uv.x*RATIO*1.5+CLOUDS,uv.y*2.6),bent=vec2(lump(cp*1.9+3.1),lump(cp*1.9+vec2(7.7,1.3)))-.5;cp+=bent*.42;cp+=(vec2(lump(cp*4.7+1.7),lump(cp*4.7+9.2))-.5)*.32;
    float cl=lump(cp*1.35)*.42+lump(cp*2.9+vec2(CLOUDS*.8,3.))*.27+lump(cp*6.3+vec2(CLOUDS*1.6,5.))*.17+lump(cp*13.7)*.09+lump(cp*29.)*.05;
    float mass=smoothstep(.62-.34*DIM,.86-.3*DIM,cl)*smoothstep(.30,.95,uv.y);
    dark=mix(dark,vec3(dot(dark,vec3(.3,.55,.15))),.4*DIM)*(1.-.30*DIM);
    dark+=mix(vec3(.50,.54,.60),SUNC*.6,.25*SUN.z)*mass*DIM*.62*(1.-cv*.9)*(1.-.6*shade);}
  dark+=vec3(.72,.80,1.)*FLASH*(.55-.3*cv)*(1.-.5*shade);
  dark=film(dark);
  dark*=1.-.30*smoothstep(.45,1.15,length((uv-.5)*vec2(min(RATIO,1.5),1.1)));
  dark+=(grain(gl_FragCoord.xy)-.5)*.022;
  vec3 light=dark;
  if(PAPER>0.){
    // On paper, light becomes ink: the brighter the points, the darker the line,
    // in their own hue. Photographs and solid bodies keep their true colours.
    // Where a photograph is, its own light is not ink: only what lies beyond it counts.
    float v=(max(max(c.r,c.g),c.b)+dot(bloom,vec3(.33))*.10)*(1.-cv);
    vec3 h=c/max(v,1e-4);float sat=1.-min(min(h.r,h.g),h.b)/max(max(max(h.r,h.g),h.b),1e-4);
    vec3 ink=mix(INKC*.45,h*h*.42,sat);
    vec3 paper=PAPERC*mix(vec3(1.),.88+.24*WARM/max(max(WARM.r,WARM.g),max(WARM.b,1e-3)),.08);
    // Ink never quite fills: a dense crowd reads as fine hatching, not a blot.
    vec3 lined=mix(paper,ink,(1.-exp(-v*1.9))*.86);
    lined=mix(lined,paper,.82*shade);
    float w=smoothstep(.06,.8,cv);
    light=w*film(c/max(cv,.06))+(1.-w)*lined;
    light=mix(light,paper,max(.55*shade*cv,.84*BACK));
    light*=1.-.05*smoothstep(.55,1.2,length((uv-.5)*vec2(min(RATIO,1.5),1.1)));
    light+=(grain(gl_FragCoord.xy)-.5)*.006;
  }
  vec3 seen=mix(dark,light,PAPER);
  if(SHEET.x<1.3){
    float e=sheetEdge(uv.y),d=(uv.x-e)*RATIO,lean=(sheetEdge(uv.y+.006)-sheetEdge(uv.y-.006))/.012*RATIO;
    vec2 out2=normalize(vec2(-1.,lean));
    // What lies under its edge is shaded by it, most right beneath: the sheet has a height above the scene.
    float under=step(d,0.)*(.62*exp(d*30.)+.26*exp(d*7.));
    seen*=1.-under*mix(1.,.55,PAPER);
    // The sheet itself, in the air of the place, darker than the scene; the river still shows in it, faintly, as if pressed into it.
    vec3 body=mix(air*.10+vec3(.011,.012,.014)+c*.045,PAPERC*.945-c*.03,PAPER);
    // Far from its edge it lies flat and falls into shade.
    body*=mix(1.16-.42*smoothstep(0.,.95,d),1.01-.05*smoothstep(0.,.95,d),PAPER);
    // It curls up towards its edge and takes the light there, more where it bulges out.
    float curl=exp(-max(d,0.)*5.2),lit=.5+.5*dot(out2,normalize(vec2(-.55,.84)));
    body*=1.+curl*(.7+2.6*lit)*mix(1.,-.09,PAPER);
    body+=mix(air*.75+.06,vec3(-.06),PAPER)*curl*curl*(.25+lit);
    // Its cut edge: a thin bright line, as on every sheet cut in this place.
    float rim=smoothstep(.0052,.0006,d)*step(0.,d);
    body=mix(body,mix(air*1.9+vec3(.34),PAPERC*.62,PAPER),rim*(.45+.55*lit));
    body+=(grain(gl_FragCoord.xy*1.3)-.5)*mix(.016,.008,PAPER);
    seen=mix(seen,body,smoothstep(-.0009,.0009,d));
  }
  color=vec4(seen,1.);
}`;
  // A model's own shape may fail quietly; the stage itself may not.
  function build(vertex,fragment,loud=false){
    const program=gl.createProgram(),parts=[[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]].map(([type,source])=>{
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);gl.attachShader(program,s);return s});
    gl.linkProgram(program);
    const places={};let state;
    return {program,at:name=>name in places?places[name]:places[name]=gl.getUniformLocation(program,name),
      // Compilation continues on another thread. Never stall a frame for it.
      get ready(){
        if(state!==undefined)return state;
        if(quick&&!gl.getProgramParameter(program,quick.COMPLETION_STATUS_KHR))return false;
        state=gl.getProgramParameter(program,gl.LINK_STATUS);
        if(!state){this.error=parts.map(s=>gl.getShaderInfoLog(s)).filter(Boolean).join('\n')||gl.getProgramInfoLog(program)||'link failed';if(loud)console.error('Drawing program:',this.error.slice(0,300))}
        parts.forEach(s=>gl.deleteShader(s));
        return state;
      },drop(){state??=false;gl.deleteProgram(program)}}; // (dropped while it was being compiled, it is not asked about again)
  }
  // A map's own lines: borders, shores, rivers, roads, whole, on the relief.
  // Each line is a band of its own width in pixels, two vertices per point, its edges smoothed over one pixel: a
  // road, a shore or a route keeps the same width wherever it lies and however dense the screen. Only a route moves.
  const chartSource=common+lens+`uniform vec3 AT;uniform mat3 TURN;uniform float FIT,SHOW,TIME,THICK;uniform vec2 PX;uniform int P;uniform sampler2D LN;out vec4 ink;out float across,wide;
vec4 at(int k,int i,out float depth,out float w){vec4 a=texelFetch(LN,ivec2(clamp(k,0,P-1),i),0);w=a.w;return see(AT+TURN*(a.xyz*FIT),depth);}
void main(){
  int k=gl_VertexID>>1,i=gl_InstanceID;float side=(gl_VertexID&1)==0?-1.:1.,depth,d0,d1,w,w0,w1;
  vec4 o=texelFetch(LN,ivec2(P,i),0),c=at(k,i,depth,w),c0=at(k-1,i,d0,w0),c1=at(k+1,i,d1,w1);
  vec2 dir=(c1.xy/c1.w-c0.xy/c0.w)*PX;float l=length(dir);
  bool moving=o.a>=10.;float px=(moving?o.a-10.:o.a)*THICK,band=max(px,1.),hw=l>1e-4?band*.5+1.:0.;
  gl_Position=c+vec4(vec2(-dir.y,dir.x)/max(l,1e-4)*hw*side/PX*2.*c.w,0.,0.);
  across=side*hw;wide=band;
  float run=moving?pow(.5+.5*sin(float(k)*.21-TIME*1.1),14.):0.;
  float v=w*SHOW*smoothstep(.4,1.2,depth)*min(1.,px);ink=vec4(o.rgb*(.85+1.1*run)*v,v*.5);
}`;
  const chartInk=common+`in vec4 ink;in float across,wide;out vec4 color;uniform float COVER;
void main(){float a=clamp(wide*.5+.5-abs(across),0.,1.);color=vec4(ink.rgb*a,ink.a*a*COVER);}`;
  const chartP=build(chartSource,chartInk,true);
  // The ground of a map: a mesh lying on the relief, painted by the atlas (land, water, slopes). It is light added
  // to the night, as everything here, so on paper it turns into a faint ink like the rest.
  const groundSource=common+lens+`uniform vec3 AT;uniform mat3 TURN;uniform float FIT,SHOW;uniform ivec2 G;uniform sampler2D GRID;out vec2 uv;out float lit;
void main(){
  int c=gl_VertexID/6,v=gl_VertexID%6,i=c%(G.x-1),j=c/(G.x-1);ivec2 q=ivec2(i,j)+ivec2(v==1||v==2||v==4?1:0,v==2||v==4||v==5?1:0);
  vec4 a=texelFetch(GRID,q,0);float depth;gl_Position=see(AT+TURN*(a.xyz*FIT),depth);uv=(vec2(q)+.0)/vec2(G-1);lit=SHOW*smoothstep(.4,1.2,depth);
}`;
  const groundInk=common+`in vec2 uv;in float lit;out vec4 color;uniform sampler2D PAINT;void main(){vec4 t=texture(PAINT,uv);color=vec4(t.rgb*lit,0.);}`;
  const groundP=build(groundSource,groundInk,true);
  const strokeP=build(strokeSource,inkSource,true),markP=build(markSource,markInk,true),solid=build(solidSource,solidInk,true),river=build(riverSource,inkSource,true),pane=build(photoSource,photoInk,true),blur=build(quadSource,blurSource,true),last=build(quadSource,finalSource,true);
  const mechs=window.makeMechanisms?makeMechanisms(gl,{worker:'kit.js'}):null;
  // Free solid things, each a program a builder wrote; the library of shapes they call comes with the page.
  const solids=window.makeSolids&&window.SOLID_LIBRARY?makeSolids(gl,{library:window.SOLID_LIBRARY}):null;
  // How large a solid's sphere stands in the units a model of bodies fills: a little less than half its height.
  const SOLID=1.2;
  gl.bindVertexArray(gl.createVertexArray());
  const blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([20,22,26,255]));
  // ---- targets
  // The canvas's size in page pixels, read once a frame: reading it from the element costs a style check each time.
  let W=0,H=0,CW=1,CH=1,sized='',resized=-1e4,quality=1,thrift=1,targets;
  function target(w,h,half,deepness){
    const tex=gl.createTexture(),fbo=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    if(half)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    let z;if(deepness){z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z)}
    return {tex,fbo,w,h,drop(){gl.deleteTexture(tex);gl.deleteFramebuffer(fbo);if(z)gl.deleteRenderbuffer(z)}};
  }
  function resize(){
    const box=canvas.getBoundingClientRect();CW=box.width;CH=box.height;const scale=Math.min(devicePixelRatio||1,2,Math.sqrt(8.3e6/(box.width*box.height)))*quality; // every pixel of a dense screen, up to those of a 4K one
    const w=Math.max(2,Math.round(box.width*scale)),h=Math.max(2,Math.round(box.height*scale));
    // Another size of window: what eases to its place at rest hurries there, and the way on finds its place anew.
    if(sized&&sized!==box.width+'x'+box.height){resized=performance.now();if(to)placeDoor()}sized=box.width+'x'+box.height;
    if(w===W&&h===H)return;
    W=canvas.width=w;H=canvas.height=h;
    if(targets)Object.values(targets).forEach(t=>t.drop());
    const q=n=>[Math.max(2,Math.round(W/n)),Math.max(2,Math.round(H/n))];
    targets={main:target(W,H,deep,true),a:target(...q(4),deep),b:target(...q(4),deep),c:target(...q(12),deep),d:target(...q(12),deep)};
  }
  // ---- things the crowd can be
  const defaults=[[.016,.017,.022],[.34,.27,.16],[.95,.90,.80],[.12,.25,.30]];
  let palette=defaults;
  function tones(image){
    const c=document.createElement('canvas');c.width=c.height=28;
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,28,28);
    const d=x.getImageData(0,0,28,28).data,list=[];
    for(let i=0;i<d.length;i+=4){
      if(d[i+3]<90)continue;
      const p=[d[i],d[i+1],d[i+2]].map(v=>(v/255)**2.2),max=Math.max(...p),min=Math.min(...p);
      list.push({p,l:p[0]*.3+p[1]*.55+p[2]*.15,s:max?(max-min)/max:0});
    }
    if(list.length<12)return palette;
    list.sort((a,b)=>a.l-b.l);
    const mean=part=>part.reduce((s,v)=>add(s,v.p,1/part.length),[0,0,0]);
    const vivid=[...list].sort((a,b)=>b.s*Math.sqrt(b.l)-a.s*Math.sqrt(a.l)).slice(0,60);
    const lift=(p,to)=>{const l=p[0]*.3+p[1]*.55+p[2]*.15||.001;return p.map(v=>Math.min(1.3,v*to/l))};
    const dark=lift(mean(list.slice(0,200)),.018),accent=lift(mean(vivid),.26),light=mix3(lift(mean(list.slice(-70)),.8),[.9,.9,.88],.35);
    // The neighbour: the vivid colour of the picture furthest from its main one.
    const far=(a,b)=>{const x=unit(a),y=unit(b);return 1-(x[0]*y[0]+x[1]*y[1]+x[2]*y[2])};
    const other=[...vivid,...list.slice(250,700)].reduce((m,v)=>far(v.p,accent)*Math.sqrt(v.s+.05)>far(m.p,accent)*Math.sqrt(m.s+.05)?v:m,vivid[0]);
    return [dark,accent,light,lift(other.p,.19)];
  }
  // Without a photograph the subject still has its own true colour.
  function hue(hex){
    const p=hex.slice(1).match(/../g).map(h=>(parseInt(h,16)/255)**2.2),l=p[0]*.3+p[1]*.55+p[2]*.15||.01;
    const to=(q,v)=>{const m=q[0]*.3+q[1]*.55+q[2]*.15||.01,rich=q.map(x=>Math.max(0,m+(x-m)*1.45)),k=v/(rich[0]*.3+rich[1]*.55+rich[2]*.15||.01);return rich.map(x=>Math.min(1.3,x*k))};
    // Its neighbour is the opposite hue, softened: a warm thing in cool air.
    const top=Math.max(...p)+Math.min(...p),turned=p.map(v=>mix(top-v,v,.22)+.004);
    const mine=[to(mix3(p,[l,l,l*1.1],.35),.017),to(p,.25),mix3(to(p,.75),[.95,.93,.88],.5),to(turned,.17)];
    const plain=1-clamp((Math.max(...p)-Math.min(...p))/(Math.max(...p)||1)*2.4);
    return mine.map((c,i)=>mix3(c,palette[i],plain*[.75,.45,.15,.85][i]));
  }
  function texture(image,cut){
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!!cut);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.MIRRORED_REPEAT);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(16,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||4));
    return tex;
  }
  // A picture taken against the black of space, or of a studio: is its rim black nearly all round? Its ground is then no
  // part of what it shows. Answers with the ground as a soft picture of its own: all the black that hangs together with
  // the rim, never a dark place within the thing.
  function nightOf(image){
    const w=128,h=Math.max(16,Math.min(256,Math.round(w*image.height/image.width))),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,w,h);
    const px=x.getImageData(0,0,w,h),d=px.data,dark=i=>Math.max(d[i*4],d[i*4+1],d[i*4+2])<30 /* .118: there the shader (NIGHT) is whole again, so the ground has no edge */,rim=[];for(let q=0;q<w;q++)rim.push(q,(h-1)*w+q);for(let r=1;r<h-1;r++)rim.push(r*w,r*w+w-1);
    if(rim.filter(dark).length<rim.length*.8)return null;
    const on=new Uint8Array(w*h),stack=rim.filter(dark);for(const i of stack)on[i]=1;
    while(stack.length){const i=stack.pop(),q=i%w;for(const j of [q?i-1:-1,q<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&!on[j]&&dark(j)){on[j]=1;stack.push(j)}}
    for(let i=0;i<w*h;i++){d[i*4]=d[i*4+1]=d[i*4+2]=on[i]*255;d[i*4+3]=255}
    x.putImageData(px,0,0);return texture(c);
  }
  // The viewer's own words, as places for vertices to go.
  function spell(words){
    // Drawn at half the size it is seen at: the grains land within a stroke either way, and the frame that makes the
    // words reads a quarter of the pixels.
    const c=document.createElement('canvas'),w=c.width=700,h=c.height=380,x=c.getContext('2d',{willReadFrequently:true});
    const narrow=W/H<.8,box=narrow?w*.62:w*.94;
    // Lines end where any other text of the page ends them (phrases.js): words written without spaces have their lines too.
    const parts=[];for(const p of flowPhrases(words,{lang:self.flowTongue?.(words)}))if(p.held&&parts.length)parts.at(-1).text+=p.gap+p.text;else parts.push(p);
    let size=85,lines;
    for(;size>17;size-=3){
      x.font='600 '+size+'px "SF Pro Display",system-ui,sans-serif';x.letterSpacing=(-size*.022)+'px';
      lines=[];let line='';
      for(const p of parts){const next=line?line+p.gap+p.text:p.text;if(x.measureText(next).width>box&&line){lines.push(line);line=p.text}else line=next}
      lines.push(line);
      if(lines.length*size*1.06<h*.86&&lines.every(l=>x.measureText(l).width<=box))break;
    }
    x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';
    lines.forEach((l,i,all)=>x.fillText(l,w/2,h/2+(i-(all.length-1)/2)*size*1.06));
    const d=x.getImageData(0,0,w,h).data,lit=[];
    for(let i=0;i<w*h;i++)if(d[i*4+3]>110)lit.push(i);
    const out=new Float32Array(65536*4),n=lit.length||1;
    for(let i=0;i<65536;i++){
      const at=lit[Math.floor((i*.6180339887%1)*n)]??0;
      const k=i*4;out[k]=((at%w)+Math.random()-w/2)/w*2.6;out[k+1]=-(Math.floor(at/w)+Math.random()-h/2)/w*2.6;out[k+2]=(Math.random()-.5)*.07;out[k+3]=lit.length?.95:0;
    }
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,256,256,0,gl.RGBA,gl.FLOAT,out);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
    return tex;
  }
  // Values on their own scale. Amounts start at zero; time keeps its spacing.
  function data(fig){
    const out=new Float32Array(32),n=fig.items.length;
    if(fig.kind==='line'){
      const xs=fig.items.map(i=>i[0]),ys=fig.items.map(i=>i[1]),x0=xs[0],x1=xs[n-1];
      const low=Math.min(0,...ys),high=Math.max(...ys)||1;
      fig.items.forEach(([x,y],i)=>out.set([(x-x0)/((x1-x0)||1),(y-low)/((high-low)||1),0,0],i*4));
      // The last slot also carries the count; eight points leave it usable.
    }else{
      const high=fig.kind==='share'?100:Math.max(...fig.items.map(i=>i[1]))||1;
      fig.items.forEach(([,v],i)=>{out[i*4]=v/high});
    }
    out[31]=n;return out;
  }
  // thing: {kind, image?, core?, door?, shape?, fig?, words?}
  function make(thing){
    const {lines:strokes0,around:round0,frame:frame0,...rest0}=thing,m={kind:'none',tones:thing.color&&!thing.image?palette=hue(thing.color):palette,data:new Float32Array(32),...rest0};
    if(thing.image){m.photo=texture(thing.image,thing.cut);m.px=[thing.image.width,thing.image.height];m.ratio=thing.image.width/thing.image.height;m.tones=palette=tones(thing.image)}
    if(thing.image&&!thing.cut&&!thing.work)m.night=nightOf(thing.image);
    if(frame0)grow(m,frame0,'frame');
    if(thing.scene){gl.deleteTexture(m.photo);m.photo=texture(thing.scene.front);m.back=texture(thing.scene.back);m.part=thing.scene.part;m.thick=thing.scene.thick;
      // Where the thing was most of the picture, what is left behind it is scraps: a sky seen through an arch, a strip at a
      // side. They would stand about as islands of their own; the thing steps out onto the river instead.
      if(m.part[2]>.7||m.part[2]*m.part[3]>.5)m.plain=true;m.rise=0;m.mask=null}
    // A part is brought near only out of a photograph that stays behind it: a work of art stands whole.
    m.near=!!(thing.near&&thing.scene&&!m.plain&&!thing.work);
    if(thing.mask&&!thing.cut&&!thing.scene)m.mask=texture(thing.mask);
    // A curtain: a second picture in the same pane, at first wholly behind the first (split 1) until it is drawn aside.
    if(thing.second&&thing.image&&!thing.scene){m.photo2=texture(thing.second);m.ratio2=thing.second.width/thing.second.height;m.core2=thing.core2||[.5,.5];m.apart=!!thing.apart;m.split=thing.split??(m.apart?.5:1)}
    if(thing.depth)relief(m,thing.depth,true);
    if(thing.words){m.kind='words';m.cloud=spell(thing.words)}
    else if(thing.chart){
      m.kind='marks';const c=m.chart=thing.chart,n=m.n=c.marks.length;m.rows=new Float32Array(Math.max(1,n)*16);m.lit=-1;
      const area=c.marks.map(({t,p,weight=1,item})=>{const v=t===0?4*p[2]*p[3]:t===1?(p[1]*p[1]-p[0]*p[0])/2*(p[3]-p[2]):t===2?3.1416*p[2]*p[2]:t===3?Math.hypot(p[2]-p[0],p[3]-p[1])*p[4]*2:(p[2]-p[0])*(p[4]+p[5])/2;return Math.max(0,v)*weight}),sum=area.reduce((a,b)=>a+b,0)||1;
      c.marks.forEach((k,i)=>m.rows.set([k.t,0,0,k.alpha,...k.p,0,0,...k.c,0],i*16));
      const least=area.map((v,i)=>c.marks[i].item?Math.max(v,sum*.0022):v),all=least.reduce((a,b)=>a+b,0)||1,lut=new Float32Array(4096);
      for(let s=0,i=0,at=least[0]/all||0;s<1024;s++){while(i<n-1&&(s+.5)/1024>at)at+=least[++i]/all;lut[s*4]=i}
      const tex=(w,h,d)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,h,0,gl.RGBA,gl.FLOAT,d);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);return t};
      m.table=tex(4,Math.max(1,n),m.rows);m.lut=tex(1024,1,lut);
    }
    else if(thing.fig){m.kind=thing.fig.kind;m.data=data(thing.fig)}
    else if(thing.atlas){
      m.kind='map';m.cloud=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,m.cloud);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,320,300,0,gl.RGBA,gl.FLOAT,thing.atlas.points);
      const G=thing.atlas.ground;if(G){const t=(w,h,type,format,data,linear)=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,type,w,h,0,gl.RGBA,format,data);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,linear?gl.LINEAR:gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return x};
        m.grid=t(G.gx,G.gy,gl.RGBA32F,gl.FLOAT,G.grid,false);m.paint=t(G.w,G.h,gl.RGBA8,gl.UNSIGNED_BYTE,G.paint,true);m.gridN=[G.gx,G.gy]}
      const L=thing.atlas.lines;if(L?.n){m.chart2=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,m.chart2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,L.points+1,L.n,0,gl.RGBA,gl.FLOAT,L.data);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);m.chartN=L.n;m.chartP=L.points}
      for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
    }
    else if(thing.mechanism&&mechs){m.kind='mech';m.mech=mechs.prepare(thing.mechanism.text);m.born=clock;m.asked=performance.now();m.lead=thing.mechanism.lead}
    else if(thing.solid&&solids){m.kind='solid';m.sdf=solids.prepare(thing.solid);m.born=clock;if(thing.solid.picture&&thing.image)m.ground=solids.ground(thing.image)}
    else if(thing.model){m.kind='model';m.data=new Float32Array(32);m.data[31]=thing.model.bodies.length;m.born=clock}
    else if(thing.shape)m.kind='form';
    else if(thing.image)m.kind=thing.cut?'cut':'photo';
    m.core=thing.core||[.5,.5];
    if(thing.depth2)relief(m,thing.depth2,true,true);
    if(m.kind==='marks'&&m.n&&thing.chart)grow(m,thing.chart.lines??=Lines.fromChart(thing.chart,thing.flow||'silk'));else if(m.kind==='photo'&&strokes0){grow(m,strokes0);if(round0)grow(m,round0,'around')}
    // With a sculpture or chart in front, the photograph becomes its air.
    m.behind=!!m.photo&&m.kind!=='photo'&&m.kind!=='cut';m.plate=!!thing.plate&&m.behind;m.flat=m.kind==='photo'||m.kind==='cut';
    return m;
  }
  // ---- the look of the screen, set by the page and eased here
  let fxNow=[1,1,0,0],fxTo=[1,1,0,0],tintNow=[1,1,1],tintTo=[1,1,1],grainNow=0,grainTo=0,edge=0,goodsFree=false,spots=new Float32Array(48),clearOf=new Float32Array(64),paperC=[.955,.945,.925],inkC=[.1,.1,.11],paperCTo=paperC,inkCTo=inkC,paperTo=0,paperNow=0,glowTo=1,glowNow=1,density=1,lookPace=1,forced=null,side=1,atTop=false,dressing={hue:0,saturation:1,accent:null,ground:null};
  const C=window.LOOK_COLOURS;
  // The palette itself is computed by the same function the tests check.
  const dress=tones=>C.paint(tones,{...dressing,picture:{saturation:fxTo[0],tintAmount:fxTo[3],tint:fxTo[3]?C.tohex(tintTo):null}});
  // Goods are judged by their colour: without the viewer's wish they stay near true.
  // A work already is in its maker's style: the look of a scene dresses what is around the work, and is never laid
  // on the work a second time. Only the viewer's own wish about pictures reaches it.
  const fxOf=m=>m.work&&!goodsFree?[1,1,0,0]:m.kind==='cut'&&!goodsFree?[Math.max(.7,fxNow[0]),fxNow[1],fxNow[2],0]:fxNow;
  const shadeOf=()=>paperNow>.5?inkC.map(v=>v*v):paperC.map(v=>v*v);
  function treated(p,m,suffix=''){load(p,'FX'+suffix,fxOf(m));load(p,'TINT'+suffix,tintNow);load(p,'SHADE'+suffix,shadeOf());load(p,'GRAIN'+suffix,m.work&&!goodsFree?0:grainNow)}
  // A picture's depth: a grey picture of it, white where things are near. From then on the picture is a relief.
  // (Kept as `depths`: `depth` is the grey picture itself, as the page handed it over.)
  // One that comes with its picture stands from the first frame; one measured later rises into it.
  const RELIEF=.22;
  // ---- the sky. A place's weather is not chosen from a list: it is composed. Two kinds of thing may be in the air
  // (each: how much, how fast it falls or rises, how large, how far drawn out into a streak, how it sways, whether
  // it glows, its colour), a wind (side and strength, gusts), a sun (where, how strong, how warm), lightning, haze
  // and overcast. All of it is numbers, so one sky turns into another without a cut: rain thins into snow, the sun
  // comes out. What has fallen and been blown is counted here, so nothing jumps when the speed changes.
  const SKY=29,clearSky=()=>{const v=new Float32Array(SKY);v[22]=.5;v[23]=.8;return v};
  let skyTo=clearSky(),skyNow=clearSky(),fallen=[0,0],blownBy=0,flash=0,reflash=-1;
  const num=(v,d,a=0,b=1)=>Number.isFinite(+v)&&v!==null&&v!==''?clamp(+v,a,b):d;
  function skyOf(sky){
    const v=clearSky();if(!sky||typeof sky!=='object')return v;
    (Array.isArray(sky.fall)?sky.fall:sky.fall?[sky.fall]:[]).slice(0,2).forEach((f,i)=>{
      if(!f||typeof f!=='object')return;const o=i*10,c=/^#[0-9a-f]{6}$/i.test(f.color||'')?C.unhex(f.color):null;
      v[o]=num(f.amount,0);v[o+1]=num(f.speed,.3,-1,1);v[o+2]=num(f.size,.3);v[o+3]=num(f.streak,0);v[o+4]=num(f.sway,.3);v[o+5]=num(f.glow,0);
      if(c){v[o+6]=c[0];v[o+7]=c[1];v[o+8]=c[2];v[o+9]=1}
    });
    const w=sky.wind||{};v[20]=num(w.strength,0)*(w.from==='right'?-1:1);v[21]=num(w.gusts,0);
    const sun=sky.sun||{};v[22]=num(sun.side,.5);v[23]=num(sun.height,.8);v[24]=num(sun.strength,0);v[25]=num(sun.warmth,.5);
    v[26]=num(sky.flashes,0);v[27]=num(sky.haze,0);v[28]=num(sky.dim,0);
    return v;
  }
  // How fast a thing of that speed really moves, in the stage's own measure: a flake drifts, a drop falls hard.
  const fallOf=s=>s*Math.abs(s)*10+s*.3;
  // Where the viewer points, and how much of their lamp is lit: it fades when the hand rests or leaves.
  let torchAt=[0,0],torchSeen=-1e3,torchNow=0;
  // A depth map jumps where one thing stands before another. Raised as it is, the picture would be torn or pulled like
  // rubber there. So the depth never climbs faster than STEEP of its range per height of the picture: a jump becomes a
  // slope as wide as it needs, half of it on either side, and gentle depth stays as it was measured.
  const STEEP=3.4;
  function eased(image){
    try{
      const w=160,h=Math.max(8,Math.min(320,Math.round(w*image.height/image.width))),c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,w,h);
      const px=x.getImageData(0,0,w,h),n=w*h,low=new Float32Array(n),high=new Float32Array(n),s=STEEP*255/h,g=s*Math.SQRT2;for(let i=0;i<n;i++)low[i]=high[i]=px.data[i*4];
      const meet=(i,j,d)=>{if(low[j]+d<low[i])low[i]=low[j]+d;if(high[j]-d>high[i])high[i]=high[j]-d};
      for(let y=0;y<h;y++)for(let q=0;q<w;q++){const i=y*w+q;if(q)meet(i,i-1,s);if(y){meet(i,i-w,s);if(q)meet(i,i-w-1,g);if(q<w-1)meet(i,i-w+1,g)}}
      for(let y=h-1;y>=0;y--)for(let q=w-1;q>=0;q--){const i=y*w+q;if(q<w-1)meet(i,i+1,s);if(y<h-1){meet(i,i+w,s);if(q<w-1)meet(i,i+w+1,g);if(q)meet(i,i+w-1,g)}}
      for(let i=0;i<n;i++){px.data[i*4]=px.data[i*4+1]=px.data[i*4+2]=(low[i]+high[i])/2;px.data[i*4+3]=255}
      x.putImageData(px,0,0);return c;
    }catch{return image}
  }
  // Seen from the side the same slope parts its pixels further: the more the view is turned, the lower the relief, so
  // that neighbours never part by more than about half a pixel beyond their one.
  const flatter=(at,t)=>{const v=sub(at,eye),dot=(i)=>v[0]*t[i]+v[1]*t[i+1]+v[2]*t[i+2],turned=Math.hypot(dot(0),dot(3))/Math.max(.2,Math.abs(dot(6)));return Math.min(1,.67/(turned+.25))};
  function relief(m,image,born,second){
    // The second picture of a curtain stands on its own depth; it rises with the first.
    if(second){if(m?.photo2&&!m.depths2&&image&&m.kind==='photo'){m.depths2=texture(eased(image));gl.bindTexture(gl.TEXTURE_2D,m.depths2);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)}return}
    if(!m||m.depths||!image||m.kind!=='photo'||!m.photo)return;
    image=eased(image);m.depths=texture(image);gl.bindTexture(gl.TEXTURE_2D,m.depths);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    m.reliefAt=born?-1e3:clock;
    // A small copy stays on this side: a name pinned to a part of the picture stands at the height of that part.
    try{const w=64,h=Math.max(8,Math.round(w*image.height/image.width)),x=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,w,h);const d=x.getImageData(0,0,w,h).data;m.heights={w,h,data:Uint8Array.from({length:w*h},(_,i)=>d[i*4])};
      // Where the picture comes apart behind its thing: the two depths that part it into three planes, a third of it in each.
      // A picture that is nearly all at one depth has no planes.
      const s=[...m.heights.data].sort((a,b)=>a-b),bands=[s[Math.floor(s.length/3)]/255,s[Math.floor(s.length*2/3)]/255];m.bands=bands[1]-bands[0]>.06?bands:null}catch{}
  }
  // How far the relief has risen (0 to 1), and how near the picture is at a point of it (0 far, 1 near; .5 unknown).
  const risen=m=>m.depths&&m.kind==='photo'&&!plated(m)&&!m.work?smooth(clamp((clock-m.reliefAt)/2.8,0,1)):0;
  const nearness=(m,u,v)=>{const g=m.heights;if(!g)return .5;return g.data[clamp(Math.round(v*(g.h-1)),0,g.h-1)*g.w+clamp(Math.round(u*(g.w-1)),0,g.w-1)]/255};
  // The threads that leave a figure begin at its marks: marks that move take their threads along.
  function regrow(m){
    const lines=m.chart.lines??=Lines.fromChart(m.chart,m.flow||'silk'),grown=m.grown;if(m.lines)gl.deleteTexture(m.lines);m.lines=m.linesOf=null;grow(m,lines);if(grown!==undefined)m.grown=grown;
  }
  function grow(m,lines,as='lines'){
    if(!lines?.n||m[as])return;
    m[as]=gl.createTexture();m[as+'Of']=lines;if(as==='lines')m.grown=0;gl.bindTexture(gl.TEXTURE_2D,m[as]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,lines.points+1,lines.n,0,gl.RGBA,gl.FLOAT,lines.data);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
  }
  // ---- a film in the frame of its still. Its frames go into one texture of the film's own size, made once: a new frame
  // is written over the last one, only when there is one, and nothing is made or scaled down for it. The still keeps its
  // own texture with its coarser copies, for whatever reads the picture coarsely and for the way back.
  function roll(m,video,share=0){
    if(!m?.photo||m.kind!=='photo'||!(video?.videoWidth>0))return false;
    loose(m);if(m.reel)gl.deleteTexture(m.reel.tex);
    const w=video.videoWidth,h=video.videoHeight,tex=gl.createTexture(),r=m.reel={video,tex,w,h,share,to:1,fresh:true,at:-1,frames:0};
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(w,h))),gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,0);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.MIRRORED_REPEAT);
    // Where the browser tells of each new frame, only then is one read; elsewhere the film's own clock tells.
    if(video.requestVideoFrameCallback){const next=()=>{if(r.video!==video)return;r.fresh=true;r.call=video.requestVideoFrameCallback(next)};r.call=video.requestVideoFrameCallback(next)}
    wind(m,0);return true;
  }
  const loose=m=>{const r=m?.reel;if(r?.video){if(r.call!==undefined)r.video.cancelVideoFrameCallback?.(r.call);r.video=null}};
  // The film is let go of: it gives way to the still (back), or its last frame stays, for a scene that is leaving. The
  // grains that carry the scene away take their colours from that frame, and they read coarsely: it gets its coarser
  // copies now, once.
  function halt(m,back){
    loose(m);const r=m?.reel;if(!r)return;if(back){r.to=0;return}
    if(!r.frames||r.last)return;r.last=true;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,1000);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
  }
  function wind(m,raw){
    const r=m.reel,v=r.video;
    if(v&&v.readyState>1&&v.videoWidth===r.w&&v.videoHeight===r.h&&(r.fresh||!v.requestVideoFrameCallback&&v.currentTime!==r.at)){
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,v);r.fresh=false;r.at=v.currentTime;r.frames++;
    }
    // The still is not the film's first frame: the two melt into each other in half a second, both ways. Nothing is
    // drawn of a film before its first frame is here.
    if(r.frames)r.share=clamp(r.share+(r.to?1:-1)*raw/.5);
    if(!r.to&&!r.share){gl.deleteTexture(r.tex);m.reel=null}
  }
  function drop(m){loose(m);if(m?.reel){gl.deleteTexture(m.reel.tex);m.reel=null}if(m?.lines)gl.deleteTexture(m.lines);if(m?.frame)gl.deleteTexture(m.frame);if(m?.around)gl.deleteTexture(m.around);if(m?.table)gl.deleteTexture(m.table);if(m?.wayTable)gl.deleteTexture(m.wayTable);if(m?.lut)gl.deleteTexture(m.lut);m?.mech?.crowd?.drop();m?.mech?.drop();if(m?.sdf){solids.drop(m.sdf);m.sdf=null}if(m?.ground){gl.deleteTexture(m.ground);m.ground=null}if(m?.mask)gl.deleteTexture(m.mask);if(m?.night)gl.deleteTexture(m.night);if(m?.depths)gl.deleteTexture(m.depths);if(m?.back)gl.deleteTexture(m.back);if(m?.photo)gl.deleteTexture(m.photo);if(m?.photo2)gl.deleteTexture(m.photo2);if(m?.depths2)gl.deleteTexture(m.depths2);if(m?.chart2)gl.deleteTexture(m.chart2);if(m?.grid)gl.deleteTexture(m.grid);if(m?.paint)gl.deleteTexture(m.paint);if(m?.cloud)gl.deleteTexture(m.cloud)}
  // ---- bodies in time
  const patterns=['silk','vortex','waves','lattice','rings','storm'],weights=[1,0,0,0,0,0];let style=0;
  const hexes=h=>h.slice(1).match(/../g).map(v=>parseInt(v,16)/255);
  // A body on its orbit, as orbits.js on the server counts it (onWay and goneRound there): w goes from where the orbit
  // rises through the reference plane; `tip` is its inclination to that plane, `node` where it crosses it, and `tilt`
  // how the plane itself leans on the stage. On an ellipse w is the eccentric anomaly, by Kepler's equation.
  function onWay(o,w,tip=o.tip||0){
    let x=Math.cos(w)*o.r,z=Math.sin(w)*o.r,y=0;
    if(o.e){const c=Math.cos(o.turn||0),s=Math.sin(o.turn||0),p=x-o.e*o.r,q=z*Math.sqrt(1-o.e*o.e);x=p*c-q*s;z=p*s+q*c}
    if(tip){y=z*Math.sin(tip);z*=Math.cos(tip)}
    if(o.node){const c=Math.cos(o.node),s=Math.sin(o.node);[x,z]=[x*c-z*s,x*s+z*c]}
    return [x,z*Math.sin(o.tilt)-y*Math.cos(o.tilt),z*Math.cos(o.tilt)+y*Math.sin(o.tilt)];
  }
  function goneRound(o,t){const w=o.phase+t/o.period*6.283185307;if(!o.e)return w;let E=w+o.e*Math.sin(w);for(let i=0;i<8;i++)E-=(E-o.e*Math.sin(E)-w)/(1-o.e*Math.cos(E));return E}
  const hostAt=(m,o,t,depth=0)=>{const host=m.bodies.find(b=>b.id===o.around);return host&&depth<3?where(m,host,t,depth+1):[0,0,0]};
  function where(m,body,t,depth=0){
    if(body.orbit)return add(hostAt(m,body.orbit,t,depth),onWay(body.orbit,goneRound(body.orbit,t)));
    const k=body.at;let i=1;while(i<k.length&&t>k[i][0])i++;
    if(i>=k.length)return k.at(-1).slice(1);
    const u=clamp((t-k[i-1][0])/Math.max(.01,k[i][0]-k[i-1][0])),e=u*u*u*(u*(u*6-15)+10);
    return [1,2,3].map(j=>mix(k[i-1][j],k[i][j],e));
  }
  // Where everything is now, in the units of the thing's own plane.
  function pose3d(thing){
    const m=thing.model,age=(clock-thing.born)/1.0,t=((age-(thing.hold||0))%m.loop+m.loop)%m.loop,warm=age-(thing.hold||0)<0?0:t;
    // The end of a story dissolves into its beginning.
    const seam=age>m.loop*.5?Math.max(0,1-Math.min(warm,m.loop-warm)/.75):0;
    // What goes round on a drawn path keeps to it exactly; only free bodies tremble. The smallest is still a ball to be seen.
    const calmly=!!m.curves||m.bodies.some(b=>b.orbit||b.path),least=3*2*TAN*FOCUS/(CH*fit(thing));
    const list=m.bodies.map((b,i)=>{const p=where(m,b,warm),q=calmly?0:.012/m.scale;
      return [(p[0]-m.centre[0]+Math.sin(clock*5.3+i*2.1)*q)*m.scale,(p[1]-m.centre[1]+Math.sin(clock*6.1+i*1.3)*q)*m.scale,(p[2]-m.centre[2]+Math.sin(clock*4.7+i*3.7)*q)*m.scale,m.graph?b.r*m.scale:Math.max(least,b.r*m.scale)]});
    let flash=[0,0,0,0];
    for(const [at,id] of m.flashes){const d=warm-at;if(d>=0&&d<1.5){const i=m.bodies.findIndex(b=>b.id===id);flash=[...list[i].slice(0,3),Math.exp(-d*2.6)*(1-Math.exp(-d*30))]}}
    return {t:warm,list,seam,flash};
  }
  // ---- the way
  const start={pos:[0,0,0],...frame([0,0,-1])};
  let from={thing:make({}),spot:start},to=from,crowd=null,nextCrowd=null,fading=null,travel=1,moving=false,pace=1,paceTo=1,arrived=0,clock=0,tempo=1,tempoTo=1,past=performance.now();
  let eye=[0,0,FOCUS],speed=[0,0,0],look=[0,0,-1],turn=[0,0,0],pointer=[0,0],lean=[0,0],rush=0,arc=0,heading=[0,0,-1];
  // The viewer's own hand on the camera: how close, from which side, at what.
  let zoom=0,zoomTo=0,pan=[0,0],panTo=[0,0],orbit=[0,0],orbitTo=[0,0],gripped=-1e5;
  // The point of the present thing's own plane that lies under a place on the page.
  function under(px,py){
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],{pos,r,u,f}=to.spot;
    const ray=unit(add(add(look,basis.slice(0,3),(px/canvas.clientWidth*2-1)*TAN*W/H),basis.slice(3,6),(1-py/canvas.clientHeight*2)*TAN)),m=dot(ray,f);
    if(m<.15)return null;
    const q=sub(add(eye,ray,dot(sub(pos,eye),f)/m),pos);
    return [dot(q,r),dot(q,u)];
  }
  const letGo=()=>{zoomTo=0;panTo=[0,0];orbitTo=[0,0]};
  let course,tint=palette.map(p=>[...p]),shade=[0,0,0,0],shadeTo=[0,0,0,0],shadeK=0,back=0,backTo=0,sheetAt=1.4,sheetTo=1.4,sheetSpeed=0,sheetHand=[.5,0],wave=0;
  const spine=Array.from({length:SPINE},(_,i)=>[0,0,FOCUS+2*STEP-i*STEP]);
  let spineArc=-2*STEP;
  // On a very wide window what is shown keeps to a central field; the river, a land and a backdrop fill the rest.
  const FIELD=2.1,aspect=()=>Math.min(W/H,FIELD),view=()=>({halfH:TAN*FOCUS,halfW:TAN*FOCUS*aspect()}),ARRIVALS={rise:5,fall:6,sweep:7,bloom:8};
  // Where the sentence begins, as a share of the height. Things with names and
  // numbers stand above it; the viewer's slow approach is already counted in.
  let floor=.66,floorTo=.66;
  const APPROACH=.88;
  // A place has its own controls at the top, so its things begin lower.
  let ceil=.05,ceilTo=.05;
  const top=m=>Math.max(ceil,m?.place?(W<H?.135:.115):.05);
  // On an upright screen the way on stands between the thing and the sentence: the thing leaves it that much height.
  const base=m=>W<H&&!m?.place&&!m?.card?Math.max(floor-.075,ceil+.3):floor;
  const room=m=>2*TAN*FOCUS*APPROACH*Math.max(.3,base(m)-top(m));
  const middle=(below=0,m)=>TAN*FOCUS*APPROACH*(1-2*(top(m)+(base(m)-top(m)-below)/2));
  // On a wide screen the sentence keeps the left, and what is sculpted or
  // counted stands beside it at full height.
  // Each scene keeps the side it was composed for: when the next one puts its
  // sentence elsewhere, the one leaving does not jump across.
  // Which side a thing stands on. When that changes while it is on the stage, it glides over; it never jumps.
  const sideOf=m=>m.sideNow??m.side??side;
  // Where the sentence lies on the page, as shares of it from the left and the top; nothing while there is none.
  let textAt=null;
  // The room the sentence leaves on a wide window: beside it, above it or below it, whichever lets a thing of these half
  // sizes (in the units of the stage) stand largest, up to `most` times. The thing stands as near the middle of the
  // window as that room allows. Never over the line at the foot, nor in the corner of the way on.
  function roomFor(m,ex,ey,most=m.kind==='model'&&(m.reach?.[0]||1)<1.2?3:1.25){
    if(!textAt||m.place||m.card)return null;
    const [l,t,r,b]=textAt,half=TAN*FOCUS*APPROACH,U=half*2*W/H,V=half*2,gap=.022,low=.86;let best=null;
    for(const [x0,y0,x1,y1,like] of [[r+gap,.05,.955,low,1.15],[.045,.05,l-gap,low,1.15],[.09,.05,.91,Math.min(low,t-gap*1.6),1],[.09,b+gap*1.6,.91,low,1]]){
      const w=(x1-x0)*U*(m.apart?1.17:1),h=(y1-y0)*V*(m.apart?1.1:1); // (a pane may reach further: its edges come apart)
      if(w<=0||h<=0)continue;const k=Math.min(most,w/2/ex,h/2/ey);
      if(!best||k*like>best.k*best.like){const px=ex*k/U,py=ey*k/V;best={k,like,x:(clamp(.5,x0+px,Math.max(x0+px,x1-px))-.5)*U,y:(.5-clamp(.47,y0+py,Math.max(y0+py,y1-py)))*V}}
    }
    return best;
  }
  // Half the width and the height of a thing in its own units, for those that stand free on the stage.
  function extent(m){
    if(m.open==='form')return [1.2,.82];
    if(m.kind==='form'){const a=m.shape.aspect||1.4,near=1.14;return [a>1.47?1.25:.85*a,a>1.47?1.25/a:.85].map(v=>v*near)} // its near side is seen larger
    if(m.kind==='mech')return [1.22,.86];
    if(m.kind==='solid')return [1,1];
    if(m.kind==='photo'&&m.apart&&m.photo2){const b=boxRaw(m);return [b[0]/2,b[1]/2]}
    if(m.kind==='model')return m.reach??=reachOfModel(m);
    return null;
  }
  const wide=()=>W/H>1.25,beside=m=>wide()&&sideOf(m)!==0&&(m.card||!m.flat&&m.kind!=='words'&&m.kind!=='none');
  // The one measure of a thing: whatever draws it, names it or finds it under the hand (its marks, its grains, its threads,
  // its names) takes its size from here, so no layer of it can stand apart from another. A writer's smaller or wider
  // picture is a matter of photographs (boxOf) and of a sculpted form; a figure, a map or a model has the room it was laid
  // out for, and its names keep their own size in it.
  const fit=(m=to.thing)=>roomed(m)*(m.kind==='form'?m.size||1:1)*(m.carry&&!m.photo?m.carry.g:1);
  function roomed(m){
    const {halfW,halfH}=view();
    if(m.stand&&wide())return m.stand[2];
    // Marks were laid out for their frame; only a longer sentence makes them smaller.
    if(m.kind==='marks')return beside(m)?1:Math.min(1,room(m)*.985/m.chart.h);
    // A map of land is the scene itself: it fills the width of the view (a little past it), whatever the words do.
    if(m.kind==='map'&&!m.atlas.globe)return TAN*FOCUS*W/H*APPROACH*1.08/1.22;
    if(m.kind==='map')return beside(m)?Math.min(1.9,halfW*APPROACH*(m.atlas.globe?.56:.60)/1.22,halfH*APPROACH*(m.atlas.globe?.92:1.25)):Math.min(1.35,halfW*APPROACH*(m.atlas.globe?1.02:.96)/1.22,room()/(m.atlas.globe?1.8:1.25));
    return beside(m)?Math.min(1.25,halfW*APPROACH*.50/1.25,halfH*2*APPROACH*.80/1.72):Math.min(1,halfW*APPROACH*.94/1.25,room()/1.72);
  }
  const roomy=m=>!!m.work&&!m.behind&&wide()&&sideOf(m)!==0&&paperNow<.5;
  const shift=m=>m.stand&&wide()?m.stand[0]:m.kind==='map'&&!m.atlas.globe?0:beside(m)?sideOf(m)*TAN*FOCUS*aspect()*APPROACH*(m.kind==='map'&&!m.atlas.globe?.34:.42):roomy(m)?sideOf(m)*TAN*FOCUS*aspect()*APPROACH*.12:m.slide?.[0]||0;
  // The real picture of a built thing may stand beside it as a small framed
  // plate, clear and whole, instead of a soft backdrop: the source next to the model.
  const plated=m=>!!m.plate&&m.behind&&beside(m);
  // A writer may want a picture smaller or wider than it would be.
  // A picture is never shown larger than its own pixels can carry: past about one and a half points of the page
  // for each of them it is no longer the picture but a smear of it. So a small picture stays smaller and whole,
  // and nothing in it is opened or brought closer that it has not the pixels for. How much larger the box may
  // still become: 1 is the limit.
  const UP=1.6,reachOf=(m,box,cut=[0,0,1,1])=>{if(!m.px)return 9;const {halfW,halfH}=view(),dense=W/Math.max(1,canvas.clientWidth);return Math.min(UP*dense*m.px[0]*cut[2]*2*TAN*FOCUS/(box[0]*H),UP*dense*m.px[1]*cut[3]*2*halfH/(box[1]*H))};
  function boxOf(m){
    let b=boxRaw(m),k=m.behind?1:m.size||1;
    if(m.kind==='photo'&&!m.behind){const r=reachOf(m,[b[0]*k,b[1]*k],cutOf(m,b));if(r<1)k*=r}
    if(m.apart&&m.stand&&wide())k*=m.stand[2];
    if(m.open===true)k*=.86; // a photograph comes apart at its edges: this is where it is still whole
    k*=m.carry?.g||1;return k===1?b:[b[0]*k,b[1]*k]}
  // A picture parts into layers only when it can be done cleanly: what steps out must have the pixels to come
  // closer. A small copy stays whole, held and dissolving at its corners, with its own gentle depth.
  const opens=m=>{if(!m.part||m.kind!=='photo')return false;const b=boxOf(m);return reachOf(m,b,cutOf(m,b))>=1.25};

  function boxRaw(m){
    const {halfW,halfH}=view();
    if(plated(m)){const h=halfH*2*APPROACH*.31,w=Math.min(h*m.ratio,halfW*2*APPROACH*.27);return [w,w/m.ratio]}
    // A backdrop reaches well past the window, so that no end of it is ever seen.
    if(m.behind){const h=halfH*2*2.5,w=Math.max(h*m.ratio,TAN*FOCUS*W/H*2*2.5);return [w,w/m.ratio<h?h:w/m.ratio]}
    if(m.card&&m.kind==='cut'){
      if(wide()){const w=Math.min(halfW*2*APPROACH*.50,halfH*2*APPROACH*.80*m.ratio);return [w,w/m.ratio]}
      const h=room(m)*.94,w=Math.min(h*m.ratio,halfW*2*APPROACH*.92);return [w,w/m.ratio];
    }
    // A mark stands with air around it, and never larger than its own pixels carry.
    if(m.clear){const h=room(m)*.8,w=Math.min(h*m.ratio,halfW*2*APPROACH*(wide()?.72:.94),m.px[0]*2*TAN*FOCUS/H);return [w,w/m.ratio]}
    if(m.kind==='cut'){const h=room(m)-(m.place?.02:.17)*halfH,w=Math.min(h*m.ratio,halfW*2*APPROACH*.97);return [w,w/m.ratio]}
    // A painting is the scene: it is larger than the room above the sentence,
    // and moves a little aside so that the sentence stays clear of it.
    if(m.work){const h=room(m)*.98*(roomy(m)?1.12:1),w=Math.min(h*m.ratio,halfW*2*APPROACH*(roomy(m)?.60:.96));return [w,w/m.ratio]}
    if(m.open==='form'){const k=fit(m);return [2.3*k,1.55*k]}
    // Two things side by side: a wide pane with room for both, whole.
    if(m.apart&&m.photo2&&wide()){const r=clamp(m.ratio+m.ratio2,1.7,2.7),w=Math.min(halfW*2*.94,halfH*2*.86*r);return [w,w/r]}
    if(W<H){const h=room()*1.04,w=Math.min(h*m.ratio,halfW*2*1.16);return [w,Math.min(h,w/m.ratio*1.7)]}
    const h=halfH*2*.9,w=Math.min(h*m.ratio,halfW*2*.86);
    return [w,Math.min(h,w/m.ratio*1.12)];
  }
  // Which part of the picture its pane shows, keeping the subject inside.
  function cutOf(m,box){
    const want=box[0]/box[1];let w=1,h=1;
    if(want<m.ratio)w=want/m.ratio;else h=m.ratio/want;
    return [clamp(m.core[0]-w/2,0,1-w),clamp(m.core[1]-h/2,0,1-h),w,h];
  }
  // A photograph whose subject would lie under the sentence moves aside, as far as it can without leaving the window: at
  // its edges it comes apart anyway. In shares of the page: how far, right and down.
  function asideOf(m){
    if(!textAt||m.work||m.kind!=='photo'||m.behind||m.place||m.card||!wide())return [0,0];
    const half=TAN*FOCUS*APPROACH,U=half*2*W/H,V=half*2,box=boxOf(m),cut=cutOf(m,box),q=m.part||m.about||[m.core[0]-.15,m.core[1]-.2,.3,.4],on=(v,i)=>clamp((v-cut[i])/cut[i+2]);
    const w=box[0]/U,h=box[1]/V,x0=.5-w/2,y0=.5-liftOf(m)/V-h/2,S=[x0+on(q[0],0)*w,y0+on(q[1],1)*h,x0+on(q[0]+q[2],0)*w,y0+on(q[1]+q[3],1)*h],[l,t,r,b]=textAt,gap=.015;
    if(S[2]<l-gap||S[0]>r+gap||S[3]<t-gap||S[1]>b+gap)return [0,0];
    const least=-Math.max(0,Math.min(S[0]-.04,x0+.06)),most=Math.max(0,Math.min(.96-S[2],1.06-x0-w)),ways=[];
    // To the right of the words or to the left of them; if neither clears them, whichever comes nearer to it.
    for(const [need,can] of [[r+gap-S[0],most],[l-gap-S[2],least]])if(can&&Math.sign(need)===Math.sign(can))ways.push([Math.abs(need)<=Math.abs(can)?need:can,Math.max(0,Math.abs(need)-Math.abs(can)),Math.abs(need)]);
    ways.sort((a,b)=>a[1]-b[1]||a[2]-b[2]);return ways.length&&ways[0][1]<ways[0][2]*.8?[ways[0][0]*U,0]:[0,0];
  }
  // What of each picture of a pair is seen in its share of the pane: as much as fits its shape, round its own subject.
  function shareOf(m,box,k){
    const s=clamp(k?1-m.split:m.split,.02,1),want=box[0]*s/box[1],own=k?m.ratio2:m.ratio,mid=k?m.core2:m.core;let w=1,h=1;if(want<own)w=want/own;else h=own/want;
    return [clamp(mid[0]-w/2,0,1-w),clamp(mid[1]-h/2,0,1-h),w,h];
  }
  // How far the layers of a picture have parted: 0 is the picture as it was made.
  let settled=0,grains=1,drifted=0;
  let field=null,fieldTo=null,airNow=[.02,.02,.03],airTo=[.02,.02,.03],topNow=0,topTo=0,airyNow=0,airyTo=0,driftKind=0,driftTo=0,driftNow=0,followNow=.7,followTo=.7,led=0,weaveNow=.5,weaveTo=.5,depthNow=1,depthTo=1,meltNow=0,meltTo=0;
  // A part brought near (Eye's choice for a picture it suits): how large it stands in the end and where, or null if
  // it has no room to come. It is cut from the picture and has only the picture's pixels, so it grows no further
  // than they carry it. The place it left is closed by colours flowing in from its edge, which is no sight of its
  // own: the thing keeps hiding it, however the picture steps back behind it. It stays within the room the picture
  // had, with a little over, and it stands clear of the words if any side of them leaves it room to grow.
  // Where its limbs part, that closed place would show between them: there the thing's own shadow lies on the picture,
  // deep, as of something that stands well in front of it.
  // All in the view, as the eye sees it at the plane of the words: c is the middle of the picture there. The picture
  // goes back NEAR[0] and the thing comes on NEAR[1]. The thing grows as far as it may. Where that is little (on a narrow
  // screen it is nearly as wide as the screen already), the picture steps further back instead and looks smaller, down
  // to SMALL[0] of its size: between the two the thing stands APART times larger against its picture than it did in it.
  // With less than a quarter more, nothing comes near.
  const NEAR=[.5,.25],HIDES=.85,SHADE=.8,SMALL=[.74,.94],APART=1.5,PLANES=.7,GENTLE=.18,TURNS=.15,PUSH=.12;
  function nearTo(m,box,cut,s,o){
    const half=TAN*FOCUS*APPROACH,U=half*2*W/H,V=half*2,c=[shift(m),lift(m)],r=FOCUS/(FOCUS+(.06+NEAR[0])*depthNow),a=FOCUS/(FOCUS-(.11+NEAR[1])*depthNow);
    const most=Math.min(reachOf(m,box,cut),2.6,.76*box[0]/s[0],.82*box[1]/s[1]);
    const all={lo:[Math.max(c[0]-box[0]*.56,-U*.455),Math.max(c[1]-box[1]*.56,-V*.44)],hi:[Math.min(c[0]+box[0]*.56,U*.455),Math.min(c[1]+box[1]*.56,V*.44)]};
    // k: how large the picture stays to the eye. For a size g of the thing, on each axis: where its middle may stand, so
    // that it keeps within its room and hides the place it left with a little to spare. Only what is on the screen counts:
    // a narrow screen shows the middle of a wide picture, and a thing that the screen's edge cuts already is not held to
    // the room on that side, nor has it anything to hide there. Such a one is brought in as far as it may be.
    const E=[U/2,V/2];
    const span=({lo,hi},k,g,i)=>{
      const left=c[i]*r+o[i]*k,low=left-s[i]*k/2,high=left+s[i]*k/2,cutLow=low<-E[i],cutHigh=high>E[i],spare=(1-HIDES)*s[i]*(g-k)/2,half=s[i]*g/2;
      const from=Math.max(cutLow?-Infinity:lo[i]+half,(cutHigh?E[i]:high+spare)-half),to=Math.min(cutHigh?Infinity:hi[i]-half,(cutLow?-E[i]:low-spare)+half);
      if(!(from<=to))return null;
      const inside=half<=E[i]*.97?clamp(c[i]+o[i],-E[i]*.97+half,E[i]*.97-half):0;
      return clamp(cutLow||cutHigh?inside:c[i]+o[i],from,to);
    };
    const within=(room,k)=>{
      for(let g=most;g>=1;g-=.02){const at=[span(room,k,g,0),span(room,k,g,1)];if(at[0]!==null&&at[1]!==null)return {g,k,at}}
      return null;
    };
    const fitted=room=>{
      if(!(room.hi[0]>room.lo[0]&&room.hi[1]>room.lo[1]))return null;
      let k=SMALL[1];for(let n=0;n<3;n++){const f=within(room,k);if(!f)break;const want=clamp(f.g/APART,SMALL[0],SMALL[1]);if(Math.abs(want-k)<.01)break;k=want}
      const f=within(room,k);return f&&f.g/f.k>=1.25?f:null;
    };
    let best=null;
    if(textAt){
      const x0=(textAt[0]-.5)*U,x1=(textAt[2]-.5)*U,y1=(.5-textAt[1])*V,y0=(.5-textAt[3])*V,gap=.03;
      for(const q of [{lo:all.lo,hi:[Math.min(all.hi[0],x0-gap),all.hi[1]]},{lo:[Math.max(all.lo[0],x1+gap),all.lo[1]],hi:all.hi},{lo:[all.lo[0],Math.max(all.lo[1],y1+gap)],hi:all.hi},{lo:all.lo,hi:[all.hi[0],Math.min(all.hi[1],y0-gap)]}]){
        const f=fitted(q);if(f&&(!best||f.g/f.k>best.g/best.k))best=f}
    }
    best||=fitted(all);
    return best&&{at:[best.at[0]/a-c[0],best.at[1]/a-c[1]],k:best.g/a,size:best.k/r,grown:best.g,apart:best.g/best.k};
  }
  // The planes a picture parts into behind its thing: far is how far the nearest of them stands from the eye, c the middle
  // of the picture in the view, spread how far back the farthest goes. Each is larger by what its distance takes from it,
  // about the point the eye looks straight at: from the front they lie one upon the other as the picture they were.
  const planesOf=(m,far,c,spread,on)=>m.bands&&on>0&&spread>0?[[-spread,[-1,m.bands[0]],2],[-spread/2,[m.bands[0],m.bands[1]],1],[0,[m.bands[1],2],1]].map(([z,band,mode])=>{const k=(far-z)/far;return {z,k,at:[c[0]*(k-1),c[1]*(k-1)],band,mode}}):null;
  function layersOf(m,box,cut){
    const {halfW,halfH}=view(),R=smooth(m.rise||0),[px,py,pw,ph]=m.part,s=[pw/cut[2]*box[0],ph/cut[3]*box[1]],o=[((px+pw/2-cut[0])/cut[2]-.5)*box[0],(.5-(py+ph/2-cut[1])/cut[3])*box[1]];
    const body=R*Math.min(1,depthNow)*m.thick/cut[3]*box[1]*.38;
    // A thing that has its place in the picture steps forward where it stands, over the very place it was cut from: so
    // there is never a hole to be seen, nor a second outline beside it, and what surrounds it stays the picture it was.
    if(!m.plain){
      const up=.11*R*depthNow,k=mix(1,1.035,R)*(1-up/FOCUS),N=m.near?nearTo(m,box,cut,s,o):null;
      // What stays behind a thing that only lifts where it stands parts into the same three planes, a small step apart and
      // with no shadow laid on them: from the front it is the picture as it was made, and the view's own sway shows its depth.
      if(!N){const back=.06*R*depthNow,far=FOCUS+back,c=[shift(m),lift(m)],spread=GENTLE*R*depthNow;
        return {R,shed:0,planes:planesOf(m,far,c,spread,R),rear:[0,1,-back,R],fore:[...o,s[0]*k,s[1]*k],lift:[up,body*k]}}
      // Asked to come near, it first lifts where it stands, like any other; then it comes on, and the picture steps back.
      const T=smooth(((m.rise||0)-.3)/.7),g=mix(k,N.k,T);
      // Behind it the picture comes apart too: three planes by its own depth, the farthest PLANES further back and the
      // middle one half of that. Each is larger by what its distance takes from it, about the point the eye looks straight
      // at, so that from the front they lie one upon the other as the picture they were; the turning view parts them.
      m.came=T;if(T>0)m.cameAt??=clock;else m.cameAt=undefined;
      const back=(.06*R+NEAR[0]*T)*depthNow,far=FOCUS+back,c=[shift(m),lift(m)],spread=PLANES*T*depthNow;
      const planes=planesOf(m,far,c,spread,T);
      return {R,T,shed:.3*T,planes,rear:[0,mix(1,N.size,T),-back,R],fore:[mix(o[0],N.at[0],T),mix(o[1],N.at[1],T),s[0]*g,s[1]*g],lift:[up+NEAR[1]*T*depthNow,body*g]};
    }
    // One that is most of its picture leaves it: first the picture goes, then the thing takes the room beside the words.
    const T=smooth(((m.rise||0)-.3)/.7),close=(1-.5*depthNow/FOCUS)/(1+.22*meltNow),aside=wide()&&sideOf(m),more=Math.max(1,reachOf(m,box,cut)),free=wide()&&roomFor(m,s[0]/2,s[1]/2,3.6),
      g=Math.min(more*1.5,free?free.k*close:clamp(Math.min((aside?halfH*2*APPROACH*.98:room(m)*.97)/s[1],halfW*(aside?1.06:1.66)/s[0])*close,.2,aside?3.6:2.4)),k=mix(1,g,T),goal=free?[free.x-shift(m),free.y-lift(m)]:[aside?halfW*.30*aside:0,(aside?.04+.05*meltNow*halfH:middle(0))-lift(m)];
    return {R,rear:[0,1,-.1*R*depthNow,R],fore:[mix(o[0],goal[0],T),mix(o[1],goal[1],T),s[0]*k,s[1]*k],lift:[.42*T*depthNow,body*k]};
  }
  const sagged=(x,y,w,h,m)=>{if(meltNow<=.001||m?.work)return y;const v=clamp(.5-y/h,0,1.2),u=x/w+.5,d=Math.pow(.5+.5*Math.sin(u*9.3+Math.sin(u*4.1+clock*.11)*2.2),3)*.8+Math.pow(.5+.5*Math.sin(u*23+clock*.07),6)*.4;return y-meltNow*h*(.03*v+.40*v*v*d)};
  const lift=m=>m.stand&&wide()?m.stand[1]:(m.slide?.[1]||0)+liftOf(m);
  const liftOf=m=>m.work?middle(0,m)-(roomy(m)?room(m)*.98*.06:0):m.card&&wide()?.10:m.kind==='cut'?middle(m.place?0:.07,m):(m.kind==='photo'||m.open)&&W<H?middle(-.04):m.flat||m.kind==='words'||m.kind==='none'?(W<H?.30:.06):beside(m)?.12:middle(0);
  // One map taking the place of another, closer or further (go with absorb). The old one is scaled by g about a point
  // c and the camera with it; the new one stands where every map stands, lifted above the words (lift) like the old.
  // A map lies tilted, so c is chosen on the view's axis through the middle of the view such that the scaled old
  // plane is exactly the new plane, and x is the point of the old map that the new map's own centre will cover: the
  // next map is built centred on the land at x (main.js, mapSeen). Then nothing moves when one replaces the other.
  let lastSwap=null;
  function handover(node,g,p){
    const spot=node.spot,m=node.thing,mid=add(add(spot.pos,spot.r,p[0]),spot.u,p[1]);
    if(m.kind!=='map'||m.atlas?.globe)return {c:mid,x:mid};
    const pose=floatOf(m,spot,false),t=pose.turn,a=m.atlas.aim?.tilt??.7,n=add(t.slice(3,6).map(v=>v*Math.sin(a)),t.slice(6,9),Math.cos(a)),L=sub(pose.at,spot.pos);
    // Any point would keep the picture as it is at the moment of the change; this one is taken along the view's own
    // axis, not from the eye, so it does not depend on where the slowly circling camera happens to be.
    const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],d=spot.f,k=(dot(sub(pose.at,mid),n)-dot(L,n)/g)/dot(d,n);
    if(!Number.isFinite(k))return {c:mid,x:mid};
    const c=add(mid,d,k);return {c,x:add(c,L,1/g)};
  }
  // Where the viewer's system asks for less motion (calm), nothing moves by itself: swing goes to 0, things answer only
  // the hand, the river keeps a quarter of its pace, a scene dissolves into the next where it stands. It applies live.
  // Bodies on their orbits are looked at from a little above. Straight from the side a ring in its plane is a line, and
  // only the sway of the view opened it: on a page that keeps still it stayed a line, and on any page it closed twice a minute.
  const ABOVE=.2;
  let swing=calm.matches?0:1,tide=0;
  function floatOf(m,spot,behind){
    // Never still: a slow breath, a slight turn, a drift.
    // A work of art, or any flat sheet, hangs straight: it takes a quarter of that.
    const t=clock+spot.pos[2]*.37,hung=m.work?.25:1,k=swing*hung;
    const yaw=Math.sin(t*.23)*.055*k+lean[0]*.10*hung+(behind?0:(m.came||0)*swing*Math.sin((clock-(m.cameAt??clock))*.5)*TURNS),pitch=Math.sin(t*.19+1.3)*.035*k-lean[1]*.07*hung,roll=Math.sin(t*.13+.6)*.012*k;
    const {f}=spot;let {r,u}=spot,b=f.map(v=>-v);
    // A globe turns the middle of its map to the eye, not along the axis of the scene: beside the words, or lifted above
    // them, it would else be seen from its side, by some fifteen degrees.
    if(!behind&&m.atlas?.globe){b=unit(add(add(b.map(v=>v*FOCUS*.95),r,-shift(m)),u,-lift(m)));r=unit(cross(u,b));u=cross(b,r)}
    const x=unit(add(add(r,b,-yaw),u,roll)),z=unit(add(add(b,r,yaw),u,pitch)),y=cross(z,x);
    let at=add(add(spot.pos,spot.u,(behind?.06:lift(m))+Math.sin(t*.31)*.028*k),spot.r,(behind?0:shift(m))+Math.sin(t*.21)*.035*k);
    // The view goes slowly in through a picture that has come apart: what stands nearer grows faster than what is far.
    if(!behind&&m.came&&swing>0)at=add(at,unit(sub(eye,at)),m.came*swing*PUSH*smooth((clock-(m.cameAt??clock))/9));
    if(behind&&plated(m)){
      // The source beside its model is there to be read: it keeps its place and faces the eye, and takes only a little
      // of the view's turn, never more than ten degrees of it.
      const {halfW,halfH}=view(),e=unit(sub(eye,spot.pos)),far=Math.acos(clamp(e[0]*z[0]+e[1]*z[1]+e[2]*z[2],-1,1)),n=unit(mix3(e,z,Math.min(.15,.17/Math.max(far,.01)))),h=unit(cross(u,n)),v=cross(n,h);
      at=add(add(add(spot.pos,v,halfH*APPROACH*.60+Math.sin(t*.27)*.012*k),h,-sideOf(m)*halfW*APPROACH*.60+Math.sin(t*.19)*.014*k),n,-.25);
      if(m.carry){const c=m.carry;at=add(c.o,sub(at,c.c),c.g)}
      return {at,turn:[...h,...v,...n]};
    }
    if(behind)at=add(at,f,1.5);
    // A scene left by a dive or a pull is carried at the scale it was seen at.
    if(m.carry){const c=m.carry;at=add(c.o,sub(at,c.c),c.g)}
    return {at,turn:[...x,...y,...z]};
  }
  // Where, in the present thing, the next one waits. Local units of its plane.
  let door=[.5,.2],leak=0,wanted=0,picture=0;
  function doorPlace(){
    const m=to.thing,pose=floatOf(m,to.spot,false),t=pose.turn,at=add(add(add(pose.at,t.slice(0,3),door[0]),t.slice(3,6),door[1]),t.slice(6,9),.12);
    if(travel<1)return at;
    // In every scene the way on keeps one calm place, however the view is turned: low, in the outer corner of the field, on
    // the side away from the sentence; on an upright screen above the sentence, at the right. So it is never taken for a
    // name of what it lies on. A place and a card have their own, held inside the window.
    const low=Math.min(CH-(CH<480?126:164),CH*.86),half=Math.min(CW,CH*FIELD)/2,foot=CH-Math.max(74,Math.min(104,CH*.105));let p;
    if(!m.place&&!m.card)p=W<H?[CW-Math.max(76,CW*.2),Math.min(low,floor*CH-60)]:[CW/2+(wide()&&sideOf(m)<0?-1:1)*(half-Math.max(72,half*.11)),foot];
    else{const s=screenOf(at);if(!s)return at;p=[clamp(s[0],30,CW-30),clamp(s[1],24,low)];if(Math.hypot(p[0]-s[0],p[1]-s[1])<1)return at}
    // At the depth of the scene's middle, on the line of sight through that place of the window.
    const far=len(sub(to.spot.pos,eye));return add(add(add(eye,look,far),basis.slice(0,3),(p[0]/CW*2-1)*TAN*W/H*far),basis.slice(3,6),(1-p[1]/CH*2)*TAN*far);
  }
  // Set when a scene arrives, and again when the window takes another size.
  function placeDoor(){
    const m=to.thing,q=doorQ,luck=m.luck||[0,.5];
    if(q&&m.kind==='photo'){const b=boxOf(m),c=cutOf(m,b);door=[clamp((q[0]-c[0])/c[2]-.5,-.40,.40)*b[0],clamp(.5-(q[1]-c[1])/c[3],-.34,.40)*b[1]]}
    else if(m.place||m.card){const {halfW,halfH}=view();door=m.card?[halfW*(W<H?.72:.02)-shift(m),halfH*.70-lift(m)]:[halfW*.74,-halfH*(W<H?.50:.60)-lift(m)]}
    else if(m.flat){const b=boxOf(m);door=[b[0]*.40*(luck[0]<.7?1:-1),b[1]*.36]}
    // Beside a chart the next subject waits below its last value, out of the way.
    else if(m.kind==='line'){const k=fit(m),d=m.data,rising=d[(d[31]-1)*4+1]>=d[1];door=[(rising?-.62:.62)*k,.62*k]}
    else if(m.kind==='marks'){const c=m.chart;door=[c.w*(beside(m)?.40:.44)*fit(m),-c.h*.5*fit(m)-(beside(m)?.02:.06)]}
    else if(m.kind!=='form'){const k=fit(m);door=[1.06*k,-.80*k]}
    else{const k=fit(m);door=[(W<H?.62:.98)*k*(luck[0]<.75?1:-.7),(.30+luck[1]*.42)*k]}
  }
  const shared=new Map();
  // A sculpture being left needs no new program: it fades in its own, and the
  // next thing condenses out of the river in a shared one. Only arriving at a
  // sculpture costs the driver a new program, once.
  const NONE={kind:'none'};
  function program(F,G){
    const key=[F,G],standIn=F.kind==='form'&&G.kind!=='form',A=standIn?NONE:F;
    // Only a sculpture needs a program of its own. All others are kept, so that
    // most transitions cost nothing.
    if(A.kind==='form'||G.kind==='form')return {key,p:build(crowdSource(A,G),inkSource)};
    const pair=A.kind+'>'+G.kind;
    let p=shared.get(pair);
    if(p)shared.delete(pair);
    else{p=build(crowdSource(A,G),inkSource);const drop=p.drop;p.drop=()=>{};p.retire=drop}
    shared.set(pair,p);
    if(shared.size>18){const [old,q]=shared.entries().next().value;if(q!==crowd?.p&&q!==nextCrowd?.p&&q!==fading?.p){shared.delete(old);q.retire()}}
    return {key,p,standIn};
  }
  function prepare(m){
    // The crowd needs the parts before it can become them.
    const there=(m.kind!=='mech'||!!m.mech?.model||performance.now()-m.asked>4000)&&(m.kind!=='solid'||!m.sdf||!!m.sdf.failed||m.sdf.ready&&!m.sdf.cold);
    // A solid's program is finished by the driver at its first draw: that draw happens here, unseen, before the way.
    if(m.kind==='solid'&&m.sdf?.ready&&m.sdf.cold&&targets?.main){gl.bindFramebuffer(gl.FRAMEBUFFER,targets.main.fbo);gl.viewport(0,0,1,1);sdfDraw(m,to.spot,.5,basis);gl.viewport(0,0,W,H)}
    if(nextCrowd?.key[1]===m&&nextCrowd.key[0]===to.thing){if(nextCrowd.p.ready)warm(nextCrowd.p,m);
      // The driver finishes a new program a moment after its first draw, with a
      // short hitch: the way starts only when that is over, while all is at rest.
      return there&&nextCrowd.p.ready&&performance.now()-(nextCrowd.p.warmAt||0)>320||!!nextCrowd.p.error}
    nextCrowd?.p.drop();
    nextCrowd=program(to.thing,m);return false;
  }
  // A new program is finished by the driver only when it first draws, which
  // would cost a long frame at the start of the way. It draws once, unseen, as
  // soon as it is ready: one grain into one pixel of a target cleared each frame.
  function warm(p,m){
    if(p.warmAt||!targets?.main)return;p.warmAt=performance.now(); // once for a program: the driver keeps what it has built
    gl.bindFramebuffer(gl.FRAMEBUFFER,targets.main.fbo);gl.viewport(0,0,1,1);gl.useProgram(p.program);
    for(const [i,t] of [[0,to.thing],[1,m]]){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t.cloud||t.photo||blank);gl.uniform1i(p.at('IMG'+i),i)}
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    for(const deep of [false,true]){
      if(deep){gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)}else gl.disable(gl.DEPTH_TEST);
      gl.uniform1i(p.at('MODE'),0);gl.uniform1i(p.at('DOTS'),1);gl.drawArrays(gl.POINTS,0,1);
      gl.uniform1i(p.at('MODE'),1);gl.uniform1i(p.at('DOTS'),0);gl.drawArraysInstanced(gl.LINE_STRIP,0,2,1);
    }
    gl.disable(gl.DEPTH_TEST);gl.viewport(0,0,W,H);gl.flush();
  }
  // Leave for the next thing, through the door of the present one.
  // How the way leads in, as the writer chose it: onward along the river, into
  // the thing (dive), back out of it (pull), around it (turn), or in place (dissolve).
  function go(m,{stay=false,speed:quick=1,absorb=false,move='travel'}={}){
    if(travel<1)return false;
    if(calm.matches&&!absorb)move='dissolve';
    const another=!stay,inPlace=move==='dive'||move==='pull'||move==='dissolve';if(inPlace)stay=true;
    if(!prepare(m))return false;
    // The way on belongs to the scene that is left, also where the next one forms in the same place: it goes with it.
    if(another)wanted=0;
    if(nextCrowd.p.error){console.warn('Shape program:',nextCrowd.p.error.slice(0,300));nextCrowd.p.drop();nextCrowd=null;m.kind=m.photo?'photo':'none';m.behind=false;return false}
    const left=from;from=to;
    // Of the scene before nothing stays: once the way is over, its picture is gone from the stage.
    if(left.thing!==from.thing&&left.thing!==m)drop(left.thing);
    let spot=from.spot;
    if(!stay){
      const hole=doorPlace();leak=wanted=0;
      // The way bends towards the door, sometimes left, sometimes right, never back.
      const aim=unit(sub(hole,eye)),yaw=(aim[0]*spot.r[0]+aim[1]*spot.r[1]+aim[2]*spot.r[2])*1.6+(Math.random()-.5)*.5;
      const home=-Math.atan2(spot.f[0],-spot.f[2])*.22;
      const angle=move==='turn'?(yaw+home>=0?1:-1)*1.15:clamp(yaw+home,-.62,.62),f=unit(add(add(spot.f.map(v=>v*Math.cos(angle)),spot.r,Math.sin(angle)),[0,1,0],clamp(-spot.f[1]*.6+(Math.random()-.5)*.24,-.2,.2)));
      const next={...frame(f)};next.pos=add(add(hole,f,GAP*.82),spot.f,GAP*.18);
      course={a:eye,b:add(hole,spot.f,.2),c:add(next.pos,f,-FOCUS*2.1),d:add(next.pos,f,-FOCUS*1.06),f0:spot.f,f1:f};
      spot=next;
    }else course=null;
    to={thing:m,spot};
    // The same picture seen anew (another part of it steps out) keeps the frame it has.
    // So does a picture that comes into the frame held open for it: the frame goes over from the room it kept to the picture's own.
    if(m.frame&&from.thing.frameOf===m.frameOf){m.frameGrown=from.thing.frameGrown;m.kept=true;if(from.thing.open)m.frameFrom=boxOf(from.thing)}
    if(fading){fading.p.drop();fading=null}
    if(crowd&&nextCrowd.standIn)fading={p:crowd.p,node:{thing:from.thing,spot:from.spot}};else crowd?.p.drop();
    crowd=nextCrowd;nextCrowd=null;
    style=ARRIVALS[m.arrive]||(stay?0:(style%5+1+Math.floor(Math.random()*4))%5);if(m.kind==='model'){m.born=clock;m.hold=stay?1.4:3.1/quick}if(m.kind==='solid'&&!stay)m.born=clock
    // The story begins with the part that is spoken about.
    if(m.kind==='mech'&&!m.met){m.met=true;const at=m.mech?.beats?.find(b=>b[2]===m.lead)?.[0]||0;m.born=clock+(stay?2.1:3.5)/(quick*lookPace)*.72-at}
    if((move==='dive'||move==='pull')&&!absorb){
      // A dive: the scene left grows past the viewer while the new one forms where
      // it stood; a pull: it shrinks into what now surrounds it. The camera stays,
      // so the river around never jumps.
      const c=add(add(spot.pos,spot.r,pan[0]),spot.u,pan[1]);
      from.thing.carry={g:1,G:move==='dive'?2.6:.42,c,o:c};
      // Whoever had zoomed in is let back to rest, gently, as the new scene forms.
      zoomTo=0;panTo=[0,0];orbitTo=[0,0];
    }
    else if(absorb){
      if(m.kind==='map'&&from.thing.kind==='map')style=9;
      // The closeness the viewer has reached becomes the size of what they leave,
      // so one map turns into the next without the camera ever jumping.
      let g=Math.exp(zoom),c=m.kind==='map'&&from.thing.kind==='map'?handover(from,g,pan).c:add(add(spot.pos,spot.r,pan[0]),spot.u,pan[1]);
      // Exactly: the land the new map is centred on is found on the old map as it lies now, and the old map grows
      // about the point that takes that land onto the new map's centre. Whatever moved since the new map was asked
      // for (the slow float of the scene, the last of the zoom) then makes no difference.
      const A=from.thing.atlas?.aim,B=m.atlas?.aim,ll=m.atlas?.at;let exact=false;
      if(m.kind==='map'&&from.thing.kind==='map'&&A&&B&&!from.thing.atlas.globe&&!m.atlas.globe&&ll){
        // The scale too is the maps' own: how many of the sheet's units the same stretch of land takes on each. What the
        // zoom has not covered of it stays as zoom, so the camera stands exactly where it stood.
        g=B.k*2**B.z/(A.k*2**A.z);exact=true;
        const pose=floatOf(from.thing,from.spot,false),t=pose.turn,f=fit(from.thing),tl=A.tilt??.7,n=2**A.z,rad=Math.PI/180;
        const X=(ll[1]+180)/360*n,Y=(1-Math.asinh(Math.tan(ll[0]*rad))/Math.PI)/2*n,e=(X-A.cx)*A.k*f,q=-(Y-A.cy)*A.k*f;
        const land=add(add(pose.at,t.slice(3,6),q*Math.cos(tl)),add(t.slice(0,3).map(v=>v*e),t.slice(6,9),-q*Math.sin(tl)));
        c=sub(land,sub(pose.at,spot.pos).map(v=>v/g));
      }
      // Where the first place the old map names stood on the page just before, and where the new map puts it just after.
      const named=m.kind==='map'&&from.thing.kind==='map'&&from.thing.atlas.places?.[0],again=named&&m.atlas.places?.find(p=>p.label===named.label),onPage=(node,v)=>{const pose=floatOf(node.thing,node.spot,false),k=fit(node.thing),t=pose.turn;return screenOf(add(add(add(pose.at,t.slice(0,3),v[0]*k),t.slice(3,6),v[1]*k),t.slice(6,9),(v[2]||0)*k))};
      const before=named&&onPage(from,named.xyz);
      const centre=add(add(spot.pos,spot.r,pan[0]),spot.u,pan[1]);
      from.thing.carry={g,c,o:spot.pos};eye=add(spot.pos,sub(eye,c),g);speed=speed.map(v=>v*g);
      // The point the camera looked at goes where the scaling takes it, and the camera keeps looking at it from as far.
      if(exact){const rest=zoom-Math.log(g),off=sub(centre,c).map(v=>v*g),p=[off[0]*spot.r[0]+off[1]*spot.r[1]+off[2]*spot.r[2],off[0]*spot.u[0]+off[1]*spot.u[1]+off[2]*spot.u[2]].map(v=>clamp(v,-2.2,2.2));zoom=zoomTo=rest;pan=[...p];panTo=[...p]}
      else{zoom=zoomTo=0;pan=[0,0];panTo=[0,0]}
      if(named)lastSwap={label:named.label,before,after:again?onPage(to,again.xyz):null,spans:[from.thing.atlas.span,m.atlas.span],g};
      // The river goes along: seen from where the viewer now is, it has not moved.
      for(let i=0;i<SPINE;i++)spine[i]=add(spot.pos,sub(spine[i],c),g);
    }
    travel=0;moving=!stay;paceTo=quick*lookPace;pace=paceTo*.25;if(!stay)letGo();
    return true;
  }
  const bezier=(c,t)=>{const s=1-t;return [0,1,2].map(i=>s*s*s*c.a[i]+3*s*s*t*c.b[i]+3*s*t*t*c.c[i]+t*t*t*c.d[i])};
  function fly(dt){
    const spot=to.spot;let goal,aim;
    if(travel<1){
      // A hurry speeds the way up gradually: a sudden pace would be a jolt.
      pace+=(paceTo-pace)*Math.min(1,dt*2.5);
      const span=calm.matches?.36:(moving?3.5:2.1)/pace;
      travel=Math.min(1,travel+dt/span);
      if(travel===1){arrived=clock;if(fading){fading.p.drop();fading=null}}
      const c=from.thing.carry;if(c?.G)c.g=1+(c.G-1)*smooth(Math.min(1,travel*1.25));
    }
    const age=travel<1?0:clock-arrived;
    if(course&&travel<1){
      const t=travel,e=smooth(t)*.78+t*.22;
      goal=bezier(course,clamp(e));
      const way=unit(sub(to.spot.pos,goal));
      aim=unit(mix3(course.f0,way,smooth(t*1.5)));
    }else{
      // At rest the viewer still closes in and circles a little; round a picture that has depth a little more, so
      // that its depth is seen without anyone touching it.
      const near=FOCUS*(to.thing.place?.90+.05*swing*Math.exp(-age/3):.86+.20*swing*Math.exp(-age/10)),still=(to.thing.place?.45:to.thing.work?.3:1)*Math.min(1,.25+.75*W/H/1.25), // a narrow window would lose a thing's side
        deep=risen(to.thing),side=(Math.sin(clock*.17)*(.16+.2*deep)*swing+lean[0]*.34)*still,up=(Math.sin(clock*.13+1)*(.07+.05*deep)*swing+lean[1]*.2)*still+(to.thing.kind==='model'?ABOVE:0);
      const [yaw,pitch]=orbit,c=Math.cos(pitch),d=near*Math.exp(-zoom),loose=Math.exp(-Math.max(0,zoom)*1.2);
      const out=add(add(spot.f.map(v=>-v*c*Math.cos(yaw)),spot.r,c*Math.sin(yaw)),spot.u,Math.sin(pitch));
      const centre=add(add(spot.pos,spot.r,pan[0]),spot.u,pan[1]);
      goal=add(add(add(centre,out,d),spot.r,side*loose),spot.u,up*loose);
      aim=unit(add(add(out.map(v=>-v),spot.r,-side*.28*loose),spot.u,-up*.25*loose));
    }
    // A damped spring: whatever the plan does, speed never jumps.
    const hand=performance.now()-gripped<1500,k=travel<1&&moving?42:hand?110:9,damp=2*Math.sqrt(k),ka=hand&&travel>=1?110:16,da=2*Math.sqrt(ka);
    for(let i=0;i<3;i++){
      speed[i]+=((goal[i]-eye[i])*k-speed[i]*damp)*dt;
      turn[i]+=((aim[i]-look[i])*ka-turn[i]*da)*dt;
    }
    eye=add(eye,speed,dt);look=unit(add(look,turn,dt));
    const v=len(speed);
    rush+=(clamp(v/5)-rush)*Math.min(1,dt*4);
    heading=unit(mix3(heading,v>.4?unit(speed):to.spot.f,Math.min(1,dt*1.2)));
    arc+=Math.max(0,speed[0]*heading[0]+speed[1]*heading[1]+speed[2]*heading[2])*dt+dt*.06*(calm.matches?.25:1);
    // The silk follows the known way and eases into every newly chosen bend.
    while(arc-spineArc>3*STEP){spine.shift();spine.push(add(spine[SPINE-2],unit(sub(spine[SPINE-2],spine[SPINE-3])),STEP));spineArc+=STEP}
    for(let i=0;i<SPINE;i++){
      const d=spineArc+i*STEP-arc,want=d<0?add(eye,heading,d):way(d);
      spine[i]=mix3(spine[i],want,Math.min(1,dt*(d<0?.9:1.6)));
    }
  }
  function way(d){
    const spot=to.spot,here=sub(spot.pos,eye),ahead=here[0]*spot.f[0]+here[1]*spot.f[1]+here[2]*spot.f[2];
    if(d<ahead&&ahead>.5){const t=d/ahead;return mix3(add(eye,heading,d),add(spot.pos,spot.f,d-ahead),smooth(t))}
    return add(spot.pos,spot.f,d-Math.max(ahead,0));
  }
  const load=(p,name,value)=>{
    const l=p.at(name);if(l===null)return;
    if(typeof value==='number')gl.uniform1f(l,value);
    else if(value.length===2)gl.uniform2fv(l,value);else if(value.length===3)gl.uniform3fv(l,value);
    else if(value.length===4)gl.uniform4fv(l,value);else if(value.length===9)gl.uniformMatrix3fv(l,false,value);
  };
  function lensOf(p,basis){load(p,'VIEW',basis);load(p,'LENS',[1/(TAN*W/H),1/TAN]);load(p,'PXU',H/(2*TAN))}
  let litNow=0,litTo=0,litRect=null,wovenNow=0;
  function drawPhoto(node,show,basis){
    const m=node.thing;
    if(!m.photo||show<=0)return;
    // A picture rebuilt in 3D is worn by its solid; it stands beside it only as a small plate, never as a backdrop.
    // And no picture is ever only a dim haze behind something else: what cannot be shown itself is not shown.
    if(m.behind&&!plated(m))return;
    const pose=floatOf(m,node.spot,m.behind),box=boxOf(m),cut=cutOf(m,box);
    gl.useProgram(pane.program);lensOf(pane,basis);
    load(pane,'AT',sub(pose.at,eye));load(pane,'TURN',pose.turn);load(pane,'BOX',box);load(pane,'CUT',cut);
    const core=[(m.core[0]-cut[0])/cut[2],(m.core[1]-cut[1])/cut[3]].map(v=>clamp(v,.1,.9));
    load(pane,'CORE',core);load(pane,'TIME',clock);load(pane,'SHOW',show);load(pane,'RATIO',box[0]/box[1]);
    const age=node===to&&travel>=1?clock-arrived:node===from?9:0;
    load(pane,'BREATH',m.kind==='cut'?0:.02+swing*(.07*(1-Math.exp(-age/11))+.012*Math.sin(clock*.27)));
    const plate=plated(m);
    gl.uniform1i(pane.at('CLEAR'),m.clear?1:0);load(pane,'LITA',m.kind==='cut'&&!m.clear&&node===to&&travel>=1?litNow:0);if(litRect)load(pane,'LIT',litRect);
    gl.uniform1i(pane.at('CUTOUT'),m.kind==='cut'?1:0);load(pane,'SHADOW',0);load(pane,'PAPER',paperNow);treated(pane,m);gl.uniform1i(pane.at('EDGE'),m.behind&&!plate?4:Math.max(0,edge));load(pane,'VEIL',plate?1.02:m.behind?m.kind==='mech'||m.kind==='marks'?.20:.30:1.06);load(pane,'SOFT',plate?0:m.behind?2.6:0);
    gl.uniform1i(pane.at('ARRIVE'),node===to&&travel<1?ARRIVALS[m.arrive]||0:0);
    // Its depth, if it has been measured: it rises into the picture over a few seconds, never at a jump.
    const relief=risen(m)*flatter(pose.at,pose.turn);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,m.depths||blank);gl.uniform1i(pane.at('DEPTHS'),2);load(pane,'RELIEF',relief*RELIEF);gl.uniform1i(pane.at('RMODE'),0);
    // A painting keeps the light its painter gave it. Within a relief near parts hide far ones, as bodies do:
    // the picture is drawn with depth of its own, cleared before it and left behind after it.
    load(pane,'LIGHTED',m.work?0:1);load(pane,'TORCH',[torchAt[0]*W/canvas.clientWidth,H-torchAt[1]*H/canvas.clientHeight,torchNow*(m.work?.6:1),.24*H]);
    const mesh=144*108*6,cast=()=>{
      // Each layer of a picture has a depth of its own, begun anew: two of them never cut through each other.
      if(relief>0){gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT)}gl.drawArrays(gl.TRIANGLES,0,mesh);if(relief>0){gl.disable(gl.DEPTH_TEST);gl.depthMask(false)}};
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,m.photo);gl.uniform1i(pane.at('IMG'),0);
    // The second picture of a curtain covers the same pane as the first: cut to its shape around its own subject.
    const curtain=!!m.photo2&&m.kind==='photo'&&!plate;load(pane,'SPLIT',curtain?clamp(m.split,0,1):-1);load(pane,'APART',curtain&&m.apart?1:0);
    if(curtain&&m.apart)load(pane,'CUT',shareOf(m,box,0));
    // A film covers the same frame, cut to its shape round the middle: it has the still's shape but for a rounded pixel.
    const film=!curtain&&!plate&&m.reel?.share>0?m.reel:null;
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,curtain?m.photo2:film?film.tex:blank);gl.uniform1i(pane.at('IMG2'),3);load(pane,'REEL',film?smooth(film.share):0);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,curtain&&m.depths2||blank);gl.uniform1i(pane.at('DEPTHS2'),4);load(pane,'HAS2',curtain&&m.depths2?1:0);
    if(curtain||film){const want=box[0]/box[1],own=film?film.w/film.h:m.ratio2,mid=film?[.5,.5]:m.core2;let w=1,h=1;if(want<own)w=want/own;else h=own/want;load(pane,'CUT2',curtain&&m.apart?shareOf(m,box,1):[clamp(mid[0]-w/2,0,1-w),clamp(mid[1]-h/2,0,1-h),w,h])}
    gl.activeTexture(gl.TEXTURE0);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(pane.at('RAISED'),0);gl.uniform1i(pane.at('BANDED'),0);load(pane,'SOLO',1);load(pane,'TIDY',m.work&&m.kind==='photo'||plate?1:0);load(pane,'HOLD',0);load(pane,'DROP',0);load(pane,'SWELL',0);load(pane,'HIGH',0);load(pane,'BUMP',0);load(pane,'MELT',m.work?0:meltNow);load(pane,'DRIFT',clock); // an artist's manner is for the scene around the work: applied to the work itself it would only be said twice
    if(m.work||plate)load(pane,'BREATH',0);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,m.night||blank);gl.uniform1i(pane.at('DARK'),5);load(pane,'NIGHT',m.night&&!curtain&&m.kind==='photo'?1:0);gl.activeTexture(gl.TEXTURE0);
    if(m.part&&m.kind==='photo')return drawLayers(m,pose,box,cut,node,show,basis,relief,cast);
    const deep=m.mask&&m.kind==='photo';
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,m.mask||blank);gl.uniform1i(pane.at('MASK'),1);
    gl.uniform1i(pane.at('LAYER'),deep?1:0);
    if(deep){load(pane,'SOFT',2.1);load(pane,'VEIL',.66)}
    if(m.kind==='cut'&&!m.clear&&paperNow>.01){
      const t=pose.turn;load(pane,'SHADOW',paperNow);load(pane,'AT',sub(add(add(pose.at,t.slice(0,3),box[0]*.006),t.slice(3,6),-box[1]*.014),eye));
      gl.drawArrays(gl.TRIANGLES,0,mesh);load(pane,'SHADOW',0);load(pane,'AT',sub(pose.at,eye));
    }
    cast();
    if(!deep)return;
    // The subject stands nearer, so it moves more than what is behind it.
    const n=pose.turn.slice(6,9),near=.34,size=1-near/FOCUS*.72;
    load(pane,'AT',sub(add(pose.at,n,near),eye));load(pane,'BOX',box.map(v=>v*size));
    load(pane,'SOFT',0);load(pane,'VEIL',1.08);gl.uniform1i(pane.at('LAYER'),2);
    cast();
  }
  // The picture as a scene: what surrounds the thing steps back and fills the
  // view, the thing itself comes forward with a body of its own.
  function drawLayers(m,pose,box,cut,node,show,basis,relief=0,cast=()=>{}){
    const l=layersOf(m,box,cut),t=pose.turn,n=t.slice(6,9),mesh=cast,tex=v=>{gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,v)};
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,blank);gl.uniform1i(pane.at('MASK'),1);gl.uniform1i(pane.at('LAYER'),0);load(pane,'BUMP',0);load(pane,'BREATH',0);
    load(pane,'AT',sub(add(add(pose.at,t.slice(3,6),l.rear[0]),n,l.rear[2]),eye));load(pane,'BOX',box.map(v=>v*l.rear[1]));load(pane,'TIDY',m.work?1:0);
    // While the thing is still coming up, the picture under it is whole: it is never seen hollow. Only when it stands
    // there is the place under it closed. Where the thing was, what is behind it closes over; a picture that was little but its thing dissolves.
    if(!(m.plain&&l.R>.4)){const whole=l.R<.2;tex(whole?m.photo:m.back);if(m.night&&!whole)load(pane,'NIGHT',2);gl.uniform1i(pane.at('RMODE'),whole?0:1);load(pane,'RELIEF',relief*RELIEF);load(pane,'VEIL',1.06);load(pane,'SOFT',0);load(pane,'DROP',m.plain?0:mix(.3*l.R,SHADE,l.T||0));
      if(m.plain)load(pane,'SOLO',1-smooth(l.R/.4));else if(!m.work&&paperNow>0)load(pane,'SOLO',1-.94*paperNow*l.R);
      if(l.planes&&!whole){load(pane,'SHED',l.shed||0);for(const p of l.planes){gl.uniform1i(pane.at('BANDED'),p.mode);load(pane,'BAND',p.band);load(pane,'AT',sub(add(add(add(pose.at,t.slice(0,3),p.at[0]),t.slice(3,6),l.rear[0]+p.at[1]),n,l.rear[2]+p.z),eye));load(pane,'BOX',box.map(v=>v*l.rear[1]*p.k));mesh()}gl.uniform1i(pane.at('BANDED'),0)}else mesh();
      load(pane,'DROP',0);load(pane,'SOLO',1);if(m.night)load(pane,'NIGHT',1)}
    gl.uniform1i(pane.at('RMODE'),0);load(pane,'RELIEF',relief*RELIEF);
    if(node===to&&l.R>.02){gl.uniform1i(pane.at('EDGE'),Math.max(0,edge));load(pane,'TURN',pose.turn);load(pane,'AT',sub(add(add(pose.at,t.slice(3,6),l.rear[0]),n,l.rear[2]),eye));load(pane,'BOX',box.map(v=>v*l.rear[1]));load(pane,'CUT',cut);load(pane,'SHOW',show);load(pane,'TIME',clock);load(pane,'RATIO',box[0]/box[1]);load(pane,'SOLO',1);treated(pane,m)}
    load(pane,'WRAP',airNow);
    tex(m.photo);load(pane,'SOFT',0);load(pane,'VEIL',1.06);
    if(l.R<=0)return;
    // The curves that flow round the thing pass behind it.
    if(m.around&&l.R>.02&&followNow>.02&&strokeP.ready){strokesOf(node,basis,m.around,m.aroundOf,show*l.R,true,l.R);gl.useProgram(pane.program);tex(m.photo);gl.uniform1i(pane.at('IMG'),0);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)}
    gl.uniform1i(pane.at('RAISED'),1);load(pane,'RIM',l.T||0);load(pane,'SOLO',Math.min(1,l.R/.2));load(pane,'SWELL',l.R);load(pane,'HIGH',l.lift[1]);load(pane,'VEIL',1.08);load(pane,'CORE',[.5,.5]);
    // The figure that has stepped out keeps the depth it had in the picture: a real body, not a swollen outline.
    gl.uniform1i(pane.at('RMODE'),2);load(pane,'RELIEF',relief*RELIEF*1.15);
    load(pane,'AT',sub(add(add(add(pose.at,t.slice(0,3),l.fore[0]),t.slice(3,6),l.fore[1]),n,l.lift[0]),eye));load(pane,'BOX',l.fore.slice(2));load(pane,'CUT',m.part);
    mesh();gl.uniform1i(pane.at('RAISED'),0);load(pane,'RIM',0);gl.uniform1i(pane.at('RMODE'),0);
  }
  // Real parts of a machine, sharing depth with everything else on the stage.
  function drawChart(node,show,basis){
    const m=node.thing;if(m.kind!=='map'||show<=.01)return;
    const pose=floatOf(m,node.spot,false),scale=fit(m);
    if(m.grid&&groundP.ready){
      gl.useProgram(groundP.program);lensOf(groundP,basis);load(groundP,'AT',sub(pose.at,eye));load(groundP,'TURN',pose.turn);load(groundP,'FIT',scale);load(groundP,'SHOW',show);gl.uniform2i(groundP.at('G'),...m.gridN);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,m.grid);gl.uniform1i(groundP.at('GRID'),0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,m.paint);gl.uniform1i(groundP.at('PAINT'),1);gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,0,(m.gridN[0]-1)*(m.gridN[1]-1)*6);
    }
    if(!m.chart2||!chartP.ready)return;gl.useProgram(chartP.program);lensOf(chartP,basis);
    load(chartP,'AT',sub(pose.at,eye));load(chartP,'TURN',pose.turn);load(chartP,'FIT',scale);load(chartP,'SHOW',show);load(chartP,'TIME',clock);gl.uniform1i(chartP.at('P'),m.chartP);
    // Widths are page pixels: on a dense screen they take more of its pixels, and on a small one they are a little stronger.
    load(chartP,'PX',[W,H]);load(chartP,'THICK',W/Math.max(1,canvas.clientWidth)*(Math.min(canvas.clientWidth,canvas.clientHeight)<560?1.15:1));
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,m.chart2);gl.uniform1i(chartP.at('LN'),0);
    gl.disable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);load(chartP,'COVER',0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,m.chartP*2,m.chartN);
  }
  // A painting's frame, of the river's own threads, drawn round it as it arrives.
  function drawFrame(node,show,basis){
    const m=node.thing;if(!m.frame||show<=.01||!strokeP.ready||!(m.frameGrown>0)||!(m.kind==='photo'||m.open||plated(m)))return;
    // The frame belongs to the picture as it was made: it goes as the layers open.
    const whole=m.part?1-smooth(m.rise||0):1;if(whole<=.01)return;
    strokesOf(node,basis,m.frame,m.frameOf,show*whole,false,m.frameGrown);
  }
  function drawStrokes(node,show,basis){
    const m=node.thing;if(!m.lines||show<=.01||followNow<=.02||!strokeP.ready||!(m.grown>0))return;
    // When the thing has stepped out, the curves leave the frame and go round it.
    const R=m.part?smooth(m.rise||0):0;
    strokesOf(node,basis,m.lines,m.linesOf,show*(m.around?1-R:1),false,m.grown);
  }
  function strokesOf(node,basis,table,l,show,round,grown){
    const m=node.thing;if(show<=.01)return;
    const pose=floatOf(m,node.spot,false),t=pose.turn;gl.useProgram(strokeP.program);lensOf(strokeP,basis);let at=pose.at;
    if(round){
      const box=boxOf(m),{fore,lift}=layersOf(m,box,cutOf(m,box));
      at=add(add(add(at,t.slice(0,3),fore[0]),t.slice(3,6),fore[1]),t.slice(6,9),lift[0]*.8);load(strokeP,'SCALE',[fore[3],-fore[3]]);load(strokeP,'OFF',[0,0]);
    }else if(m.kind==='photo'||m.open||plated(m)){
      if(m.behind)at=floatOf(m,node.spot,true).at;
      let box=boxOf(m),cut=cutOf(m,box),k=1,up=0,back=0;if(m.open||m.frameFrom&&table===m.frame){cut=[0,0,1,1];if(m.frameFrom&&node===to&&travel<1)box=box.map((v,i)=>mix(m.frameFrom[i],v,smooth(travel)));if(W<H)box=[Math.min(box[0],view().halfW*2*APPROACH*.96),box[1]]} // on an upright screen the threads stay inside it, even where the picture goes past its sides
      if(l.loop&&!m.open&&!m.work)box=box.map(v=>v*mix(1,.88,node===to?smooth(travel):1));
      if(m.part){const r=layersOf(m,box,cut).rear;up=r[0];k=r[1];back=r[2]}
      at=add(add(at,t.slice(3,6),up),t.slice(6,9),back);
      // The tracer thinks in heights of the whole picture, measured from its middle.
      const sx=box[0]*k/cut[2]/l.ratio,sy=box[1]*k/cut[3];load(strokeP,'SCALE',[sx,-sy]);load(strokeP,'OFF',[(cut[0]+cut[2]/2-.5)*l.ratio,cut[1]+cut[3]/2-.5]);
    }else{const s=l.scale*fit(m);load(strokeP,'SCALE',[s,-s]);load(strokeP,'OFF',[0,0])}
    load(strokeP,'AT',sub(at,eye));load(strokeP,'TURN',t);load(strokeP,'TIME',clock);load(strokeP,'SHOW',show);load(strokeP,'GROW',grown);load(strokeP,'WAVY',l.straight?0:1);load(strokeP,'ALONG',l.frame?1:0);load(strokeP,'LOOP',l.loop?1:0);load(strokeP,'WOVEN',l.loop?wovenNow:0);load(strokeP,'AIR',airNow);load(strokeP,'AIRY',m.work?0:airyNow);load(strokeP,'LIGHT',followNow*(m.kind==='marks'?1.35:1.15)*glowNow**.5);
    gl.uniform3fv(strokeP.at('TONE[0]'),tint.flat());gl.uniform1i(strokeP.at('DOTS'),0);load(strokeP,'COVER',.25*(1-paperNow));
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,table);gl.uniform1i(strokeP.at('LN'),0);
    gl.disable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.LINE_STRIP,0,l.points-1,l.n);
  }
  function drawMarks(node,show,basis,raw){
    const m=node.thing;if(m.kind!=='marks'||!m.n||!markP.ready)return;
    // What is pointed at rises, the others step back a little.
    let moved=false;const rate=Math.min(1,raw*9);
    for(let i=0;i<m.n;i++){const a=i*16,up=m.lit===i?1:0,back=m.lit>=0&&!up&&!m.chart.marks[i].quiet?1:0;for(const [k,v] of [[1,up],[2,back]])if(Math.abs(m.rows[a+k]-v)>.004){m.rows[a+k]+=(v-m.rows[a+k])*rate;moved=true}else m.rows[a+k]=v}
    if(moved){gl.bindTexture(gl.TEXTURE_2D,m.table);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,4,m.n,gl.RGBA,gl.FLOAT,m.rows)}
    if(show<=.01)return;
    const pose=floatOf(m,node.spot,false);gl.useProgram(markP.program);lensOf(markP,basis);
    load(markP,'AT',sub(pose.at,eye));load(markP,'TURN',pose.turn);load(markP,'FIT',fit(m));load(markP,'PXW',m.chart.px);load(markP,'SHOW',show);load(markP,'TIME',clock);load(markP,'PAPER',paperNow);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,m.table);gl.uniform1i(markP.at('FMRK'),0);
    gl.disable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLES,0,6,m.n);
  }
  function drawMech(node,show,basis){
    const m=node.thing;if(m.kind!=='mech'||show<=.01||!m.mech?.model)return;
    const pose=floatOf(m,node.spot,false);
    mechs.draw(m.mech,{view:basis,lens:[1/(TAN*W/H),1/TAN],at:sub(pose.at,eye),turn:pose.turn,fit:fit(m),time:Math.max(0,clock-m.born),weave:weaveNow,wave:clock,show,light:[tint[1],tint[3],tint[2]].map(c=>c.map(v=>Math.min(1,v))),paper:paperNow,rise:1});
    gl.disable(gl.DEPTH_TEST);
  }
  // The paths of a model of bodies: one thread for each distance from each host, round where the host is now. Its light
  // is strongest just behind the body and fades along the way it came, so the thread also tells which way it goes.
  const WAYS=193,reachOfModel=thing=>{
    // How far its bodies ever get, with room for their names; as the eye sees it: what is nearer is larger.
    const m=thing.model;if(!m.bodies.some(b=>b.orbit||b.path))return [1.25,.86];let x=.2,y=.2;
    for(const b of m.bodies)for(let i=0;i<48;i++){const at=(b.orbit?b.orbit.period:m.loop)*i/48,p=where(m,b,at).map((v,j)=>(v-m.centre[j])*m.scale),n=2.7/Math.max(1,2.7-p[2]),r=b.r*m.scale*n;x=Math.max(x,Math.abs(p[0])*n+r);y=Math.max(y,Math.abs(p[1])*n+r)}
    return [x+.07,y+.08];
  };
  // A tilted orbit has its reference beside it: the same orbit lying in the plane it is tilted from, faint, and the arc
  // between the two where they stand farthest apart. A path at rest is a thread through the points that were given.
  function waysOf(m){
    const seen=new Map(),lean=m.tilt&&m.bodies.find(b=>b.id===m.tilt.of&&b.orbit),out=[];
    for(const b of m.bodies){const o=b.orbit,key=b.path?b.id:o&&[o.around,o.r.toFixed(3),(o.tip||0).toFixed(3),o.tip?o.node.toFixed(3):'',o.e||0].join('|');if(key){if(!seen.has(key))seen.set(key,[]);seen.get(key).push(b)}}
    if(lean)out.push({arc:lean},{flat:lean});
    return [...out,...(m.curves||[]).map(curve=>({curve})),...[...seen.values()].map(all=>({all}))].slice(0,30);
  }
  const quarter=o=>o.e?0:Math.PI/2; // where a tilted orbit is farthest from its plane, on the side where it rises
  function drawWays(thing,now3,pose,k,show){
    const m=thing.model;if(thing.ways===undefined){
      thing.ways=waysOf(m);if(thing.ways.length){thing.wayData=new Float32Array((WAYS+1)*thing.ways.length*4);thing.wayTable=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,thing.wayTable);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,WAYS+1,thing.ways.length,0,gl.RGBA,gl.FLOAT,thing.wayData);for(const q of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,q,gl.NEAREST)}}
    if(!thing.ways.length||!chartP.ready)return;
    const d=thing.wayData,plain=mix3(tint[1],tint[2],.55),own=(b,u)=>mix3(plain,hexes(b.color).map(v=>v*v*1.1+.05),u);
    thing.ways.forEach(({all,flat,arc,curve},i)=>{
      const b=all?.[0]||flat||arc,o=b?.orbit,c=o?hostAt(m,o,now3.t):[0,0,0],going=(all||[]).filter(x=>x.orbit).map(x=>(goneRound(x.orbit,now3.t)%6.28318+6.28318)%6.28318);
      for(let j=0;j<WAYS;j++){
        const u=j/(WAYS-1),w=u*6.28318;let p,v=.5;
        if(arc){p=add(c,onWay(o,quarter(o),o.tip*u));v=1.3}
        else if(flat){p=add(c,onWay(o,w,0));v=.42}
        else if(curve){p=curve.at[Math.round(u*(curve.at.length-1))];v=.95}
        else if(o){p=add(c,onWay(o,w));if(o.tip)v=.8;for(const g of going)v=Math.max(v,.5+.9*Math.exp(-((g-w+12.56636)%6.28318)*(all.length>2?6:1.6)))}
        else p=b.at[Math.round(u*(b.at.length-1))].slice(1);
        d.set([...p.map((x,q)=>(x-m.centre[q])*m.scale),v],(i*(WAYS+1)+j)*4);
      }
      d.set([...(curve?own(curve,.75):o?.tip&&!flat?own(b,.7):plain),1.25],(i*(WAYS+1)+WAYS)*4);
    });
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,thing.wayTable);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,WAYS+1,thing.ways.length,gl.RGBA,gl.FLOAT,d);
    gl.useProgram(chartP.program);lensOf(chartP,basis);load(chartP,'AT',sub(pose.at,eye));load(chartP,'TURN',pose.turn);load(chartP,'FIT',k);load(chartP,'SHOW',show*(1-now3.seam)*.62);load(chartP,'TIME',clock);gl.uniform1i(chartP.at('P'),WAYS);
    load(chartP,'PX',[W,H]);load(chartP,'THICK',W/Math.max(1,canvas.clientWidth));gl.uniform1i(chartP.at('LN'),0);load(chartP,'COVER',.3*(1-paperNow));
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,WAYS*2,thing.ways.length);
  }
  // Bodies and their bonds, with real depth between them.
  function drawSolid(node,show,basis){
    const thing=node.thing;if(thing.kind!=='model'||show<=.01||!solid.ready)return;
    const now3=pose3d(thing),m=thing.model,pose=floatOf(thing,node.spot,false),k=fit(thing),t=pose.turn,world=v=>sub(add(add(add(pose.at,t.slice(0,3),v[0]*k),t.slice(3,6),v[1]*k),t.slice(6,9),v[2]*k),eye);
    const spots=now3.list.map(world),A=new Float32Array(240),B=new Float32Array(240),CA=new Float32Array(180),CB=new Float32Array(180),colour=m.bodies.map(b=>hexes(b.color));
    const index=new Map(m.bodies.map((b,i)=>[b.id,i]));
    const fine=!!m.graph;
    gl.useProgram(solid.program);lensOf(solid,basis);load(solid,'SHOW',show*(1-now3.seam));load(solid,'HEAT',now3.flash[3]);load(solid,'PAPER',paperNow);load(solid,'GLOW',tint[2].map(v=>Math.min(1,v)));load(solid,'FINE',fine?1:0);load(solid,'TIME',clock);
    // Light does not hide light: a graph is drawn without depth, bodies with it.
    if(fine)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST);gl.depthMask(!fine);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    let n=0;
    for(const l of m.links){
      const alive=clamp((now3.t-l.from)/.4)*clamp((l.to-now3.t)/.4);if(alive<=0||l.from>0&&now3.t<l.from||l.to<m.loop&&now3.t>l.to)continue;
      const i=index.get(l.a),j=index.get(l.b),p=spots[i],q=spots[j],r=Math.min(now3.list[i][3],now3.list[j][3])*k,axis=unit(sub(q,p)),side=unit(cross(axis,unit(p)));
      for(let o=0;o<l.order&&n<60;o++,n++){
        const off=(o-(l.order-1)/2)*r*.62,w=fine?k*.03:r*(l.order>1?.17:.27)*(.35+.65*alive);
        A.set([...add(p,side,off),w],n*4);B.set([...add(q,side,off),l.from<=0&&now3.t<.5?1:l.to>=m.loop?Math.max(alive,now3.t>l.from+.4?1:0):alive],n*4);CA.set(colour[i],n*3);CB.set(colour[j],n*3);
      }
    }
    const send=()=>{gl.uniform4fv(solid.at('A[0]'),A);gl.uniform4fv(solid.at('B[0]'),B);gl.uniform3fv(solid.at('CA[0]'),CA);gl.uniform3fv(solid.at('CB[0]'),CB)};
    if(n){gl.uniform1i(solid.at('ROD'),1);send();gl.drawArraysInstanced(gl.TRIANGLES,0,6,n)}
    spots.forEach((p,i)=>{A.set([...p,now3.list[i][3]*k*(fine?.5:1)],i*4);B[i*4+3]=1;CA.set(colour[i],i*3);CB.set(colour[i],i*3)});
    gl.uniform1i(solid.at('ROD'),0);send();gl.drawArraysInstanced(gl.TRIANGLES,0,6,spots.length);
    // After the bodies: what of a path lies behind one is hidden by it, what lies before it passes over it.
    if(!fine)drawWays(thing,now3,pose,k,show);
    gl.depthMask(false);if(fine)gl.enable(gl.DEPTH_TEST);
  }
  // A free solid thing: its program marches it as real surfaces in this same space, with the stage's light and depth.
  // When the frames grow slow, the stage's thrift lowers its steps and shadows first.
  // The points of a rebuilt picture that carry names (the writer's marks on it): they
  // stand where the picture's paint does, met along z on the thing's front, in the thing's unturned frame.
  function picturePoints(m){
    const p=m.solid?.picture;if(!p)return [];
    const [x0,y0,x1,y1]=p.box,at=q=>({q,at:[x0+q[0]*(x1-x0),y1-q[1]*(y1-y0),1.6*m.solid.size]});
    return (m.pictureMarks||[]).slice(0,2).map(at);
  }
  // A point of a rebuilt picture on the page, where the probe met the thing; none where it met nothing or is hidden.
  function onPicture(m,j){
    const from=Math.min(8,m.solid.parts.length),i=from+j,p=picturePoints(m)[j];
    if(!p||m.sdf.seen?.[i]!==1||!m.sdf.shift?.[i])return null;
    const v=solids.turned(m.sdf,clock-m.born,p.at.map((x,k)=>x+m.sdf.shift[i][k])).map(x=>x*solidScale(m)),pose=floatOf(m,to.spot,false),t=pose.turn,k=fit(m);
    return screenOf(add(add(add(pose.at,t.slice(0,3),v[0]*k),t.slice(3,6),v[1]*k),t.slice(6,9),v[2]*k));
  }
  // A rebuilt picture stands at about the size the picture had: its frame's height fills what a thing's height may.
  let doorQ=null;
  const solidScale=m=>SOLID/m.solid.size;
  function sdfDraw(m,spot,show,basis){
    const pose=floatOf(m,spot,false),frame={view:basis,lens:[1/(TAN*W/H),1/TAN],pxu:H/(2*TAN),at:sub(pose.at,eye),turn:pose.turn,fit:fit(m)*solidScale(m),time:clock-m.born,clock:tide,show,fade:calm.matches,quality:clamp(thrift,.5,1),paper:paperNow,dpr:W/Math.max(1,canvas.clientWidth),rim:tint[2].map(v=>Math.min(1,v)),picture:m.solid.picture&&m.photo||null,ground:m.ground||null};
    const drawn=solids.draw(m.sdf,frame);
    // Every few frames the stage asks which of its named parts the eye can see; the answer comes a frame or two later.
    if(drawn&&m===to.thing&&travel>=1&&(m.solid.parts.length||m.solid.picture)&&(m.probed=(m.probed||0)+1)%5===0){
      const raw=solids.partsAt(m.sdf,clock-m.born,true).map(p=>p.at).slice(0,8);
      solids.probe(m.sdf,frame,[...raw,...picturePoints(m).map(p=>p.at)],raw.length);
    }
    return drawn;
  }
  const early=new Map();
  function drawSdf(node,show,basis){if(node.thing.kind==='solid'&&show>.01&&node.thing.sdf?.ready)sdfDraw(node.thing,node.spot,show,basis)}
  function drawCrowd(basis,count){
    const p=crowd?.p;if(!p?.ready)return;
    // A sculpture being left fades where it stands, in its own program.
    if(fading&&travel<1&&fading.p.ready)crowdWith(fading.p,[fading.node,fading.node],1,[0,1-smooth(travel/.55)],basis,Math.round(count*.7));
    crowdWith(p,[from,to],travel,[crowd.standIn?0:1,1],basis,count);
  }
  function crowdWith(p,nodes,M,veil,basis,count){
    gl.useProgram(p.program);lensOf(p,basis);
    // With less motion the grains do not fly from one thing to the next: they fade out of the one and into the other.
    if(calm.matches&&nodes[0]!==nodes[1]&&M<1){veil=[veil[0]*(1-smooth(M*2)),veil[1]*smooth(M*2-1)];M=M<.5?0:1}
    load(p,'TIME',tide);load(p,'M',M);load(p,'MELT',nodes.some(n=>n.thing.work)?0:meltNow);load(p,'DRIFT',clock);gl.uniform1i(p.at('WAY'),style);
    nodes.forEach((node,i)=>{
      const m=node.thing,pose=floatOf(m,node.spot,false),box=m.photo?boxOf(m):[1,1];
      load(p,'AT'+i,sub(pose.at,eye));load(p,'TURN'+i,pose.turn);load(p,'FIT'+i,m.flat?1:fit(m));load(p,'ROUND'+i,m.atlas?.globe?m.atlas.aim.grow*fit(m):0);
      const cut=m.photo?cutOf(m,box):[0,0,1,1],deep=m.part&&m.kind==='photo';load(p,'BOX'+i,box);load(p,'CUT'+i,cut);
      if(m.kind==='photo'){gl.uniform1i(p.at('DEEP'+i),deep?1:0);if(deep){const l=layersOf(m,box,cut);load(p,'PART'+i,m.part);load(p,'FORE'+i,l.fore);load(p,'REAR'+i,l.rear);load(p,'LIFT'+i,l.lift)}}
      const settled=m.flat||m.kind==='model'||m.kind==='mech'||m.kind==='solid'||m.kind==='marks'?i?smooth((travel-.62)/.38):1-smooth(travel/.25):0;
      load(p,'VEIL'+i,veil[i]*(m.kind==='cut'?1-settled:m.flat?1-(.93+.07*Math.max(m.reel?.share||0,m.part?smooth(m.rise||0):0))*settled:m.kind==='model'?1-(m.model?.graph?1:m.model?.curves||m.model?.bodies.some(b=>b.orbit||b.path)?.94:.74)*settled:m.kind==='mech'?1-settled:m.kind==='solid'?1-.8*settled:m.kind==='marks'?1-.62*settled:1));
      gl.uniform3fv(p.at('TONE'+i+'[0]'),(m.worn||m.tones).flat());gl.uniform4fv(p.at('DATA'+i+'[0]'),m.data);
      gl.uniform1i(p.at('FLOW'+i),m.kind==='form'?1:0);treated(p,m,i);
      if(m.kind==='marks'){
        load(p,'FN'+i,m.n);
        for(const [k,t,name] of [[2,m.table,'FMRK'],[3,m.lut,'FLUT']]){gl.activeTexture(gl.TEXTURE0+k+i*2);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(p.at(name+i),k+i*2)}
      }
      if(m.kind==='mech'){
        // It fills textures of its own: on a unit nobody reads from, or the picture's colours would come from its numbers.
        gl.activeTexture(gl.TEXTURE0+7);const q=mechs?.crowd(m.mech,Math.max(0,clock-m.born));load(p,'MCOUNT'+i,q?q.count:0);load(p,'MUNIT'+i,q?q.unit:1);load(p,'MWEAVE'+i,weaveNow);
        for(const [k,t,name] of [[2,q?.points,'MPTS'],[3,q?.rows,'MMAT']]){gl.activeTexture(gl.TEXTURE0+k+i*2);gl.bindTexture(gl.TEXTURE_2D,t||blank);gl.uniform1i(p.at(name+i),k+i*2)}
        if(q){gl.uniformMatrix4fv(p.at('MLEAN'+i),false,q.lean);load(p,'MFOC'+i,q.focus)}
      }
      if(m.kind==='model'){
        const now3=pose3d(m),balls=new Float32Array(112),hues=new Float32Array(84);
        // The grains bring a graph in and take it away; at rest it is only its threads and rings.
        now3.list.forEach((b,j)=>{balls.set(b,j*4);if(m.model.graph)balls[j*4+3]*=.5;hues.set(hexes(m.model.bodies[j].color).map(v=>v*v*1.1+.02),j*3)});
        gl.uniform4fv(p.at('BALLS'+i+'[0]'),balls);gl.uniform3fv(p.at('HUES'+i+'[0]'),hues);load(p,'FLASH'+i,now3.flash);load(p,'LOOSE'+i,now3.seam*now3.seam);
      }
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,m.cloud||(m.reel?.last&&m.reel.share>.5?m.reel.tex:m.photo)||blank);gl.uniform1i(p.at('IMG'+i),i);
    });
    load(p,'COVER',.42*(1-paperNow));load(p,'PAPER',paperNow);gl.uniform1i(p.at('WIDE'),W/H>1.25?1:0);gl.uniform4fv(p.at('CLEAR[0]'),clearOf);load(p,'DOOR',sub(doorPlace(),eye));load(p,'LEAK',leak);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    // Grains behind a machine are hidden by it, as the river is.
    const [a,b]=nodes.map(n=>n.thing.kind),solidly=a==='mech'&&M<1||b==='mech';
    if(solidly){gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false)}
    const strings=k=>k==='form'||k==='line'||k==='share'||k==='mech'&&weaveNow>.03;
    if(strings(a)&&M<1||strings(b)){
      gl.uniform1i(p.at('MODE'),1);gl.uniform1i(p.at('DOTS'),0);gl.drawArraysInstanced(gl.LINE_STRIP,0,220,240);
    }
    // Once a scene stands, the grains that still leave it for the way on pass behind it, never over it.
    const standing=M>=1&&flatKind(b)||b==='solid'||b==='model';if(standing&&M>=1)gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(p.at('MODE'),0);gl.uniform1i(p.at('DOTS'),1);gl.drawArrays(gl.POINTS,0,count);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  }
  function pass(p,out,set){
    gl.bindFramebuffer(gl.FRAMEBUFFER,out?out.fbo:null);gl.viewport(0,0,out?out.w:W,out?out.h:H);
    gl.useProgram(p.program);set();gl.drawArrays(gl.TRIANGLES,0,3);
  }
  const bind=(p,name,tex,slot)=>{gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(p.at(name),slot)};
  let matte=0;const times=[];let basis=[1,0,0,0,1,0,0,0,1],lastTune=0,native=.018,lowered=-1e6,raised=-1e6,patience=5000,lag=0;
  function draw(now){
    const raw=(now-past)/1000,lagging=lag>.05;past=now;lag=raw;
    resize();
    if(raw<.5){times.push(raw);if(times.length>90)times.shift()}
    // A covered window draws once a second. Real time still passes there, and on a machine that draws slowly for a while:
    // only a single late frame is passed over, so that nothing jumps. Scenes are read for real seconds everywhere.
    tempo+=(tempoTo-tempo)*Math.min(1,raw*3);const dt=(raw>.25||lagging?Math.min(raw,1.2):Math.min(raw,.05))*tempo,flow=dt*(calm.matches?.25:1);clock+=dt;tide+=flow;
    swing+=((calm.matches?0:1)-swing)*Math.min(1,raw*4);if(swing<.002)swing=0;
    // A solid turns and sways by its own time, which stands still too.
    if(calm.matches)for(const m of new Set([from.thing,to.thing]))if(m.kind==='solid'&&m.born!==undefined)m.born+=dt;
    // Left alone, the view eases back to where the flow would have it.
    const idle=now-gripped;
    if(idle>(to.thing.place||to.thing.card?9000:5000)&&(zoomTo||orbitTo[0]||orbitTo[1]))letGo();
    const ease=Math.min(1,raw*(idle>1500?1.5:13));
    zoom+=(zoomTo-zoom)*ease;pan=pan.map((v,i)=>v+(panTo[i]-v)*ease);orbit=orbit.map((v,i)=>v+(orbitTo[i]-v)*ease);
    lean=lean.map((v,i)=>v+(pointer[i]-v)*Math.min(1,raw*2.4));
    let left=dt;while(left>1e-5){const d=Math.min(left,.012);fly(d);left-=d}
    leak+=(wanted-leak)*Math.min(1,raw*(wanted?.8:4));
    // Colours and the theme change slowly; nothing on the screen jumps.
    for(const m of new Set([from.thing,to.thing])){const goal=dress(m.tones);m.worn=m.worn?m.worn.map((c,i)=>mix3(c,goal[i],Math.min(1,raw*1.6))):goal}
    meltNow+=(meltTo-meltNow)*Math.min(1,raw*.55);if(!meltTo&&meltNow<.002)meltNow=0;depthNow+=(depthTo-depthNow)*Math.min(1,raw*2);
    {const k=Math.min(1,raw*1.1);for(let i=0;i<SKY;i++)skyNow[i]+=(skyTo[i]-skyNow[i])*k;
      const gust=Math.max(.15,1+skyNow[21]*(.6*Math.sin(clock*.9)+.4*Math.sin(clock*2.3+1)+.3*Math.sin(clock*5.1)));
      fallen[0]+=fallOf(skyNow[1])*flow;fallen[1]+=fallOf(skyNow[11])*flow;blownBy+=Math.sign(skyNow[20])*Math.abs(skyNow[20])**1.5*7*(calm.matches?1:gust)*flow;
      // Lightning: now and then, twice in quick succession, as it does.
      const on=driftKind===9&&!calm.matches?skyNow[26]*driftNow:0;flash*=Math.exp(-raw*7);
      if(on>.02&&Math.random()<on*.35*raw){flash=1;reflash=clock+.1+Math.random()*.12}
      if(reflash>0&&clock>reflash){flash=Math.max(flash,.75);reflash=-1}}torchNow+=((clock-torchSeen<3?1:0)-torchNow)*Math.min(1,raw*3);weaveNow+=(weaveTo-weaveNow)*Math.min(1,raw*1.2);followNow+=(followTo-followNow)*Math.min(1,raw*1.2);
    airNow=mix3(airNow,airTo,Math.min(1,raw*1.1));topNow+=(topTo-topNow)*Math.min(1,raw*.9);airyNow+=(airyTo-airyNow)*Math.min(1,raw*1.1);
    if(!field)field=new Float32Array(27).map((_,i)=>tint[0][i%3]);for(let i=0;i<27;i++){const c=fieldTo?fieldTo[8-(i/3|0)-2+2*((i/3|0)%3)][i%3]:tint[0][i%3];field[i]+=(c-field[i])*Math.min(1,raw*1.1)}
    // One weather ends before another begins.
    if(driftKind!==driftTo){driftNow-=raw*.8;if(driftNow<=0){driftNow=0;driftKind=driftTo}}else driftNow=Math.min(driftKind?1:0,driftNow+raw*.45);
    // While curves leave a picture, the river itself steps back a little.
    led+=((to.thing.lines&&travel>=1?followNow*Math.min(1,to.thing.grown||0):0)-led)*Math.min(1,raw*1.1);litNow+=((to.thing.kind==='cut'?litTo:0)-litNow)*Math.min(1,raw*7);if(to.thing.lines&&travel>=1)to.thing.grown=Math.min(1,(to.thing.grown||0)+raw/2.3);wovenNow=to.thing.open?1:wovenNow*Math.exp(-raw*1.1);if(to.thing.frame&&travel>.03)to.thing.frameGrown=Math.min(1,(to.thing.frameGrown||0)+raw/1.5);
    // The river leads from scene to scene. Once one has arrived it only supports
    // it: dimmer, slower and thinner, until the way goes on. What is made of the
    // river's own grains keeps them.
    {const m=to.thing,want=m.side??side;m.sideNow??=want;if(m.sideNow!==want){m.sideNow+=(want-m.sideNow)*Math.min(1,raw*2.6);if(Math.abs(want-m.sideNow)<.002)m.sideNow=want}}
    {const m=to.thing,own=m.kind==='words'||m.kind==='form',goal=travel<.82?0:own?.4:1;settled+=(goal-settled)*Math.min(1,raw*(goal>settled?.9:3));grains=own?1:1-.5*settled;drifted+=flow*(1-.55*settled);}
    // A thing goes where the sentence leaves it room, and a photograph steps aside for it: at once while the scene is still
    // forming, gently once it stands.
    {const m=to.thing,e=extent(m),k=Math.min(1,raw*(now-resized<500?22:travel<.7?7:2));
      if(e&&wide()&&textAt){const s=roomFor(m,...e);if(s){const q=[s.x,s.y,s.k];m.stand=m.stand?m.stand.map((v,i)=>v+(q[i]-v)*k):travel<.7?q:[shift(m),lift(m),roomed(m)]}}
      else if(m.kind==='photo'&&!m.work){const q=asideOf(m);m.slide=(m.slide||[0,0]).map((v,i)=>v+(q[i]-v)*k)}}
    // A layered picture is first seen whole; then its thing steps out of it.
    if(to.thing.part){const m=to.thing,goal=travel<1||!opens(m)?0:m.want===false?0:m.want||!calm.matches&&clock-arrived>(m.work?1.7:m.near?1.6:.7)?1:0;m.rise=clamp((m.rise||0)+Math.sign(goal-(m.rise||0))*Math.min(Math.abs(goal-(m.rise||0)),raw/2.1))}
    for(const m of new Set([from.thing,to.thing]))if(m.reel)wind(m,Math.min(raw,.1));
    paperNow+=(paperTo-paperNow)*Math.min(1,raw*4);fxNow=fxNow.map((v,i)=>v+(fxTo[i]-v)*Math.min(1,raw*4));tintNow=mix3(tintNow,tintTo,Math.min(1,raw*4));grainNow+=(grainTo-grainNow)*Math.min(1,raw*4);paperC=mix3(paperC,paperCTo,Math.min(1,raw*4));inkC=mix3(inkC,inkCTo,Math.min(1,raw*4));glowNow+=(glowTo-glowNow)*Math.min(1,raw*4);
    const want=to.thing.worn;
    tint=tint.map((c,i)=>mix3(c,want[i],Math.min(1,raw*1.1)));
    {const k=Math.min(1,raw*(now-resized<500?22:1.6));floor+=(floorTo-floor)*k;ceil+=(ceilTo-ceil)*k}
    {
      // The shade under a sentence stays with it. When the sentence leaves, or the next one stands elsewhere, the shade
      // fades where it is and comes again at the new place: it never wanders across the picture.
      const away=!(shadeTo[2]>0)||Math.hypot(shadeTo[0]-shade[0],shadeTo[1]-shade[1])>.12;if(away&&shadeK<.03&&shadeTo[2]>0)shade=[...shadeTo];
      shadeK+=((away?0:1)-shadeK)*Math.min(1,raw*(now-resized<500?22:away?6:4));if(!away)shade=shade.map((v,i)=>v+(shadeTo[i]-v)*Math.min(1,raw*(now-resized<500?22:5)))}back+=(backTo-back)*Math.min(1,raw*3.2);
    // The sheet comes and goes like something with weight: it swings a little past its place and settles; while it moves, its edge flexes.
    {const dt=Math.min(.05,raw);sheetSpeed+=((sheetTo-sheetAt)*46-sheetSpeed*9.2)*dt;sheetAt+=sheetSpeed*dt;if(Math.abs(sheetTo-sheetAt)<.0004&&Math.abs(sheetSpeed)<.002){sheetAt=sheetTo;sheetSpeed=0}wave+=dt*(1+Math.min(6,Math.abs(sheetSpeed)*9))}
    const r=unit(cross(look,[0,1,0])),u=cross(r,look);
    basis=[...r,...u,...look];
    if(!river.ready||!pane.ready||!blur.ready||!last.ready)return;
    gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.depthMask(true);
    // Round bodies on their paths the river does not draw rings of its own.
    const favoured=Math.max(0,patterns.indexOf(forced||(to.thing.ways?.length&&/rings|vortex/.test(to.thing.river)?'silk':to.thing.river)));weights.forEach((v,i)=>{weights[i]=v+((i===favoured?1:0)-v)*Math.min(1,raw*.9)});
    gl.bindFramebuffer(gl.FRAMEBUFFER,targets.main.fbo);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.depthMask(false);
    // Silk and far dust first, pictures over them, the crowd in front.
    gl.useProgram(river.program);lensOf(river,basis);
    load(river,'T',drifted);load(river,'ARC',spineArc);load(river,'SPEED',rush);load(river,'EYE',eye);load(river,'FLOW',heading);load(river,'LIGHT',(1-.5*led)*(1-.52*settled));gl.uniform1i(river.at('WEATHER'),driftKind);
    if(driftKind===9){
      const lay=o=>[skyNow[o]*.5,fallen[o/10],skyNow[o+2],skyNow[o+4], ...(skyNow[o+9]>.5?[skyNow[o+6],skyNow[o+7],skyNow[o+8]]:[-1,0,0]),1.05+.7*skyNow[o+5], skyNow[o+5],skyNow[o+3],1.2-.9*skyNow[o+2],0];
      gl.uniform4fv(river.at('SKA[0]'),lay(0));gl.uniform4fv(river.at('SKB[0]'),lay(10));load(river,'BLOWN',[blownBy,0,0]);load(river,'HAZY',skyNow[27]);
    }load(river,'DRIFTA',driftNow);load(river,'AIR',airNow);load(river,'COVER',.22*(1-paperNow));load(river,'VEL',speed);gl.uniform1fv(river.at('W[0]'),weights);
    gl.uniform3fv(river.at('SP[0]'),spine.flatMap(p=>sub(p,eye)));gl.uniform3fv(river.at('TONE[0]'),tint.flat());
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(river.at('MODE'),1);gl.uniform1i(river.at('DOTS'),0);gl.drawArraysInstanced(gl.LINE_STRIP,0,140,52*Math.round(clamp(7*density,2,7)));
    const rise=smooth((travel-(moving?.36:.22))/(moving?.64:.78)),fall=1-smooth(travel/(moving?.7:.74));
    // A framed picture: the frame is drawn first, then the picture comes into it.
    const framed=to.thing.frame&&!to.thing.kept?Math.min(smooth((travel-.5)/.5),smooth(((to.thing.frameGrown||0)-.6)/.4)):rise;
    if(travel<1&&to.thing.behind)drawPhoto(to,framed,basis);
    if(travel<1&&from.thing!==to.thing)drawPhoto(from,fall,basis);
    if(travel>=1||!to.thing.behind)drawPhoto(to,framed,basis);
    if(travel<1&&from.thing!==to.thing)drawStrokes(from,1-smooth(travel/.5),basis);
    drawStrokes(to,1-.4*settled,basis);
    if(travel<1&&from.thing!==to.thing&&!to.thing.kept)drawFrame(from,fall,basis);
    drawFrame(to,to.thing.kept?1:smooth(travel/.18),basis);
    const strength=thrift;
    if(travel<1&&from.thing!==to.thing)drawSolid(from,1-smooth(travel/.35),basis);
    drawSolid(to,smooth((travel-.72)/.28),basis);
    if(travel<1&&from.thing!==to.thing)drawSdf(from,1-smooth(travel/.45),basis);
    drawSdf(to,smooth((travel-.5)/.5),basis);
    if(travel<1&&from.thing!==to.thing)drawMarks(from,1-smooth(travel/.4),basis,raw);
    drawMarks(to,smooth((travel-.55)/.45),basis,raw);
    if(travel<1&&from.thing!==to.thing)drawMech(from,1-smooth(travel/.35),basis);
    drawMech(to,smooth((travel-.6)/.4),basis);
    drawCrowd(basis,Math.round(96000*strength*density*grains));
    if(travel<1&&from.thing!==to.thing)drawChart(from,1-smooth(travel/.35),basis);
    drawChart(to,smooth((travel-.6)/.4),basis);
    gl.useProgram(river.program);gl.uniform1i(river.at('MODE'),0);gl.uniform1i(river.at('DOTS'),1);
    // The dust and the stars of the air lie behind whatever stands on the stage: where something is, none is drawn.
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.POINTS,0,Math.round(42000*strength*density*(1-.45*settled)));gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    if(driftKind===3&&driftNow>0){gl.uniform1i(river.at('MODE'),3);gl.uniform1i(river.at('DOTS'),0);gl.drawArrays(gl.LINES,0,3600)}
    // What falls fast in a composed sky, as streaks along its way: the faster and the windier, the longer and the more aslant.
    if(driftKind===9&&driftNow>0)for(const o of [0,10]){
      const much=skyNow[o],streak=skyNow[o+3];if(much<.01||streak<.05)continue;
      const down=fallOf(skyNow[o+1]),side=Math.sign(skyNow[20])*Math.abs(skyNow[20])**1.5*7,far=Math.hypot(down,side)||1,light=1.2-.9*skyNow[o+2];
      load(river,'STK',[fallen[o/10],(.10+.065*Math.abs(down))*streak,(.62+.75*much)*streak,light]);load(river,'SLANT',[-side*light/far,down/far,0]);
      load(river,'STC',skyNow[o+9]>.5?[skyNow[o+6],skyNow[o+7],skyNow[o+8]]:[-1,0,0]);
      gl.uniform1i(river.at('MODE'),3);gl.uniform1i(river.at('DOTS'),0);gl.drawArrays(gl.LINES,0,2*Math.round(9000*much*streak));
    }
    // Wind is seen by what it carries. With little or nothing falling, the fine dust of the air is drawn out along
    // it: short pale streaks that race with the gusts. The stronger the wind, the more of them and the longer.
    {const gale=driftKind===9?Math.abs(skyNow[20])*driftNow:0;if(gale>.1){
      load(river,'STK',[0,.14+.7*gale,.26+.6*gale,1.7]);load(river,'SLANT',[-Math.sign(skyNow[20]),.05,0]);load(river,'STC',[-1,0,0]);
      gl.uniform1i(river.at('MODE'),3);gl.uniform1i(river.at('DOTS'),0);gl.drawArrays(gl.LINES,0,2*Math.round(4200*gale));}}
    if(len(speed)>1.1){gl.uniform1i(river.at('MODE'),2);gl.uniform1i(river.at('DOTS'),0);gl.drawArrays(gl.LINES,0,5200)}
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const soft=(src,out,d,cut)=>pass(blur,out,()=>{bind(blur,'IMG',src.tex,0);load(blur,'D',d);load(blur,'CUTOFF',cut);load(blur,'MATTE',src===targets.main?matte:0)});
    const {main,a,b,c,d}=targets;matte+=((travel>.4?to.thing.kind==='cut'?to.thing.clear?.55:.94:to.thing.kind==='mech'||to.thing.kind==='solid'?.72:to.thing.kind==='marks'?.66:to.thing.part?.72*(to.thing.rise||0):0:0)-matte)*Math.min(1,raw*3);
    soft(main,a,[1/a.w,0],.22);soft(a,b,[0,1/a.h],0);soft(b,c,[1/c.w,0],0);soft(c,d,[0,1/c.h],0);
    pass(last,null,()=>{
      bind(last,'IMG',main.tex,0);bind(last,'GLOW',b.tex,1);bind(last,'WIDE',d.tex,2);
      load(last,'TIME',clock%97);load(last,'RUSH',rush);load(last,'BACK',back);load(last,'WAVE',wave);load(last,'SHEET',[sheetAt,Math.min(1.6,Math.abs(sheetSpeed)*2.2),sheetHand[0],sheetHand[1]]);picture+=((to.thing.flat&&travel>.5?1:0)-picture)*Math.min(1,raw*2.2);load(last,'PIC',picture);load(last,'RATIO',W/H);load(last,'GROUND',tint[0]);gl.uniform3fv(last.at('FIELD[0]'),field||new Float32Array(27));load(last,'WARM',tint[1]);load(last,'TEXT',shade);load(last,'WORDS',shadeK);gl.uniform4fv(last.at('SPOTS[0]'),spots);load(last,'PAPER',paperNow);load(last,'PAPERC',paperC);load(last,'INKC',inkC);load(last,'GLOWK',glowNow);load(last,'TOPL',topNow);load(last,'SLOW',clock);
      {const on=driftKind===9?driftNow:0,warm=skyNow[25];
        // A low sun is warm, a high one white; it stands in the upper part of the window, where the sky says.
        load(last,'SUN',[.08+.84*skyNow[22],.60+.36*skyNow[23],skyNow[24]*on*(1-.55*paperNow),0]);load(last,'SUNC',[1.25,.62+.48*(1-warm),.28+.8*(1-warm)]);
        load(last,'FLASH',flash*on);load(last,'DIM',skyNow[28]*on);load(last,'CLOUDS',blownBy*.012+clock*.006)}
      const p=screenOf(add(eye,heading,6));load(last,'AIM',p?[clamp(p[0]/canvas.clientWidth,.2,.8),clamp(1-p[1]/canvas.clientHeight,.2,.8)]:[.5,.5]);
    });
    // Keep the motion smooth first; give up resolution only if it is not.
    if(now-lastTune>2500&&times.length>80){
      const mid=[...times].sort((x,y)=>x-y)[times.length>>1];
      // The screen's own pace, 60 or 120 frames a second: the shortest median seen. At that pace there is room to give back.
      native=Math.min(native,Math.max(.007,mid));
      // Sharpness is the last thing given up: first the crowd thins, only then the picture loses pixels, and never many.
      if(mid>.0215&&(thrift>.5||quality>.7)){
        // What was given back and did not hold is not tried again soon: each time it waits twice as long.
        if(now-raised<9000)patience=Math.min(160000,patience*2);
        if(thrift>.5)thrift=Math.max(.5,thrift*.8);else quality=Math.max(.7,quality*.9);lowered=lastTune=now;
      }else if(mid<native*1.12&&(quality<1||thrift<1)&&now-lowered>patience){
        if(now-raised>9000)patience=Math.max(5000,patience/2);
        if(quality<1)quality=Math.min(1,quality*1.07);else thrift=Math.min(1,thrift*1.15);raised=lastTune=now;
      }
    }
  }
  // Called for thousands of points a frame (the names of a machine): it makes no garbage but its answer.
  function screenOf(world){return screenAt(world[0],world[1],world[2])}
  function screenAt(wx,wy,wz){
    const b=basis,x=wx-eye[0],y=wy-eye[1],q=wz-eye[2],z=x*b[6]+y*b[7]+q*b[8];
    if(z<.3)return null;
    const u=(x*b[0]+y*b[1]+q*b[2])/(z*TAN*W/H),v=(x*b[3]+y*b[4]+q*b[5])/(z*TAN);
    return [(u*.5+.5)*CW,(.5-v*.5)*CH,z];
  }
  return {
    make,drop,prepare,go,draw,
    // A place on the present thing, in page pixels. Photo points are 0..1.
    onPhoto(q,edge){
      const m=to.thing;if(!m.photo)return null;
      const pose=floatOf(m,to.spot,m.behind),box=boxOf(m),cut=cutOf(m,box);
      if(m.part&&m.kind==='photo'&&m.rise>0){
        // A name goes with the layer that its point belongs to.
        const l=layersOf(m,box,cut),t=pose.turn,[a,b]=[(q[0]-m.part[0])/m.part[2],(q[1]-m.part[1])/m.part[3]],on=a>=0&&a<=1&&b>=0&&b<=1;
        const w=on?l.fore.slice(2):box.map(v=>v*l.rear[1]),c=on?l.fore:[0,l.rear[0]],u=on?(a-.5)*w[0]:((q[0]-cut[0])/cut[2]-.5)*w[0],v=on?(.5-b)*w[1]:(.5-(q[1]-cut[1])/cut[3])*w[1];
        // On a relief the point stands where its part does: the figure's own depth, or the depth of what is behind it.
        const R=risen(m)*flatter(pose.at,pose.turn)*RELIEF,high=R?on?(nearness(m,q[0],q[1])-nearness(m,m.part[0]+m.part[2]/2,m.part[1]+m.part[3]/2))*R*1.15*w[1]:(nearness(m,q[0],q[1])-.5)*R*.8*w[1]:0;
        return screenOf(add(add(add(pose.at,t.slice(0,3),c[0]+u),t.slice(3,6),c[1]+sagged(u,v,w[0],w[1],m)),t.slice(6,9),(on?l.lift[0]+l.lift[1]*.5:l.rear[2])+high));
      }
      const x=(q[0]-cut[0])/cut[2],y=(q[1]-cut[1])/cut[3];
      if(!edge&&(x<.04||x>.96||y<.04||y>.96))return null;
      const t=pose.turn,v=[(x-.5)*box[0],sagged((x-.5)*box[0],(.5-y)*box[1],box[0],box[1],m)];
      // A name on a relief stands at the height of its part, so it stays on it when the picture is turned.
      const R=risen(m)*flatter(pose.at,pose.turn)*RELIEF,high=R?(nearness(m,q[0],q[1])-.5)*R*box[1]*smooth(Math.min(x,1-x,y,1-y)/.2):0;
      return screenOf(add(add(add(pose.at,t.slice(0,3),v[0]),t.slice(3,6),v[1]),t.slice(6,9),high));
    },
    // A place on the pane as it is seen, 0..1 from its left and top edges, in page pixels: for what stands on a curtain.
    // inner: within the part of the pane that is seen whole, inside the soft edge a photograph dissolves into.
    onPane(q,inner){const m=to.thing;if(!m.photo||m.behind)return null;const box=boxOf(m),cut=cutOf(m,box),k=edge===0?.3:.06,x=inner?k*box[1]/box[0]+q[0]*(1-2*k*box[1]/box[0]):q[0],y=inner?k+q[1]*(1-2*k):q[1];return this.onPhoto([cut[0]+x*cut[2],cut[1]+y*cut[3]],true)},
    // Where a curtain is drawn, 0..1 across the pane; null without one.
    split(v){const m=to.thing;if(m.photo2&&Number.isFinite(v))m.split=clamp(v,0,1)},get curtain(){return to.thing.photo2&&to.thing.kind==='photo'?to.thing.split:null},
    // A figure moves to other values in place: the same marks, each where it now belongs. False if they are not the same marks.
    remark(m,c){
      if(m?.kind!=='marks'||!c||c.marks.length!==m.n)return false;
      c.marks.forEach((k,i)=>{const a=i*16;m.rows[a]=k.t;m.rows[a+3]=k.alpha;for(let j=0;j<6;j++)m.rows[a+4+j]=k.p[j]??0;m.rows.set(k.c,a+12)});
      m.chart=c;gl.bindTexture(gl.TEXTURE_2D,m.table);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,4,m.n,gl.RGBA,gl.FLOAT,m.rows);regrow(m);
      return true;
    },
    // The line of sight through a place on the page, in the thing's own units.
    ray(px,py){
      const pose=floatOf(to.thing,to.spot,false),k=fit(),t=pose.turn,own=v=>[0,3,6].map(i=>v[0]*t[i]+v[1]*t[i+1]+v[2]*t[i+2]);
      const d=unit(add(add(look,basis.slice(0,3),(px/canvas.clientWidth*2-1)*TAN*W/H),basis.slice(3,6),(1-py/canvas.clientHeight*2)*TAN));
      return {o:own(sub(eye,pose.at)).map(v=>v/k),d:own(d)};
    },
    // A moving body, for its name; and the moment its story has reached.
    // Names of the parts of a machine that can be seen now, at most five. Found anew every 30 ms,
    // not every frame: the search walks thousands of points of the machine.
    mechLabels(){const m=to.thing;if(m.kind!=='mech'||travel<1||!m.mech?.model||!mechs)return [];const now=performance.now();if(!m.labels||!(Math.abs(now-m.labelsAt)<30)){m.labelsAt=now;m.labels=mechs.labels(m.mech,{width:canvas.clientWidth,height:canvas.clientHeight,project:this.projector()})}return m.labels},
    // A named part of a solid thing on the page, where it is now; none while something stands between it and the eye.
    solidPart(i){
      // On a narrow screen a thing fills the width: any name on it would cover it, so the sentence speaks for it alone.
      const m=to.thing;if(m.kind!=='solid'||travel<1||!m.sdf?.ready||W<H)return null;
      const s=m.solid,part=solids.partsAt(m.sdf,clock-m.born)[i];if(!part||m.sdf.seen?.[i]===0)return null;
      const r=solidScale(m),v=part.at.map(x=>x*r),pose=floatOf(m,to.spot,false),t=pose.turn,k=fit(m);
      return screenOf(add(add(add(pose.at,t.slice(0,3),v[0]*k),t.slice(3,6),v[1]*k),t.slice(6,9),v[2]*k));
    },
    // Whether a scene's program compiles: true, false while it does, {error} when it cannot. Asked early, so that
    // the program is ready when its step comes; the few asked last are kept.
    solidState(scene){
      if(!solids||!scene)return {error:'this page cannot draw solids'};
      let h=early.get(scene);if(!h){h=solids.prepare(scene);early.set(scene,h);if(early.size>6){const [k,o]=early.entries().next().value;early.delete(k);o.release()}}
      return h.failed||h.ready;
    },
    onBody(i){
      const m=to.thing;if(m.kind!=='model'||travel<1)return null;
      const b=pose3d(m).list[i],p=this.onShape(b);
      return p&&[...p,b[3],b[3]*fit(m)*CH/(2*TAN*p[2])]; // the last: how large it is drawn, in page pixels
    },
    // The middle of the arc between a tilted orbit and its plane, and the far end of that plane: where their names stand.
    onTilt(){
      const m=to.thing,l=m.kind==='model'&&travel>=1&&m.model.tilt,b=l&&m.model.bodies.find(x=>x.id===l.of);if(!b?.orbit)return null;
      const o=b.orbit,c=hostAt(m.model,o,pose3d(m).t),to2=p=>this.onShape(add(c,p).map((v,i)=>(v-m.model.centre[i])*m.model.scale));
      return {angle:to2(onWay(o,quarter(o),o.tip/2)),plane:to2(onWay(o,quarter(o)+Math.PI,0))};
    },
    // The drawn paths as they lie on the page, in the order of thing.ways, every point; none where there are more than `most`.
    waysOnPage(most=99){const m=to.thing,d=m.wayData;if(m.kind!=='model'||travel<1||!d||m.ways.length>most)return [];const at=this.projector();return m.ways.map((_,i)=>Array.from({length:WAYS},(_,j)=>at([...d.subarray((i*(WAYS+1)+j)*4,(i*(WAYS+1)+j)*4+3)])))},
    get story(){const m=to.thing;if(m.kind==='mech'&&travel>=1&&m.mech?.model){const L=m.mech.loop;return {t:Math.max(0,clock-m.born)%L,seam:0}}return m.kind==='model'&&travel>=1?{t:pose3d(m).t,seam:pose3d(m).seam}:null},
    onShape(v){return this.projector()(v)},
    // A place on a map; none while a globe has it on its far side.
    onMap(v){
      const m=to.thing;if(m.atlas?.globe){const d=unit(sub(this.ray(0,0).o,v)),b=d[0]*v[0]+d[1]*v[1]+d[2]*v[2];if(b<0&&v[0]**2+v[1]**2+v[2]**2-b*b<m.atlas.aim.grow**2)return null}
      return this.onShape(v);
    },
    // The same for many points at once: the pose of this frame is read once.
    projector(){
      const pose=floatOf(to.thing,to.spot,false),k=fit(to.thing),t=pose.turn,a=pose.at;
      return v=>{const x=v[0]*k,y=v[1]*k,z=(v[2]||0)*k;return screenAt(a[0]+t[0]*x+t[3]*y+t[6]*z,a[1]+t[1]*x+t[4]*y+t[7]*z,a[2]+t[2]*x+t[5]*y+t[8]*z)};
    },
    // Which point of the photograph is under the pointer.
    // `loose`: also points beside the picture, as if it went on (for what is seen).
    pick(px,py,loose=false){
      const m=to.thing;if(!m.photo||m.behind)return null;
      const pose=floatOf(m,to.spot,false),box=boxOf(m),cut=cutOf(m,box),o=screenOf(pose.at);
      if(!o)return null;
      const ray=unit(add(add(look,basis.slice(0,3),(px/canvas.clientWidth*2-1)*TAN*W/H),basis.slice(3,6),(1-py/canvas.clientHeight*2)*TAN));
      const n=pose.turn.slice(6,9),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],hit=add(eye,ray,dot(sub(pose.at,eye),n)/dot(ray,n));
      const d=sub(hit,pose.at);
      if(m.part&&m.rise>.5&&!loose){const l=layersOf(m,box,cut),u=(dot(d,pose.turn.slice(0,3))-l.fore[0])/l.fore[2]+.5,v=.5-(dot(d,pose.turn.slice(3,6))-l.fore[1])/l.fore[3];if(u>0&&u<1&&v>0&&v<1)return [m.part[0]+u*m.part[2],m.part[1]+v*m.part[3]];box[0]*=l.rear[1];box[1]*=l.rear[1]}
      const x=dot(d,pose.turn.slice(0,3))/box[0]+.5,y=.5-dot(d,pose.turn.slice(3,6))/box[1];
      if(m.apart&&m.photo2&&m.kind==='photo'){const c=shareOf(m,box,0);return x>.03&&x<m.split&&y>.03&&y<.97?[c[0]+x/m.split*c[2],c[1]+y*c[3]]:null}
      if(loose)return [cut[0]+x*cut[2],cut[1]+y*cut[3]];
      return x>.03&&x<.97&&y>.03&&y<.97?[cut[0]+x*cut[2],cut[1]+y*cut[3]]:null;
    },
    // Photo points are 0..1. Without one, a place beside the words is chosen.
    setDoor(q){doorQ=q||null;to.thing.luck=[Math.random(),Math.random()];placeDoor()},
    // The room a figure gets, in its own units, and how many of them a page pixel takes.
    frame(){
      const {halfW,halfH}=view(),px=2*halfH*APPROACH/canvas.clientHeight,far=wide()&&side!==0;
      return far?{w:halfW*APPROACH*1.04,h:halfH*2*APPROACH*.80,px}:{w:halfW*2*APPROACH*.93,h:2*TAN*FOCUS*APPROACH*(W<H?.55:.52)*.97,px};
    },
    // The mark or the moment under a place on the page.
    touch(x,y){
      const m=to.thing;if(m.kind!=='marks'||travel<1)return null;
      const {o,d}=this.ray(x,y),t=-o[2]/d[2],at=[o[0]+d[0]*t,o[1]+d[1]*t],index=Figures.hit(m.chart,...at);
      return {index,item:index>=0?m.chart.marks[index].item:null,mark:m.chart.marks[index],column:Figures.column(m.chart,...at)};
    },
    // A film for the present picture: roll starts to draw it (share 1: at once, without the melting), halt lets go of it.
    roll,halt,grow,relief,torch(x,y){torchAt=[x,y];torchSeen=clock},
    // The sky of the moment, for a scene whose weather changes while it is on air (a forecast being scrubbed).
    sky(scheme){if(scheme){skyTo=skyOf(scheme);driftTo=9}},get skyNow(){return [...skyNow]},letGo,light(i){if(to.thing.kind==='marks')to.thing.lit=i},
    // One of several things under the hand: [centre x, centre y, half width, half height] on the picture, or nothing.
    glow(rect){litTo=rect?1:0;if(rect)litRect=rect},
    call(){wanted=1},
    // Closer or further, keeping the point under the fingers where it is.
    reach(amount,px,py){
      gripped=performance.now();
      const z=Math.min(1.3,Math.max(-.8,zoomTo+amount)),keep=under(px,py),ratio=Math.exp(zoomTo-z);
      // A map keeps where the hand has moved it; going closer keeps the land under the fingers where it is.
      const map=to.thing.kind==='map';
      if(z<=0&&!map)panTo=[0,0];
      else if(amount>0||map){if(keep)panTo=panTo.map((v,i)=>clamp(keep[i]+(v-keep[i])*ratio,-2.2,2.2))}
      else panTo=panTo.map(v=>v*Math.max(0,z/Math.max(zoomTo,1e-3)));
      zoomTo=z;return z;
    },
    // Around and above. A picture has no back; a sculpted thing has.
    swing(dx,dy){
      gripped=performance.now();const flat=to.thing.flat,limit=flat?.8:Infinity;
      orbitTo=[clamp(orbitTo[0]-dx,-limit,limit),clamp(orbitTo[1]+dy,flat?-.6:-1.2,flat?.6:1.2)];
    },
    // The way onward leads through the point the viewer went to.
    enterAt(px,py){
      const q=under(px,py);
      if(q)door=[clamp(q[0]-shift(to.thing),-1.6,1.6),clamp(q[1]-lift(to.thing),-1.1,1.1)];
    },
    get zoom(){return zoom},get zoomTo(){return zoomTo},get steady(){return Math.abs(zoom-zoomTo)<.004&&Math.abs(pan[0]-panTo[0])<.002&&Math.abs(pan[1]-panTo[1])<.002},
    // Where the middle of the view lies on the page: the point the viewer is closest to.
    get centre(){return screenOf(add(add(to.spot.pos,to.spot.r,panTo[0]),to.spot.u,panTo[1]))},
    // Where on the page the land lies that the next, closer or further map will be centred on (see handover).
    get handoff(){return screenOf(handover(to,Math.exp(zoomTo),panTo).x)},
    // The last time one map took the place of another: where its first named place stood on the page before and after.
    get lastSwap(){return lastSwap},
    // A map is moved by the hand: the land under the fingers follows them.
    slide(dx,dy){gripped=performance.now();const k=2*TAN*FOCUS*.86*Math.exp(-zoom)/canvas.clientHeight;panTo=[clamp(panTo[0]-dx*k,-2.2,2.2),clamp(panTo[1]+dy*k,-2.2,2.2)]},get orbit(){return [...orbit]},get gripped(){return performance.now()-gripped<900},
    // Over a rebuilt picture the door stands on the thing where the picture's door is, or not at all.
    get door(){return screenOf(doorPlace())},
    get eye(){return [...eye]},
    // How long a solid has been living its own time, in seconds: it turns and sways by it.
    // Whether the picture of the present scene can be seen: in front, or as a plate beside what is built.
    get pictured(){const m=to.thing;return !!m.photo&&(!m.behind||plated(m))},
    get solidAge(){const m=to.thing;return m.kind==='solid'?clock-m.born:null},
    // A writer's mark on a rebuilt picture, carried onto the thing as a part is; none on a narrow screen, as parts.
    solidMark(k){const m=to.thing;if(m.kind!=='solid'||travel<1||!m.sdf?.ready||!m.solid.picture||W<H)return null;return onPicture(m,k)},
    hurry(){if(travel<1)paceTo=Math.max(paceTo,2.6)},
    point(x,y){pointer=[clamp(x*2-1,-1,1),clamp(1-y*2,-1,1)]},
    slow(v){tempoTo=v},
    // 0..1: how far the whole scene steps back behind what stands in front of it.
    recede(v){backTo=clamp(v,0,1)},
    // A sheet over the scene from the right: where its edge comes to rest as a share of the width (more than 1.3: away),
    // and the hand: its height from the bottom, and how strongly the edge leans towards it.
    sheet(at,hand){sheetTo=at;if(hand)sheetHand=hand},
    // Where the edge of the sheet runs now at a height, as a share of the width: for words that stand on it.
    get sheetAt(){return sheetAt},
    keepClear(list){clearOf.fill(0);list.slice(0,16).forEach((b,i)=>clearOf.set(b,i*4))},
    shadeSpots(list){spots.fill(0);list.slice(0,12).forEach((b,i)=>spots.set(b,i*4))},
    shadeText(box){
      shadeTo=box;if(!(box[2]>0)){textAt=null;return}
      {const w=box[2]/.92,h=box[3]/.8;textAt=[box[0]-w,1-box[1]-h,box[0]+w,1-box[1]+h]}
      // Words at the top push things down; anywhere else they stand below the words.
      if(atTop&&box[1]>.5){floorTo=.86;ceilTo=clamp(1-(box[1]-box[3]/.8)+.02,.05,.5)}else{floorTo=clamp(1-(box[1]+box[3]/.8)-.012,.30,.86);ceilTo=.05}
    },
    look(v){paperTo=v.paper;const rgb=h=>/^#/.test(h)?h.slice(1).match(/../g).map(x=>parseInt(x,16)/255):null;paperCTo=rgb(v.ground)||paperCTo;inkCTo=rgb(v.ink)||inkCTo;glowTo=v.glow;density=v.density;lookPace=v.pace;forced=v.river;side=v.side;if(to?.thing)to.thing.side=side;atTop=!!v.top;dressing=v.dress;
      const i=v.image||{};fxTo=[i.saturation??1,i.contrast??1,i.light??0,i.tint?i.tintAmount??0:0];tintTo=i.tint?C.unhex(i.tint):[1,1,1];grainTo=i.grain||0;edge=['soft','torn','ink','clean'].indexOf(i.edge||'soft');goodsFree=!!v.imageMine;meltTo=v.melt||0;depthTo=v.depth??1;weaveTo=v.weave??.5;followTo=v.follow??.7;
      const place=v.world;fieldTo=place?.field||null;airyTo=place?1:0;topTo=place?place.light==='above'?1:place.light==='below'?-1:0:0;driftTo=place?place.sky?9:['','bubbles','snow','rain','embers','dust','pollen','mist','stars'].indexOf(place.drift||''):0;skyTo=place?.sky?skyOf(place.sky):clearSky();if(place)airTo=C.unhex(place.air).map((q,i,all)=>{const l=C.luminance(all)||.001;return Math.min(1.2,q*.34/l)})},
    // The picture as it was made, or opened into its layers.
    open(v){to.thing.want=v},get opened(){return opens(to.thing)?to.thing.want??true:null},
    // How far the part of the picture has come near, 0 to 1; null where nothing was asked to, or it has no room to come.
    get near(){const m=to.thing;if(!m.near||!opens(m))return null;const b=boxOf(m);return layersOf(m,b,cutOf(m,b)).T??null},get melted(){return meltNow},
    get tint(){return tint.map(c=>[...c])},get paper(){return paperNow},get busy(){return travel<1},get travel(){return travel},get thing(){return to.thing},get rest(){return travel<1?0:clock-arrived},
    get stats(){const s=[...times].sort((a,b)=>a-b);return {median:s[s.length>>1],slow:s[Math.floor(s.length*.98)],quality,thrift,W,H,worst:s.at(-1)}},
    get speed(){return len(speed)}
  };
}
