// Close views: a part of a picture from the best pixels its source has, never enlarged. A source with an image service
// (IIIF: the V&A, the Wellcome Collection, SMK, or a driver the owner brought) cuts the part itself, at the size the
// screen needs. Of the others the smallest copy is taken in which the part has the wanted pixels; the page cuts it, as
// this program decodes no pictures. Nothing here fetches by itself: the gallery gives its guarded fetch.
const WANTED=1600,MOST=4000;
// An original may be at most 24 MB and 60 million pixels: at 1.3 bytes a pixel, the most seen in a museum-grade JPEG,
// that is about 18 million pixels, twice the 3840 px copy, in under ten seconds on a line of 20 Mbit/s; and a page needs
// four bytes a pixel to open it, so 240 MB. Beyond that the largest ready-made copy serves.
const HEAVY=24e6,VAST=60e6;
// A copy less than a tenth larger than the one before it shows nothing new.
const STEP=1.1;
const wantedOf=n=>Number.isFinite(n)&&n>0?Math.min(MOST,Math.max(200,Math.ceil(n))):WANTED;
const longOf=(size,part)=>Math.round(Math.max(size.w*part[2],size.h*part[3]));

// The image service behind an address such as .../full/!1920,1920/0/default.jpg: all that stands before "full".
const serviceOf=url=>/^(https:\/\/[^?#]+)\/full\/[^/?#]+\/0\/default\.jpg$/.exec(url)?.[1]||null;
// What a service says of a picture (info.json, versions 2 and 3): its real size and the most it gives at once.
function told(info){
  const w=Number(info?.width),h=Number(info?.height);if(!(w>0&&h>0))return null;
  const limits=[info,...[].concat(info.profile||[]).filter(p=>p&&typeof p==='object')],least=k=>Math.min(Infinity,...limits.map(l=>Number(l[k])).filter(n=>n>0)),mw=least('maxWidth');
  return {w,h,most:Math.min(mw,least('maxHeight')),area:least('maxArea')};
}
// The address of one part at the size it is wanted, and never above the pixels the service really has.
function regionOf(base,size,part,wanted){
  const x=Math.min(size.w-1,Math.round(part[0]*size.w)),y=Math.min(size.h-1,Math.round(part[1]*size.h)),w=Math.max(1,Math.min(size.w-x,Math.round(part[2]*size.w))),h=Math.max(1,Math.min(size.h-y,Math.round(part[3]*size.h)));
  const long=Math.max(w,h),n=Math.floor(Math.min(long,wantedOf(wanted),size.most??Infinity,long*Math.sqrt((size.area??Infinity)/(w*h))));
  return {url:base+'/'+[x,y,w,h].join(',')+'/!'+n+','+n+'/0/default.jpg',long:n};
}
// Where a source keeps its original, and which ready-made widths lie between it and the usual copy.
function copiesOf(url){
  let u;try{u=new URL(url)}catch{return null}
  const wiki=/^(\/wikipedia\/\w+)\/thumb\/(\w\/\w\w\/([^/]+))\/\d+px-[^/]+$/.exec(u.pathname);
  if(/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)&&wiki)return {wiki:true,original:/\.(jpe?g|png|webp)$/i.test(wiki[3])?u.origin.replace('//thumb.','//upload.')+wiki[1]+'/'+wiki[2]:null,at:w=>u.origin+u.pathname.replace(/\d+px-(?=[^/]*$)/,w+'px-'),widths:[3840]};
  if(u.hostname==='images-assets.nasa.gov'&&/~(thumb|small|medium|large)\.jpg$/.test(u.pathname))return {original:u.href.replace(/~\w+\.jpg$/,'~orig.jpg'),widths:[]};
  if(u.hostname==='openaccess-cdn.clevelandart.org'&&/_web\.jpg$/.test(u.pathname))return {original:u.href.replace(/_web\.jpg$/,'_print.jpg'),widths:[]};
  if(u.hostname==='images.pexels.com')return {original:u.origin+u.pathname,at:w=>u.origin+u.pathname+'?auto=compress&cs=tinysrgb&w='+w,widths:[2560,3840]};
  return null;
}
// The widths Wikimedia keeps ready-made and asks programs to take instead of originals (its refusal points to w.wiki/GHai).
const LISTED=[20,40,60,120,250,330,500,960,1280,1920,3840];
// The ready-made copies that stand for a Wikimedia original, in the order to ask them: the largest listed one that is
// smaller than the original and no wider than wanted, then the next below. Of an original of unknown size the usual few
// are tried. null: this address is no original of Wikimedia's, and is asked for as it is.
function readymade(url,size,wanted=1920){
  let u;try{u=new URL(url)}catch{return null}
  if(u.hostname!=='upload.wikimedia.org'||/\/thumb\//.test(u.pathname))return null;
  const m=/^(\/wikipedia\/\w+)\/(\w\/\w\w)\/([^/]+)$/.exec(u.pathname);if(!m)return [];
  // A name too long for a file system is not repeated in the copy's own; a WebP is copied as PNG.
  let name=m[3];try{if(Buffer.byteLength(decodeURIComponent(name))>160)name='thumbnail'+/(\.\w+)?$/.exec(name)[0]}catch{}
  if(/\.(webp|svg)$/i.test(name))name+='.png';
  const fit=LISTED.filter(w=>w<=wanted&&(!size?.w||w<size.w)).reverse();
  return (size?.w?fit.slice(0,2):fit.filter(w=>w>=500)).map(w=>u.origin.replace('//upload.','//thumb.')+m[1]+'/thumb/'+m[2]+'/'+m[3]+'/'+w+'px-'+name);
}
// Is it the same picture? The usual copy stands upright; a camera's original may lie on its side until it is opened.
function upright(size,usual){
  const near=(a,b)=>Math.abs(Math.log(a/b))<.02,r=usual.w/usual.h;
  return near(size.w/size.h,r)?{...size}:near(size.h/size.w,r)?{...size,w:size.h,h:size.w}:null;
}
// The copies larger than the usual one, from small to large, each clearly larger than the one before.
function larger(copies,full,usual){
  const list=[];let last=usual.w;
  for(const w of copies.widths)if(w>=last*STEP&&w<full.w){list.push({url:copies.at(w),w,h:Math.round(w*full.h/full.w)});last=w}
  if(full.w>=last*STEP&&full.w*full.h<=VAST&&full.bytes>0&&full.bytes<=HEAVY)list.push({url:copies.original,w:full.w,h:full.h,bytes:full.bytes});
  return list;
}
// Which to ask for: the smallest with enough pixels in the part, or the largest there is; then the smaller ones, should it fail.
function chosen(list,part,wanted){const n=list.findIndex(c=>longOf(c,part)>=wantedOf(wanted));return n<0?[...list].reverse():list.slice(0,n+1).reverse()}

// A fetch that leaves a host alone for as long as it asks. Wikimedia counts originals and ready-made copies apart.
function patient(fetcher,now=Date.now){
  const until=new Map(),lineOf=url=>{const u=new URL(url);return u.host+(/\/thumb\//.test(u.pathname)?' copies':'')};
  return async(url,options)=>{
    const line=lineOf(url);if(until.get(line)>now())throw Error(line+' asked for a pause');
    const res=await fetcher(url,options);
    if(res.status===429||res.status===503){const s=Number(res.headers.get('retry-after'));until.set(line,now()+Math.min(86400,Math.max(45,s||0))*1000)}
    return res;
  };
}
// How large a file is, from its first bytes: 256 kB hold the frame even behind a large colour profile. A server that sends
// the whole file all the same is stopped there.
const HEAD=262144;
async function headOf(url,fetcher,measure){
  const res=await fetcher(url,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{Range:'bytes=0-'+(HEAD-1)}});
  if(!res.ok){await res.body?.cancel();throw Error('Picture answered '+res.status)}
  const parts=[];let n=0;for await(const part of res.body){parts.push(part);if((n+=part.length)>=HEAD)break}
  const size=measure(Buffer.concat(parts)),bytes=Number(/\/(\d+)$/.exec(res.headers.get('content-range')||'')?.[1])||Number(res.headers.get('content-length'))||0;
  if(!size)throw Error('A picture of unknown size');
  return {...size,bytes};
}
// files: the cache on disk; it keeps what is said of a picture beside the pictures. fetcher: the guarded, patient fetch.
// download, measure: the library's own. originals(): whether Wikimedia may be asked for originals.
function closer({files,fetcher,download,measure,originals=()=>false}){
  const noted=(url,read)=>files.get(url,async()=>({type:'application/json',data:Buffer.from(JSON.stringify(await read()))})).then(f=>JSON.parse(f.data));
  // {service} or {list} of larger copies; null where the usual copy is all there is, as far as is known now.
  async function best(url,usual){
    const base=serviceOf(url);
    if(base){
      const said=await noted(base+'/info.json',async()=>{const res=await fetcher(base+'/info.json',{signal:AbortSignal.timeout(8000),redirect:'error',headers:{Accept:'application/json'}});
        if(!res.ok){await res.body?.cancel();throw Error('The image service answered '+res.status)}const {width,height,profile,maxWidth,maxHeight,maxArea}=await res.json();return {width,height,profile,maxWidth,maxHeight,maxArea}});
      const size=told(said);if(!size)throw Error('The image service names no size');return {service:base,...size};
    }
    const copies=copiesOf(url);if(!copies?.original||copies.wiki&&!originals())return null;
    const size=await noted('head of '+copies.original,()=>headOf(copies.original,fetcher,measure)),full=upright(size,usual);
    return full&&{list:larger(copies,full,usual)};
  }
  // One part: {data,type,part,long}. part: where it lies in the file that is given; long: its real pixels on the long side.
  async function view(best,part,wanted){
    if(best.service){
      const {url}=regionOf(best.service,best,part,wanted),got=await files.get(url,u=>download(u,HEAVY,fetcher)),whole=[0,0,1,1];
      return {...got,part:whole,long:longOf(measure(got.data),whole)};
    }
    for(const c of chosen(best.list,part,wanted))try{
      const got=await files.get(c.url,u=>download(u,HEAVY,fetcher));
      // A few of these fill what forty small pictures do: the cache is looked through at once, not after forty.
      if(got.data.length>8e6)files.trim();
      return {...got,part,long:longOf(upright(measure(got.data),c)||c,part)};
    }catch{}
    return null;
  }
  return {best,view};
}
export {closer,patient,readymade,LISTED,serviceOf,told,regionOf,copiesOf,upright,larger,chosen,longOf,wantedOf,headOf,WANTED,MOST,HEAVY,VAST};
