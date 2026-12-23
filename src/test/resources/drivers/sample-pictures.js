// An example of an owner's driver of code for pictures: it asks one museum's JSON search, the only host it declares,
// through the fetch the host hands it. It imports nothing of the engine.
export const id='sample-pictures',kind='code';
export const declares=[{id:'sample-museum',provider:'sample-museum',name:'Sample Museum',kind:'pictures',purpose:'Photographs of the works of one museum, by search words.',
  entry:{search:'https://museum.aimmerse-sample.org/api/search?q={words}'},sends:'search words'}];
export const calls={
  async search(words,{fetch,signal}){
    const res=await fetch('https://museum.aimmerse-sample.org/api/search?q='+encodeURIComponent(words),{signal,headers:{Accept:'application/json'}});
    if(!res.ok)throw Error('the museum answered '+res.status);
    return ((await res.json()).works||[]).map(w=>({title:w.name,image:w.picture,by:w.maker,page:w.link,licence:w.open?'public domain':'',width:w.w,height:w.h}));
  }
};
