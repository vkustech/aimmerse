// An example of an owner's driver of a library for places: names no public register has, kept here. It reaches
// nothing outside. The weather and the transit lines find their places through it too.
export const id='sample-places',kind='library';
export const declares=[];
const held={'the old lighthouse':{name:'The old lighthouse',lat:59.02,lon:10.53,region:'Vestfold',country:'Norway'}};
export const calls={
  async find(name){return held[name.toLowerCase()]??null}
};
