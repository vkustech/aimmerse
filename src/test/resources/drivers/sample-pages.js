// An example of an owner's driver of code for pages: it reads the pages of one wiki through its JSON interface, and
// answers null for every other address, which the next driver then reads.
export const id='sample-pages',kind='code';
export const declares=[{id:'sample-wiki',provider:'sample-wiki',name:'Sample Wiki',kind:'open web',purpose:'The pages of one wiki, read through its interface.',
  entry:{page:'https://wiki.aimmerse-sample.org/api/pages/{name}'},sends:'the name of the page'}];
export const calls={
  async read(address,{fetch,signal}){
    const u=new URL(address);if(u.hostname!=='wiki.aimmerse-sample.org')return null;
    const res=await fetch('https://wiki.aimmerse-sample.org/api/pages/'+u.pathname.split('/').pop(),{signal});
    if(!res.ok)throw Error('the wiki answered '+res.status);
    const p=await res.json();
    return {title:p.name,text:p.body,links:p.related.map(r=>[r.name,'https://wiki.aimmerse-sample.org/'+r.slug]),
      numbers:[{title:'visitors by year',unit:'people',items:p.visitors}],pictures:[[p.photo.caption,p.photo.file]]};
  }
};
