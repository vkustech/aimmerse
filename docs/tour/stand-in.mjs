// A writer that needs no model: a small endpoint that speaks the OpenAI chat API (aimmerse --api <url>) and answers each
// part of the product with the prepared lines of scenes.mjs. The parts are told apart by the first words of their
// instructions. What it has no answer for it leaves empty, and the product goes on without it.
import http from 'node:http';
import {chapters as tour} from './scenes.mjs';
import {frame} from './forms.mjs';
// first: how the writer sets the screen before anything was asked; with it, it thinks on where it has nothing to say, and
// the page does not tell that it is silent (the recording of README.md). solid: the form it builds when one is asked for
// and the scene that asks has none of its own (form, in scenes.mjs).
export function standIn({log=()=>{},chapters=tour,first,solid=frame}={}){
  let set=false;
  const scenes=chapters.flatMap(c=>c.scenes),offered=new Set(),given=new Set(),asked=new Set(),done=new Set(),lines=v=>v.map(x=>JSON.stringify(x)).join('\n')+'\n';
  const sceneOf=focus=>scenes.find(s=>s.step.focus===focus);
  // The chapter is the last one whose line stands in the request: a request also tells what was said before. A line may stand
  // there quoted within a sentence; an answer to a look-up that names no line goes on with the chapter begun last.
  const told=t=>chapters.findLast(c=>{const line=JSON.stringify(c.line);return t.includes(line)||t.includes(JSON.stringify(line).slice(1,-1))});
  // One answer for each chapter: its scenes in order. One that needs a look-up first is written once that has come back.
  function hand(said,all){
    const chapter=told(said)||told(all)||[...given].at(-1);if(!chapter)return '';
    const out=[];if(!given.has(chapter)){given.add(chapter);out.push({wants:chapter.line,see:chapter.scenes[0].step.see||'river of light',subject:'aimmerse'})}
    const id=/"id":"(\w+)"/.exec(said)?.[1];
    for(const s of chapter.scenes){
      if(done.has(s))continue;
      if(s.need&&!asked.has(s)){asked.add(s);out.push({need:s.need});return lines(out)}
      done.add(s);out.push(s.need?.data?{...s.step,fig:{...s.step.fig,data:/"data":"(\w+)"/.exec(said)?.[1]||id||'d1'}}:s.step);
    }
    return lines(out);
  }
  function eye(said){
    let q;try{q=JSON.parse(said)}catch{return ''}
    const s=scenes.find(s=>s.step.say===q.sentence),want=s?.eye&&(s.step.versus?.see===q.subject?{...s.eye,take:s.eye.second,core:s.eye.core2||s.eye.core||[500,480]}:s.eye);if(!want)return '';
    // Several rules are tried in their order: what the free sources answer changes from one hour to the next.
    const pick=[].concat(want.take).reduce((found,rule)=>found||q.titles.findIndex(t=>rule.test(t)&&!/\b(NC|ND)\b/.test(t))+1,0);
    log('eye',s.step.focus,'picks',pick,'of',q.titles.join(' | '));
    const {take,second,core2,...rest}=want;return lines([{pick,shows:'yes',core:[500,480],part:null,ground:'own',tour:[],marks:[],true:'unclear',...rest}]);
  }
  // Mind plans nothing: the tour is written. It is asked often, and while a scene stands it offers that scene's ways onward.
  function mind(said){
    let q;try{q=JSON.parse(said)}catch{return ''}
    const s=sceneOf(q.onScreenNow?.focus);if(!s?.links||offered.has(s))return '';
    offered.add(s);return lines(s.links.map(([label,means])=>({offer:{label,means}})));
  }
  function answer(system,said,all){
    if(/You are the HAND/.test(system))return hand(said,all);
    if(/You are the MIND/.test(system))return mind(said);
    if(/^You are the EYE/.test(system))return eye(said);
    if(/^You build one solid thing/.test(system))return JSON.stringify(scenes.find(s=>s.form&&said.includes('Build: '+s.step.solid+'\n'))?.form||solid);
    return '';
  }
  const server=http.createServer(async(q,r)=>{
    if(q.url.endsWith('/models'))return r.writeHead(200,{'Content-Type':'application/json'}).end('{"data":[{"id":"tour"}]}');
    let body='';for await(const part of q)body+=part;
    const {messages}=JSON.parse(body),words=m=>typeof m.content==='string'?m.content:m.content.filter(p=>p.type==='text').map(p=>p.text).join('\n');
    const system=words(messages[0]),said=words(messages.at(-1));let out=answer(system,said,messages.map(words).join('\n'));
    if(first&&!out&&!/^You are the EYE/.test(system)){if(set)return;set=true;out=JSON.stringify(first)+'\n'}
    log(system.slice(0,60).replace(/\s+/g,' '),'<',said.slice(0,1500),'>',out.slice(0,300));
    r.writeHead(200,{'Content-Type':'text/event-stream'});
    r.end('data: '+JSON.stringify({choices:[{delta:{content:out}}]})+'\n\ndata: [DONE]\n\n');
  });
  return new Promise(ready=>server.listen(0,'127.0.0.1',()=>ready({url:'http://127.0.0.1:'+server.address().port+'/v1',close:()=>{server.closeAllConnections();server.close()}})));
}
