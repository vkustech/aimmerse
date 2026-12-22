// The command line: options first, and whatever follows them is a prompt, the
// first thing said to the channel, word for word.
//   aimmerse --llm=claude --fresh how does quicksort work
// The prompt begins at the first word that is not an option or an option's
// value, or after a bare `--`. From there on nothing is read as an option, so a
// prompt may hold dashes, numbers below zero and quotes of its own.
function split(argv,options){
  const short=new Map(Object.entries(options).filter(([,o])=>o.short).map(([name,o])=>[o.short,name]));
  let i=0;
  for(;i<argv.length;i++){
    const a=argv[i];
    if(a==='--')return {head:argv.slice(0,i),prompt:argv.slice(i+1).join(' ').trim()};
    if(!a.startsWith('-')||a==='-')break;
    // An option that takes a value written apart from it takes the next word too.
    const name=a.startsWith('--')?a.slice(2).split('=')[0].replace(/^no-/,''):short.get(a.slice(-1));
    if(options[name]?.type==='string'&&!a.includes('=')&&!(a.startsWith('-')&&!a.startsWith('--')&&a.length>2))i++;
  }
  return {head:argv.slice(0,i),prompt:argv.slice(i).join(' ').trim()};
}
export {split};
