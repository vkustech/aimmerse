import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {colours as look} from '../../main/js/core/look.js';
const loud=c=>Math.max(...c);
test('the air of a place colours the ground, not the subject',()=>{
  const tones=[[.02,.02,.02],[.3,.2,.1],[.8,.7,.6],[.2,.15,.1]],t=look.paint(tones,{air:'#0b4a7a'});
  assert.ok(t[0][2]>t[0][0]*4,'the ground is blue');assert.deepEqual(t[1],tones[1]);assert.deepEqual(t[2],tones[2]);
  for(const air of ['#ff0000','#1b1650','#00ff00','#ffffff','#000000'])assert.ok(loud(look.paint(tones,{air})[0])<=.0721,'never loud: '+air);
  assert.deepEqual(look.paint(tones,{air:'#0b4a7a',brand:'#2fbf3a'})[0],look.paint(tones,{brand:'#2fbf3a'})[0],'a shop keeps its own ground');
});
test('the screen continues what the picture has around its subject',()=>{
  // Blue above, sand below, a red thing in the middle that must not count.
  const at=(u,v)=>Math.hypot(u-.5,v-.5)<.25?null:v<.5?[30,90,170]:[170,130,70],{field,own}=look.surround(at,'#1f4a24');
  assert.equal(field.length,9);assert.ok(field[1][2]>field[1][0]*3,'blue stays above');assert.ok(field[7][0]>field[7][2]*2,'sand stays below');assert.ok(own>0);
  const green=look.surround(()=>[40,110,60],'#0b4a7a');assert.equal(green.own,1);assert.ok(green.field.every(c=>c[1]>c[2]),'green water stays green, whatever was named');
  const dusk=look.surround(()=>[70,70,70],'#0b4a7a');assert.equal(dusk.own,0);assert.ok(dusk.field.every(c=>c[2]>c[0]*3),'a dark colourless picture takes the named place');
  const grey=look.surround(()=>[210,210,208],'#0b4a7a');assert.equal(grey.own,.85);assert.ok(grey.field.every(c=>c[2]>c[0]&&c[2]<c[0]*3),'a pale one only a breath of it');
  const sky=look.surround((u,v)=>v<.5?[110,150,215]:[205,200,195],'#6a1c0c');assert.ok(sky.field[1][2]>sky.field[1][0]*2,'a blue sky is not mixed with embers');
  const night=look.surround(()=>[2,2,4],null);assert.ok(night.field.every(c=>loud(c)<.012),'a black sky stays black');
  for(const p of [[255,0,0],[0,0,255],[255,255,255],[0,0,0]])for(const c of look.surround(()=>p,null).field)assert.ok(loud(c)<=.0851&&c.every(Number.isFinite));
  assert.ok(look.surround(()=>null,'#0b4a7a').field.flat().every(Number.isFinite),'a picture that is all subject');
});
test('a viewer who asked for the dark gets no light ground from the model',()=>{
  const dark=look.worn({theme:'dark',ground:null,mine:['theme']},{look:{ground:'#f2e8d0'}});
  assert.ok(look.luminance(look.unhex(dark.ground))<.03);
  assert.equal(look.worn({theme:'dark',ground:null,mine:[]},{look:{ground:'#f2e8d0'}}).ground,'#f2e8d0');
});
