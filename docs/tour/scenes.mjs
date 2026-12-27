// The tour: what is typed, and what the writer answers to it. The lines are the ones a writer gives (the step format of
// src/main/js/core/voices.js); everything else in a scene (pictures, credits, the map, the network, the numbers) the
// product finds by itself. Per scene, for the stand-in writer and the check, never shown:
//   eye     what the eye answers for the picture whose title fits "take" (of several rules the first that fits); without a fitting title it refuses and the
//           product looks further. "second" is the same for the other picture of a pair
//   links   ways onward, offered while the scene is on air; an address stays in the saved journey as a link
//   need    what is asked of the product before the scene is written (real numbers, the lines of a city)
export const docs='https://github.com/idleware/aimmerse/blob/master/docs/',site='https://idleware.github.io/aimmerse/',repo='https://github.com/idleware/aimmerse';
export const title='aimmerse';
// The first steps: the demo. Its first sentence makes five claims (endless, AI-written, visual, hyperpersonalised,
// adaptive), and the scenes after it prove them one by one: each begins with the word it proves, which the page sets in
// its accent, and shows the proof. Read down the accented words and the first sentence is back.
// (The kingfisher's words are those of a search the recordings have made before, so its picture does not depend on the hour.)
const paper={color:'#1f3f7a',look:{theme:'light',ground:'#e8dcc3',accent:'#1f3f7a',font:'serif',manner:'carved',mannerAmount:.62,river:'waves',density:.4,follow:1}};
const steps=[
  {line:'what is aimmerse',picture:'logo',scenes:[
    {step:{focus:'aimmerse',say:'An endless, AI-written visual channel in your browser. Hyperpersonalised and adaptive UX.',key:'visual channel',color:'#aa82ff',river:'silk',world:{air:'#1a1230',light:'soft',drift:'none'}}},
  ]},
  {line:'kingfisher',scenes:[
    {step:{see:'common kingfisher on a branch',focus:'Visual',say:'Visual: the kingfisher steps out of its photograph, close enough to count its feathers.',key:'Visual',color:'#7fdcc8',river:'silk',world:{air:'#141a10',light:'soft',drift:'none'}},
      eye:{take:/opening its wings/i,ground:'own',core:[640,470],part:[400,170,470,600],near:true}},
  ]},
  {line:'make a form of Leonardo\'s polyhedron',scenes:[
    {step:{see:'Leonardo da Vinci polyhedron Divina proportione',wiki:'Rhombicuboctahedron',focus:'AI-written',say:'AI-written: a moment ago this was a drawing by Leonardo. Now it is a form you can turn.',key:'AI-written',color:'#d9a45c',river:'silk',world:{air:'#211a12',light:'warm',drift:'dust'},solid:'the open frame of the drawing: a rhombicuboctahedron of flat struts'},
      eye:{take:/vigintisex/i,drawn:true}},
  ]},
  {line:'how do Jupiter\'s moons move',scenes:[
    {step:{see:'Jupiter Hubble',wiki:'Jupiter',focus:'Endless',say:'Endless: it keeps going by itself. Io laps Jupiter four times for every round of Ganymede.',key:'Endless',color:'#e3b27a',river:'rings',world:{air:'#1c130d',light:'low',drift:'none'},model:'Jupiter and its four large moons on their orbits'},
      eye:{take:/opal 2024|hubble visible view/i}},
  ]},
  {line:'Van Gogh\'s kingfisher',scenes:[
    {step:{work:'The Kingfisher',by:'Vincent van Gogh',see:'Van Gogh kingfisher',focus:'Adaptive',say:'Adaptive: the screen takes the manner of what it shows. For Van Gogh, night and a swirling line.',key:'Adaptive',color:'#f2c230',
      look:{manner:'swirl',mannerAmount:.62,river:'vortex',accent:'#f2c230',density:.4,follow:1}},eye:{take:/Kingfisher/}},
    // It goes on by itself, and the screen turns from dark to light.
    {step:{...paper,work:'The Great Wave off Kanagawa',by:'Katsushika Hokusai',wiki:'The Great Wave off Kanagawa',focus:'Dark or light',say:'For Hokusai, paper and a carved letter. Dark or light, as the picture asks.',key:'Dark or light'},eye:{take:/./}},
  ]},
  {line:'the hunters in the snow',scenes:[
    {step:{work:'The Hunters in the Snow',by:'Pieter Bruegel the Elder',wiki:'The Hunters in the Snow',focus:'Hyperpersonalised',say:'Hyperpersonalised: a word turns it, a touch opens a detail, and it remembers what held you.',key:'Hyperpersonalised',color:'#b9c7a0',river:'silk',world:{air:'#1c2a2a',light:'cold',drift:'snow'}},
      eye:{take:/./,tour:[
        {part:[40,510,400,470],say:'Three men, a pack of tired dogs, and one fox to show for it.'},
        {part:[600,520,350,190],say:'Far below, people skate and play on the frozen ponds.'},
        {part:[10,480,190,200],say:'By the inn, a pig is singed over an open fire.'}]}},
  ]},
  {line:'how do I start it',scenes:[
    {step:{work:'Astronomers Studying an Eclipse',by:'Antoine Caron',see:'Astronomers Studying an Eclipse Antoine Caron',focus:'One command',say:'One command, any question.',key:'One command',color:'#e9c98f',river:'rings',world:{air:'#0b1220',light:'low',drift:'none'},
      code:{lang:'sh',text:'npx aimmerse what causes a solar eclipse\n\n# Codex writes by default. With Claude:\nnpx aimmerse --llm claude\n\n# With any OpenAI-compatible endpoint:\nnpx aimmerse --api <url> --model <id>'}},
      links:[['The code',repo]],
      eye:{take:/caron/i,drawn:true,tour:[]}},
  ]},
  {line:'where do I begin',scenes:[
    {step:{see:'Cosmic Cliffs Carina Nebula Webb',wiki:'Carina Nebula',from:'nasa',or:'nebula James Webb',focus:'Begin',say:'Type a line of your own. Or watch a ready journey first.',key:'of your own',color:'#f2a65a',river:'silk',world:{air:'#14233a',light:'soft',drift:'none'}},
      // The last scene is where the site's other journeys are found: all of them, so no page beside the site needs to list them.
      links:[['All it can do',site+'journeys/review.html'],['Journey: The Great Wave',site+'journeys/great-wave.html'],['Journey: The coral reef',site+'journeys/coral-reef.html'],['Journey: The solar system',site+'journeys/solar-system.html']],
      eye:{take:/cliffs/i}},
  ]},
];
// All it can do says what the viewer does with it, as the first steps say what it is: each scene begins with one word in
// the page's accent (Ask, Compare, Count, Keep, Speak, Trust, Private) and shows it done. What the first steps show already
// (a form from a drawing, worlds on their orbits) is not shown twice; maps and machines wait until they look as good.
const all=[
  {line:'the first spacewalk without a line',scenes:[
    {step:{see:'Bruce McCandless spacewalk 1984',wiki:'Bruce McCandless II',from:'nasa',or:'astronaut manned maneuvering unit',focus:'Ask',say:'Ask: any question opens a channel. Here, the first walk in space with no line, 1984.',key:'Ask',color:'#8fc1ff',river:'silk',world:{air:'#0a1a33',light:'hard',drift:'none'},door:'astronaut'},
      eye:{take:/EVA in 1984|untethered|manned maneuvering/i,ground:'own',marks:[],core:[520,310],part:[300,50,450,520],near:true}},
  ]},
  {line:'how do a leopard and a jaguar differ',scenes:[
    {step:{see:'Indian leopard walking',wiki:'Leopard',versus:{see:'Jaguar male Three Brothers River',wiki:'Jaguar',labels:['Leopard','Jaguar']},focus:'Compare',say:'Compare: ask how two things differ, and they stand side by side. Slim leopard, stocky jaguar.',key:'Compare',color:'#e0a64e',river:'waves',world:{air:'#1f2413',light:'warm',drift:'none'}},
      eye:{take:[/indian male leopard|african leopard male/i,/leopard walking/i],second:[/three brothers/i,/jaguar \(panthera onca/i,/jaguar/i],core:[350,480],core2:[440,480],ground:'own'}},
  ]},
  {line:'how many people are online',scenes:[
    {need:{data:'internet users',places:['World','South Korea','India'],years:[2000,2024]},
      step:{focus:'Count',say:'Count: its numbers are real. One person in six was online in 2005; nearly three in four by 2024.',key:'Count',color:'#6fd3c7',river:'lattice',world:{air:'#0a2226',light:'soft',drift:'none'},fig:{kind:'lines',title:'People online'}}},
  ]},
  {line:'can I keep it and send it',scenes:[
    {step:{see:'Voyager Golden Record',wiki:'Voyager Golden Record',from:'nasa',or:'Sounds of Earth record',focus:'Keep',say:'Keep: a journey saves as one file that plays by itself, like the record sent out with Voyager.',key:'Keep',color:'#e6c35c',river:'rings',world:{air:'#0b1220',light:'low',drift:'stars'}},
      eye:{take:[/sounds of earth/i,/golden record/i,/voyager/i],ground:'own'}},
  ]},
  {line:'does it speak my language',scenes:[
    {step:{work:'The Tower of Babel',by:'Pieter Bruegel the Elder',wiki:'The Tower of Babel (Bruegel)',focus:'Speak',say:'Speak: thirteen languages. Write in yours, and it answers in yours.',key:'Speak',color:'#d8b27c',river:'silk',world:{air:'#20303a',light:'soft',drift:'none'}},
      eye:{take:/./,tour:[]}},
  ]},
  {line:'where does it all come from',scenes:[
    {step:{see:'Trinity College Library Long Room Dublin',wiki:'Library of Trinity College Dublin',or:'old library hall',focus:'Trust',say:'Trust: every source is named. Switch one off, or join one of your own.',key:'Trust',color:'#d2a56a',river:'lattice',world:{air:'#21170f',light:'warm',drift:'dust'}},
      links:[['Configuration',docs+'config.md'],['Extensions',docs+'extensions.md']],
      eye:{take:/long room interior/i}},
    {step:{see:'lighthouse at night beam',or:'lighthouse dusk',wiki:'Lighthouse',focus:'Private',say:'Private: it runs on your computer. What you ask goes out; what it keeps stays in one folder.',key:'Private',color:'#ffd27a',river:'waves',world:{air:'#0e1a2b',light:'low',drift:'none'}},
      // The last scene of all it can do: its own link, then the way back to the first steps and on to every other journey.
      links:[['Privacy',docs+'privacy.md'],['First steps',site],['Journey: The Great Wave',site+'journeys/great-wave.html'],['Journey: The coral reef',site+'journeys/coral-reef.html'],['Journey: The solar system',site+'journeys/solar-system.html']],
      eye:{take:/rademacher|aerial photograph/i}},
  ]},
];
// Two journeys of these chapters. The first steps are short: what it is, how it starts, how it is steered, where to go on.
// The first steps lead on by links: two to a scene at most while it is played (the channel keeps no more of a writer's),
// and all of them on the last scene (build.mjs, offered). The last scene of all it can do leads back and on in the same way.
export const chapters=steps,review=all;
export const scenes=[...steps,...all].flatMap(c=>c.scenes);
