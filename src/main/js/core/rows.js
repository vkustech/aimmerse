import {tidy} from './plain.js';
// Reads objects out of a model's text while it is still being written: rows of JSON, one after another, among whatever
// else it says. A row that is broken costs only itself. JSON allows no line break inside a string, and no object where a
// name or the end of one must stand: there the row has ended without its end, and reading goes on from the next line that
// begins with a brace, also when that line was already taken for a part of the broken row.
// field: a field of the row is told the moment its string closes, before the row is finished; looked for only if asked for.
// row: gets each object, and may throw without stopping the reader; bad: is told of every row that was lost, and of one
// that row() refused by throwing (then with its value). end: the text is over; what a broken last row held back is read, and the next text starts clean.
// Characters that nobody sees, and spaces that JSON does not know, are taken out before a row is read (tidy in plain.js).
// No row is this long or this deep: beyond that an open brace was never a row, and reading it again and again would take for ever.
const MOST=256*1024,DEEP=64;
function rows({row,field,bad=()=>{}}){
  let text='',open=[],quote=false,slash=false,start=-1,last='',at=0,told;
  function rest(){open=[];quote=slash=false;start=-1;last=''}
  // The row that began at `start` is lost. Reading goes on at the next line inside it that begins with a brace, or here.
  function lost(error,upto){
    const next=text.indexOf('\n{',start);
    bad(error,text.slice(start,upto));
    at=next>=0&&next<upto?next+1:upto;rest();
  }
  function early(){
    const part=text.slice(start,at);
    for(const [,key,value] of part.matchAll(/"(\w+)"\s*:\s*("(?:[^"\\]|\\.)*")(?=\s*[,}])/g)){
      if(told.has(key))continue;
      told.add(key);
      try{field(key,JSON.parse(tidy(value)),part)}catch{}
    }
  }
  function read(){
    while(at<text.length){
      const ch=text[at++];
      if(start<0){if(ch==='{'){start=at-1;open=['{'];last='{';told=new Set()}continue}
      if(at-start>MOST||open.length>DEEP){lost(Error('The row has no end'),at);continue}
      if(quote){
        if(ch==='\n')lost(Error('A line ends inside a string'),at-1);
        else if(slash)slash=false;else if(ch==='\\')slash=true;else if(ch==='"'){quote=false;last='"'}
        continue;
      }
      if(ch==='"'){quote=true;continue}
      if(ch==='{'){
        // An object is a value: after a colon, or in a list. Anywhere else a new row begins, and the one before has no end.
        if(last===':'||open.at(-1)==='['&&(last==='['||last===','))open.push('{');
        else{lost(Error('A row begins inside another'),at-1);continue}
      }else if(ch==='[')open.push('[');
      else if(ch===']'){if(open.at(-1)==='[')open.pop()}
      else if(ch==='}'){
        while(open.pop()==='[');
        if(!open.length){
          const source=text.slice(start,at);let value;
          try{value=JSON.parse(tidy(source))}catch(error){lost(error,at);continue}
          rest();
          try{row(value)}catch(error){bad(error,source,value)}
          continue;
        }
      }
      if(ch===','&&field&&open.length===1)early();
      if(!/[\s\p{Cf}]/u.test(ch))last=ch;
    }
    // Nothing that has been read is kept, except the row that is still open.
    if(start<0){text='';at=0}else if(start){text=text.slice(start);at-=start;start=0}
  }
  return {write(delta){text+=delta;read()},end(){while(start>=0){lost(Error('The text ends inside a row'),text.length);read()}text='';at=0;rest()}};
}
export {rows};
