// Models describe geometry as four scalar expressions of (a, b, t). They are
// parsed here into a tree and re-emitted, so no model text ever reaches the GPU
// compiler or the JavaScript engine.
import {legible} from '../../../core/plain.js';
const arity={sin:1,cos:1,tan:1,abs:1,sqrt:1,exp:1,log:1,fract:1,floor:1,sign:1,pow:2,mod:2,step:2,min:2,max:2,mix:3,smoothstep:3,clamp:3,atan:0};
// The other scalar built-ins of the language the page compiles (GLSL ES 3.00): how each is written there and what it is
// worth here. Where the language leaves a value undefined or too large, both keep the argument inside.
const inside=(v,a,b)=>Math.min(Math.max(v,a),b);
const more={
  sinh:[x=>`sinh(clamp(${x},-20.,20.))`,x=>Math.sinh(inside(x,-20,20))],cosh:[x=>`cosh(clamp(${x},-20.,20.))`,x=>Math.cosh(inside(x,-20,20))],
  tanh:[x=>`tanh(clamp(${x},-20.,20.))`,x=>Math.tanh(inside(x,-20,20))],
  asin:[x=>`asin(clamp(${x},-1.,1.))`,x=>Math.asin(inside(x,-1,1))],acos:[x=>`acos(clamp(${x},-1.,1.))`,x=>Math.acos(inside(x,-1,1))],
  asinh:[x=>`asinh(${x})`,Math.asinh],acosh:[x=>`acosh(max(${x},1.))`,x=>Math.acosh(Math.max(x,1))],atanh:[x=>`atanh(clamp(${x},-.9999,.9999))`,x=>Math.atanh(inside(x,-.9999,.9999))],
  exp2:[x=>`exp2(clamp(${x},-80.,28.))`,x=>2**inside(x,-80,28)],log2:[x=>`log2(max(abs(${x}),1e-6))`,x=>Math.log2(Math.max(Math.abs(x),1e-6))],
  inversesqrt:[x=>`inversesqrt(max(abs(${x}),1e-6))`,x=>1/Math.sqrt(Math.max(Math.abs(x),1e-6))],
  ceil:[x=>`ceil(${x})`,Math.ceil],trunc:[x=>`trunc(${x})`,Math.trunc],round:[x=>`floor(${x}+.5)`,x=>Math.floor(x+.5)],
  roundeven:[x=>`roundEven(${x})`,x=>{const r=Math.floor(x+.5);return r-x===.5&&r%2?r-1:r}],
  radians:[x=>`radians(${x})`,x=>x*Math.PI/180],degrees:[x=>`degrees(${x})`,x=>x*180/Math.PI]
};
for(const name of Object.keys(more))arity[name]=1;
const names=new Set(['a','b','t','pi']);
const allowed='the values a, b, t, pi and the functions '+Object.keys(arity).map(n=>n==='roundeven'?'roundEven':n).join(' ');
const wants=name=>name==='atan'?'1 or 2 arguments':name==='min'||name==='max'?'2 arguments or more':arity[name]+(arity[name]===1?' argument':' arguments');
const fits=(name,n)=>name==='atan'?n<3:name==='min'||name==='max'?n>1:n===arity[name];
// Whoever wrote the expression mends it from the reason alone, so a reason says where (the character, counted from 1,
// and the words around it) and what is allowed there. Nothing is guessed and mended here.
function parse(source,limit=1400){
  if(typeof source!=='string')throw Error('An expression is missing');
  // The signs of print stand for those of a keyboard.
  source=legible(source).replace(/[−–×·∙÷≤≥π]/g,c=>({'−':'-','–':'-','×':'*','·':'*','∙':'*','÷':'/','≤':'<=','≥':'>='}[c]||'pi'));
  if(source.length>6000)throw Error('An expression is too long: '+source.length+' characters');
  const found=[...source.matchAll(/\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|[a-zA-Z_]\w*|[<>]=|\S/g)],tokens=found.map(m=>m[0]);
  let at=0,nodes=0;
  const where=i=>i<found.length?'at character '+(found[i].index+1)+', in "'+source.slice(Math.max(0,found[i].index-24),found[i].index+16)+'"':'after "'+source.slice(-24)+'"';
  const shown=i=>tokens[i]===undefined?'the end':tokens[i].slice(0,24);
  const node=(...n)=>{if(++nodes>limit)throw Error('An expression is too complex');return n};
  // A comparison binds weakest and is worth 1 or 0; step(edge,u) is 1 from the edge on, the edge included.
  const compares=t=>/^[<>]=?$/.test(t||'');
  function whole(){
    const l=sum(),sign=tokens[at];if(!compares(sign))return l;
    at++;const r=sum(),up=sign[0]==='>';
    if(compares(tokens[at]))throw Error('Two comparisons in a row, near '+tokens[at]+' '+where(at)+': a range is (l<u)*(u<h)');
    return sign.length>1?node('step',up?r:l,up?l:r):node('-',node('num',1),node('step',up?l:r,up?r:l));
  }
  function sum(){let l=product();while(tokens[at]==='+'||tokens[at]==='-')l=node(tokens[at++],l,product());return l}
  function product(){let l=unary();while(tokens[at]==='*'||tokens[at]==='/')l=node(tokens[at++],l,unary());return l}
  function unary(){
    if(tokens[at]==='-'){at++;return node('neg',unary())}
    if(tokens[at]==='+'){at++;return unary()}
    return atom();
  }
  // What stands where only an operator, a comma or a bracket could.
  const stray=()=>tokens[at]==='^'?': there is no ^, a power is pow(u,v)':/^[=!?:&|%]$/.test(tokens[at]||'')?': there are no conditions, only + - * /, the functions and the comparisons < > <= >=, each worth 1 or 0; p?u:v is mix(v,u,p), "and" is *, a remainder is mod(u,v)':'';
  // The bracket opened at `open`, by a function or alone, must close here.
  function shut(open,name,count){
    if(tokens[at]===')'){at++;return}
    const from=(name?name+'(':'the bracket')+' opened at character '+(found[open].index+1)+' ("'+source.slice(found[open].index,found[open].index+24)+'")';
    if(tokens[at]===','&&!name)throw Error('Expected ) near , '+where(at)+': '+from+' holds one value, a comma belongs only between the arguments of a function');
    throw Error('Expected ) near '+shown(at)+' '+where(at)+(stray()||': '+from+' is not closed'+(name?'; so far it has '+count+' of '+wants(name):'')));
  }
  function atom(){
    const open=at,token=tokens[at++];
    if(token==='('){const v=whole();shut(open);return v}
    if(/^[\d.]/.test(token||'')){const n=Number(token);if(!Number.isFinite(n))throw Error('Bad number '+token.slice(0,24)+' '+where(open));return node('num',n)}
    const name=token?.toLowerCase();
    if(names.has(name)&&tokens[at]!=='(')return node('var',name);
    if(!/^[a-z_]/.test(name||''))throw Error('Expected a value near '+shown(open)+' '+where(open));
    if(!Object.hasOwn(arity,name))throw Error('Unknown name '+shown(open)+' '+where(open)+(/^[xyzc]$/.test(name)?': an expression cannot use another one, write it out':'')+'. Allowed: '+allowed);
    if(tokens[at]!=='(')throw Error('Expected ( after '+name+' '+where(at));
    at++;
    if(tokens[at]===')')throw Error('Wrong arguments for '+name+' '+where(open)+': it takes '+wants(name)+', here it has none');
    const args=[whole()];
    while(tokens[at]===','){at++;args.push(whole())}
    shut(open,name,args.length);
    if(!fits(name,args.length))throw Error('Wrong arguments for '+name+' '+where(open)+': it takes '+wants(name)+', here it has '+args.length+' and closes at character '+(found[at-1].index+1));
    if(name==='min'||name==='max')return args.reduce((l,r)=>node(name,l,r));
    return node(name,...args);
  }
  const tree=whole();
  if(at!==tokens.length)throw Error('Unexpected '+shown(at)+' '+where(at)+(stray()||(tokens[at]===')'?': one ) too many':'')));
  return tree;
}
// Safe variants: no NaN from negative powers, logarithms or division by zero.
const helpers=`float sPow(float x,float y){float r=pow(max(abs(x),1e-6),y);return x<0.&&mod(floor(y+.5),2.)==1.&&abs(y-floor(y+.5))<1e-4?-r:r;}
float sDiv(float x,float y){return x/(abs(y)<1e-5?(y<0.?-1e-5:1e-5):y);}`;
const plain=v=>{const s=String(v);return /[.e]/.test(s)?s:s+'.'};
function glsl(n){
  const [op,x,y,z]=n;
  switch(op){
    case 'num':return plain(x);
    case 'var':return x==='pi'?'3.14159265':x;
    case 'neg':return '(-'+glsl(x)+')';
    case '+':case '-':case '*':return '('+glsl(x)+op+glsl(y)+')';
    case '/':return 'sDiv('+glsl(x)+','+glsl(y)+')';
    case 'pow':return 'sPow('+glsl(x)+','+glsl(y)+')';
    case 'sqrt':return 'sqrt(abs('+glsl(x)+'))';
    case 'log':return 'log(max(abs('+glsl(x)+'),1e-6))';
    case 'exp':return 'exp(clamp('+glsl(x)+',-60.,20.))';
    case 'mod':return 'mod('+glsl(x)+',max(abs('+glsl(y)+'),1e-5))';
    default:return more[op]?more[op][0](glsl(x)):op+'('+n.slice(1).map(glsl).join(',')+')';
  }
}
function value(n,v){
  const [op]=n,g=i=>value(n[i],v);
  switch(op){
    case 'num':return n[1];
    case 'var':return n[1]==='pi'?Math.PI:v[n[1]];
    case 'neg':return -g(1);
    case '+':return g(1)+g(2);case '-':return g(1)-g(2);case '*':return g(1)*g(2);
    case '/':{const d=g(2);return g(1)/(Math.abs(d)<1e-5?(d<0?-1e-5:1e-5):d)}
    case 'pow':{const x=g(1),y=g(2),r=Math.max(Math.abs(x),1e-6)**y;return x<0&&Number.isInteger(y)&&y%2?-r:r}
    case 'sqrt':return Math.sqrt(Math.abs(g(1)));
    case 'log':return Math.log(Math.max(Math.abs(g(1)),1e-6));
    case 'exp':return Math.exp(inside(g(1),-60,20));
    case 'mod':{const m=Math.max(Math.abs(g(2)),1e-5),x=g(1);return x-m*Math.floor(x/m)}
    case 'fract':{const x=g(1);return x-Math.floor(x)}
    case 'step':return g(2)<g(1)?0:1;
    case 'mix':{const x=g(1);return x+(g(2)-x)*g(3)}
    case 'clamp':return inside(g(1),g(2),g(3));
    case 'smoothstep':{const e=g(1),d=g(2)-e,u=inside((g(3)-e)/(d||1e-5),0,1);return u*u*(3-2*u)}
    case 'atan':return n.length===3?Math.atan2(g(1),g(2)):Math.atan(g(1));
    default:return more[op]?more[op][1](g(1)):Math[op](...n.slice(1).map(m=>value(m,v)));
  }
}
// A bar chart gives itself away: three or more upright bodies side by side, all standing on one line, each as wide at its
// flat top as at its foot, about equally wide, with clear gaps between them and different heights. Stairs have no gaps,
// columns are of one height, trees and people have no flat tops. Told of the whole shape: bars with something else beside
// or under them are not known here (the sculptor is told not to draw them).
function barred(trees){
  const pts=[];for(let i=0;i<10;i++)for(let j=0;j<160;j++){const at={a:(i+.5)/10,b:(j*.618034+.013)%1,t:1.7},p=trees.map(tree=>value(tree,at));if(p[3]>.05)pts.push(p)}
  if(pts.length<300)return false;
  const edge=(k,q)=>{const l=pts.map(p=>p[k]).sort((a,b)=>a-b);return l[Math.floor((l.length-1)*q)]},x0=edge(0,.002),x1=edge(0,.998),y0=edge(1,.002),y1=edge(1,.998),w=x1-x0,h=y1-y0;if(w<.02||h<.02)return false;
  const N=80,cells=Array.from({length:N},()=>[]);for(const p of pts)if(p[0]>=x0&&p[0]<=x1)cells[Math.min(N-1,Math.floor((p[0]-x0)/w*N))].push(p[1]);
  const bars=[];let run=null;cells.forEach((c,i)=>{if(c.length>1){(run??=(bars.push([]),bars.at(-1))).push(i)}else run=null});
  if(bars.length<3||bars.length>14)return false;
  const seen=bars.map(cols=>{const span=cs=>{const y=cs.flatMap(i=>cells[i]).sort((a,b)=>a-b);return [y[Math.floor(y.length*.02)],y[Math.floor(y.length*.98)]]},n=cols.length,third=Math.max(1,Math.floor(n/3)),[low,top]=span(cols),l=span(cols.slice(0,third))[1],r=span(cols.slice(-third))[1];return {n,low,top,flat:Math.abs(l-top)<.06*h&&Math.abs(r-top)<.06*h}});
  const heights=seen.map(b=>b.top-b.low),mean=seen.reduce((s,b)=>s+b.n,0)/seen.length;
  return seen.every(b=>b.flat&&Math.abs(b.low-seen[0].low)<.05*h&&b.n>.6*mean&&b.n<1.6*mean)&&Math.max(...heights)>1.25*Math.min(...heights);
}
// Accept a shape only if it is finite, has extent and moves calmly. The frame
// around it is measured, so a model never has to get the scale right.
function shape(raw){
  if(!raw||typeof raw!=='object')throw Error('There is no JSON object with x, y, z and c');
  // Every expression is read before any is refused: the answer is mended once, so all its faults are told together.
  const faults=[],trees=['x','y','z','c'].map(k=>{try{return parse(raw[k])}catch(error){faults.push('"'+k+'": '+error.message)}});
  if(faults.length)throw Error(faults.join('. '));
  const axes=[[],[],[]],light=[];let lit=0,count=0,travel=0;
  for(let i=0;i<14;i++)for(let j=0;j<60;j++){
    const at={a:(i+.5)/14,b:(j*.618034+.013)%1,t:1.1+((i*5+j)%9)*1.37};
    const p=trees.map(tree=>value(tree,at));
    if(!p.every(Number.isFinite))throw Error('The shape is not finite');
    for(let k=0;k<3;k++)axes[k].push(p[k]);
    if(i%4===0&&j%6===0)travel=Math.max(travel,Math.hypot(...trees.slice(0,3).map((tree,k)=>value(tree,{...at,t:at.t+.1})-p[k])));
    lit+=p[3]>.02;count++;if(p[3]>.02)light.push(Math.min(p[3],1));
  }
  if(lit<count*.1)throw Error('The shape is dark');
  if(barred(trees))throw Object.assign(Error('It is a bar chart: bodies of different heights in a row on one line, with no names and no numbers. A form never imitates a chart. Sculpt the thing itself, or decline with {"none":"why"}'),{chart:true});
  const box=axes.map(list=>{list.sort((x,y)=>x-y);return [list[Math.floor(list.length*.008)],list[Math.floor(list.length*.992)]]});
  const size=box.map(([l,h])=>h-l);
  if(Math.max(size[0],size[1])<.02)throw Error('The shape has no size');
  const scale=Math.min(2.5/Math.max(size[0],.01),1.7/Math.max(size[1],.01),2/Math.max(size[2],.01));
  light.sort((x,y)=>x-y);
  const top=light[Math.floor(light.length*.9)]||1;
  return {gain:Math.min(2.6,Math.max(.8,.92/top)),glsl:trees.map(glsl),centre:box.map(([l,h])=>(l+h)/2),scale,aspect:size[0]/Math.max(size[1],.01),
    tempo:travel*scale>.35?.35/(travel*scale):1};
}
export {parse,glsl,value,shape,barred,helpers};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='shape',kind='model',calls={shape};
export const declares=[];
