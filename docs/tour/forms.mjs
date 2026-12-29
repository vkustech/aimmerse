// The two forms of the tour that a writer builds, each a small program in signed distances (the format of
// src/main/js/extensions/builders/drivers/solids.js): the open frame that Leonardo drew for Pacioli's book, and a jellyfish
// that swims.
// The frame is a rhombicuboctahedron with edges of 2: a shell between its faces and the same faces a little further in, of
// which only what lies near an edge is left. All its corners are one corner, mirrored: one eighth of it is reckoned.
export const frame={loop:28,size:1.42,spin:1,
  materials:[['ochre','#f0bd6a',.2,0,0],['shade','#a06a35',.15,0,0]],
  map:'float c=cos(.32),s=sin(.32);p.yz=mat2(c,-s,s,c)*p.yz;vec3 q=abs(p)*2.12;if(q.x<q.y)q.xy=q.yx;if(q.y<q.z)q.yz=q.zy;if(q.x<q.y)q.xy=q.yx;'
    +'float a=2.41421;float face=max(max(q.x-a,(q.x+q.y)*.70711-a),(q.x+q.y+q.z)*.57735-2.54852);'
    +'float edge=min(sdCapsule(q,vec3(a,1.,1.),vec3(a,1.,0.),.0),sdCapsule(q,vec3(a,1.,1.),vec3(1.70711,1.70711,1.),.0));'
    +'float shell=max(face,-face-.3);float body=max(shell,edge-.225);return vec2(body/2.12*.9,face<-.06?1.:0.);',
  parts:[]};
// A jellyfish that swims, leaning into its way: four strokes in a loop. The bell squeezes quickly and opens slowly, and with
// every squeeze the whole animal rises a little; a wave runs down the mouth arms and the tentacles, which trail behind the
// stroke and taper to nothing. All of it glows a little, as the animal does in the dark.
export const jelly={loop:12,size:1.1,spin:0,sway:.6,
  materials:[['bell','#8fd0ff',.3,0,.55],['mouth arms','#ff9fd0',.2,0,.8],['tentacles','#c4e6ff',.2,0,.7]],
  map:'float f=fract(L*4.);float c=smoothstep(0.,.25,f)*(1.-smoothstep(.3,1.,f));float R=mix(.64,.5,c);float H=mix(.42,.52,c);'
    +'vec3 q=rotZ(p,.22)-vec3(0.,.2+.06*c,0.);float d=clamp(-q.y,0.,1.);float w=TAU*L*4.;'
    +'float dome=max(opSubtract(sdEllipsoid(q,vec3(R,H,R)),sdEllipsoid(q+vec3(0.,.035,0.),vec3(R-.04,H-.03,R-.04))),-q.y-.07);'
    +'float bell=opSmoothUnion(dome,sdTorus(q+vec3(0.,.07,0.),R*.985-.02,.026),.03);'
    +'vec3 a=around(q,4.);a.x-=.055*sin(q.y*7.+w)*min(1.,d*1.8);a.z-=.045*cos(q.y*6.+w)*min(1.,d*1.8);'
    +'float arms=min(sdCapsule(q,vec3(0.,.3,0.),vec3(0.,-.1,0.),.0)-.075,sdCapsule(a,vec3(.07,-.04,0.),vec3(.12,-.86,0.),.0)-mix(.055,.012,d/.86));'
    +'vec3 t=around(q,16.);t.x-=.05*sin(q.y*8.+w+1.)*min(1.,d*2.)-c*.09*d;float tent=sdCapsule(t,vec3(R-.03,-.06,0.),vec3(R-.05,-.98,0.),.0)-mix(.009,.003,d);'
    +'vec3 u=around(rotY(q,.196),16.);u.x-=.04*sin(q.y*10.+w+2.6)*min(1.,d*2.)-c*.07*d;tent=min(tent,sdCapsule(u,vec3(R-.05,-.06,0.),vec3(R-.1,-.6,0.),.0)-mix(.008,.003,d/.6));'
    +'vec2 r=pick(vec2(bell,0.),vec2(arms,1.));return pick(r,vec2(tent*.8,2.));',
  parts:[['Bell',[-.1,.44,.5]],['Mouth arms',[.11,-.03,.06]],['Tentacles',[-.32,-.33,.38]]]};
