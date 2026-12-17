'use strict';
// A QR code from text: byte mode, medium error correction, versions 1 to 20.
// Returns rows of booleans. No library and no network.
const qr=(()=>{
  const perBlock=[0,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26],blocks=[0,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16];
  const exp=new Uint8Array(512),log=new Uint8Array(256);
  for(let i=0,x=1;i<255;i++){exp[i]=exp[i+255]=x;log[x]=i;x<<=1;if(x&256)x^=0x11d}
  const times=(a,b)=>a&&b?exp[log[a]+log[b]]:0;
  // Modules left for data once all fixed patterns are placed.
  const raw=v=>{let n=(16*v+128)*v+64;if(v>1){const a=(v/7|0)+2;n-=(25*a-10)*a-55;if(v>6)n-=36}return n};
  const aligned=v=>{if(v===1)return [];const n=(v/7|0)+2,step=Math.ceil((v*4+4)/(n*2-2))*2,out=[6];for(let p=v*4+10;out.length<n;p-=step)out.splice(1,0,p);return out};
  function remainder(data,n){
    let g=new Uint8Array(n);g[n-1]=1;
    for(let i=0,root=1;i<n;i++){for(let j=0;j<n;j++)g[j]=times(g[j],root)^(j+1<n?g[j+1]:0);root=times(root,2)}
    const r=new Uint8Array(n);
    for(const b of data){const f=b^r[0];r.copyWithin(0,1);r[n-1]=0;for(let i=0;i<n;i++)r[i]^=times(g[i],f)}
    return r;
  }
  return text=>{
    const bytes=new TextEncoder().encode(text);let v=1;
    for(;;v++){
      if(v>20)throw Error('Too long for a code');
      if((raw(v)>>3)-perBlock[v]*blocks[v]>=bytes.length+(v<10?2:3))break;
    }
    const capacity=(raw(v)>>3)-perBlock[v]*blocks[v],bits=[],put=(x,n)=>{for(let i=n-1;i>=0;i--)bits.push(x>>i&1)};
    put(4,4);put(bytes.length,v<10?8:16);for(const b of bytes)put(b,8);
    put(0,Math.min(4,capacity*8-bits.length));while(bits.length%8)bits.push(0);
    const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
    for(let pad=0xec;data.length<capacity;pad^=0xec^0x11)data.push(pad);
    const n=blocks[v],total=raw(v)>>3,short=n-total%n,size0=(total/n|0)-perBlock[v],parts=[];
    for(let i=0,at=0;i<n;i++){const d=data.slice(at,at+=size0+(i<short?0:1));parts.push([d,remainder(d,perBlock[v])])}
    const stream=[];
    for(let i=0;i<=size0;i++)for(const [d] of parts)if(i<d.length)stream.push(d[i]);
    for(let i=0;i<perBlock[v];i++)for(const [,e] of parts)stream.push(e[i]);
    const size=v*4+17,m=Array.from({length:size},()=>Array(size).fill(false)),fixed=Array.from({length:size},()=>Array(size).fill(false));
    const set=(x,y,on)=>{if(x>=0&&y>=0&&x<size&&y<size){m[y][x]=on;fixed[y][x]=true}};
    for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
    for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4)}
    const al=aligned(v);
    al.forEach((cx,i)=>al.forEach((cy,j)=>{
      if(i===0&&j===0||i===0&&j===al.length-1||i===al.length-1&&j===0)return;
      for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(cx+x,cy+y,Math.max(Math.abs(x),Math.abs(y))!==1);
    }));
    const format=mask=>{
      let r=mask;for(let i=0;i<10;i++)r=r<<1^(r>>9)*0x537;
      const f=(mask<<10|r)^0x5412,bit=i=>(f>>i&1)===1;
      for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
      for(let i=9;i<15;i++)set(14-i,8,bit(i));
      for(let i=0;i<8;i++)set(size-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,size-15+i,bit(i));set(8,size-8,true);
    };
    format(0);
    if(v>6){let r=v;for(let i=0;i<12;i++)r=r<<1^(r>>11)*0x1f25;const f=v<<12|r;for(let i=0;i<18;i++){const on=(f>>i&1)===1,a=size-11+i%3,b=i/3|0;set(a,b,on);set(b,a,on)}}
    let at=0;
    for(let right=size-1;right>=1;right-=2){
      if(right===6)right=5;
      for(let k=0;k<size;k++)for(let j=0;j<2;j++){
        const x=right-j,y=(right+1&2)===0?size-1-k:k;
        if(!fixed[y][x]&&at<stream.length*8){m[y][x]=(stream[at>>3]>>(7-(at&7))&1)===1;at++}
      }
    }
    const masks=[(x,y)=>(x+y)%2,(x,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,(x,y)=>((x/3|0)+(y/2|0))%2,(x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];
    const flip=k=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fixed[y][x]&&masks[k](x,y)===0)m[y][x]=!m[y][x]};
    const penalty=()=>{
      let p=0,dark=0;
      for(const line of [(i,j)=>m[i][j],(i,j)=>m[j][i]])for(let i=0;i<size;i++){
        let run=0,last=null,word='';
        for(let j=0;j<size;j++){const c=line(i,j);word+=c?1:0;if(c===last){run++;if(run===5)p+=3;else if(run>5)p++}else{run=1;last=c}}
        for(const bad of ['10111010000','00001011101'])for(let q=word.indexOf(bad);q>=0;q=word.indexOf(bad,q+1))p+=40;
      }
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){if(m[y][x])dark++;if(x&&y&&m[y][x]===m[y-1][x]&&m[y][x]===m[y][x-1]&&m[y][x]===m[y-1][x-1])p+=3}
      return p+Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;
    };
    let best=0,least=Infinity;
    for(let k=0;k<8;k++){flip(k);format(k);const p=penalty();if(p<least){least=p;best=k}flip(k)}
    flip(best);format(best);
    return m;
  };
})();
