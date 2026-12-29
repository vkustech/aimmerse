'use strict';
// Everything readable is real text in the page, placed by the moving picture.
function makeWords(host,stage,{onForm,onUp,onOpen,format,money,onDoor,onThing,onTake,onView,onReel=()=>{},onOffer=()=>{},onFrame=()=>{},onDial=()=>{},onPlace=()=>{},sheet,say,edited=()=>false}){
  let leaf,pins=[],board,card,sheetOf,tipBox,hair,curtain,figTags=[];
  // In a saved journey nobody is there to answer a dial: it shows the value it had and takes none.
  const replay=!!self.FLOW_JOURNEY;
  // Whatever is written reads in its own direction, right to left too; the layout stays as it is.
  const node=(tag,name,text)=>{const n=document.createElement(tag);n.className=name;if(text!==undefined){flowLay(n,text);n.dir='auto'}return n};
  // The name on a mark: a short one is never parted.
  const title=text=>{const b=flowName(node('b',''),text);b.dir='auto';return b};
  const link=(text,href)=>{const a=node('a','',text);a.href=href;a.target='_blank';a.rel='noreferrer';return a};
  // A sentence (not a card, which keeps its own place) stands on its last line: a credit, a note or a button that comes
  // under it would lift it all in one frame. It glides to its new place instead.
  const still=self.flowCalm;
  const glide=new ResizeObserver(all=>{for(const {target:n} of all){
    const top=n.offsetTop,by=n.top===undefined?0:n.top-top;n.top=top;
    if(Math.abs(by)>1&&!n.classList.contains('gone')&&!still.matches)n.animate([{translate:'0 '+by+'px'},{translate:'0 0'}],{duration:900,easing:'cubic-bezier(.35,0,.15,1)',composite:'add'});
    if(n.matches('.listed,.coded'))requestAnimationFrame(()=>fit(n));
  }});
  const stand=()=>{leaf.top=undefined;glide.observe(leaf)};
  // A sentence with a long list or code under it grows away from its edge; it is held inside the window, whatever the
  // text size: first the rows come closer, then a long list takes two columns, then all of it gets smaller (never under
  // seven tenths), and only then the list scrolls by itself, so the sentence always stays whole.
  let probe;
  // No sentence takes more than five lines: a longer one is set smaller, in the same width.
  function few(n){
    if(!n?.isConnected||n.classList.contains('gone')||n.matches('.sheet,.quiet'))return;
    n.style.removeProperty('font-size');n.style.removeProperty('max-width');
    const words=[...n.querySelectorAll('.line .w')],lines=()=>new Set(words.map(w=>w.offsetTop)).size;
    if(lines()<6)return;
    const c=getComputedStyle(n),size=parseFloat(c.fontSize);n.style.maxWidth=c.maxWidth;
    for(let k=.93;k>.5&&lines()>5;k*=.93)n.style.fontSize=(size*k).toFixed(1)+'px';
  }
  // What should stay on one line and has no room there takes its lines like any other words.
  function part(n){
    const all=[...n?.querySelectorAll('.line .whole')||[]];for(const g of all)g.classList.remove('long');
    for(const g of all)if(new Set([...g.querySelectorAll('.w')].map(w=>w.offsetTop)).size>1)g.classList.add('long');
  }
  function fit(n){
    if(n?.isConnected&&!n.classList.contains('gone')&&!n.matches('.sheet')){n.classList.remove('fit-1','fit-2','fit-3','fit-4');n.style.removeProperty('--fit');n.style.removeProperty('--room')}
    few(n);if(n?.isConnected&&!n.classList.contains('gone'))part(n);
    if(!n?.isConnected||n.classList.contains('gone')||n.classList.contains('sheet')||!n.matches('.listed,.coded'))return;
    if(!probe){probe=node('i','fit-probe');host.append(probe)}
    const atTop=document.documentElement.dataset.place==='top',y=host.getBoundingClientRect().top+n.offsetTop;
    const room=atTop?innerHeight-probe.offsetHeight-8-y:y+n.offsetHeight-probe.offsetTop-8,fits=()=>n.offsetHeight<=room;
    const steps=[()=>n.classList.add('fit-1'),
      ()=>{if(n.querySelectorAll('.list>li').length<6||innerWidth<900)return false;n.style.removeProperty('max-width');n.classList.add('fit-2')},
      ()=>{n.classList.add('fit-3');for(let i=0,f=1;i<2&&!fits()&&f>.7;i++){f=Math.max(.7,f*room/n.offsetHeight);n.style.setProperty('--fit',f.toFixed(3))}},
      ()=>{const list=n.querySelector('.list,.code');if(!list)return false;n.classList.add('fit-4');n.style.setProperty('--room',Math.max(48,Math.floor(room-(n.offsetHeight-list.offsetHeight)))+'px')}];
    for(const step of steps){if(fits())break;step()}
    n.top=n.offsetTop;
  }
  // Another size of window: the sentence takes its new place at once, without gliding, and a name that was in the way
  // for the one frame between does not rest for it.
  let refitted=-1e4;addEventListener('resize',()=>{refitted=performance.now();if(leaf)leaf.top=undefined;fit(leaf)});
  // Words go the way they came: one after another, each from how it looks now, by opacity and a small rise, and the rows
  // under them with them. All of it is over in 420 ms: before any next sentence begins (450 ms at the soonest, main.js).
  function dissolve(n){
    glide.unobserve(n);if(still.matches||n.matches('.sheet'))return;
    const words=[...n.querySelectorAll('.line .w')],rows=[...n.children].filter(k=>!k.matches('.line,.ghost')),now=k=>{const c=getComputedStyle(k);return {opacity:c.opacity,transform:c.transform}};
    const from=words.map(now),had=rows.map(k=>({opacity:now(k).opacity})),step=Math.min(14,140/words.length);
    words.forEach((w,i)=>w.animate([from[i],{opacity:0,transform:'translateY(-.3em)'}],{duration:280,delay:i*step,easing:'ease-in',fill:'both'}));
    rows.forEach((k,i)=>k.animate([had[i],{opacity:0}],{duration:280,easing:'ease-in',fill:'both'}));
  }
  // What leaves keeps its place, size and colours, its shade too, whatever the next scene's layout and ground are.
  function freeze(n){
    if(n.classList.contains('sheet'))return;
    const r=n.getBoundingClientRect(),h=host.getBoundingClientRect(),c=getComputedStyle(n);
    // Its rows too: they would else go over to the side of the next sentence.
    for(const q of [...n.children].map(k=>[k,getComputedStyle(k).justifyContent]))q[0].style.justifyContent=q[1];
    Object.assign(n.style,{left:(r.left-h.left)+'px',top:(r.top-h.top)+'px',right:'auto',bottom:'auto',translate:'none',width:Math.ceil(r.width+1)+'px',maxWidth:'none',fontSize:c.fontSize,textAlign:c.textAlign,color:c.color});
    for(const [k,v] of ['--ink','--dim','--rule','--halo','--accent','--accent-text'].map(k=>[k,c.getPropertyValue(k)]))if(v)n.style.setProperty(k,v);
  }
  function leave(){
    const old=leaf,gone=pins;leaf=null;card=null;pins=[];figTags=[];tip();
    if(curtain){const c=curtain.node;curtain=null;c.classList.add('gone');setTimeout(()=>c.remove(),600)}
    if(sheetOf){const s=sheetOf;sheetOf=null;s.classList.remove('on');setTimeout(()=>s.remove(),500)}
    if(board){const b=board;board=null;b.classList.remove('on');setTimeout(()=>b.remove(),600)}
    if(old){old.inert=true;freeze(old);dissolve(old);old.classList.add('gone');setTimeout(()=>old.remove(),1150)}
    for(const p of gone){p.node.inert=true;p.node.classList.remove('on');setTimeout(()=>p.node.remove(),700)}
  }
  function pin(node,place,after=0,keep){host.append(node);pins.push({node,place,due:performance.now()+after,free:keep?.free,graph:keep?.graph,body:keep?.body,links:keep?.links||0,alt:keep?.alt});return node}
  function chart({kind,unit,items}){
    const n=items.length,high=kind==='share'?100:Math.max(...items.map(i=>i[1]))||1;
    if(kind==='bars'){
      const gap=Math.min(.46,1.5/n);
      items.forEach(([name,value],i)=>{
        const y=((n-1)/2-i)*gap-.04;
        pin(node('span','tag',name),()=>place(stage.onShape([-1.15,y+gap*.2+.012]),0,-1),300+i*160);
        pin(node('span','tag value',format(value)+(i===0?' '+unit:'')),()=>{
          const x=-1.15+2.3*value/high,inside=x>.55;
          return place(stage.onShape([x+(inside?-.03:.05),inside?y-gap*.2:y]),inside?-1:0,inside?.06:-.5)},600+i*160);
      });
    }else if(kind==='line'){
      const x0=items[0][0],x1=items[n-1][0],low=Math.min(0,...items.map(i=>i[1])),span=(high-low)||1;
      const at=([x,y])=>[((x-x0)/((x1-x0)||1)-.5)*2.3,-.72+(y-low)/span*1.34];
      const top=items.reduce((a,b)=>b[1]>a[1]?b:a),ends=new Set([items[0],items[n-1],top]);
      for(const item of ends){
        const [x,y]=at(item),edge=item===items[0]?0:item===items[n-1]?-1:-.5;
        pin(node('span','tag value',format(item[1])+(item===items[n-1]?' '+unit:'')),()=>place(stage.onShape([x,y+.05]),edge,-1),700);
        if(item!==top||item===items[0]||item===items[n-1])pin(node('span','tag',String(item[0])),()=>place(stage.onShape([x,-.79]),edge,0),500);
      }
    }else{
      const [name,value]=items[0];
      const tag=node('span','tag big',say.percent(format(value)));tag.append(node('small','',name));
      pin(tag,()=>innerWidth/innerHeight>1.25?place(stage.onShape([.46,.12]),0,-.5):place(stage.onShape([-.69,.86]),0,-1),500);
    }
  }
  // The controls of a place: where to look, and in what order.
  function controls(step){
    const {tabs,sorts}=step.place,view=step.at||(step.at={tab:0,sort:0});
    if(!board){board=node('nav','board');host.append(board);requestAnimationFrame(()=>board?.classList.add('on'))}
    board.replaceChildren();
    const row=(list,key,name)=>{
      if(list.length<2)return;
      const r=node('div',name);
      list.forEach((item,i)=>{
        const b=node('button','',item.label);b.type='button';b.ariaPressed=String(view[key]===i);
        b.onclick=e=>{e.stopPropagation();if(view[key]!==i){view[key]=i;view.page=1;controls(step);onView(step)}};
        r.append(b);
      });
      board.append(r);
    };
    row(tabs,'tab','tabs');row(sorts,'sort','sorts');
    if(step.place.pages&&step.things?.length>=grid().size){
      const more=node('button','more',say.more);more.type='button';
      more.onclick=e=>{e.stopPropagation();view.page=(view.page||1)+1;onView(step)};
      (board.lastChild||board).append(more);
    }
  }
  // Anchor shares are fractions of the label's own size.
  const place=(p,ax=0,ay=0)=>p&&[p[0],p[1],ax,ay];
  // What can be pressed but is no button by nature: the Tab key reaches it, and it says what it is.
  const pressable=n=>{n.tabIndex=0;n.setAttribute('role','button');return n};
  // The sentence for a screen reader: whole, once, in its own language. A sentence that comes back is said again only
  // if another was said between.
  const spoken=document.querySelector('#aloud p');
  const tongue=t=>self.flowTongue(t,document.documentElement.lang);
  const tongueOf=step=>/^[a-z]{2}$/.test(step.language||'')?step.language:tongue(step.say);
  function aloud(step){
    const said=[step.say,...(step.list?.rows||[]).map(r=>r.join(': '))].filter(Boolean).join('. ').replace(/([.!?…])\. /g,'$1 ');
    if(!spoken||!said||spoken.textContent===said)return;spoken.lang=/^[a-z]{2}$/.test(step.language||'')?step.language:tongue(said);spoken.textContent=said;
  }
  function speak(step){
    const keyed=document.activeElement?.matches?.(':focus-visible')&&host.contains(document.activeElement);
    leave();aloud(step);
    if(step.card){card=sheet(step);leaf=card.box;host.append(leaf);leaf.step=step;offers(step);if(keyed)leaf.querySelector('button')?.focus({focusVisible:true});return}
    leaf=node('section','leaf'+(step.place?' quiet':''));leaf.lang=tongueOf(step);const line=node('p','line');line.dir='auto';leaf.append(line);
    // The words that carry the sentence are told apart: by colour, and by coming last. They stay on one line where they fit,
    // and so does what may not be parted (phrases.js).
    const parts=flowPhrases(step.say,{lang:leaf.lang,key:step.key}),groups=[];let keys=0;
    if(step.arrive)leaf.dataset.arrive=step.arrive;
    parts.forEach((p,i)=>{
      const w=node('span','w'+(p.key?' k':''));w.textContent=p.text;w.style.setProperty('--i',p.key?parts.length+2+keys++:i);
      if(!p.held||!groups.length)groups.push({gap:p.gap,key:false,all:[]});else if(p.gap)groups.at(-1).all.push(p.gap);
      groups.at(-1).all.push(w);groups.at(-1).key||=p.key;
    });
    const whole=all=>{const n=node('span','whole');n.append(...all);return n},first=groups.findIndex(g=>g.key),last=groups.findLastIndex(g=>g.key);let marked=null;
    groups.forEach((g,i)=>{
      const n=g.all.length>1?whole(g.all):g.all[0],own=first<last&&i>=first&&i<=last;if(i===first&&own){if(g.gap)line.append(g.gap);marked=whole([]);line.append(marked)}
      const into=own?marked:line;if(g.gap&&!(own&&i===first))into.append(g.gap);into.append(n); // the space is outside the word: lines set to the right share one edge
    });
    // Names with a word about each, under the sentence that sums them up.
    if(step.list){
      const all=node(step.list.ordered?'ol':'ul','list');if(step.list.title)all.ariaLabel=step.list.title;
      step.list.rows.forEach(([name,note],i)=>{const li=node('li','');li.style.setProperty('--i',i);li.append(node('b','',name));if(note)li.append(node('span','',note));all.append(li)});
      leaf.classList.add('listed');leaf.append(all);
    }
    // Code as it is written: its own lines, every space kept; remarks and quoted text set apart.
    if(step.code){
      const all=node('pre','code');if(step.code.lang)all.dataset.lang=step.code.lang;
      step.code.text.split('\n').forEach((text,i)=>{
        const row=node('span','ln');row.style.setProperty('--i',i);
        for(const part of text.split(/((?:^|(?<=\s))(?:\/\/|#(?!\{)|--\s).*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/)){
          if(!part)continue;
          const kind=/^(\/\/|#|--\s)/.test(part)?'rem':/^["'`]/.test(part)?'str':'';
          row.append(kind?node('i',kind,part):document.createTextNode(part));
        }
        all.append(row,document.createTextNode('\n'));
      });
      leaf.classList.add('coded');leaf.append(all);
    }
    // A value the viewer sets on a thread: the question above it, the value over the bead. Once let go, the writer is told.
    if(step.dial){
      const d=step.dial,box=node('div','dial'),ask=node('p','ask',d.ask);
      const t=makeThread({...(d.stops?{stops:d.stops}:{min:d.min,max:d.max,step:d.step}),at:d.at,label:d.ask,fixed:replay,
        say:v=>d.stops?d.stops[Math.round(v)]:format(v)+(d.unit?' '+d.unit:''),onSet:v=>{if(v!==d.at){d.at=v;onDial(step,v)}}});
      box.append(ask,t.node);leaf.append(box);leaf.dial=t;
    }
    keepRows(step);host.append(leaf);leaf.step=step;{const n=leaf.querySelector('.source.ghost');if(n&&n.scrollHeight>n.offsetHeight+4)n.style.height=leaf.tall=n.scrollHeight+'px'}stand();fit(leaf);
    // A number among the key words counts up to itself as it arrives.
    if(!still.matches)for(const w of leaf.querySelectorAll('.w.k')){
      const m=/^(\D*?)(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)([.,]\d+)?(.*)$/s.exec(w.textContent);if(!m)continue;
      const whole=m[2].replace(/\D/g,''),to=Number(whole+(m[3]?'.'+m[3].slice(1):'')),places=m[3]?m[3].length-1:0;if(!Number.isFinite(to)||whole.length>9)continue;
      // A year is not an amount: it runs up from a few decades before.
      const year=!places&&whole.length===4&&to>=1000&&to<=2100&&!/[ \u00a0\u202f]/.test(m[2]),from=year?to-40:0,sep=/[ \u00a0\u202f]/.exec(m[2])?.[0];
      const show=v=>{let s=v.toFixed(places),[a,b]=s.split('.');if(sep)a=a.replace(/\B(?=(\d{3})+$)/g,sep);else a=a.padStart(m[2].length>1&&m[2][0]==='0'?m[2].length:0,'0');return m[1]+a+(b?m[3][0]+b:'')+m[4]};
      const wait=(Number(w.style.getPropertyValue('--i'))||0)*52+120,t0=performance.now()+wait,span=900,final=w.textContent;w.style.minWidth=w.offsetWidth+'px';
      const tick=t=>{if(!w.isConnected)return;const u=Math.min(1,Math.max(0,(t-t0)/span)),e=1-(1-u)**3;w.textContent=u<1?show(from+(to-from)*e):final;if(u<1)requestAnimationFrame(tick);else w.style.minWidth=''};
      w.textContent=show(from);requestAnimationFrame(tick);
    }
  }
  // What will come under the sentence has its room from the first moment, unseen: the story's line, a figure's thread and
  // forms, the credit, the two views of a picture. So the sentence is never pushed from its place. A row that never
  // comes stays free.
  function keepRows(step){
    const p=step.photo,story=(step.model||step.mechanism)?.beats?.length,rows=[],figure=step.fig&&step.fig.kind!=='share';
    if(story)leaf.append(node('p','beat'));
    if(figure){if(step.fig.frames)rows.push('thread frames');rows.push('sides forms');if(step.source||p)rows.push('source')}
    else if(step.place||step.card)return;
    else if(p!==null&&!p?.own){rows.push('source');
      const whole=step.image&&!step.image.scene||step.work||step.versus||step.moving||step.list||step.code||step.model||step.build||step.map||step.atlas||step.shape&&!p||p&&(p.work||p.flat||p.logo||p.crop||p.film||p.part===false);
      if(step.mechanism||step.mech||!whole)rows.push('sides')}
    else if(step.source||step.map||step.atlas)rows.push('source');
    for(const r of rows){const n=node(r[0]==='t'?'div':'p',r+' ghost');leaf.append(n);
      // A credit known beforehand may be long and take two lines on a narrow screen: it is measured now, as it will stand.
      if(r==='source'&&figure&&step.source)n.textContent=nameOf(step.source);
      // So are the forms of a figure, which may take two rows.
      if(r==='sides forms')for(const f of Figures.forms(step.fig)){const b=node('button','',say['form_'+f]);b.disabled=true;n.append(b)}}
  }
  const nameOf=source=>source.live?source.title:say.wikipedia(source.title);
  // A row takes the place kept for it; one that nobody kept comes last, before the ways a writer offers.
  function row(kind,n){if(kind==='source'&&leaf.tall)n.style.height=leaf.tall;const had=[...leaf.children].find(c=>c.classList.contains(kind));if(had)had.replaceWith(n);else leaf.insertBefore(n,[...leaf.children].find(c=>c.classList.contains('offers'))||null);return n}
  // Credits, names and numbers belong to the picture and come with it. They
  // are redrawn if the picture becomes a better one.
  // Whose a picture is, as far as it is known: its author and licence; without an author the licence and where it was
  // found. A place is never named as the author, and no label stands alone.
  const homes={'commons.wikimedia.org':'Wikimedia Commons','upload.wikimedia.org':'Wikimedia Commons','wikimedia.org':'Wikimedia Commons','wikipedia.org':'Wikipedia','openverse.org':'Openverse','flickr.com':'Flickr'};
  // What Eye has marked as drawn is never called a photograph.
  function creditOf(p,step){
    const by=p.drawn?say.drawnBy:p.film?say.filmBy:say.photoBy,bare=p.work||p.guest&&!p.drawn;
    let at='';try{const h=new URL(p.href).hostname.replace(/^www\./,'');at=homes[h]||homes[h.split('.').slice(-2).join('.')]||h}catch{}
    // Where nobody is named, the line says so instead of leaving it open.
    const free=p.license&&say.licence(p.license),name=[p.author,free].filter(Boolean).join(say.comma);
    const said=p.author?(p.work&&!p.licenseHref?p.author:bare?name:by(name)):free||at?(t=>p.logo||bare?t.join(say.comma):by([say.unsigned,...t].join(say.comma)))([free,at&&say.via(at)].filter(Boolean)):'';
    return said&&said+(p.adapted||step&&edited(step)?say.comma+say.edited:'');
  }
  function credited(p,step){
    const said=creditOf(p,step);if(!said)return null;
    // Keep the source and licence independently reachable without repeating the credit.
    const label=p.license&&say.licence(p.license),at=label?said.lastIndexOf(label):-1;
    if(at>=0&&/^https:\/\/creativecommons\.org\/(?:licenses\/by(?:-sa)?\/\d\.\d\/(?:[a-z]{2,3}\/)?|publicdomain\/zero\/1\.0\/)$/.test(p.licenseHref)){
      const n=node('span','whose'),before=said.slice(0,at);
      n.dir='auto';
      n.append(before&&p.href?link(before,p.href):before,link(label,p.licenseHref),said.slice(at+label.length));
      return n;
    }
    const n=p.href?link(said,p.href):node('span','',said);n.classList.add('whose');return n;
  }
  function annotate(step){annotated(step);reelMark(step)}
  // Where less motion is asked for, a film does not begin by itself: its still stands with a small play mark in the middle,
  // two open threads round a triangle, for the hand and for the keys. It dims while the film comes, and is back when it ends.
  function reelMark(step){
    if(!leaf||card||leaf.step!==step)return;
    const had=pins.find(p=>p.reel),wanted=step.reel==='offered'||step.reel==='asked';
    if(had){
      if(had.wanted===false&&wanted&&had.keyed&&document.activeElement===document.body){had.keyed=false;requestAnimationFrame(()=>requestAnimationFrame(()=>had.node.focus({focusVisible:true})))}
      had.wanted=wanted;had.node.classList.toggle('coming',step.reel==='asked');return;
    }
    if(!wanted)return;
    const n=node('button','mark reel '+over(step,[.5,.5]));n.type='button';n.ariaLabel=say.playFilm;
    n.innerHTML='<b><svg viewBox="0 0 64 64" aria-hidden="true"><g class="edge"><path d="M12 45A24 24 0 0 1 46 12.5"/><path d="M52 19A24 24 0 0 1 18 51.5"/><path d="M26.5 21.5v21l17-10.5z"/></g><g><path d="M12 45A24 24 0 0 1 46 12.5"/><path d="M52 19A24 24 0 0 1 18 51.5"/><path d="M26.5 21.5v21l17-10.5z"/></g></svg></b>';
    const mine={};n.onclick=e=>{e.stopPropagation();mine.pin.keyed=n.matches(':focus-visible');if(step.reel==='offered')onReel(step)};
    pin(n,()=>mine.pin.wanted?place(stage.onPane([.5,.5])):null,500);mine.pin=pins.at(-1);Object.assign(mine.pin,{reel:true,wanted:true});
  }
  function annotated(step){
    if(!leaf||leaf.step!==step)return;
    if(card)return card.draw();
    const sign=JSON.stringify([document.documentElement.lang,stage.pictured,step.photo===null,!!step.photo?.film,step.chart?.sign,step.mechanism?!!step.image:!!step.image?.scene&&stage.opened!==null,edited(step),step.photo?.id,step.photo?.marks,step.source?.title,!!step.shape,!!step.model,!!step.solidScene,!!step.mechanism,!!step.atlas,!!step.fig,step.view,step.things?.length,stage.curtain!==null&&step.versus?.photo?.id]);
    if(leaf.sign===sign){
      // An author may become known a moment after the picture: the name comes into the line kept for it, nothing else moves.
      const whose=step.photo&&stage.pictured&&!(step.photo.own&&!step.photo.author)?creditOf(step.photo,step):'',line=leaf.querySelector('.source'),had=line?.querySelector('.whose');
      if(line&&whose&&had?.textContent!==whose){const n=credited(step.photo,step);n.classList.add('late');if(had)had.replaceWith(n);else line.prepend(n)}
      return;
    }
    leaf.sign=sign;
    for(const n of leaf.querySelectorAll('.source,.sides')){n.replaceChildren();n.classList.add('ghost')}leaf.querySelector('.way')?.remove();figTags=[];if(sheetOf&&step.chart?.form!=='table'){sheetOf.remove();sheetOf=null}
    pins=pins.filter(p=>{if(p.door||p.reel)return true;p.node.classList.remove('on');setTimeout(()=>p.node.remove(),700);return false});
    const from=node('p','source');
    // A picture the viewer brought is theirs: there is nobody to credit.
    // The credit comes with the picture, never before it.
    if(step.photo&&stage.pictured&&!(step.photo.own&&!step.photo.author)){const n=credited(step.photo,step);if(n)from.append(n)}
    if(step.atlas){
      const {span,raise,credit,globe}=step.atlas,w=span>=10?Math.round(span).toLocaleString(document.documentElement.lang):span.toFixed(1);
      from.append(node('span','',(globe?say.globe:say.width(w))+(raise?' · '+say.raised(raise):'')));from.append(link(say.mapCredit(credit),'https://www.openstreetmap.org/copyright'));
    }
    // A picture whose credit is its own host names that host once; the copy with a link stays.
    // The second picture of a curtain is credited in the same line as the first.
    const v=stage.curtain!==null&&step.versus?.photo;if(v){const n=credited(v);if(n){n.classList.remove('whose');from.append(n)}}
    // A map's own credit already names the open map: a scene drawn from it (a city's lines) is not credited twice.
    if(step.source&&!(step.atlas&&step.source.href==='https://www.openstreetmap.org/copyright')){const name=nameOf(step.source),same=step.photo&&from.firstChild?.textContent===name?from.firstChild:null,shown=step.source.href?link(name,step.source.href):node('span','',name);if(!same)from.append(shown);else if(same.tagName!=='A'&&step.source.href)same.replaceWith(shown)}
    if(step.chart){
      // The same numbers in another shape, or as plain numbers; and the way back up.
      const c=step.chart,sides=node('p','sides forms');
      for(const f of c.all){const b=node('button','',say['form_'+f]);b.type='button';b.ariaPressed=String(f===c.form);b.onclick=e=>{e.stopPropagation();if(f!==c.form)onForm(step,f)};sides.append(b)}
      if(c.path.length){const way=node('p','way');[null,...c.path].forEach((n,i,all)=>{const b=node(i<all.length-1?'button':'span','',n?n.n:step.fig.title||say.whole);if(i<all.length-1){b.type='button';b.onclick=e=>{e.stopPropagation();onUp(step,i)}}way.append(b)});leaf.insertBefore(way,leaf.querySelector('.frames,.sides,.source'))}
      // A figure that plays: its moments on a thread, the one shown named over the bead.
      if(step.fig.frames){
        const f=step.fig;leaf.frames??=makeThread({stops:f.frames.map(m=>m.at),at:f.pos??0,smooth:true,label:f.title||step.focus||'',say:v=>f.frames[Math.round(v)].at,onMove:v=>onFrame(step,v)});
        leaf.frames.node.classList.add('frames');if(!leaf.frames.node.isConnected)row('frames',leaf.frames.node);
      }
      row('sides',sides);
      if(sheetOf){sheetOf.remove();sheetOf=null}
      if(c.form==='table'){
        const t=Figures.rows(step.fig,c.path),table=node('table','');sheetOf=node('div','numbers');
        if(t.head.filter(Boolean).length>1){const r=node('tr','');t.head.forEach(h=>r.append(node('th','',h)));table.append(r)}
        for(const row of t.rows){const r=node('tr','');row.forEach((v,i)=>r.append(node('td','',i===0?String(v):v===undefined?'–':t.share&&i===2?format(v):step.fig.show(v))));table.append(r)}
        sheetOf.append(table);host.append(sheetOf);const mine=sheetOf;requestAnimationFrame(()=>mine.classList.add('on'));
      }
    }
    else if(step.mechanism?step.image:step.image?.scene&&stage.opened!==null){
      // The picture as it was made, or the scene built from it.
      const sides=node('p','sides'),both=[[step.photo.work||step.photo.drawn?say.original:say.photoView,false],[say.scene,true]].map(([name,v])=>{
        const b=node('button','',name);b.type='button';b.onclick=e=>{e.stopPropagation();onOpen(step,v);show()};sides.append(b);return [b,v]});
      const show=()=>both.forEach(([b,v])=>{b.ariaPressed=String((step.mechanism?!step.bare:stage.opened??true)===v)});show();row('sides',sides);
    }
    if(from.childElementCount)row('source',from);
    // A credit of two lines has no room above the two views: it goes under them.
    {const views=leaf.querySelector('.sides:not(.forms,.ghost)');if(views&&from.isConnected&&from.scrollHeight>from.offsetHeight+4)views.after(from)}
    offers(step);fit(leaf);
    if(step.place)controls(step);
    if(step.things&&step.spots&&!step.card)step.things.forEach((t,i)=>{
      const n=node('div','tag thing'),name=node('button','name',t.name);name.type='button';n.append(name);n.dataset.thing=t.id;
      name.onclick=e=>{e.stopPropagation();onThing(step,t)};
      // A thing without a picture says a line about itself.
      if(t.plain&&t.note)n.append(node('span','about',t.note));
      if(t.price!==undefined){
        const row=node('span','buy');row.append(node('b','',money(t.price,t.currency)));if(t.unit&&t.plain)row.append(node('small','',' / '+t.unit));
        if(step.place?.basket){
          // On a shelf of a saved journey ('still') nothing is taken: what was taken from it wears its number.
          const still=step.place.basket==='still',take=node(still?'span':'button','take');if(!still){take.type='button';take.ariaLabel=say.labelled(say.take,t.name)}
          const mark=()=>{const c=onTake.count(t);take.textContent=c?String(c):'+';take.classList.toggle('some',c>0)};
          mark();n.mark=mark;if(!still)take.onclick=e=>{e.stopPropagation();onTake(t)};row.append(take);
        }
        n.append(row);
      }
      n.style.setProperty('--room',Math.round(step.place?Math.min(step.cell*innerWidth*.80,260):Math.min(innerWidth*.86/(innerHeight>innerWidth*1.05?2:step.things.length),300))+'px');
      pin(n,()=>place(stage.onPhoto(step.spots[i],true),-.5,.06),700+i*170);
    });
    else if(step.atlas){
      // The places the step names come first; then the map's own names by what matters at this span, fewer on a
      // phone. A name pointed at lights up; pressed, it asks the flow about that place.
      const named=(n,label)=>{const b=pressable(title(label));b.onclick=e=>{e.stopPropagation();const r=b.getBoundingClientRect();onPlace(step,label,e.clientX||r.left,e.clientY||r.top)};n.append(b);return n};
      for(const p of step.atlas.places)pin(named(node('span','mark here'),p.label),()=>place(stage.onMap(p.xyz)),500);
      for(const p of step.atlas.names.slice(0,Math.min(innerWidth,innerHeight)<560?9:26))pin(named(node('span','mark town'+(p.big?' big':'')+(p.water?' water':'')),p.label),()=>place(stage.onMap(p.xyz)),900);
    }
    else if(step.mechanism){
      // Up to five names of parts that are seen now; the stage chooses them every frame.
      for(let k=0;k<5;k++){const n=node('span','mark here');n.append(node('b','',''));
        pin(n,()=>{const l=stage.mechLabels()[k];if(!l)return null;if(n.firstChild.textContent!==l.text)flowName(n.firstChild,l.text);return place(l.anchor)},700+k*120)}
    }
    else if(step.solidScene){
      // The named parts of a solid thing, each on its own place; one that turns to the far side fades until it returns.
      // At most three names on a thing: its parts first, then the writer's marks on a rebuilt picture, carried onto it.
      const parts=step.solidScene.parts.slice(0,3);
      parts.forEach(([label],i)=>{const n=node('span','mark here');n.append(title(label));pin(n,()=>place(stage.solidPart(i)),700+i*140)});
      if(step.solidScene.picture)(step.photo?.marks||[]).slice(0,Math.min(2,3-parts.length)).forEach((m,k)=>{const n=node('span','mark here');n.append(title(m.text));pin(n,()=>place(stage.solidMark(k)),1100+k*140)});
    }
    else if(step.model){
      // Whom others go round is named first, then the larger ones: they choose their places before the rest.
      const hosts=new Set(step.model.bodies.map(b=>b.orbit?.around||b.path?.around).filter(Boolean));
      step.model.bodies.forEach((b,i)=>{
        if(!b.label&&step.model.graph)return;
        const n=node('span','tag body under',b.label);
        const links=step.model.graph?(step.model.links||[]).filter(l=>l.a===b.id||l.b===b.id).length:0;
        pin(n,()=>{const p=stage.onBody(i);if(!p)return null;n.style.setProperty('--near',Math.min(1.5,Math.max(.6,2.6/p[2])).toFixed(2));return [...place(p,-.5,-.5),p[2],p[4]]},400,{free:true,graph:!!step.model.graph,body:!step.model.graph,links:step.model.graph?links:(hosts.has(b.id)?10:0)+b.r});
      });
      // How far an orbit is tilted, at the arc that shows it, and the name of the plane it is counted from.
      const tilt=step.model.tilt;
      if(tilt)for(const [k,text] of [['angle',tilt.text],['plane',tilt.plane]])if(text)pin(node('span','tag body under '+k,text),()=>{const p=stage.onTilt()?.[k];return p&&[...place(p,-.5,-.5),p[2],3]},900,{free:true,body:true,links:k==='angle'?9:.01});
    }
    else if(step.chart)texts(step,true);
    else if(step.fig)chart(step.fig);
    else if(stage.curtain!==null&&step.versus){
      // A curtain: the bead on its line, which the viewer draws aside; on arrival it sweeps once from the right edge to
      // the middle, so that the second picture is found. Each picture's name stands quietly at a lower corner of its side.
      const sweep=!step.swept&&!stage.thing.apart;step.swept=true;
      if(!curtain)curtain=makeThread({min:0,max:1,at:sweep?1:step.split??.5,smooth:true,label:step.versus.labels.join(' / '),say:v=>step.versus.labels[v<.5?1:0],onMove:v=>{step.split=v;stage.split(v)}});
      curtain.node.classList.add('curtain');if(!curtain.node.isConnected)host.append(curtain.node);if(sweep)setTimeout(()=>curtain?.glide(.5,1500),500);else stage.split(curtain.value);
      step.versus.labels.forEach((l,i)=>{const n=node('span','tag side',l),[x,ax]=i?[1,-1]:[0,0];pin(n,()=>place(stage.onPane([x,1],true),ax,-1),900+i*200,{alt:()=>place(stage.onPane([x,0],true),ax,0)})});
    }
    else for(const [i,m] of (step.photo&&!step.shape&&!step.model&&!step.solidScene&&!step.mechanism?step.photo.marks||[]:[]).entries()){
      const n=node('span','mark '+over(step,m.at));n.append(title(m.text));
      pin(n,()=>place(stage.onPhoto(m.at)),900+i*350);
    }
  }
  // The names and numbers of a figure, each tied to its mark. A figure that plays gives new ones as it moves: a name
  // keeps its place in the page and only its words change; one that comes is new, one that goes fades.
  // The names that stand over their bars have the bars' width for room (figures.js): all of them are set in one size, the
  // one at which the longest fits, and never smaller than 13; a name still too long then is cut at the end.
  function roomy(tag,at){
    if(!at||tag.t.room===undefined)return at;
    const end=stage.onShape([tag.t.room,tag.t.y,.02]),room=end?Math.round(end[0]-at[0]):0;if(room<40||room===tag.room)return at;
    const natural=g=>{const k=g.n.style,was=[k.fontSize,k.maxWidth];k.fontSize=g.t.size.toFixed(1)+'px';k.maxWidth='none';const w=g.n.offsetWidth;[k.fontSize,k.maxWidth]=was;return w};
    const widest=Math.max(1,...figTags.filter(g=>g.t.room!==undefined).map(g=>g.wide??=natural(g)));
    tag.room=room;tag.n.style.fontSize=Math.max(13,Math.min(tag.t.size,tag.t.size*room/widest*.95)).toFixed(1)+'px';tag.n.style.maxWidth=room+'px';
    return at;
  }
  function texts(step,fresh){
    const list=step.chart.texts;
    list.forEach((t,i)=>{
      let tag=figTags[i];
      if(!tag){const n=node('span','tag fig');tag=figTags[i]={n,t};pin(n,()=>roomy(tag,place(stage.onShape([tag.t.x,tag.t.y,.02]),tag.t.ax,tag.t.ay)),fresh?380+Math.random()*260:0,{free:t.free,alt:()=>tag.t.alt&&place(stage.onShape([tag.t.alt.x,tag.t.alt.y,.02]),tag.t.alt.ax,tag.t.alt.ay)})}
      tag.t=t;const sign=[t.text,t.sub,t.dim,t.size,t.weight].join('|');
      if(tag.sign!==sign){tag.sign=sign;tag.wide=tag.room=null;const n=tag.n;n.className='tag fig'+(t.dim?' dim':'')+(t.room!==undefined?' fit':'')+(n.classList.contains('on')?' on':'');n.textContent=t.text;n.style.fontSize=t.size.toFixed(1)+'px';n.style.fontWeight=t.weight;if(t.sub)n.append(node('small','',t.sub))}
    });
    for(const tag of figTags.splice(list.length)){pins=pins.filter(p=>p.node!==tag.n);tag.n.classList.remove('on');setTimeout(()=>tag.n.remove(),700)}
  }
  function refigure(step){
    if(!leaf||leaf.step!==step||!step.chart)return;
    texts(step,false);
    if(leaf.frames&&!leaf.frames.held)leaf.frames.set(step.fig.pos??0);
  }
  // The next subject, named where it already gathers in the present one.
  // If the sentence already names what comes next, that word shows the way: a
  // thread is drawn under it, and pressing it goes there.
  const stem=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  function lead(next){
    if(!leaf||card||leaf.ledFor===next.id)return;leaf.ledFor=next.id;
    for(const w of leaf.querySelectorAll('.w.lead')){w.classList.remove('lead');w.removeAttribute('role');w.removeAttribute('tabindex');w.onclick=null}
    const keys=String(next.focus||'').split(/\s+/).map(stem).filter(k=>k.length>=4);
    for(const w of leaf.querySelectorAll('.w')){
      const s=stem(w.textContent);if(s.length<4)continue;
      if(!keys.some(k=>{let n=0;while(n<k.length&&n<s.length&&k[n]===s[n])n++;return n>=Math.max(4,Math.min(k.length,s.length)-2)}))continue;
      w.classList.add('lead');pressable(w);w.onclick=e=>{e.stopPropagation();onDoor()};
    }
  }
  function door(next){
    lead(next);
    if(pins.some(p=>p.door))return;
    const n=node('button','mark door');n.type='button';n.append(title(next.focus));if(next.move)n.dataset.move=next.move;
    n.onclick=e=>{e.stopPropagation();onDoor()};
    stage.call();pin(n,()=>place(stage.door),900);pins.at(-1).door=true;
  }
  // A name on a photograph reads against what is really behind it: dark words
  // with a light halo on bright parts, light words with a dark halo on dark ones.
  function over(step,at){
    const bitmap=step.image?.bitmap;if(!bitmap||!at)return '';
    if(!step.lights){const c=new OffscreenCanvas(24,24),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bitmap,0,0,24,24);step.lights=x.getImageData(0,0,24,24).data}
    // The name hangs below its point and to the right: that is where it is read.
    const d=step.lights,lin=v=>(v/255)**2.2,light=(x,y)=>{const i=(Math.min(23,Math.max(0,y*24|0))*24+Math.min(23,Math.max(0,x*24|0)))*4;return .2126*lin(d[i])+.7152*lin(d[i+1])+.0722*lin(d[i+2])};
    const reach=innerWidth<innerHeight?.28:.12;let sum=0;for(const k of [0,.5,1])sum+=light(at[0]+reach*k,at[1]+.07);
    return sum/3>.2?'over-light':'over-dark';
  }
  // Where the pointer is: a name of a graph with no room of its own shows while its part is pointed at.
  let pointer=null;addEventListener('pointermove',e=>{pointer=[e.clientX,e.clientY]},{passive:true});
  // Where the name of a body may stand: under it, over it, to its sides, aslant; then the same further off.
  const beside=[[0,1],[0,-1],[1,0],[-1,0],[.8,.8],[-.8,.8],[.8,-.8],[-.8,-.8]].flatMap((v,_,all)=>_?[]:[5,22,40,62].flatMap(d=>[...all,...(d>30?[[.55,1],[-.55,1],[.55,-1],[-.55,-1]]:[])].map(([a,b])=>[a,b,d])));
  // Whether the line from p to q passes through a box.
  const cuts=(p,q,b)=>{let from=0,to=1;for(const [i,lo,hi] of [[0,b.left,b.right],[1,b.top,b.bottom]]){const d=q[i]-p[i];if(Math.abs(d)<1e-6){if(p[i]<lo||p[i]>hi)return false;continue}const u=(lo-p[i])/d,v=(hi-p[i])/d;from=Math.max(from,Math.min(u,v));to=Math.min(to,Math.max(u,v))}return from<=to};
  function follow(){
    const now=performance.now(),taken=[];let foot=null;
    // The way on has its own calm place: a name that comes within 48 pixels of it gives way.
    const way=!stage.thing.place&&!stage.thing.card&&pins.find(p=>p.door),clear=way&&(q=>q&&{left:q[0]-60,right:q[0]+way.node.lastChild.offsetWidth+48,top:q[1]-56,bottom:q[1]+98})(stage.door);
    // The curtain's thread lies across the pane at its middle: the bead stands on the line the picture draws.
    if(curtain){const a=stage.onPane([0,.5]),b=stage.onPane([1,.5]),n=curtain.node;
      const at=stage.curtain!==null&&stage.onPane([stage.curtain,.5]);
      if(a&&b&&at&&b[0]-a[0]>40){n.style.transform='translate('+a[0].toFixed(1)+'px,'+(a[1]-22).toFixed(1)+'px)';const w=(b[0]-a[0]).toFixed(1)+'px';if(n.style.width!==w)n.style.width=w;n.style.setProperty('--bx',(at[0]-a[0]).toFixed(1)+'px');n.style.setProperty('--by',(at[1]-a[1]+22).toFixed(1)+'px');n.classList.add('on')}else n.classList.remove('on')}
    if(leaf){
      const b=inked();taken.push(b);
      // The foot (the line, a journey's timeline and its credit) is no place for a name: one that would lie there gives way.
      const f=document.querySelector('body>footer')?.getBoundingClientRect();if(f?.height){foot={left:0,right:innerWidth,top:f.top,bottom:innerHeight};taken.push(foot)}
      // What is happening right now in a story of moving bodies.
      const beats=(leaf.step?.model||leaf.step?.mechanism)?.beats,story=beats?.length&&stage.story;
      if(story){
        const now2=beats.findLast(x=>x[0]<=story.t+.05)?.[1]||'';
        if(now2!==leaf.beat){
          leaf.beat=now2;let line=leaf.querySelector('.beat');
          if(!line){line=node('p','beat');leaf.insertBefore(line,leaf.querySelector('.source'))}
          // A bond such as O–H is never broken across lines.
          const next=node('span','',now2.replace(/(\S)([–—-])(?=\S)/g,'$1\u2060$2\u2060'));line.replaceChildren(next);
          // Its room only grows: one line after two must not make the sentence bob.
          const tall=line.offsetHeight;if(tall>(line.tall||0)){line.tall=tall;line.style.minHeight=tall+'px'}
        }
      }
    }
    // Numbers and names of things keep their places; other names go around them.
    // Names of bodies go nearest first: one behind another gives way to it.
    // The names of a graph: the parts with more links choose first.
    const rank=p=>p.node.className.includes('tag')?0:p.node.className.includes('here')?1:2,order=pins.map(p=>[p,p.place()]).sort(([a,x],[b,y])=>rank(a)-rank(b)||b.links-a.links||(x?.[4]??0)-(y?.[4]??0)),near=[];
    const hits=(box,list)=>list.some(t=>box.left<t.right&&box.right>t.left&&box.top<t.bottom&&box.bottom>t.top);
    // The rings of a graph are in the way of every name but their own.
    const ring=p=>24*(+p.node.style.getPropertyValue('--near')||1),rings=order.filter(([p,at])=>p.graph&&at).map(([p,at])=>{const r=ring(p);return {p,left:at[0]-r,right:at[0]+r,top:at[1]-r,bottom:at[1]+r}});
    // The bodies of a model: no name lies on any of them.
    const balls=order.filter(([p,at])=>p.body&&at).map(([,at])=>({x:at[0],y:at[1],r:at[5]})),onBall=(b,own)=>balls.some(q=>Math.hypot(Math.max(b.left-q.x,0,q.x-b.right),Math.max(b.top-q.y,0,q.y-b.bottom))<q.r+(q.x===own?2:4));
    // The drawn paths of a model with few of them: a name rather stands beside a thread than on it.
    let paths;const threads=()=>paths??=stage.waysOnPage(leaf?.step?.model?.tilt?30:6).map(w=>w.filter((p,i)=>p&&i%3===0));
    const crossed=b=>threads().reduce((n,w)=>{for(let i=1;i<w.length;i++)if(cuts(w[i-1],w[i],b)){n++;break}return n},0);
    // The names of a figure stand alike: where the sentence would cover one of them, all go to their other place together.
    const boxAt=(q,w,h)=>({left:q[0]+w*q[2],right:q[0]+w*q[2]+w,top:q[1]+h*q[3],bottom:q[1]+h*q[3]+h}),named=p=>p.alt&&p.node.classList.contains('fig');
    const aside=!!leaf&&!!taken[0]&&order.some(([p,at])=>at&&named(p)&&now>p.due&&p.alt()&&hits(boxAt(at,p.node.offsetWidth,p.node.offsetHeight),[taken[0]]));
    for(const [p,at] of order){
      const size=p.node.className.includes('mark')?null:[p.node.offsetWidth,p.node.offsetHeight];
      let ok=!!at&&now>p.due&&!stage.busy;
      if(at){
        let x=at[0],y=at[1];
        // A name of a graph stands under its ring; where that is taken (a ring, another name, the edge of the window)
        // it tries above, to the right, then to the left, and keeps a place while it stays free. One that finds none
        // waits until its part is pointed at.
        if(size&&p.graph){
          const r=ring(p),[w,h]=size,sides={under:[x-w/2,y+r+6],above:[x-w/2,y-r-6-h],right:[x+r+8,y-h/2],left:[x-r-8-w,y-h/2]};
          const boxOf=([bx,by])=>({left:bx-2,right:bx+w+2,top:by-1,bottom:by+h+1}),inside=([bx,by])=>bx>=8&&by>=8&&bx+w<=innerWidth-8&&by+h<=innerHeight-8;
          const free=s=>inside(sides[s])&&!hits(boxOf(sides[s]),taken)&&!hits(boxOf(sides[s]),near)&&!hits(boxOf(sides[s]),rings.filter(q=>q.p!==p));
          let side=[p.side,'under','above','right','left'].find(s=>s&&free(s));
          if(!side&&pointer&&Math.hypot(pointer[0]-x,pointer[1]-y)<r*1.6)side=['under','above','right','left'].find(s=>inside(sides[s]))||'under';
          if(side&&ok){p.side=side;[x,y]=sides[side];near.push(boxOf(sides[side]))}else ok=false;
        }
        // A name of a body stands close beside it, clear of every body, name and word; where there is no such place it
        // stands a little further off, with a short thread to its own. It keeps its place while that stays free. The sign
        // of an atom stands on its ball, where that is large enough to hold it.
        else if(size&&p.body){
          const [w,h]=size,r=at[5];if(!size[0])ok=false;
          else if(p.node.textContent.length<4&&r>24){const big=Math.round(Math.min(46,r*.62))+'px';if(p.node.style.fontSize!==big)p.node.style.fontSize=big;x-=w/2;y-=h/2;p.node.style.removeProperty('--far')}
          else{
            const boxOf=([bx,by])=>({left:bx-3,right:bx+w+3,top:by-1,bottom:by+h+1}),spot=([dx,dy,d])=>{const e=r+d;return [x+dx*(e+w/2)-w/2,y+dy*(e+h/2)-h/2]},
              free=s=>{const q=spot(s),b=boxOf(q);return q[0]>=8&&q[1]>=8&&q[0]+w<=innerWidth-8&&q[1]+h<=innerHeight-8&&!hits(b,taken)&&!hits(b,near)&&!onBall(b,x)};
            // Under a moving body the threads pass by: its name looks for a better place only now and then.
            const held=p.side&&free(p.side);let s=held?p.side:null;
            if(!held||!(now-p.looked<1400)&&(p.looked=now,crossed(boxOf(spot(s))))){
              p.looked=now;let least=held?crossed(boxOf(spot(s))):99;
              for(const q of beside)if(free(q)){const n=crossed(boxOf(spot(q)));if(n<least){least=n;s=q;if(!n)break}}
            }
            // The plane of a tilt is told by the sentence too: its name waits rather than lie across several threads.
            if(s&&p.node.classList.contains('plane')&&crossed(boxOf(spot(s)))>1)s=null;
            if(s&&ok){p.side=s;const q=spot(s),b=boxOf(q);near.push(b);
              // The thread, from the edge of the name that is nearest to the body, to the body's edge.
              const ax=Math.min(Math.max(x,q[0]),q[0]+w),ay=Math.min(Math.max(y,q[1]),q[1]+h),far=Math.hypot(ax-x,ay-y)-r;
              if(s[2]>9){p.node.style.setProperty('--far',Math.max(0,far-3).toFixed(1)+'px');p.node.style.setProperty('--fx',(ax-q[0]).toFixed(1)+'px');p.node.style.setProperty('--fy',(ay-q[1]).toFixed(1)+'px');p.node.style.setProperty('--fa',Math.atan2(y-ay,x-ax).toFixed(3)+'rad')}else p.node.style.removeProperty('--far');
              [x,y]=q}else{ok=false;if(p.side)[x,y]=spot(p.side)} // it fades where it stood
          }
        }
        else if(size){
          // A name with another place to go gives the sentence room by going there.
          if(p.alt&&leaf){if(aside&&named(p)||hits(boxAt(at,...size),[taken[0]])){const o=p.alt();if(o){x=o[0];y=o[1];at[2]=o[2];at[3]=o[3]}}}
          x=Math.min(Math.max(x+size[0]*at[2],8),innerWidth-size[0]-8);y+=size[1]*at[3];
          // A name of a figure never stands on the sentence: there it gives way.
          if(ok&&leaf&&p.node.classList.contains('fig')&&hits({left:x,right:x+size[0],top:y,bottom:y+size[1]},[taken[0]]))ok=false;
          if(ok&&!p.free)taken.push({left:x-6,right:x+size[0]+6,top:y-4,bottom:y+size[1]+4});
          if(ok&&p.free){const box={left:x-2,right:x+size[0]+2,top:y-1,bottom:y+size[1]+1};if(hits(box,taken)||hits(box,near))ok=false;else near.push(box)}}
        else{
          const w=p.node.lastChild.offsetWidth,town=p.node.classList.contains('town');
          const left=p.node.classList.contains('left');p.node.classList.toggle('left',x+w>innerWidth-(left?80:16));
          // Never over the sentence or another name. A town's name stands beside its dot: its box is its own text.
          const b=p.node.lastChild,h=town||b.classList.contains('folds')?b.offsetHeight:0,box=town?(p.node.classList.contains('left')?{left:x-w-12,right:x+3,top:y-h*.62-2,bottom:y+h*.4+2}:{left:x-3,right:x+w+12,top:y-h*.62-2,bottom:y+h*.4+2})
            :{left:x-(p.node.classList.contains('left')?w:4),right:x+(p.node.classList.contains('left')?4:w),top:y-8,bottom:y+Math.max(50,h+31)};
          const text=[x-(p.node.classList.contains('left')?w:0),x+(p.node.classList.contains('left')?0:w)];if(!town&&(text[0]<4||text[1]>innerWidth-4||y>innerHeight-40))ok=false;
          // The way on has the corner beside the line, where nothing of the foot is written.
          if(p.door&&foot){let l=innerWidth,r=0;for(const n of document.querySelector('body>footer').children){const b=n.getBoundingClientRect();if(b.width&&b.height){l=Math.min(l,b.left);r=Math.max(r,b.right)}}foot.left=l-12;foot.right=r+12}
          if(hits(box,taken)||y<14||clear&&!p.door&&hits(box,[clear]))ok=false;
          else if(ok)taken.push(box);
          if(p.door&&foot){foot.left=0;foot.right=innerWidth}
        }
        p.node.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
      }
      if(!ok&&now-refitted>400&&p.node.classList.contains('on'))p.rest=now+1600;
      const on=ok&&!(p.rest>now);if(p.node.classList.contains('on')!==on||p.node.inert===on){p.node.classList.toggle('on',on);p.node.inert=!on} // what is not seen is not reached by the keys either
    }
  }
  // Where small coloured words stand, as shares of the page, for the picture to calm behind them.
  function spots(){
    const w=innerWidth,h=innerHeight,out=[];
    for(const n of host.querySelectorAll('.tag.thing.on .buy')){const b=n.getBoundingClientRect();if(b.width)out.push([(b.left+b.width/2)/w,1-(b.top+b.height/2)/h,b.width/2/w,b.height/2/h])}
    return out;
  }
  // What is under the pointer, said exactly: the number first, then its name.
  function tip(x,y,lines,color,line){
    if(!lines){tipBox?.classList.remove('on');if(hair)hair.hidden=true;return}
    if(!tipBox){tipBox=node('div','tip');host.append(tipBox);hair=node('i','hair');host.append(hair)}
    tipBox.replaceChildren(...lines.map(([value,name,key])=>{const r=node('p','');if(key){const k=node('i','key');k.style.background=key;r.append(k)}r.append(node('b','',value));if(name)r.append(node('span','',name));return r}));
    // A tip that comes glides only from where it was shown, never from the corner.
    tipBox.style.transition=tipBox.classList.contains('on')?'':'none';tipBox.classList.add('on');const w=tipBox.offsetWidth,h=tipBox.offsetHeight;
    tipBox.style.transform='translate('+Math.round(Math.max(8,Math.min(innerWidth-w-8,x+(x>innerWidth*.62?-w-16:16))))+'px,'+Math.round(Math.max(8,y-h-14))+'px)';
    hair.hidden=!line;if(line){hair.style.transform='translate('+line[0].toFixed(1)+'px,'+line[1].toFixed(1)+'px)';hair.style.height=line[2].toFixed(1)+'px'}
  }
  // Ways the model offers on this screen: the viewer takes one with a press.
  function offers(step){
    if(!leaf||leaf.step!==step||!step.offers?.length)return;
    let row=[...leaf.children].find(c=>c.classList.contains('offers'));
    if(!row){row=node('p','offers');leaf.append(row)}
    row.replaceChildren(...step.offers.map((o,i)=>{const b=node('button','',o.label);b.type='button';b.onclick=e=>{e.stopPropagation();b.disabled=true;onOffer(step,i)};return b}));
  }
  // Where the words of the sentence and of the rows under it really are: the block they stand in is often much wider.
  const span=document.createRange();
  function inked(){
    const b=leaf.getBoundingClientRect(),now=performance.now();if(leaf.classList.contains('sheet'))return b;
    if(!(now-leaf.inkedAt<250)){
      leaf.inkedAt=now;let l=1e9,r=-1e9;
      for(const n of leaf.children){if(n.classList.contains('ghost')||!n.firstChild)continue;if(n.matches('.thread,.dial')){const q=n.getBoundingClientRect();l=Math.min(l,q.left);r=Math.max(r,q.right);continue}
        for(const k of n.matches('.line')?[n]:n.children){span.selectNodeContents(k);const q=span.getBoundingClientRect();if(q.width){l=Math.min(l,q.left);r=Math.max(r,q.right)}}}
      leaf.inked=r>l?[l-b.left,r-b.left]:[0,b.width];
    }
    const [l,r]=leaf.inked;return {left:b.left+l,right:b.left+r,width:r-l,top:b.top,bottom:b.bottom,height:b.height};
  }
  // Where words stand, as shares of the page: no grain of the stage lies there.
  function kept(){
    const w=innerWidth,h=innerHeight,out=[];
    for(const n of [leaf,...host.querySelectorAll('.mark.on b,.tag.on')]){if(!n||n.classList.contains('gone'))continue;const b=n.getBoundingClientRect();if(b.width)out.push([(b.left+b.width/2)/w,1-(b.top+b.height/2)/h,(b.width/2+5)/w,(b.height/2+3)/h])}
    return out;
  }
  return {offer:offers,tip,spots,kept,refigure,redraw:()=>{onTake.draw();card?.draw()},marks(){for(const p of pins)p.node.mark?.();card?.draw()},speak,annotate,leave,door,follow,get step(){return leaf?.step},
    ring(x,y){const n=node('i','ring');n.style.left=x+'px';n.style.top=y+'px';host.append(n);setTimeout(()=>n.remove(),1500)},
    box(){
      if(!leaf||leaf.classList.contains('gone'))return [0,0,0,0];
      const b=inked(),w=innerWidth,h=innerHeight;
      return [(b.left+b.width/2)/w,1-(b.top+b.height/2)/h,b.width/2/w*.92,b.height/2/h*.8];
    }};
}
