// The tour: what is typed, and what the writer answers to it. The lines are the ones a writer gives (the step format of
// src/main/js/core/voices.js); everything else in a scene (pictures, credits, the map, the network, the numbers) the
// product finds by itself. Per scene, for the stand-in writer and the check, never shown:
//   eye     what the eye answers for the picture whose title fits "take" (of several rules the first that fits); without a fitting title it refuses and the
//           product looks further. "second" is the same for the other picture of a pair
//   links   ways onward, offered while the scene is on air; an address stays in the saved journey as a link
//   need    what is asked of the product before the scene is written (real numbers, the lines of a city)
//   form    the thing the writer builds when the scene asks for a solid (forms.mjs)
import {frame,jelly} from './forms.mjs';
// The ways onward lead to the pages of the site only, each named by its path from the site's first page: the site has no
// address of its own, and a page leads to another by the way from itself (build.mjs). The package itself is named at the
// foot of every page (journey.js).
export const title='aimmerse';
// The first steps: the demo. Its first sentence makes five claims (endless, AI-generated, visual, hyperpersonalised,
// adaptive). The second scene is the setup; the scenes after it prove the claims one by one: each begins with the word it
// proves, which the page sets in its accent, and shows it by what the product does best: a photograph that parts into
// layers, a drawing that becomes a form, a living thing built for a question, a screen that takes the manner of a picture
// and turns from dark to light. The last one proves that it never ends, and leads on.
// (The kingfisher's words are those of a search the recordings have made before, so its picture does not depend on the hour.)
const paper={color:'#1f3f7a',look:{theme:'light',ground:'#e8dcc3',accent:'#1f3f7a',font:'serif',manner:'carved',mannerAmount:.62,river:'waves',density:.4,follow:1}};
const steps=[
  {line:'what is aimmerse',picture:'logo',scenes:[
    {step:{focus:'aimmerse',say:'An endless, AI-generated visual channel in your browser. Hyperpersonalised and adaptive UX.',key:'visual channel',color:'#aa82ff',river:'silk',world:{air:'#1a1230',light:'soft',drift:'none'}}},
  ]},
  {line:'how do I set it up',scenes:[
    {step:{work:'Astronomers Studying an Eclipse',by:'Antoine Caron',see:'Astronomers Studying an Eclipse Antoine Caron',focus:'Setup',say:'Setup takes one command. Use Codex by default or switch to Claude.',key:'Setup',color:'#e9c98f',river:'rings',world:{air:'#0b1220',light:'low',drift:'none'},
      code:{lang:'sh',text:'npx aimmerse what causes a solar eclipse\n\n# Codex is the default. To use Claude\nnpx aimmerse --llm claude\n\n# With any OpenAI-compatible endpoint:\nnpx aimmerse --api <url> --model <id>'}},
      eye:{take:/caron/i,drawn:true,tour:[]}},
  ]},
  {line:'kingfisher',scenes:[
    {step:{see:'common kingfisher on a branch',focus:'Visual',say:'Visual depth from a single photo. Watch the kingfisher move against the background.',key:'Visual',color:'#7fdcc8',river:'silk',world:{air:'#141a10',light:'soft',drift:'none'}},
      eye:{take:/opening its wings/i,ground:'own',core:[640,470],part:[400,170,470,600],near:true}},
  ]},
  {line:'turn Leonardo\'s drawing into a 3D model',scenes:[
    {step:{see:'Leonardo da Vinci polyhedron Divina proportione',wiki:'Rhombicuboctahedron',focus:'AI-generated',say:'An AI-generated 3D model based on Leonardo’s drawing. Rotate it to see the other side.',key:'AI-generated',color:'#d9a45c',river:'silk',world:{air:'#211a12',light:'warm',drift:'dust'},solid:'the open frame of the drawing: a rhombicuboctahedron of flat struts'},
      eye:{take:/vigintisex/i,drawn:true},form:frame},
  ]},
  // No picture here: the whole scene is a thing the writer builds, in the stage's own threads and grains, with its parts named.
  {line:'how does a jellyfish swim',scenes:[
    {step:{focus:'Hyperpersonalised',say:'Hyperpersonalised scenes start with your question. How does a jellyfish swim? Watch its bell contract and push water out.',key:'Hyperpersonalised',color:'#8fd0ff',river:'waves',world:{air:'#07182c',light:'cold',drift:'dust'},solid:'a jellyfish that swims: its bell squeezes and opens, the mouth arms and the tentacles trail behind'},
      form:jelly},
  ]},
  {line:'Van Gogh\'s kingfisher',scenes:[
    {step:{work:'The Kingfisher',by:'Vincent van Gogh',see:'Van Gogh kingfisher',focus:'Adaptive',say:'Adaptive typography and colour. Here the lettering follows the curves of Van Gogh’s brushstrokes.',key:'Adaptive',color:'#f2c230',
      look:{manner:'swirl',mannerAmount:.62,river:'vortex',accent:'#f2c230',density:.4,follow:1}},eye:{take:/Kingfisher/}},
    // It goes on by itself, and the screen turns from dark to light.
    {step:{...paper,work:'The Great Wave off Kanagawa',by:'Katsushika Hokusai',wiki:'The Great Wave off Kanagawa',focus:'Pale paper',say:'Now look at Hokusai’s wave. Pale paper and sharp lettering echo the woodblock print.',key:'Pale paper'},eye:{take:/./}},
  ]},
  {line:'where do I begin',scenes:[
    {step:{see:'Cosmic Cliffs Carina Nebula Webb',wiki:'Carina Nebula',from:'nasa',or:'nebula James Webb',focus:'Endless',say:'Endless exploration starts with one question. Launch aimmerse or choose a journey below.',key:'Endless',color:'#f2a65a',river:'silk',world:{air:'#14233a',light:'soft',drift:'none'}},
      // The last scene is where the site's other journeys are found: all of them, so no page beside the site needs to list them.
      links:[['All it can do','journeys/review.html'],['Journey: The Great Wave','journeys/great-wave.html'],['Journey: The coral reef','journeys/coral-reef.html'],['Journey: The solar system','journeys/solar-system.html'],['Journey: The VkusVill shop','journeys/vkusvill.html']],
      eye:{take:/cliffs/i}},
  ]},
];
// All it can do says what the viewer does with it, as the first steps say what it is: each scene begins with one word in
// the page's accent (Ask, Compare, Count, Keep, Speak, Trust, Private) and shows it done. What the first steps show already
// (a form from a drawing, a thing built for a question) is not shown twice; maps and machines wait until they look as good.
const all=[
  {line:'the first untethered spacewalk',scenes:[
    {step:{see:'Bruce McCandless spacewalk 1984',wiki:'Bruce McCandless II',from:'nasa',or:'astronaut manned maneuvering unit',focus:'Ask',say:'Ask to see the first untethered spacewalk. Here it is, photographed in 1984.',key:'Ask',color:'#8fc1ff',river:'silk',world:{air:'#0a1a33',light:'hard',drift:'none'},door:'astronaut'},
      eye:{take:/EVA in 1984|untethered|manned maneuvering/i,ground:'own',marks:[],core:[520,310],part:[300,50,450,520],near:true}},
  ]},
  {line:'how do a leopard and a jaguar differ',scenes:[
    {step:{see:'Indian leopard walking',wiki:'Leopard',versus:{see:'Jaguar male Three Brothers River',wiki:'Jaguar',labels:['Leopard','Jaguar']},focus:'Compare',say:'Compare the two cats side by side. The leopard is leaner, the jaguar more heavily built.',key:'Compare',color:'#e0a64e',river:'waves',world:{air:'#1f2413',light:'warm',drift:'none'}},
      eye:{take:[/indian male leopard|african leopard male/i,/leopard walking/i],second:[/three brothers/i,/jaguar \(panthera onca/i,/jaguar/i],core:[350,480],core2:[440,480],ground:'own'}},
  ]},
  {line:'how many people are online',scenes:[
    {need:{data:'internet users',places:['World','South Korea','India'],years:[2000,2024]},
      step:{focus:'Internet use',say:'Internet use rose from one in six people worldwide in 2005 to nearly three in four in 2024.',key:'Internet use',color:'#6fd3c7',river:'lattice',world:{air:'#0a2226',light:'soft',drift:'none'},fig:{kind:'lines',title:'People online'}}},
  ]},
  {line:'can I keep it and send it',scenes:[
    {step:{see:'Voyager Golden Record',wiki:'Voyager Golden Record',from:'nasa',or:'Sounds of Earth record',focus:'Save',say:'Save your journey as a single HTML file. Share it with anyone who has a browser.',key:'Save',color:'#e6c35c',river:'rings',world:{air:'#0b1220',light:'low',drift:'stars'}},
      eye:{take:[/sounds of earth/i,/golden record/i,/voyager/i],ground:'own'}},
  ]},
  {line:'does it speak my language',scenes:[
    {step:{work:'The Tower of Babel',by:'Pieter Bruegel the Elder',wiki:'The Tower of Babel (Bruegel)',focus:'13 languages',say:'Choose from 13 languages. Ask a question in your language and get an answer in the same language.',key:'13 languages',color:'#d8b27c',river:'silk',world:{air:'#20303a',light:'soft',drift:'none'}},
      eye:{take:/./,tour:[]}},
  ]},
  {line:'where does it all come from',scenes:[
    {step:{see:'Trinity College Library Long Room Dublin',wiki:'Library of Trinity College Dublin',or:'old library hall',focus:'Check the sources',say:'Check the sources behind each scene. You can disable a source or add your own.',key:'Check the sources',color:'#d2a56a',river:'lattice',world:{air:'#21170f',light:'warm',drift:'dust'}},
      eye:{take:/long room interior/i}},
    {step:{see:'lighthouse at night beam',or:'lighthouse dusk',wiki:'Lighthouse',focus:'on your computer',say:'aimmerse runs on your computer and saves files locally. Your requests go to the model and any services it uses.',key:'on your computer',color:'#ffd27a',river:'waves',world:{air:'#0e1a2b',light:'low',drift:'none'}},
      // The last scene of all it can do: the way back to the first steps and on to every other journey.
      links:[['First steps','index.html'],['Journey: The Great Wave','journeys/great-wave.html'],['Journey: The coral reef','journeys/coral-reef.html'],['Journey: The solar system','journeys/solar-system.html'],['Journey: The VkusVill shop','journeys/vkusvill.html']],
      eye:{take:/rademacher|aerial photograph/i}},
  ]},
];
// Two journeys of these chapters. The first steps are short: what it is, how it is set up, what it does best, where to go on.
// The first steps lead on by links: two to a scene at most while it is played (the channel keeps no more of a writer's),
// and all of them on the last scene (build.mjs, offered). The last scene of all it can do leads back and on in the same way.
export const chapters=steps,review=all;
export const scenes=[...steps,...all].flatMap(c=>c.scenes);
