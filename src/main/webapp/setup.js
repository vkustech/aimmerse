'use strict';
// The owner's settings, behind three dots in the corner: how the screen looks,
// who writes, what this run has cost, what is kept on this computer. They are
// written on a sheet that the stage itself lays over the scene from the right
// (stage.sheet): this file only sets the words on it. Everything about the flow
// itself is said in the line.
function makeSetup(dots,panel,{say,language,choose=()=>{},onShown=()=>{},tiles=()=>({})}){
  const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const button=(cls,text,press)=>{const b=node('button',cls,text);b.type='button';b.onclick=e=>{e.stopPropagation();press(b)};return b};
  let state=null,timer=null,asking=null,all=false,saved=null,saving=false,failed=false;
  const send=body=>fetch('setup',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined).then(r=>r.ok?r.json():Promise.reject(Error(r.status))).then(s=>{state=s;draw();return s}).catch(()=>{});
  const many=n=>new Intl.NumberFormat(language(),{notation:'compact',maximumFractionDigits:1}).format(n);
  // A number and its unit never part at the end of a line.
  const size=b=>b<1e6?many(Math.round(b/1e3))+'\u00a0'+say().kb:new Intl.NumberFormat(language(),{maximumFractionDigits:b<1e8?1:0}).format(b/1e6)+'\u00a0'+say().mb;
  function draw(){
    if(!state||panel.hidden)return;
    // What the owner is typing or about to confirm is not redrawn under their hands.
    if(panel.contains(document.activeElement)&&document.activeElement.tagName==='INPUT'||asking)return;
    const w=say(),parts=[];
    const head=node('header','');head.append(node('h2','',w.setup));parts.push(head);
    // One row of the sheet: its name, and beside it what belongs to it.
    const group=(title,...rows)=>{const g=node('section',''),body=node('div','');body.append(...rows.filter(Boolean));g.append(node('h3','',title),body);parts.push(g)};
    // A thin line that fills as far as a share goes.
    const meter=share=>{const m=node('i','meter');m.style.setProperty('--v',Math.max(0,Math.min(1,share)).toFixed(3));return m};
    // The screen: dark or light, and how large its words are.
    const tones=node('p','pick');for(const t of ['dark','light']){const b=button('',w[t],()=>send({theme:t}));b.ariaPressed=String(state.look.theme===t);tones.append(b)}
    const text=node('p','row size');text.append(node('span','',w.textSize),button('step','−',()=>send({textSize:Math.round((state.look.textSize-.1)*10)/10})),node('b','',w.percent(Math.round(state.look.textSize*100))),button('step','+',()=>send({textSize:Math.round((state.look.textSize+.1)*10)/10})));
    text.children[1].ariaLabel=w.smaller;text.children[3].ariaLabel=w.larger;
    // The language of the page's own words, by its two letters: those of this browser first. Its whole name, in itself, is
    // what is read aloud and shown under the pointer.
    const names=node('p','pick language');names.setAttribute('role','group');names.ariaLabel=w.language;
    for(const l of self.flowChoice(Object.keys(self.flowLanguages))){const b=button('',l.toUpperCase(),()=>{choose(l);send({language:l})});b.lang=l;b.ariaLabel=b.title=self.flowLanguages[l].name;b.ariaPressed=String(l===language());names.append(b)}
    // Motion: as it was made to move, or kept still. It begins as the system asks.
    const moves=node('p','pick');for(const [k,v] of [['moving','full'],['calming','calm']]){const b=button('',w[k],()=>{flowCalm.choose(v);draw?.()});b.ariaPressed=String(flowCalm.matches===(v==='calm'));moves.append(b)}
    group(w.screen,tones,text,moves);group(w.language,names);
    // Who writes and who looks: any model the owner's account offers, by its id.
    const model=(label,key,now,list)=>{
      const row=node('label','row model '+key),field=node('input','');field.value=now;field.spellcheck=false;field.autocomplete='off';field.setAttribute('list','setup-'+key);
      const known=node('datalist','');known.id='setup-'+key;for(const id of list)known.append(Object.assign(node('option',''),{value:id}));
      field.onchange=()=>{const v=field.value.trim(),was=state.models[key];if(v&&v!==was)send({[key]:v});else field.value=was};
      field.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')field.blur();if(e.key==='Escape'){field.value=state.models[key];field.blur()}};
      row.append(node('span','',label),field,known);return row;
    };
    group(w.modelsTitle+w.comma+state.llm,model(w.writes,'writer',state.models.writer,state.models.writers),model(w.looks,'eye',state.models.eye,state.models.eyes));
    // What this run has asked of the models so far: three numbers, and how the words divide between who writes and who looks.
    if(state.usage){
      const u=state.usage,mins=Math.max(1,Math.round((Date.now()-u.since)/60000)),stats=node('p','stats');
      for(const [value,label] of [[many(u.calls),w.asked],[many(u.input),w.tokensIn],[many(u.output),w.tokensOut]]){const cell=node('span','');cell.append(node('b','',value),node('small','',label));stats.append(cell)}
      const all=u.input+u.output,mine=u.writers.input+u.writers.output,share=all?mine/all:0;
      const legend=node('p','legend');legend.append(node('span','writer',w.writes.toLocaleLowerCase(language())+' '+w.percent(Math.round(share*100))),node('span','eye',w.looks.toLocaleLowerCase(language())+' '+w.percent(Math.round((all?1-share:0)*100))));
      group(w.run+w.comma+w.minutes(mins),stats,all?meter(share):null,all?legend:null);
    }
    // What is kept here so that nothing is fetched twice, against the room it may take. Emptying asks once more.
    const {pictures,maps,journeys,mechanisms}=state.cache,most=Math.max(5e8,...[pictures,maps,journeys,mechanisms].map(c=>c?.bytes||0)),kept=(label,key,c)=>{
      const row=node('p','row');row.append(node('span','',label),node('b','',c.files?size(c.bytes):w.nothing));
      if(c.files)row.append(button('empty',w.empty,b=>{
        if(asking!==key){asking=key;b.textContent=w.sure;b.classList.add('sure');setTimeout(()=>{if(asking===key){asking=null;draw()}},4000);return}
        asking=null;send({clear:key});
      }));
      return [row,meter(c.bytes/most)];
    };
    group(w.kept,...kept(w.picturesKept,'pictures',pictures),...kept(w.mapsKept,'maps',maps),...(journeys?kept(w.journeysKept,'journeys',journeys):[]),...(mechanisms?kept(w.machinesKept,'mechanisms',mechanisms):[]));
    // What the stream remembers of the viewer: its subjects, the strongest first, each with a thin line as long as the
    // interest is strong. Any of them can be forgotten, and the remembering itself can be turned off; what is there then
    // stays, dimmed, and is not used.
    if(state.interests?.allowed){
      const {on,subjects:known=[]}=state.interests,FEW=8,shown=all?known:known.slice(0,known.length>FEW+1?FEW:FEW+1),choice=node('p','row remember'),pick=node('span','pick');pick.setAttribute('role','group');pick.ariaLabel=w.remembering;
      for(const v of [true,false]){const b=button('',v?w.on:w.off,()=>{if(v!==on)send({remember:v})});b.ariaPressed=String(v===on);pick.append(b)}
      choice.append(node('span','',w.remembering),pick);
      const list=node('ul','subjects'+(on?'':' resting'));
      for(const s of shown){
        const row=node('li',''),line=meter({strong:1,some:.55,faint:.2}[s.strength]??.2);line.setAttribute('role','img');line.ariaLabel=({strong:w.strong,some:w.some})[s.strength]||w.faint;line.title=line.ariaLabel;
        const drop=button('empty',w.forget,()=>send({forget:s.subject}));drop.ariaLabel=w.labelled(w.forget,s.subject);
        const name=node('span','',s.subject);name.dir='auto';row.append(name,line,drop);list.append(row);
      }
      const foot=node('p','row');if(shown.length<known.length)foot.append(button('rest',w.interestsMore(known.length-shown.length),()=>{all=true;draw()}));
      if(known.length)foot.append(button('empty every',w.forgetAll,b=>{
        if(asking!=='interests'){asking='interests';b.textContent=w.sure;b.classList.add('sure');setTimeout(()=>{if(asking==='interests'){asking=null;draw()}},4000);return}
        asking=null;send({clear:'interests'});
      }));
      group(w.interests,node('p','fact dim',w.interestsAbout),choice,on?null:node('p','fact dim off',w.interestsOff),known.length?list:node('p','fact dim',w.interestsNone),known.length?foot:null);
    }
    // What has been seen in this run can be kept as a page that plays by itself, to send to someone.
    {
      const row=node('p','row keep');
      if(saved)row.append(node('span','',w.journeySaved(saved.scenes,size(saved.bytes))),Object.assign(node('a','empty',w.journeyOpen),{href:'journey/'+saved.name,target:'_blank',rel:'noreferrer'}),
        // The same page as a file of the viewer's own: the server puts it into their Downloads folder itself, as a
        // browser download would write this server's address into the file's metadata.
        button('empty down',w.journeyDownload,()=>{
          fetch('journey/keep',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:saved.name})}).then(r=>r.ok?r.json():Promise.reject(Error(r.status))).then(k=>{saved.kept=k.file;saved.stuck=false},()=>{saved.stuck=true}).finally(draw);
        }));
      else row.append(node('span','',w.journeyAbout),button('empty',saving?w.journeySaving:w.journeySave,()=>{
        if(saving)return;saving=true;draw();
        fetch('journey',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({language:language(),tiles:tiles()})}).then(r=>r.ok?r.json():Promise.reject(Error(r.status))).then(s=>{saved=s},()=>{failed=true}).finally(()=>{saving=false;draw()});
      }));
      group(w.journey,row,saved?node('p','fact dim',saved.kept?w.journeyKept(saved.kept):saved.file):failed?node('p','fact dim',w.journeyNone):null,saved?.stuck?node('p','fact dim',w.journeyNotKept):null,saved?.lost?.length?node('p','fact dim',w.journeyLost(saved.lost.length)):null);
    }
    const foot=node('footer','');foot.append(node('span','','aimmerse '+state.version),node('span','',state.cache.folder));parts.push(foot);
    parts.forEach((p,i)=>p.style.setProperty('--i',i));
    // The sheet is written anew every few seconds: whoever goes by keys stays where they stood.
    const stops=()=>[...panel.querySelectorAll('button,a,input')],stood=stops().indexOf(document.activeElement),keyed=stood>=0&&document.activeElement.matches(':focus-visible');
    panel.replaceChildren(...parts);
    if(stood>=0)stops()[stood]?.focus({preventScroll:true,focusVisible:keyed});
  }
  function open(){
    panel.hidden=false;dots.ariaExpanded='true';document.body.classList.add('setting');saved=null;failed=false;all=false;
    // Its parts arrive once, when it opens; what is refreshed later simply stands.
    panel.classList.add('fresh');clearTimeout(open.settled);open.settled=setTimeout(()=>panel.classList.remove('fresh'),1600);send();onShown(true);
    clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)send()},5000);
  }
  function close(){if(panel.hidden)return;const inside=panel.contains(document.activeElement);panel.hidden=true;dots.ariaExpanded='false';document.body.classList.remove('setting');clearInterval(timer);timer=null;asking=null;onShown(false);if(inside)dots.focus()}
  dots.onclick=e=>{e.stopPropagation();panel.hidden?open():close()};
  for(const name of ['pointerdown','click','dblclick','wheel'])panel.addEventListener(name,e=>e.stopPropagation());
  // A press anywhere on the scene beside the sheet puts it away, and so does Escape.
  addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&e.target!==dots&&!dots.contains(e.target))close()},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&document.activeElement?.tagName!=='INPUT'){e.stopPropagation();close()}},true);
  return {open,close,speak(){dots.ariaLabel=dots.title=say().setup;draw()},get shown(){return !panel.hidden},get state(){return state}};
}
