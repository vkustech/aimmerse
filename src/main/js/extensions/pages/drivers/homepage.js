// The home page of a source's own site, read once for its accent colour (look.js brandOf, in the core).
export const id='homepage',kind='api',declares=[
  {id:'homepage',provider:'open-web',name:'Home page of a brand',kind:'open web',purpose:'The accent colour of a source\'s own site, once, for the screens built from it.',entry:{page:'https://{domain}/'},
    rule:'Only the home page of the domain of a source already opened, with no redirects to another domain, at most a megabyte.',sends:'only the address'}
];
export const calls={};
