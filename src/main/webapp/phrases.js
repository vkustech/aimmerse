'use strict';
// Where a line may end. Every text the stage lays out is cut here, on the live page and in a saved journey alike. A language
// with spaces ends its lines at them. One written without (Japanese, Chinese, Thai and their kin) is told phrase by phrase,
// by its own words: a mark never begins a line, an opening one never ends it, a number stays with its unit, an ending with
// its word.
// The server counts the reading of a sentence by the same rule (flowReading), so nothing here asks for a page until it lays a text.
(()=>{
  const run=/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u;
  // What may not begin a line, and what may not end one.
  const closes=/^(?![#@&*¿¡§¶\\])[\p{Pe}\p{Pf}\p{Po}\p{Pd}\p{M}ー～〜…々ゝゞヽヾぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ°%％‰℃]/u,opens=/[\p{Ps}\p{Pi}¥￥$£€#＃№第]$/u;
  const units=/^(?:[%‰]|°[CF]?|[mcdkµ]?m[²³]?|[mk]?g|t|[mc]?l|m?s|h|min|[kMGT]?(?:Hz|Wh?|B|b)|[kMGh]?Pa|km\/h|[мск]?м[²³]?|м?кг|[м]?г|т|м?л|ч|мин|[кМГ]?(?:Гц|Вт|Б)|км\/ч|(?:개|년|월|일|명|번|시간|분|초|배|미터|킬로미터|킬로그램)(?:의|에|을|를|이|가|은|는|으?로|과|와|도|만)?|เมตร|กิโลเมตร|กิโลกรัม|ปี|บาท)[\p{P}]*$/u;
  const cutters=new Map(),cutter=lang=>{
    if(!cutters.has(lang)){let c=null;try{c=new Intl.Segmenter(lang||undefined,{granularity:'word'})}catch{}cutters.set(lang,c)}
    return cutters.get(lang);
  };
  // A browser that knows no words: sign by sign, foreign words and numbers whole; a Thai vowel written first keeps its sign.
  const signs=/[\p{sc=Latin}\p{N}]+(?:[.,:]\p{N}+)*|[เแโใไ]?\P{M}\p{M}*/gu;
  const pieces=(text,lang)=>{const c=cutter(lang);return c?[...c.segment(text)].map(s=>s.segment):text.match(signs)||[]};
  // The parts of a run without spaces. `edges`: places inside it where a part must end (the key words are coloured exactly).
  function cut(text,lang,edges,kana){
    const out=[];let from=0;
    for(const whole of pieces(text,lang)){
      const end=from+whole.length,stops=[from,...edges.filter(e=>e>from&&e<end),end];
      for(let i=1;i<stops.length;i++){
        const s=text.slice(stops[i-1],stops[i]),last=out.at(-1),was=last?.text||'',edge=edges.includes(stops[i-1]),word=/[^\p{P}]$/u.test(was);
        const bound=!!last&&(closes.test(s)||opens.test(was)||/[\p{Nd}·・]$/u.test(was)
          ||word&&(/^[\p{sc=Hiragana}ー]+$/u.test(s)&&(was.length<9||s.length===1)||/[\p{sc=Katakana}ー]$/u.test(was)&&/^[\p{sc=Katakana}ー]/u.test(s)
            ||kana&&/^\p{sc=Han}$/u.test(s)&&/^\p{sc=Han}{1,3}$/u.test(was)||!kana&&/^\p{sc=Han}$/u.test(s)&&/^\p{sc=Han}{1,2}$/u.test(was)&&!last.word||!kana&&/^[的了着过過吗嗎呢吧啊们們地得]$/u.test(s)));
        // A mark after the key words takes their colour, as a comma does in a language with spaces.
        if(bound&&(!edge||/^[\p{P}]+$/u.test(s)&&closes.test(s)))last.text+=s;else out.push({text:s,at:stops[i-1],held:bound,word:s.length>1});
      }
      from=end;
    }
    return out;
  }
  // The parts of a text in their order: {text, key, gap: the space before it, held: no line ends before it}.
  globalThis.flowPhrases=(text,{lang,key}={})=>{
    text=String(text??'');const at=key?text.indexOf(key):-1,end=at<0?-1:at+key.length,kana=/[\p{sc=Hiragana}\p{sc=Katakana}]/u.test(text),out=[];let gap='';
    for(const m of text.matchAll(/(\s+)|(\S+)/gu)){
      if(m[1]){gap=/^[\u00a0\u202f]$/.test(m[1])?m[1]:' ';continue}
      const from=m.index,to=from+m[2].length,last=out.at(-1);
      const list=run.test(m[2])?cut(m[2],lang,at<0?[]:[at-from,end-from].filter(e=>e>0&&e<to-from),kana):[{text:m[2],at:0,held:false}];
      list.forEach((p,i)=>{
        const start=from+p.at,near=i||!last?p.held:/^[\p{Pd}]$/u.test(p.text)||/^[\p{P}]+$/u.test(p.text)&&closes.test(p.text)||/^[\p{Ps}\p{Pi}]+$/u.test(last.text)||/\d$/.test(last.text)&&(units.test(p.text)||gap!==' ');
        out.push({text:p.text,key:at>=0&&start<end&&start+p.text.length>at,gap:i?'':out.length?gap:'',held:near});
      });
      gap='';
    }
    return out;
  };
  // A text that takes its lines by itself (a row, a credit, a name): the same places to end a line, and its words unchanged.
  globalThis.flowLay=(n,text,lang)=>{
    text=String(text??'');
    const runs=run.test(text),hangul=/\p{sc=Hangul}/u.test(text);n.classList.toggle('laid',runs||hangul);
    if(!runs){n.textContent=text;return n}
    const all=[];let from=0;
    for(const p of globalThis.flowPhrases(text,{lang:lang||self.flowTongue?.(text)})){
      const at=text.indexOf(p.text,from);if(at>from)all.push(text.slice(from,at));else if(!p.held&&all.length)all.push(document.createElement('wbr'));
      all.push(p.text);from=at+p.text.length;
    }
    n.replaceChildren(...all,text.slice(from));n.normalize();return n;
  };
  // A name pinned to a place. Up to ten signs written without spaces it is one word to the eye and stands on one line; a
  // longer one may fold, at the same places as a sentence. A name with spaces is as it was: one line.
  globalThis.flowName=(n,text,lang)=>{
    globalThis.flowLay(n,text,lang);n.classList.toggle('folds',!!n.querySelector('wbr')&&[...n.textContent].length>10);return n;
  };
  // How long a text is to a reader, in letters of an alphabet: whatever times a sentence by its length counts it here.
  // A sign of Chinese or Japanese says more than a letter does, and a syllable of Hangul is two or three letters written as
  // one. The weights are measured on the site's own demos, the same sentences in English and in translation (2026-12-25):
  // by plain count English is 2.8 to 3.3 times as long as Chinese, 2.2 to 2.5 as Japanese, 1.8 to 1.9 as Korean, marks and
  // spaces included. With these, each comes to about the length of the English.
  const weights=[[/\p{sc=Han}/gu,3],[/[\p{sc=Hiragana}\p{sc=Katakana}ー]/gu,2.6],[/\p{sc=Hangul}/gu,2.2]];
  globalThis.flowReading=text=>{text=String(text??'');return weights.reduce((n,[signs,w])=>n+(text.match(signs)?.length||0)*(w-1),text.length)};
})();
