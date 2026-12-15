import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { createAnimation, getAnimationCelDocument } from '../js/creation/animation-core.mjs';
import { prepareDrawAgentPlan } from '../js/creation/draw-agent-plan.mjs';

const size=128, animation=createAnimation({width:size,height:size,palette:['#000000','#ff0000']});
const active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
const runs=Array.from({length:size},(_,y)=>({y,x1:0,x2:size-1,colorIndex:1}));
const old={type:'batch',operations:runs.map(r=>({type:'pixels.set',frameId:'$active',layerId:'$active',
  pixels:Array.from({length:size},(_,x)=>({x,y:r.y,colorIndex:1}))}))};
const next={type:'raster.paint',frameId:'$active',layerId:'$active',runs};
async function run(operation) {
  const start=performance.now(),result=await prepareDrawAgentPlan(animation,active,operation);
  return {ms:performance.now()-start,pixels:[...getAnimationCelDocument(result.animation,active.frameId,active.layerId).pixels]};
}
const before=[],after=[];
for(let i=0;i<4;i++){
  const a=await run(old),b=await run(next);
  assert.deepEqual(a.pixels,b.pixels);
  if(i){before.push(a.ms);after.push(b.ms);}
}
const median=a=>a.sort((x,y)=>x-y)[1].toFixed(2);
console.log(JSON.stringify({size,iterations:3,oldMedianMs:median(before),rasterMedianMs:median(after)},null,2));
