// A journey that can be sent: what a viewer has just seen, gathered into one
// page that plays by itself. No server, no models, no network: the scenes, their
// pictures and outlines, the map tiles and the page's own scripts are all inside
// the one file, and a small layer in the page (webapp/journey.js) answers what
// the page would otherwise ask its server. It can be opened from a disk, sent as
// a file, or put on any plain web host.
import zlib from 'node:zlib';
const inline=text=>String(text).replace(/<\/(script)/gi,'<\\/$1').replace(/<!--/g,'<\\!--');
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const key=(id,part)=>id+(part?'|'+part.map(v=>v.toFixed(3)).join(','):'');
// A step as a journey keeps it: what was on the screen, without what only a live channel can do.
function still(step){
  if(!step||step.card||!step.say&&!step.things?.length)return null;
  const {offers,again,asked,...kept}=step;
  // A shelf stays as it stood: its other departments would need the source.
  if(kept.place)kept.place={...kept.place,tabs:[{label:'',args:{}}],sorts:[],basket:false,pages:false};
  if(kept.things)kept.things=kept.things.map(({from,record,...t})=>t);
  kept.done=true;
  return kept;
}
// The map tiles a journey carries: for each saved map scene, the ones the page fetched to build it (at most 400,
// each a real tile address); for a scene the page has nothing for (seen before a reload), all this run has shown.
const route=/^tile\/(relief|vector)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/;
function tilesFor(scenes,tiles={},asked=[],valid=()=>true){
  const real=p=>{const m=typeof p==='string'&&route.exec(p);return !!m&&valid(m[1],+m[2],+m[3],+m[4])},out=new Set();
  for(const s of scenes){
    if(!s.map)continue;
    const own=Array.isArray(tiles?.[s.id])?tiles[s.id].filter(real).slice(0,400):[];
    for(const p of own.length?own:asked.filter(real))out.add(p);
  }
  return [...out];
}
// steps: as they were on air, in order. pictures: {get(id), mask(id,part)}. tile(path): bytes of a map tile, or null.
// tiles: paths by step id, from the page; asked: every tile this run has shown; valid(kind,z,x,y): a tile that exists.
// read(name): one of the page's own files, as the server gives it.
async function journey({steps,look,language='en',version='',pictures,tile=async()=>null,tiles={},asked=[],valid,read,most=90e6}){
  const scenes=steps.map(still).filter(Boolean),photos={},masks={},maps={};let bytes=0;
  const b64=data=>{bytes+=data.length;return Buffer.from(data).toString('base64')};
  const take=async id=>{
    if(!id||photos[id]!==undefined||bytes>most)return;
    const file=await Promise.resolve(pictures.get(id)).catch(()=>null);
    photos[id]=file?{type:file.type,data:b64(file.data)}:null;
  };
  for(const s of scenes){
    await take(s.photo?.id);
    for(const t of s.things||[]){
      await take(t.picture);
      // Goods on a shelf stand cut out of their pictures: each needs its outline too, or it comes back as a soft box.
      if(t.picture&&photos[t.picture]&&masks[t.picture]===undefined&&bytes<most){
        const m=await Promise.resolve(pictures.mask?.(t.picture)).catch(()=>null);
        masks[t.picture]=m?b64(m.data):null;
      }
    }
    const p=s.photo;
    // The page asks for the outline of every picture that is not a logo, a plain one too (no part): it is kept for each.
    if(p?.id&&photos[p.id]&&!p.logo&&bytes<most){
      // The outline of the subject, and for a work of art the outline within the part that is spoken of.
      for(const part of [undefined,...(p.work&&Array.isArray(p.part)?[p.part]:[])]){
        const k=key(p.id,part);if(masks[k]!==undefined)continue;
        const m=await Promise.resolve(pictures.mask?.(p.id,part)).catch(()=>null);
        masks[k]=m?b64(m.data):null;
      }
    }
  }
  // A scene whose picture is gone cannot be shown as it was: it is left out, not shown bare.
  const shown=scenes.filter(s=>!(s.photo?.id&&!photos[s.photo.id])).map(s=>s.things?{...s,things:s.things.filter(t=>!t.picture||photos[t.picture])}:s).filter(s=>!s.things||s.things.length||s.photo);
  for(const path of tilesFor(shown,tiles,asked,valid)){
    if(bytes>most)break;
    const data=await Promise.resolve(tile(path)).catch(()=>null);if(!data)continue;
    // Map vectors are text-like and shrink by a third or more; the page unpacks them (z). Relief is a PNG already.
    if(/relief/.test(path))maps[path]={type:'image/png',data:b64(data)};
    else maps[path]={type:'application/octet-stream',z:1,data:b64(zlib.gzipSync(data,{level:9}))};
  }
  const title=(shown.find(s=>!s.brief)||shown[0])?.focus||'A journey';
  const data={version,title,language,look,made:new Date().toISOString().slice(0,10),steps:shown,
    photos:Object.fromEntries(Object.entries(photos).filter(([,v])=>v)),
    // An outline that was looked for and is not there is kept as 0: the page then knows it asked for nothing unforeseen.
    masks:Object.fromEntries(Object.entries(masks).map(([k,v])=>[k,v||0])),tiles:maps};
  // The page itself, with everything it loads written into it.
  let html=read('index.html');
  html=html.replace(/<title>[^<]*<\/title>/,'<title>'+title.replace(/[<>&]/g,' ')+'</title><meta name="generator" content="aimmerse '+version+'">')
    .replace(/<link rel="stylesheet" href="style\.css">/,()=>'<style>'+read('style.css').replace(/<\/style/gi,'<\\/style')+'</style>');
  const first=html.indexOf('<script src=');
  const scripts=[...html.matchAll(/<script src="([\w.]+)"><\/script>\n?/g)].map(m=>m[1]);
  html=html.slice(0,first)+'<script>window.FLOW_JOURNEY='+json(data)+'</script>\n'
    +'<script>'+inline(read('journey.js'))+'</script>\n'
    // Scripts that also run as workers keep a name, so that the page can start them from itself; the worker that
    // is only a worker comes first, as the page starts it while its last script is being read.
    +'<script type="text/plain" id="js:scene.js">'+inline(read('scene.js'))+'</script>\n'
    +scripts.map(name=>'<script id="js:'+name+'">'+inline(read(name))+'</script>').join('\n')+'\n</html>\n';
  return {html,title,scenes:shown.length,left:scenes.length-shown.length,pictures:Object.keys(data.photos).length};
}
// A line the viewer typed, as a journey shows it: of an address only its host is kept, so that nothing from a
// path or a query goes into a file people send.
const questionOf=text=>String(text).replace(/(?:https?:\/\/)?((?:[\p{L}\d-]+\.)+\p{L}{2,})(?::\d+)?(?:[/?#][^\s"'<>]*)?/gu,'$1').replace(/\s+/g,' ').trim().slice(0,160);
const slug=title=>String(title).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,48)||'journey';
export {journey,still,slug,questionOf,tilesFor};
