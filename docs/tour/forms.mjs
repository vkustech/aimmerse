// The two forms of the tour that a writer builds: the open frame that Leonardo drew for Pacioli's book, as a small program
// in signed distances (the format of src/main/js/extensions/builders/drivers/solids.js), and Jupiter with its four large
// moons in the numbers of nature.
// The frame is a rhombicuboctahedron with edges of 2: a shell between its faces and the same faces a little further in, of
// which only what lies near an edge is left. All its corners are one corner, mirrored: one eighth of it is reckoned.
export const frame={loop:28,size:1.42,spin:1,
  materials:[['ochre','#f0bd6a',.2,0,0],['shade','#a06a35',.15,0,0]],
  map:'float c=cos(.32),s=sin(.32);p.yz=mat2(c,-s,s,c)*p.yz;vec3 q=abs(p)*2.12;if(q.x<q.y)q.xy=q.yx;if(q.y<q.z)q.yz=q.zy;if(q.x<q.y)q.xy=q.yx;'
    +'float a=2.41421;float face=max(max(q.x-a,(q.x+q.y)*.70711-a),(q.x+q.y+q.z)*.57735-2.54852);'
    +'float edge=min(sdCapsule(q,vec3(a,1.,1.),vec3(a,1.,0.),.0),sdCapsule(q,vec3(a,1.,1.),vec3(1.70711,1.70711,1.),.0));'
    +'float shell=max(face,-face-.3);float body=max(shell,edge-.225);return vec2(body/2.12*.9,face<-.06?1.:0.);',
  parts:[]};
// Radii and distances in thousands of kilometres, periods in days.
export const jupiter={loop:16,note:'Sizes, distances and speeds are not to scale',
  bodies:[['jupiter','Jupiter',69.9,'#d8a878',[0,0,0]],['io','Io',1.82,'#e8d36a',{around:'jupiter',r:421.8,period:1.769,phase:.4}],['europa','Europa',1.56,'#d9cdb8',{around:'jupiter',r:671.1,period:3.551,phase:2.2}],['ganymede','Ganymede',2.63,'#a99a86',{around:'jupiter',r:1070.4,period:7.155,phase:3.9}],['callisto','Callisto',2.41,'#7d7468',{around:'jupiter',r:1882.7,period:16.69,phase:5.4}]],
  beats:[[0,'Galileo saw these four moons in January 1610'],[6,'Io, Europa and Ganymede keep step: four rounds, two, one']]};
