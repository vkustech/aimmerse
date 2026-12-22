// Depth Anything V2 Small, which tells how far each part of a photograph is, fetched once and checked.
// Fetched and served by models.js; this file declares where it comes from.
export const id='depth-anything',kind='library',declares=[
  {id:'depth-anything',provider:'page-models',name:'Depth Anything V2 Small',kind:'models',purpose:'Tells how far each part of a photograph is from the camera.',
    entry:{file:'https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx'},also:['*.huggingface.co','*.hf.co'],
    sends:'only the address; Hugging Face hands the download on to its own file servers'}
];
