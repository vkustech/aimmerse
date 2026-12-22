// Reads objects out of a model's text while it is still being written. A field
// is reported the moment its string closes, so a photo search can start before
// the sentence about it exists.
function rows({row,field=()=>{},bad=()=>{}}){
  let text='',depth=0,quote=false,slash=false,start=-1,told=new Set();
  function early(){
    const part=text.slice(start);
    for(const [,key,value] of part.matchAll(/"(\w+)"\s*:\s*("(?:[^"\\]|\\.)*")(?=\s*[,}])/g)){
      if(told.has(key))continue;
      told.add(key);
      try{field(key,JSON.parse(value),part)}catch{}
    }
  }
  return {write(delta){
    for(const ch of delta){
      text+=ch;
      if(quote){if(slash)slash=false;else if(ch==='\\')slash=true;else if(ch==='"')quote=false;continue}
      if(ch==='"'){quote=true;continue}
      if(ch==='{'&&depth++===0){start=text.length-1;told=new Set()}
      if(ch===','&&depth===1)early();
      if(ch==='}'&&depth&&--depth===0){
        const source=text.slice(start);text='';start=-1;
        let value;
        try{value=JSON.parse(source)}catch(error){bad(error,source);continue}
        row(value);
      }
    }
  }};
}
export {rows};
