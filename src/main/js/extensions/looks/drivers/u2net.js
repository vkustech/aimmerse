// U2-Net (small), which lifts a subject off its background in the page, fetched once and checked.
// Fetched and served by models.js; this file declares where it comes from.
export const id='u2net',kind='library',declares=[
  {id:'u2net',provider:'page-models',name:'U2-Net (small)',kind:'models',purpose:'Lifts a subject off its background where the system cannot do it by itself.',
    entry:{file:'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx'},also:['*.githubusercontent.com'],sends:'only the address; GitHub hands the download on to its own file servers'}
];
