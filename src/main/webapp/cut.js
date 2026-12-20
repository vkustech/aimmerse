'use strict';
// Lifts a subject off its background in this page, for computers that have no
// model of their own for it (the server says so, and keeps the model: see
// outline.js there). Off the page's thread, one picture at a time. It answers
// with a grey picture: white where the subject is.
let session=null,failed=false;
async function ready(threads){
  if(session||failed)return session;
  try{
    importScripts('cut/ort.wasm.min.js');
    ort.env.wasm.wasmPaths=new URL('cut/',location.href).href;ort.env.wasm.numThreads=threads;
    session=await ort.InferenceSession.create('cut/u2netp.onnx',{executionProviders:['wasm']});
  }catch{failed=true;session=null}
  return session;
}
const S=320,mean=[.485,.456,.406],spread=[.229,.224,.225];
async function lift(image,part){
  const W=image.width,H=image.height;
  // Within a part of the picture: only what stands there, with room around it.
  let area=[0,0,W,H];
  if(part){
    const [a,b,c,d]=part,x0=Math.max(0,Math.round((a-c*.25)*W)),y0=Math.max(0,Math.round((b-d*.25)*H)),x1=Math.min(W,Math.round((a+c*1.25)*W)),y1=Math.min(H,Math.round((b+d*1.25)*H));
    if(x1-x0<40||y1-y0<40)return null;
    area=[x0,y0,x1-x0,y1-y0];
  }
  const small=new OffscreenCanvas(S,S),x=small.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';
  x.drawImage(image,...area,0,0,S,S);
  const d=x.getImageData(0,0,S,S).data,n=S*S,input=new Float32Array(3*n);let top=1;
  for(let i=0;i<d.length;i+=4)top=Math.max(top,d[i],d[i+1],d[i+2]);
  for(let i=0;i<n;i++)for(let c=0;c<3;c++)input[c*n+i]=(d[i*4+c]/top-mean[c])/spread[c];
  const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,S,S])}),v=out[session.outputNames[0]].data;
  let low=Infinity,high=-Infinity;for(let i=0;i<n;i++){if(v[i]<low)low=v[i];if(v[i]>high)high=v[i]}
  // A picture without a subject gives no outline: a faint guess is not stretched into one.
  if(!(high>.5))return null;
  const grey=x.createImageData(S,S);let on=0;
  for(let i=0;i<n;i++){const g=(v[i]-low)/(high-low);if(g>.5)on++;const b=Math.round(g*255);grey.data[i*4]=grey.data[i*4+1]=grey.data[i*4+2]=b;grey.data[i*4+3]=255}
  // The same bounds as the system's own outlines: a speck is no subject, and neither is the whole picture.
  const share=on/n;if(share<.02||share>(part?.97:.9))return null;
  x.putImageData(grey,0,0);
  const k=Math.min(1,1280/Math.max(W,H)),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k)),full=new OffscreenCanvas(w,h),f=full.getContext('2d');
  f.fillStyle='#000';f.fillRect(0,0,w,h);f.imageSmoothingQuality='high';
  f.drawImage(small,0,0,S,S,area[0]*k,area[1]*k,area[2]*k,area[3]*k);
  return full.transferToImageBitmap();
}
onmessage=async({data:{id,image,part,threads}})=>{
  try{
    const mask=await ready(threads||1)?await lift(image,part):null;
    image.close?.();
    postMessage({id,mask,failed},mask?[mask]:[]);
  }catch{postMessage({id,mask:null,failed})}
};
