// The writing model's own web search: the model finds pages itself; they are then read as the open web.
export const id='web-search',kind='model',declares=[
  {id:'web-search',provider:'writer',settled:true,name:'Web search of the writing model',kind:'open web',purpose:'Finds pages about what the viewer asks when nothing here knows it.',entry:null,
    rule:'The writing model\'s own search (Codex live search, Claude\'s web search, or the --web-model of an endpoint); the pages it names are then read as the open web below.',sends:'the words to find, and what the viewer wants answered'}
];
export const calls={};
