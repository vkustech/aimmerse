// Models describe geometry as four scalar expressions of (a, b, t). They are
// parsed here into a tree and re-emitted, so no model text ever reaches the GPU
// compiler or the JavaScript engine.
const arity={sin:1,cos:1,tan:1,abs:1,sqrt:1,exp:1,log:1,fract:1,floor:1,sign:1,pow:2,mod:2,step:2,min:2,max:2,mix:3,smoothstep:3,clamp:3,atan:0};
const names=new Set(['a','b','t','pi']);
function parse(source,limit=1400){
  if(typeof source!=='string'||source.length>6000)throw Error('An expression is too long');
  const tokens=source.match(/\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|[a-zA-Z_]\w*|\S/g)||[];
  let at=0,nodes=0;
  const node=(...n)=>{if(++nodes>limit)throw Error('An expression is too complex');return n};
  const take=want=>{if(tokens[at]!==want)throw Error('Expected '+want+' near '+(tokens[at]??'the end'));at++};
  function sum(){let l=product();while(tokens[at]==='+'||tokens[at]==='-')l=node(tokens[at++],l,product());return l}
  function product(){let l=unary();while(tokens[at]==='*'||tokens[at]==='/')l=node(tokens[at++],l,unary());return l}
  function unary(){
    if(tokens[at]==='-'){at++;return node('neg',unary())}
    if(tokens[at]==='+'){at++;return unary()}
    return atom();
  }
  function atom(){
    const token=tokens[at++];
    if(token==='('){const v=sum();take(')');return v}
    if(/^[\d.]/.test(token||'')){const n=Number(token);if(!Number.isFinite(n))throw Error('Bad number '+token);return node('num',n)}
    const name=token?.toLowerCase();
    if(names.has(name)&&tokens[at]!=='(')return node('var',name);
    if(!Object.hasOwn(arity,name||''))throw Error('Unknown name '+token);
    take('(');
    const args=[sum()];
    while(tokens[at]===','){at++;args.push(sum())}
    take(')');
    if(name==='atan'?args.length>2:(name==='min'||name==='max')?args.length<2:args.length!==arity[name])throw Error('Wrong arguments for '+name);
    if(name==='min'||name==='max')return args.reduce((l,r)=>node(name,l,r));
    return node(name,...args);
  }
  const tree=sum();
  if(at!==tokens.length)throw Error('Unexpected '+tokens[at]);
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
    default:return op+'('+n.slice(1).map(glsl).join(',')+')';
  }
}
const clamp=(v,a,b)=>Math.min(Math.max(v,a),b);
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
    case 'exp':return Math.exp(clamp(g(1),-60,20));
    case 'mod':{const m=Math.max(Math.abs(g(2)),1e-5),x=g(1);return x-m*Math.floor(x/m)}
    case 'fract':{const x=g(1);return x-Math.floor(x)}
    case 'step':return g(2)<g(1)?0:1;
    case 'mix':{const x=g(1);return x+(g(2)-x)*g(3)}
    case 'clamp':return clamp(g(1),g(2),g(3));
    case 'smoothstep':{const e=g(1),d=g(2)-e,u=clamp((g(3)-e)/(d||1e-5),0,1);return u*u*(3-2*u)}
    case 'atan':return n.length===3?Math.atan2(g(1),g(2)):Math.atan(g(1));
    default:return Math[op](...n.slice(1).map(m=>value(m,v)));
  }
}
// Accept a shape only if it is finite, has extent and moves calmly. The frame
// around it is measured, so a model never has to get the scale right.
function shape(raw){
  const trees=['x','y','z','c'].map(k=>parse(raw?.[k]));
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
  const box=axes.map(list=>{list.sort((x,y)=>x-y);return [list[Math.floor(list.length*.008)],list[Math.floor(list.length*.992)]]});
  const size=box.map(([l,h])=>h-l);
  if(Math.max(size[0],size[1])<.02)throw Error('The shape has no size');
  const scale=Math.min(2.5/Math.max(size[0],.01),1.7/Math.max(size[1],.01),2/Math.max(size[2],.01));
  light.sort((x,y)=>x-y);
  const top=light[Math.floor(light.length*.9)]||1;
  return {gain:Math.min(2.6,Math.max(.8,.92/top)),glsl:trees.map(glsl),centre:box.map(([l,h])=>(l+h)/2),scale,aspect:size[0]/Math.max(size[1],.01),
    tempo:travel*scale>.35?.35/(travel*scale):1};
}
export {parse,glsl,value,shape,helpers};
// What this driver is to its extension: its id, its kind and its calls, and that it declares no outside address.
export const id='shape',kind='model',calls={shape};
export const declares=[];
