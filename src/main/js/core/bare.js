// A picture as it goes to other people: what draws it, and nothing else that its file carried. A camera and an editor
// write into a file where it was taken, when, with what and by whom, and some hang whole other pictures on its end. The
// file is taken apart and put together again without them; no pixel is decoded, so none changes. What stays: the data of
// the picture, its colour profile and its orientation, the latter in a block made here that holds nothing else.
const JPEG=Buffer.from([0xff,0xd8]),PNG=Buffer.from([137,80,78,71,13,10,26,10]),EXIF=Buffer.from('Exif\0\0','latin1');
const starts=(b,text,at=0)=>b.length>=at+text.length&&b.toString('latin1',at,at+text.length)===text;
const cut=why=>{throw Error(why)};

// The orientation out of a TIFF block (what Exif is): 1 to 8, or 1 where it says none or cannot be read.
function orientationOf(t){
  try{
    const little=starts(t,'II'),u16=o=>little?t.readUInt16LE(o):t.readUInt16BE(o),u32=o=>little?t.readUInt32LE(o):t.readUInt32BE(o);
    if(!little&&!starts(t,'MM')||u16(2)!==42)return 1;
    const at=u32(4);for(let i=0,n=u16(at);i<n;i++){const e=at+2+i*12;if(u16(e)===0x112){const v=u16(e+8);return v>=1&&v<=8?v:1}}
  }catch{}
  return 1;
}
// The smallest such block: one entry, the orientation, and the end of the list.
const oriented=v=>Buffer.from([0x4d,0x4d,0,42,0,0,0,8, 0,1, 1,0x12,0,3,0,0,0,1,0,v,0,0, 0,0,0,0]);
const exifOf=b=>orientationOf(starts(b,'Exif\0')?b.subarray(6):b);

const segment=(marker,body)=>{const head=Buffer.from([0xff,marker,0,0]);head.writeUInt16BE(body.length+2,2);return Buffer.concat([head,body])};
function jpeg(b){
  const out=[];let at=2,turn=1,drawn=false,open=-1;
  // Of the application segments three decide how it is drawn: JFIF (without the small picture it may hold), the colour
  // profile, and Adobe's, which says how the colours are written.
  const kept=(marker,body)=>{
    if(marker===0xe0)return starts(body,'JFIF\0')&&body.length>=14?Buffer.concat([body.subarray(0,12),Buffer.from([0,0])]):null;
    if(marker===0xe2)return starts(body,'ICC_PROFILE\0')?body:null;
    if(marker===0xee)return starts(body,'Adobe')?body:null;
    if(marker===0xe1){if(turn===1&&starts(body,'Exif\0'))turn=exifOf(body);return null}
    return marker>=0xe0&&marker<=0xef||marker===0xfe?null:body;
  };
  for(;;){
    // Between segments. Any number of FF may stand before a marker.
    if(at>=b.length){if(drawn)break;cut('it ends before its picture')}
    if(b[at]!==0xff)cut('no segment where one should begin');
    while(b[at]===0xff)at++;
    const marker=b[at++];if(marker===undefined){if(drawn)break;cut('it ends before its picture')}
    // Its end. What comes after it is no part of this picture: other pictures, a film, a maker's notes.
    if(marker===0xd9)break;
    if(marker===0||marker===1||marker>=0xd0&&marker<=0xd8)cut('a marker out of its place');
    if(at+2>b.length)cut('a segment is cut off');
    const size=b.readUInt16BE(at);if(size<2||at+size>b.length)cut('a segment is cut off');
    const body=kept(marker,b.subarray(at+2,at+size));at+=size;if(body)out.push(segment(marker,body));
    if(marker!==0xda)continue;
    // The picture itself, up to the next marker that is neither a restart nor a written-out FF.
    drawn=true;open=at;
    while(at<b.length&&!(b[at]===0xff&&at+1<b.length&&b[at+1]!==0&&b[at+1]!==0xff&&!(b[at+1]>=0xd0&&b[at+1]<=0xd7)))at++;
    out.push(b.subarray(open,at));
  }
  if(!drawn)cut('there is no picture in it');
  // The orientation stands where a camera puts it: after JFIF where there is one, else first.
  const first=out[0]?.[1]===0xe0?1:0;
  return Buffer.concat([JPEG,...out.slice(0,first),...(turn>1?[segment(0xe1,Buffer.concat([EXIF,oriented(turn)]))]:[]),...out.slice(first),Buffer.from([0xff,0xd9])]);
}

