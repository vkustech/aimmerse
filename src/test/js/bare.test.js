// A picture in a saved journey carries what draws it and nothing its file knew besides. The files here are made up.
import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {bare,oriented,orientationOf} from '../../main/js/core/bare.js';
import {journey} from '../../main/js/core/journey.js';

const text=s=>Buffer.from(s,'latin1'),secret='Lighthouse 60.1N 24.9E SN-4711';
// A TIFF block as a camera writes it: its name, a place (here words are enough) and the orientation, in either byte order.
function camera(turn,little=true){
  const b=Buffer.alloc(8+2+24+4+secret.length),u16=(v,o)=>little?b.writeUInt16LE(v,o):b.writeUInt16BE(v,o),u32=(v,o)=>little?b.writeUInt32LE(v,o):b.writeUInt32BE(v,o);
  b.write(little?'II':'MM',0,'latin1');u16(42,2);u32(8,4);u16(2,8);u16(0x10f,10);u16(2,12);u32(secret.length,14);u32(38,18);u16(0x112,22);u16(3,24);u32(1,26);u16(turn,30);b.write(secret,38,'latin1');return b;
}
const seg=(m,body)=>{const h=Buffer.from([0xff,m,0,0]);h.writeUInt16BE(body.length+2,2);return Buffer.concat([h,body])},exif=t=>seg(0xe1,Buffer.concat([text('Exif\0\0'),camera(t)]));
const jfif=seg(0xe0,Buffer.from([...text('JFIF\0'),1,1,0,0,1,0,1,1,1,9,9,9])),profile=seg(0xe2,text('ICC_PROFILE\0\x01\x01colours')),adobe=seg(0xee,text('Adobe\0d\0\0\0\0\x01'));
const tables=seg(0xdb,Buffer.alloc(65,3)),frame=seg(0xc0,Buffer.from([8,0,2,0,3,1,1,17,0])),scan=[seg(0xda,Buffer.from([1,1,0,0,63,0])),Buffer.from([1,2,0xff,0,3,0xff,0xd0,4])],end=Buffer.from([0xff,0xd9]);
const jpeg=(before=[],after=[])=>Buffer.concat([Buffer.from([0xff,0xd8]),...before,tables,frame,...scan,seg(0xfe,text(secret)),...scan,end,...after]);
const chunk=(name,body)=>{const b=Buffer.alloc(body.length+12);b.writeUInt32BE(body.length,0);b.write(name,4,'latin1');body.copy(b,8);b.writeUInt32BE(zlib.crc32(b.subarray(4,body.length+8)),body.length+8);return b};
const head=Buffer.from([0,0,0,1,0,0,0,1,8,0,0,0,0]),pixel=zlib.deflateSync(Buffer.from([0,7])),sign=Buffer.from([137,80,78,71,13,10,26,10]);
const png=(...extra)=>Buffer.concat([sign,chunk('IHDR',head),...extra,chunk('IDAT',pixel),chunk('IEND',Buffer.alloc(0))]);
const part=(name,body)=>{const h=Buffer.alloc(8);h.write(name,0,'latin1');h.writeUInt32LE(body.length,4);return Buffer.concat([h,body,Buffer.alloc(body.length&1)])};
const webp=(...parts)=>part('RIFF',Buffer.concat([text('WEBP'),...parts])),x=flags=>part('VP8X',Buffer.from([flags,0,0,0,0,0,0,0,0,0]));

