// A clock that runs ahead, for tests whose subject is not pacing: the library spaces its questions, rests after a busy
// answer and spreads a minute, all by setTimeout and Date, and here those minutes pass in milliseconds. In the order they
// would really pass: between two small steps everything that can go on without waiting does.
import {mock} from 'node:test';
const immediately=()=>new Promise(r=>setImmediate(r)),STEP=20;
// Time never goes back within a file: what the library has written down of one test (when it asked, how long to rest) lies
// before the next one begins.
let last=0;
export async function quick(run){
  mock.timers.enable({apis:['setTimeout','Date'],now:Math.max(Date.now(),last)});
  const step=async()=>{for(let i=0;i<3;i++)await immediately();mock.timers.tick(STEP)};
  try{
    let over=false;const done=(async()=>run())().finally(()=>{over=true});done.catch(()=>{});
    while(!over)await step();
    // The pause after the last question ends too, or its line would stand still for the next test.
    for(let t=0;t<2000;t+=STEP)await step();
    return await done;
  }finally{last=Date.now();mock.timers.reset()}
}
// AbortSignal.timeout goes by the real clock, whatever is mocked: a limit that a test sets in this one is made here.
export const within=ms=>{const c=new AbortController();setTimeout(()=>c.abort(new DOMException('Not within '+ms+' ms','TimeoutError')),ms);return c.signal};
