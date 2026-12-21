'use strict';
// Measures how far each part of a photograph is from the camera, in this page,
// off its thread, one picture at a time (the server keeps the model: see
// outline.js there). It answers with a small grey picture, white where things
// are near, and with the same as a PNG for the server to keep, so that the
// picture is measured once.
let session=null,failed=false,line=Promise.resolve();
async function ready(threads){
  if(session||failed)return session;
  try{
    importScripts('cut/ort.wasm.min.js');
    ort.env.wasm.wasmPaths=new URL('cut/',location.href).href;ort.env.wasm.numThreads=threads;
    session=await ort.InferenceSession.create('cut/depth.onnx',{executionProviders:['wasm']});
  }catch{failed=true;session=null}
  return session;
}
// The model sees the picture in squares of 14 points: 25 of them along its longer side are enough for a relief.
const P=14,LONG=25,mean=[.485,.456,.406],spread=[.229,.224,.225],OUT=256;
async function measure(image){
  const ratio=image.width/image.height,wide=ratio>=1;
  const w=P*(wide?LONG:Math.max(7,Math.round(LONG*ratio))),h=P*(wide?Math.max(7,Math.round(LONG/ratio)):LONG);
  const c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(image,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,n=w*h,input=new Float32Array(3*n);
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)input[k*n+i]=(d[i*4+k]/255-mean[k])/spread[k];
  const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,h,w])}),t=out[session.outputNames[0]],v=t.data;
  const oh=t.dims.at(-2),ow=t.dims.at(-1),m=ow*oh;
  // Nearness, between the far and the near that the picture really has: a few stray points do not set the scale.
  const sorted=Float32Array.from(v).sort(),lo=sorted[Math.floor(m*.02)],hi=sorted[Math.floor(m*.98)],mid=sorted[m>>1];
  if(!(hi-lo>1e-6))return null;
  // The middle of the picture's depth stays where the picture hangs: what is nearer comes forward, the rest goes back.
  const half=Math.min(.8,Math.max(.2,(mid-lo)/(hi-lo))),bend=Math.log(.5)/Math.log(half);
  const grey=new ImageData(ow,oh);
  for(let i=0;i<m;i++){const g=Math.round(255*Math.pow(Math.min(1,Math.max(0,(v[i]-lo)/(hi-lo))),bend));grey.data[i*4]=grey.data[i*4+1]=grey.data[i*4+2]=g;grey.data[i*4+3]=255}
  const raw=new OffscreenCanvas(ow,oh);raw.getContext('2d').putImageData(grey,0,0);
  const k=OUT/Math.max(ow,oh),fw=Math.max(8,Math.round(ow*k)),fh=Math.max(8,Math.round(oh*k)),small=new OffscreenCanvas(fw,fh),s=small.getContext('2d');
  s.imageSmoothingQuality='high';s.drawImage(raw,0,0,fw,fh);
  const png=new Uint8Array(await (await small.convertToBlob({type:'image/png'})).arrayBuffer());
  let text='';for(let i=0;i<png.length;i+=0x8000)text+=String.fromCharCode.apply(null,png.subarray(i,i+0x8000));
  return {depth:small.transferToImageBitmap(),png:btoa(text)};
}
onmessage=({data:{id,image,threads}})=>{
  line=line.then(async()=>{
    try{
      const made=await ready(threads||1)?await measure(image):null;
      image.close?.();
      postMessage({id,depth:made?.depth||null,png:made?.png||null,failed},made?[made.depth]:[]);
    }catch{postMessage({id,depth:null,png:null,failed})}
  });
};
