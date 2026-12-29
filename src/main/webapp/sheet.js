'use strict';
// The readable side of something the viewer has opened: one thing, or all they
// have gathered. The thing itself floats beside it in the river.
function makeSheet(step,{say,money,number,basket,press,back,order}){
  const box=document.createElement('section');box.className='leaf sheet';
  const node=(tag,name,text)=>{const n=document.createElement(tag);if(name)n.className=name;if(text!==undefined){flowLay(n,text);n.dir='auto'}return n};
  const button=(name,text,act)=>{const b=node('button',name,text);b.type='button';b.onclick=e=>{e.stopPropagation();act(b)};return b};
  const amount=item=>{
    const n=node('span','amount'),count=basket.count(item);
    // A basket that was saved stands as it stood (still): how many of each is read, not changed.
    if(step.card.still){n.append(node('b','',String(count)));return n}
    if(count){const less=button('step','−',()=>basket.less(item));less.ariaLabel=say.labelled(say.oneLess,item.name);n.append(less,node('b','',String(count)))}
    const add=button(count?'step':'add',count?'+':say.take,()=>basket(item));add.ariaLabel=say.labelled(count?say.oneMore:say.take,item.name);n.append(add);
    return n;
  };
  function code(link){
    const rows=qr(link),c=node('canvas','qr'),s=8,quiet=4,size=(rows.length+quiet*2)*s,x=c.getContext('2d');
    c.width=c.height=size;x.fillStyle='#fff';x.fillRect(0,0,size,size);x.fillStyle='#0b0d10';
    rows.forEach((r,y)=>r.forEach((on,i)=>{if(on)x.fillRect((i+quiet)*s,(y+quiet)*s,s,s)}));
    c.setAttribute('role','img');c.ariaLabel=say.scan;
    return c;
  }
  let sign,coded=false;
  function draw(){
    const {card}=step,items=card.basket?basket.items:[card.item],next=JSON.stringify([card,step.say,step.chart,basket.items.map(i=>[i.id,i.count]),step.order,document.documentElement.lang]);
    if(next===sign)return;
    sign=next;
    const parts=[];
    const last=back.to();
    if(!card.still)parts.push(button('back',card.basket||!last?'× '+say.close:'← '+last,back));
    if(card.basket){
      parts.push(node('h2','',say.basket));
      const list=node('ul','held');
      for(const i of items){
        const row=node('li');row.dataset.id=i.id;const name=card.still?node('span','name',i.name):button('name',i.name,()=>press.open(step,i));
        row.append(name,amount(i),node('b','',i.price!==undefined?money(i.price*i.count,i.currency)+(i.unit&&i.plain?' / '+i.unit:''):''));list.append(row);
      }
      parts.push(items.length?list:node('p','says',say.emptied));
      if(!items.length&&basket.last?.length){const r=node('div','actions');r.append(button('',say.undo,()=>basket.undo()));parts.push(r)}
      const priced=items.filter(i=>i.price!==undefined);
      if(priced.length){const sum=node('p','sum');sum.append(node('span','',say.total),...(card.still?[]:[button('clear',say.clear,()=>basket.clear())]),node('b','',money(priced.reduce((s,i)=>s+i.price*i.count,0),priced[0].currency)+(priced.every(i=>i.plain&&i.unit&&i.unit===priced[0].unit)?' / '+priced[0].unit:'')));parts.push(sum)}
    }else{
      const item=items[0];
      parts.push(node('h2','',item?.name||step.focus));
      if(item?.price!==undefined){const row=node('p','price');row.append(node('b','',money(item.price,item.currency)+(item.unit?' / '+item.unit:'')),amount(item));parts.push(row)}
    }
    const known=!(card.basket&&!items.length)&&step.say&&step.say!==step.focus&&step.say!==items[0]?.name;
    if(known)parts.push(node('p','says',step.say));
    else if(!card.ready&&items.length)parts.push(node('p','says waiting',card.basket?say.thinking:say.reading));
    if(step.chart){
      const c=node('div','bars'),high=Math.max(...step.chart.items.map(i=>i[1]))||1;
      for(const [label,v] of step.chart.items){const r=node('div'),line=node('i');line.style.width=Math.max(1,v/high*100)+'%';const track=node('span','track');track.append(line);r.append(node('span','',label),track,node('b','',number(v)));c.append(r)}
      if(step.chart.unit)c.append(node('small','',step.chart.unit));
      parts.push(c);
    }
    if(card.facts.length){const d=node('dl');for(const [k,v] of card.facts)d.append(node('dt','',k),node('dd','',v));parts.push(d)}
    if(card.basket&&card.orders&&items.length){
      const o=node('div','order');
      if(step.order?.link){
        const a=node('a','',say.openOrder);a.href=step.order.link;a.target='_blank';a.rel='noreferrer';
        const t=node('p');t.append(node('span','',say.scan),a);o.append(code(step.order.link),t);
      }else o.append(button('main',step.order?.busy?say.preparing:say.order,()=>order(step)),...(step.order?.failed?[node('p','trouble',say.orderFailed)]:[]));
      parts.push(o);
    }
    if(card.actions.length&&items.length){const r=node('div','actions');card.actions.forEach((a,i)=>r.append(button('',a.label,()=>press(step,i))));parts.push(r)}
    if(step.source){const p=node('p','from',step.source.title);parts.push(p)}
    // What stays the same stays the same node: a button replaced between the press and the release would lose the click.
    // (The ways on that a writer offers under the sheet are not the sheet's own and are left alone.)
    const had=[...box.children].filter(n=>!n.classList.contains('offers'));let at=box.firstElementChild;
    const kept=parts.map(p=>{const i=had.findIndex(n=>n.isEqualNode(p));return i<0?p:had.splice(i,1)[0]});
    for(const n of had){if(n===at)at=n.nextElementSibling;n.remove()}
    for(const p of kept)if(p===at)at=at.nextElementSibling;else box.insertBefore(p,at);
    // The code is taller than the button it stands for: where the sheet is short (a phone) the basket of a saved journey
    // brings it whole into view by itself. (A live one is the viewer's to move: its way back stands at its top.)
    const drawn=!!box.querySelector('.order .qr');
    if(card.still&&drawn&&!coded&&box.scrollHeight>box.clientHeight+1)requestAnimationFrame(()=>box.scrollTo({top:box.scrollHeight,behavior:self.flowCalm?.matches?'auto':'smooth'}));
    coded=drawn;
  }
  // A sheet that was moved under its upper edge fades there, as it does at the lower one.
  box.addEventListener('scroll',()=>box.classList.toggle('under',box.scrollTop>2),{passive:true});
  draw();
  return {box,draw};
}
