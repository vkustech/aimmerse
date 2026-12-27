import './home.js';
// Which way a globe looks when it first stands (webapp/atlas.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const atlas=new Function('document','Worker',fs.readFileSync(new URL('../../main/webapp/atlas.js',import.meta.url),'utf8')+';return atlas')({},class{});
const rad=Math.PI/180,unit=([lat,lon])=>[Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)],apart=(a,b)=>Math.acos(Math.min(1,unit(a).reduce((s,v,i)=>s+v*unit(b)[i],0)))/rad;
const looks=(places,at=[0,-30],span=16000)=>atlas.facing({at,span,places:places.map(at=>({label:'x',at}))});
test('A globe looks at the middle of its places, over the date line too; a map of land and a globe without places stay where the writer put them',()=>{
  const cats=[[-17.5,-57],[-2.3,34.8],[7.9,80.8]],mid=looks(cats);for(const p of cats)assert.ok(apart(mid,p)<70,String(mid));
  assert.ok(apart(looks([[10,40]]),[10,40])<1e-3);assert.ok(apart(looks([[0,170],[0,-170]]),[0,180])<1e-3);
  assert.deepEqual(looks([]),[0,-30]);assert.deepEqual(looks(cats,[1,2],3000),[1,2]);
});
test('Places that no half of the globe holds: most of them face the eye',()=>{
  const near=[[0,-30],[25,0],[-20,30]],mid=looks([[0,178],...near]);for(const p of near)assert.ok(apart(mid,p)<50,String(mid));
  assert.ok(apart(looks([[0,0],[0,180]]),[0,0])<1e-3,'of two opposite ones, the first');
});
