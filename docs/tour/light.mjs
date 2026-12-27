// A saved journey carries its pictures as large as the viewer had them. On a page that is fetched over the network they are
// made lighter once more: 1600 px a side, 1920 where the scene steps closer to a part, 1280 where two stand side by side or
// one stands over lines of code, 1000 where it is only a plate beside something built; and written as WebP. Chrome does it, as in the product; nothing but the pictures' bytes changes.
import {chromium} from 'playwright-core';
const held=/(<script>window\.FLOW_JOURNEY=)([^]*?)(<\/script>)/;
export async function lighter(html,log=console.log){
  const data=JSON.parse(held.exec(html)[2]),browser=await chromium.launch({channel:'chrome'}),most={};
  for(const s of data.steps){const built=s.fig||s.mech||s.mechanism||s.solid||s.model||s.shape||s.form;for(const p of [s.photo,s.versus?.photo])if(p)most[p.id]=Math.max(most[p.id]||0,built&&p===s.photo?1000:p.tour||p.crop?1920:s.versus||s.code?1280:1600)}
  let was=0,is=0;
  try{
    const page=await browser.newPage();
    for(const [id,p] of Object.entries(data.photos)){
      if(!/^image\/(jpeg|png|webp)$/.test(p.type||''))continue;
      const made=await page.evaluate(async({data,type,most})=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type})),k=Math.min(1,most/Math.max(image.width,image.height)),c=new OffscreenCanvas(Math.round(image.width*k),Math.round(image.height*k)),x=c.getContext('2d');
        x.imageSmoothingQuality='high';x.drawImage(image,0,0,c.width,c.height);
        // What is see-through is left as it is.
        if(type!=='image/jpeg'){const d=x.getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<255)return null}
        const bytes=new Uint8Array(await(await c.convertToBlob({type:'image/webp',quality:.78})).arrayBuffer());let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text);
      },{data:p.data,type:p.type,most:most[id]||1600});
      was+=p.data.length;if(made&&made.length<p.data.length*.95){p.data=made;p.type='image/webp'}is+=p.data.length;
    }
  }finally{await browser.close()}
  log('pictures',(was/1e6).toFixed(1),'->',(is/1e6).toFixed(1),'MB');
  // The policy of the page names its scripts by their hashes: whoever takes this text seals it anew (retold in build.mjs).
  return html.replace(held,(all,a,b,c)=>a+JSON.stringify(data).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+c);
}