const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0});
const crc=b=>{let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^c>>>8;return (c^0xffffffff)>>>0};
const chunk=(name,body)=>{const out=Buffer.alloc(body.length+12);out.writeUInt32BE(body.length,0);out.write(name,4,'latin1');body.copy(out,8);out.writeUInt32BE(crc(out.subarray(4,body.length+8)),body.length+8);return out};
// Besides the chunks a PNG cannot be drawn without (their names begin with a capital letter): transparency, colour, the
// shape of a pixel, the ground it stands on, and the frames of a moving one.
const drawing=new Set(['tRNS','gAMA','cHRM','sRGB','iCCP','cICP','mDCV','cLLI','sBIT','bKGD','pHYs','acTL','fcTL','fdAT']);
function png(b){
  const out=[];let at=8,turn=1,data=false,end=false;
  while(!end){
    if(at+12>b.length)cut('it ends before its picture');
    const size=b.readUInt32BE(at),name=b.toString('latin1',at+4,at+8);
    if(!/^[A-Za-z]{4}$/.test(name)||at+12+size>b.length||at===8&&name!=='IHDR')cut('a chunk is cut off');
    if(name==='eXIf')turn=exifOf(b.subarray(at+8,at+8+size));
    else if(/^[A-Z]/.test(name)||drawing.has(name))out.push(b.subarray(at,at+12+size));
    data||=name==='IDAT';end=name==='IEND';at+=12+size;
  }
  if(!data)cut('there is no picture in it');
  if(turn>1)out.splice(1,0,chunk('eXIf',oriented(turn)));
  return Buffer.concat([PNG,...out]);
}

const riff=(name,body)=>{const head=Buffer.alloc(8);head.write(name,0,'latin1');head.writeUInt32LE(body.length,4);return Buffer.concat([head,body,Buffer.alloc(body.length&1)])};
const shown=new Set(['VP8X','ICCP','ANIM','ANMF','ALPH','VP8 ','VP8L']);
function webp(b){
  const end=8+b.readUInt32LE(4),out=[];let at=12,turn=1,wide=-1,drawn=false;
  if(end>b.length)cut('it ends before its picture');
  while(at+8<=end){
    const name=b.toString('latin1',at,at+4),size=b.readUInt32LE(at+4);if(at+8+size>end)cut('a chunk is cut off');
    const body=b.subarray(at+8,at+8+size);at+=8+size+(size&1);
    if(name==='EXIF')turn=exifOf(body);
    if(!shown.has(name))continue;
    if(name==='VP8X'){if(size<10)cut('a chunk is cut off');wide=out.length}
    drawn||=['VP8 ','VP8L','ANMF'].includes(name);out.push([name,body]);
  }
  if(!drawn)cut('there is no picture in it');
  // The first chunk says what the file holds: Exif (8) only if it still does, XMP (4) never. Without it there is neither.
  if(wide>=0){const head=Buffer.from(out[wide][1]);head[0]=head[0]&~0x0c|(turn>1?8:0);out[wide][1]=head;if(turn>1)out.push(['EXIF',oriented(turn)])}
  const body=Buffer.concat([Buffer.from('WEBP','latin1'),...out.map(([n,v])=>riff(n,v))]),head=Buffer.alloc(8);
  head.write('RIFF',0,'latin1');head.writeUInt32LE(body.length,4);return Buffer.concat([head,body]);
}

// The file without what it need not say, or null when it is none of the three or is not built as one.
function bare(data){
  const b=Buffer.from(data.buffer??data,data.byteOffset??0,data.byteLength??data.length);
  try{return b.subarray(0,2).equals(JPEG)?jpeg(b):b.subarray(0,8).equals(PNG)?png(b):starts(b,'RIFF')&&starts(b,'WEBP',8)?webp(b):null}catch{return null}
}
// For everything one journey embeds: gives each file bare, one that cannot be parsed as it is, and counts those (whole).
// What is packed (gzip: the lines of a map) is no picture, and an empty file holds nothing.
function barer(){
  const strip=data=>{const b=bare(data);if(b)return b;if(data.length&&!(data[0]===0x1f&&data[1]===0x8b))strip.whole++;return data};
  strip.whole=0;return strip;
}
export {bare,barer,orientationOf,oriented};
