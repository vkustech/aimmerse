// An example of an owner's driver of code for maps: vector tiles from a server of their own. It draws no relief and
// says so with null, so that the built-in driver goes on giving it.
export const id='sample-maps',kind='code';
export const declares=[{id:'sample-tiles',provider:'sample-tiles',name:'Sample tiles',kind:'maps',purpose:'Vector tiles from a tile server of the owner\'s own.',
  entry:{tiles:'https://tiles.aimmerse-sample.org/{z}/{x}/{y}.pbf'},sends:'the coordinates of a map tile'}];
export const calls={
  async tile({kind,z,x,y},{fetch,signal}){
    if(kind!=='vector')return null;
    const res=await fetch('https://tiles.aimmerse-sample.org/'+z+'/'+x+'/'+y+'.pbf',{signal});
    if(res.status===404)return null;
    if(!res.ok)throw Error('the tile server answered '+res.status);
    return res.arrayBuffer();
  }
};
