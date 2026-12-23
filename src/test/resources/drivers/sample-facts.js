// An example of an owner's driver of a library for facts: it answers from what it holds here and reaches nothing
// outside, so it declares nothing; the fetch the host hands it refuses every host.
export const id='sample-facts',kind='library';
export const declares=[];
const held={'tram 28':{title:'Tram 28',text:'A tram line of Lisbon, through the old quarters.',page:'https://en.wikipedia.org/wiki/Lisbon_tramway_network'}};
export const calls={
  async ask(words){return held[String(words).toLowerCase()]||[]}
};
