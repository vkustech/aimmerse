'use strict';
// Everything readable is real text in the page, placed by the moving picture.
function makeWords(host,stage,{onForm,onUp,onOpen,format,money,onDoor,onThing,onTake,onView,onOffer=()=>{},sheet,say,edited=()=>false}){
  let leaf,pins=[],board,card,sheetOf,tipBox,hair;
  const node=(tag,name,text)=>{const n=document.createElement(tag);n.className=name;if(text!==undefined)n.textContent=text;return n};
  const link=(text,href)=>{const a=node('a','',text);a.href=href;a.target='_blank';a.rel='noreferrer';return a};
  // A sentence (not a card, which keeps its own place) stands on its last line: a credit, a note or a button that comes
  // under it would lift it all in one frame. It glides to its new place instead.
  const still=matchMedia('(prefers-reduced-motion: reduce)');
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
  function fit(n){
    if(!n?.isConnected||n.classList.contains('gone')||n.classList.contains('sheet')||!n.matches('.listed,.coded'))return;
    if(!probe){probe=node('i','fit-probe');host.append(probe)}
    n.classList.remove('fit-1','fit-2','fit-3','fit-4');n.style.removeProperty('--fit');n.style.removeProperty('--room');
    const atTop=document.documentElement.dataset.place==='top',y=host.getBoundingClientRect().top+n.offsetTop;
    const room=atTop?innerHeight-probe.offsetHeight-8-y:y+n.offsetHeight-probe.offsetTop-8,fits=()=>n.offsetHeight<=room;
    const steps=[()=>n.classList.add('fit-1'),
      ()=>{if(n.querySelectorAll('.list>li').length<6||innerWidth<900)return false;n.classList.add('fit-2')},
      ()=>{n.classList.add('fit-3');for(let i=0,f=1;i<2&&!fits()&&f>.7;i++){f=Math.max(.7,f*room/n.offsetHeight);n.style.setProperty('--fit',f.toFixed(3))}},
      ()=>{const list=n.querySelector('.list,.code');if(!list)return false;n.classList.add('fit-4');n.style.setProperty('--room',Math.max(48,Math.floor(room-(n.offsetHeight-list.offsetHeight)))+'px')}];
    for(const step of steps){if(fits())break;step()}
    n.top=n.offsetTop;
  }
  addEventListener('resize',()=>fit(leaf));
  // Words go the way they came: one after another, each from how it looks now.
  function dissolve(n){
    glide.unobserve(n);if(still.matches)return;
    const all=[...n.children].filter(w=>w.className==='w'),from=all.map(w=>{const c=getComputedStyle(w);return {opacity:c.opacity,transform:c.transform,filter:c.filter}});
    all.forEach((w,i)=>w.animate([from[i],{opacity:0,transform:'translateY(-.3em) scale(1.04)',filter:'blur(7px)'}],{duration:620,delay:Math.min(i,24)*14,easing:'ease-in',fill:'both'}));
  }
  // What leaves keeps its place and size, whatever the next scene's layout is.
  function freeze(n){
    if(n.classList.contains('sheet'))return;
    const r=n.getBoundingClientRect(),h=host.getBoundingClientRect(),c=getComputedStyle(n);
    Object.assign(n.style,{left:(r.left-h.left)+'px',top:(r.top-h.top)+'px',right:'auto',bottom:'auto',translate:'none',width:Math.ceil(r.width+1)+'px',maxWidth:'none',fontSize:c.fontSize,textAlign:c.textAlign});
  }
  function leave(){
    const old=leaf,gone=pins;leaf=null;card=null;pins=[];tip();
    if(sheetOf){const s=sheetOf;sheetOf=null;s.classList.remove('on');setTimeout(()=>s.remove(),500)}
    if(board){const b=board;board=null;b.classList.remove('on');setTimeout(()=>b.remove(),600)}
    if(old){freeze(old);dissolve(old);old.classList.add('gone');setTimeout(()=>old.remove(),1150)}
    for(const p of gone){p.node.classList.remove('on');setTimeout(()=>p.node.remove(),700)}
  }
  function pin(node,place,after=0,keep){host.append(node);pins.push({node,place,due:performance.now()+after,free:keep?.free,graph:keep?.graph,links:keep?.links||0});return node}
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
      const tag=node('span','tag big',format(value)+' %');tag.append(node('small','',name));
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
  function speak(step){
    leave();
    if(step.card){card=sheet(step);leaf=card.box;host.append(leaf);leaf.step=step;offers(step);return}
    leaf=node('section','leaf'+(step.place?' quiet':''));
    // The words that carry the sentence are told apart: by colour, and by coming last.
    const at=step.key?step.say.indexOf(step.key):-1,end=at+(step.key||'').length;let from=0,keys=0;
    if(step.arrive)leaf.dataset.arrive=step.arrive;
    step.say.split(/\s+/).forEach((word,i,all)=>{
      const start=step.say.indexOf(word,from);from=start+word.length;
      const key=at>=0&&start<end&&from>at,w=node('span','w'+(key?' k':''),word+(i<all.length-1?' ':''));w.style.setProperty('--i',key?all.length+2+keys++:i);leaf.append(w);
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
    host.append(leaf);leaf.step=step;stand();fit(leaf);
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
  // Credits, names and numbers belong to the picture and come with it. They
  // are redrawn if the picture becomes a better one.
  function annotate(step){
    if(!leaf||leaf.step!==step)return;
    if(card)return card.draw();
    const sign=JSON.stringify([step.chart?.key,step.mechanism?!!step.image:!!step.image?.scene&&stage.opened!==null,edited(step),step.photo?.id,step.photo?.marks,step.source?.title,!!step.shape,!!step.model,!!step.mechanism,!!step.atlas,!!step.fig,step.view,step.things?.length]);
    if(leaf.sign===sign)return;
    leaf.sign=sign;
    leaf.querySelector('.source')?.remove();leaf.querySelector('.sides')?.remove();leaf.querySelector('.way')?.remove();if(sheetOf&&step.chart?.form!=='table'){sheetOf.remove();sheetOf=null}
    pins=pins.filter(p=>{if(p.door)return true;p.node.classList.remove('on');setTimeout(()=>p.node.remove(),700);return false});
    const from=node('p','source');
    if(step.photo){const credit=(step.photo.guest?step.photo.author:step.photo.work?step.photo.author:'Photo: '+[step.photo.author,step.photo.license].filter(Boolean).join(', '))+(edited(step)?', '+say.edited:'');from.append(step.photo.href?link(credit,step.photo.href):node('span','',credit))}
    if(step.atlas){
      const {span,raise,credit,globe}=step.atlas,w=span>=10?Math.round(span).toLocaleString(document.documentElement.lang):span.toFixed(1);
      from.append(node('span','',(globe?say.globe:say.width(w))+(raise?' · '+say.raised(raise):'')));from.append(link(credit,'https://www.openstreetmap.org/copyright'));
    }
    // A picture whose credit is its own host names that host once; the copy with a link stays.
    if(step.source){const name=(step.source.live?'':'Wikipedia: ')+step.source.title,same=step.photo&&from.firstChild?.textContent===name?from.firstChild:null,shown=step.source.href?link(name,step.source.href):node('span','',name);if(!same)from.append(shown);else if(same.tagName!=='A'&&step.source.href)same.replaceWith(shown)}
    if(step.chart){
      // The same numbers in another shape, or as plain numbers; and the way back up.
      const c=step.chart,sides=node('p','sides forms');
      for(const f of c.all){const b=node('button','',say['form_'+f]);b.type='button';b.ariaPressed=String(f===c.form);b.onclick=e=>{e.stopPropagation();if(f!==c.form)onForm(step,f)};sides.append(b)}
      if(c.path.length){const way=node('p','way');[null,...c.path].forEach((n,i,all)=>{const b=node(i<all.length-1?'button':'span','',n?n.n:step.fig.title||say.whole);if(i<all.length-1){b.type='button';b.onclick=e=>{e.stopPropagation();onUp(step,i)}}way.append(b)});leaf.append(way)}
      leaf.append(sides);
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
      const sides=node('p','sides'),both=[[step.photo.work?say.original:say.photoView,false],[say.scene,true]].map(([name,v])=>{
        const b=node('button','',name);b.type='button';b.onclick=e=>{e.stopPropagation();onOpen(step,v);show()};sides.append(b);return [b,v]});
      const show=()=>both.forEach(([b,v])=>{b.ariaPressed=String((step.mechanism?!step.bare:stage.opened??true)===v)});show();leaf.append(sides);
    }
    if(from.childElementCount)leaf.append(from);
    offers(step);fit(leaf);
    if(step.place)controls(step);
    if(step.things&&step.spots&&!step.card)step.things.forEach((t,i)=>{
      const n=node('div','tag thing'),name=node('button','name',t.name);name.type='button';n.append(name);
      name.onclick=e=>{e.stopPropagation();onThing(step,t)};
      // A thing without a picture says a line about itself.
      if(t.plain&&t.note)n.append(node('span','about',t.note));
      if(t.price!==undefined){
        const row=node('span','buy');row.append(node('b','',money(t.price,t.currency)));if(t.unit&&t.plain)row.append(node('small','',' / '+t.unit));
        if(step.place?.basket){
          const take=node('button','take');take.type='button';take.ariaLabel=say.take+': '+t.name;
          const mark=()=>{const c=onTake.count(t);take.textContent=c?String(c):'+';take.classList.toggle('some',c>0)};
          mark();n.mark=mark;take.onclick=e=>{e.stopPropagation();onTake(t)};row.append(take);
        }
        n.append(row);
      }
      n.style.setProperty('--room',Math.round(step.place?Math.min(step.cell*innerWidth*.80,260):Math.min(innerWidth*.86/(innerHeight>innerWidth*1.05?2:step.things.length),300))+'px');
      pin(n,()=>place(stage.onPhoto(step.spots[i],true),-.5,.06),700+i*170);
    });
    else if(step.atlas){
      for(const p of step.atlas.places){const n=node('span','mark here');n.append(node('b','',p.label));pin(n,()=>place(stage.onShape(p.xyz)),500)}
      for(const p of step.atlas.names){const n=node('span','mark town'+(p.big?' big':''));n.append(node('b','',p.label));pin(n,()=>place(stage.onShape(p.xyz)),900)}
    }
    else if(step.mechanism){
      // Up to five names of parts that are seen now; the stage chooses them every frame.
      for(let k=0;k<5;k++){const n=node('span','mark here');n.append(node('b','',''));
        pin(n,()=>{const l=stage.mechLabels()[k];if(!l)return null;if(n.firstChild.textContent!==l.text)n.firstChild.textContent=l.text;return place(l.anchor)},700+k*120)}
    }
    else if(step.model){
      step.model.bodies.forEach((b,i)=>{
        if(!b.label)return;
        const [r,g,bl]=b.color.slice(1).match(/../g).map(h=>parseInt(h,16)),n=node('span','tag body'+(step.model.graph?' under':r*.3+g*.55+bl*.15>150?' dark':''),b.label);
        const links=step.model.graph?(step.model.links||[]).filter(l=>l.a===b.id||l.b===b.id).length:0;
        pin(n,()=>{const p=stage.onBody(i);if(!p)return null;n.style.setProperty('--near',Math.min(1.5,Math.max(.6,2.6/p[2])).toFixed(2));return [...place(p,-.5,-.5),p[2]]},400,{free:true,graph:!!step.model.graph,links});
      });
    }
    else if(step.chart){
      for(const t of step.chart.texts){
        const n=node('span','tag fig'+(t.dim?' dim':''),t.text);n.style.fontSize=t.size.toFixed(1)+'px';n.style.fontWeight=t.weight;if(t.sub)n.append(node('small','',t.sub));
        pin(n,()=>place(stage.onShape([t.x,t.y,.02]),t.ax,t.ay),380+Math.random()*260,{free:t.free});
      }
    }
    else if(step.fig)chart(step.fig);
    else for(const [i,m] of (step.photo&&!step.shape&&!step.model&&!step.mechanism?step.photo.marks||[]:[]).entries()){
      const n=node('span','mark '+over(step,m.at));n.append(node('b','',m.text));
      pin(n,()=>place(stage.onPhoto(m.at)),900+i*350);
    }
  }
  // The next subject, named where it already gathers in the present one.
  // If the sentence already names what comes next, that word shows the way: a
  // thread is drawn under it, and pressing it goes there.
  const stem=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  function lead(next){
    if(!leaf||card||leaf.ledFor===next.id)return;leaf.ledFor=next.id;
    for(const w of leaf.querySelectorAll('.w.lead'))w.classList.remove('lead');
    const keys=String(next.focus||'').split(/\s+/).map(stem).filter(k=>k.length>=4);
    for(const w of leaf.querySelectorAll('.w')){
      const s=stem(w.textContent);if(s.length<4)continue;
      if(!keys.some(k=>{let n=0;while(n<k.length&&n<s.length&&k[n]===s[n])n++;return n>=Math.max(4,Math.min(k.length,s.length)-2)}))continue;
      // The thread lies under the word only, not under the space after it.
      if(!w.classList.contains('k')&&/\s$/.test(w.textContent)){w.textContent=w.textContent.replace(/\s+$/,'');w.after(document.createTextNode(' '))}
      w.classList.add('lead');w.onclick=e=>{e.stopPropagation();onDoor()};
    }
  }
  function door(next){
    lead(next);
    if(pins.some(p=>p.door))return;
    const n=node('button','mark door '+(leaf?.step?.photo?.door?over(leaf.step,leaf.step.photo.door):''));n.type='button';n.append(node('b','',next.focus));if(next.move)n.dataset.move=next.move;
    n.onclick=e=>{e.stopPropagation();onDoor()};
    stage.call();pin(n,()=>place(stage.door),900);pins.at(-1).door=true;
  }
  // A name on a photograph reads against what is really behind it: dark words
  // with a light halo on bright parts, light words with a dark halo on dark ones.
  function over(step,at){
    const bitmap=step.image?.bitmap;if(!bitmap||!at)return '';
    if(!step.lights){const c=new OffscreenCanvas(24,24),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bitmap,0,0,24,24);step.lights=x.getImageData(0,0,24,24).data}
    const i=(Math.min(23,Math.max(0,at[1]*24|0))*24+Math.min(23,Math.max(0,at[0]*24|0)))*4,d=step.lights,lin=v=>(v/255)**2.2;
    return .2126*lin(d[i])+.7152*lin(d[i+1])+.0722*lin(d[i+2])>.2?'over-light':'over-dark';
  }
  // Where the pointer is: a name of a graph with no room of its own shows while its part is pointed at.
  let pointer=null;addEventListener('pointermove',e=>{pointer=[e.clientX,e.clientY]},{passive:true});
  function follow(){
    const now=performance.now(),taken=[];
    if(leaf){
      const b=leaf.getBoundingClientRect();taken.push(b);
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
        else if(size){x=Math.min(Math.max(x+size[0]*at[2],8),innerWidth-size[0]-8);y+=size[1]*at[3];
          // A name of a figure never stands on the sentence: there it gives way.
          if(ok&&leaf&&p.node.classList.contains('fig')&&hits({left:x,right:x+size[0],top:y,bottom:y+size[1]},[taken[0]]))ok=false;
          if(ok&&!p.free)taken.push({left:x-6,right:x+size[0]+6,top:y-4,bottom:y+size[1]+4});
          if(ok&&p.free){const box={left:x-2,right:x+size[0]+2,top:y-1,bottom:y+size[1]+1};if(hits(box,taken)||hits(box,near))ok=false;else near.push(box)}}
        else{
          const w=p.node.lastChild.offsetWidth;
          const left=p.node.classList.contains('left');p.node.classList.toggle('left',x+w>innerWidth-(left?80:16));
          // Never over the sentence or another name.
          const box={left:x-(p.node.classList.contains('left')?w:4),right:x+(p.node.classList.contains('left')?4:w),top:y-8,bottom:y+50};
          if(hits(box,taken)||y<14)ok=false;
          else if(ok)taken.push(box);
        }
        p.node.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
      }
      if(!ok&&p.node.classList.contains('on'))p.rest=now+1600;
      p.node.classList.toggle('on',ok&&!(p.rest>now));
    }
  }
  // Where small coloured words stand, as shares of the page, for the picture to calm behind them.
  function spots(){
    const w=innerWidth,h=innerHeight,out=[];
    for(const n of host.querySelectorAll('.tag.thing.on .buy,.mark.door.on b')){const b=n.getBoundingClientRect();if(b.width)out.push([(b.left+b.width/2)/w,1-(b.top+b.height/2)/h,b.width/2/w,b.height/2/h])}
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
  return {offer:offers,tip,spots,redraw:()=>{onTake.draw();card?.draw()},marks(){for(const p of pins)p.node.mark?.();card?.draw()},speak,annotate,leave,door,follow,get step(){return leaf?.step},
    ring(x,y){const n=node('i','ring');n.style.left=x+'px';n.style.top=y+'px';host.append(n);setTimeout(()=>n.remove(),1500)},
    box(){
      if(!leaf||leaf.classList.contains('gone'))return [0,0,0,0];
      const b=leaf.getBoundingClientRect(),w=innerWidth,h=innerHeight;
      return [(b.left+b.width/2)/w,1-(b.top+b.height/2)/h,b.width/2/w*.92,b.height/2/h*.8];
    }};
}