test('A JPEG keeps its pixels, its colours and how it is turned; the camera, the place, notes and what hangs on its end go',()=>{
  const got=bare(jpeg([jfif,exif(6),seg(0xe1,text('http://ns.adobe.com/xap/1.0/\0'+secret)),profile,seg(0xe2,text('MPF\0'+secret)),seg(0xed,text('Photoshop 3.0\0'+secret)),adobe,seg(0xe5,text(secret))],[jpeg([exif(1)]),text(secret)]));
  const turned=seg(0xe1,Buffer.concat([text('Exif\0\0'),oriented(6)])),plain=seg(0xe0,Buffer.from([...text('JFIF\0'),1,1,0,0,1,0,1,0,0]));
  assert.ok(got.equals(Buffer.concat([Buffer.from([0xff,0xd8]),plain,turned,profile,adobe,tables,frame,...scan,...scan,end])));
  assert.ok(!got.includes('4711'));assert.ok(bare(got).equals(got),'a second time changes nothing');
  assert.ok(bare(jpeg([exif(1)])).equals(Buffer.concat([Buffer.from([0xff,0xd8]),tables,frame,...scan,...scan,end])),'one that stands upright needs no block at all');
});
test('The orientation is read in either byte order, and the block made for it says nothing else',()=>{
  for(let v=1;v<=8;v++){assert.equal(orientationOf(camera(v)),v);assert.equal(orientationOf(camera(v,false)),v);assert.equal(orientationOf(oriented(v)),v)}
  assert.equal(oriented(6).length,26);assert.equal(oriented(6).readUInt16BE(8),1,'one entry');assert.equal(oriented(6).readUInt32BE(22),0,'and no other list');
  for(const bad of [camera(9),Buffer.alloc(0),text('II'),camera(6).subarray(0,12)])assert.equal(orientationOf(bad),1);
});
test('A PNG loses its words, its time and its Exif, and keeps what colours it',()=>{
  const colours=[chunk('gAMA',Buffer.from([0,0,177,143])),chunk('iCCP',text('p\0\0x'))],words=[chunk('tEXt',text('Author\0'+secret)),chunk('zTXt',text(secret)),chunk('iTXt',text(secret)),chunk('tIME',Buffer.alloc(7)),chunk('caBX',text(secret))];
  assert.ok(bare(Buffer.concat([png(...words,...colours),text(secret)])).equals(png(...colours)));
  assert.ok(bare(png(chunk('eXIf',camera(1)))).equals(png()));
  assert.ok(bare(png(chunk('eXIf',camera(8)))).equals(png(chunk('eXIf',oriented(8)))));
});
test('A WebP loses its Exif and XMP and no longer says that it has them',()=>{
  const image=part('VP8L',Buffer.from([0x2f,1,2])),colours=part('ICCP',text('colours'));
  assert.ok(bare(webp(x(0x2c),colours,image,part('EXIF',camera(1)),part('XMP ',text(secret)),part('note',text(secret)))).equals(webp(x(0x20),colours,image)));
  assert.ok(bare(webp(x(0x0c),image,part('EXIF',Buffer.concat([text('Exif\0\0'),camera(3)])))).equals(webp(x(8),image,part('EXIF',oriented(3)))));
  assert.ok(bare(webp(image)).equals(webp(image)));
});
test('A file that is cut off or is something else is not taken apart',()=>{
  for(const bad of [jpeg([exif(6)]).subarray(0,40),jpeg().subarray(0,70),Buffer.from([0xff,0xd8,1,2,3]),png().subarray(0,30),Buffer.concat([sign,chunk('tEXt',text(secret))]),webp(part('EXIF',camera(6))),webp(x(0)).subarray(0,20),text('GIF89a'),Buffer.alloc(0)])assert.equal(bare(bad),null);
});
test('Whatever a journey embeds is bare: found pictures, the viewer\'s own, a curtain\'s second one; one that cannot be read goes as it is and is counted',async()=>{
  const files={'index.html':'<title>x</title><script src="main.js"></script>','main.js':'','journey.js':'','scene.js':''};
  const all={found:{type:'image/jpeg',data:jpeg([exif(6)])},own1:{type:'image/jpeg',data:jpeg([exif(1)])},second:{type:'image/png',data:png(chunk('tEXt',text(secret)))},odd:{type:'image/jpeg',data:text('no picture '+secret)}};
  const steps=[{id:1,say:'One.',photo:{id:'found'},versus:{labels:['a','b'],photo:{id:'second'}}},{id:2,say:'Two.',photo:{id:'own1',own:true}},{id:3,say:'Three.',photo:{id:'odd'}}];
  const save=s=>journey({steps:s,look:{theme:'dark'},version:'0.0.1',pictures:{get:async id=>all[id],mask:()=>null},read:n=>files[n]});
  const j=await save(steps),photos=JSON.parse(/window\.FLOW_JOURNEY=(.*?)<\/script>/s.exec(j.html)[1]).photos,data=id=>Buffer.from(photos[id].data,'base64');
  for(const id of ['found','own1','second']){assert.ok(data(id).equals(bare(all[id].data)),id);assert.ok(!data(id).includes('4711'),id)}
  assert.ok(data('odd').equals(all.odd.data));assert.equal(j.unstripped,1);assert.equal((await save(steps.slice(0,2))).unstripped,0);
});
