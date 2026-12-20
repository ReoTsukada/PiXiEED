import assert from 'node:assert/strict';
import test from 'node:test';
import {resolutionStrategy,resolveParts,verifyLandmarks,referenceShape} from '../../js/creation/draw-resolution.mjs';
import {designScene} from '../../js/creation/draw-native-design.mjs';
import {study,subjects} from '../../scripts/draw-art-studies.mjs';
import {ANIMATION_MAX_DIMENSION} from '../../js/creation/animation-core.mjs';

const points=(...pairs)=>pairs.map(([x,y])=>({x,y}));
const base={feature:'focus',name:'body',role:'mass',color:'#bd787b',material:'round',points:points([0,0],[7,0],[7,7],[0,7])};
const accent={...base,feature:'identity',role:'accent',name:'landmark',color:'#331122',points:points([2,2],[3,2],[3,3])};
const motif={...accent,feature:'texture',name:'thread',points:points([4,5])};
const scene={parts:[base,accent,motif],intent:'balanced',light:'nw',key:'#ffebbb',ambient:'#203246'};
test('native composition protects important features while omitting optional texture',()=>{
 const a=designScene(scene,8,8);
 assert.deepEqual(a.summary.omitted,['thread']);
 assert.equal(a.summary.parts[1].area,1);
 const plan={owner:a.owner,landmarks:a.summary.landmarks};
 const doc={pixels:a.pixels,width:8,palette:a.colors};
 assert.equal(verifyLandmarks(plan,doc).weightedVisibility,1);
 const i=a.owner.indexOf(2);doc.pixels[i]=doc.pixels[0];
 assert.deepEqual(verifyLandmarks(plan,doc).flat,['landmark']);
 doc.pixels[i]=-1;
 assert.deepEqual(verifyLandmarks(plan,doc).missing,['landmark']);
 assert.equal(designScene(scene,48,64).summary.omitted.length,0);
 assert.equal(designScene(scene,48,64,{targetWidth:8,targetHeight:8}).summary.omitted.length,1);
 assert.throws(()=>resolveParts([{...base,points:[{x:8,y:0}]}],8,8,resolutionStrategy(8,8)));
});
test('reference shape preserves occupied bands and aspect, independent of margins',()=>{
 const b=String.fromCharCode(0,0,1,0,0,1,1,1);
 assert.deepEqual(referenceShape(4,2,{left:1,right:3,top:0,bottom:1},b),{ratio:1.5,spans:[[33,67],[0,100]]});
});
test('all original studies at target sizes, non-square tiling, frame and equipment silhouettes',()=>{
 for(const name of subjects)for(const n of [8,16,24,32,48,64,128,256]){
   const parts=study(name,n).map(p=>({...p,feature:p.role==='accent'?'identity':'structure'}));
   const r=designScene({...scene,parts},n,n);
   assert.ok(r.runs.length&&r.summary.usedColors>0);
   assert.ok(r.runs.every(t=>t.y<n&&t.x2<n&&t.x1>=0));
 }
 const n=ANIMATION_MAX_DIMENSION;
 const large=designScene({...scene,parts:[{...base,points:points([0,0],[n-1,0],[n-1,n-1],[0,n-1])}]},n,n);
 assert.equal(large.owner.length,n*n);
 assert.ok(large.pixels.at(-1)>=0);
 for(const [w,h] of [[9,17],[35,13],[48,48],[96,128]]){
   const tile={...base,material:'flat',points:points([0,0],[w-1,0],[w-1,h-1],[0,h-1])};
   const a=designScene({...scene,parts:[tile]},w,h);
   assert.ok(a.pixels.every(c=>c===a.pixels[0]));
 }
});
test('sprite motion keeps bilateral landmarks and a shield on multiple poses',()=>{
 for(const y of [1,2,3,2]){
   const features=[2,5].map(x=>({...accent,name:'eye'+x,points:points([x,y])}));
   const shield={...base,name:'shield',feature:'identity',material:'metal',points:points([5,4],[7,4],[6,7])};
   const r=designScene({...scene,parts:[base,...features,shield]},8,8);
   assert.equal(r.owner[y*8+2],2);assert.equal(r.owner[y*8+5],3);assert.equal(r.owner[62],4);
 }
});
