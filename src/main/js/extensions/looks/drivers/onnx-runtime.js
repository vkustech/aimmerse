// ONNX Runtime Web, the runtime of the two small models, fetched once and checked against its SHA-256.
// Fetched and served by models.js; this file declares where it comes from.
export const id='onnx-runtime',kind='library',declares=[
  {id:'onnx-runtime',provider:'page-models',name:'ONNX Runtime Web',kind:'models',purpose:'The runtime of the two small models below, in the viewer\'s browser.',
    entry:{file:'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/{file}'},sends:'only the address'}
];
