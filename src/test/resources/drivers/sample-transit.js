// An example of an owner's driver of code for transit: the lines of one operator from its own open data. A station is
// listed once and named by its index; where two lines share one, they meet.
export const id='sample-transit',kind='code';
export const declares=[{id:'sample-operator',provider:'sample-operator',name:'Sample Metro',kind:'transit',purpose:'The lines of one operator, from its open data.',
  entry:{network:'https://metro.aimmerse-sample.org/network.json?mode={mode}'},sends:'the kind of line',credit:{title:'Sample Metro',href:'https://metro.aimmerse-sample.org/'}}];
export const calls={
  async network({place,mode},{fetch,signal}){
    if(place.toLowerCase()!=='sampleville')return null;
    const res=await fetch('https://metro.aimmerse-sample.org/network.json?mode='+mode,{signal});
    if(!res.ok)throw Error('the operator answered '+res.status);
    const n=await res.json(),at=new Map(n.stops.map((s,i)=>[s.code,i]));
    return {place:'Sampleville',stations:n.stops.map(s=>({name:s.name,lat:s.lat,lon:s.lng})),
      lines:n.lines.map(l=>({ref:l.number,name:l.title,color:l.colour,runs:[l.stops.map(code=>at.get(code))]}))};
  }
};
