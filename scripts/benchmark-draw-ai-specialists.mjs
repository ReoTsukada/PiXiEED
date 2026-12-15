// Local deterministic benchmark. No model calls or network access.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createAnimation,getAnimationCelDocument} from '../js/creation/animation-core.mjs';
import {prepareDrawAgentPlan} from '../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits,inspectDrawAiQuality} from '../js/creation/draw-ai-tools.mjs';
import {gridRuns} from '../js/creation/draw-ai-pixel-methods.mjs';

const cases=[
  ['character',['..0000..','.011110.','.012210.','..0110..','.033330.','..0330..','..0..0..','..0..0..']],
  ['landscape',['22222222','22212222','22111222','22111122','33333333','33003333','33003333','33333333']],
  ['item',['.....00.','....010.','...0110.','..0110..','.0110...','00330...','.030....','..00....']],
  ['architecture',['..0000..','.011110.','01111110','03333330','03033030','03333330','03033030','00000000']],
  ['creature',['.0....0.','.00..00.','01111110','01211210','01111110','.033330.','..0..0..','..0..0..']],
  ['animation',['...00...','..0110..','..0110..','...00...','..0330..','.033330.','..0..0..','.0....0.']],
  ['effects',['...1....','...11...','.1.210..','..2211..','1122211.','..112...','...11...','....1...']],
  ['partial-edit',['00000000','01111110','01122110','01122110','01111110','00000000','........','........']]
];
const colors=['#202038','#e04050','#ffd080','#4880c0'];
function fixture(){
  let animation=createAnimation({width:8,height:8,palette:colors});
  let active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
  return {snapshot:()=>({animation,active,mask:null}),async stage(operations){
    const r=await prepareDrawAgentPlan(animation,active,{type:'batch',operations});
    animation=r.animation;active=r.active;return r.result;
  }};
}
function pixels(s){const {animation:a,active}=s.snapshot();return Array.from(getAnimationCelDocument(a,active.frameId,active.layerId).pixels);}
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
for(const [name,rows] of cases){
  const times={pixels:[],grid:[]};let changed=0;
  for(let round=0;round<11;round++){
    const a=fixture(),b=fixture(),before=b.snapshot();
    const runs=gridRuns(rows,colors,{x:0,y:0},8,8);
    const cells=runs.flatMap(r=>Array.from({length:r.x2-r.x1+1},(_,i)=>({x:r.x1+i,y:r.y,colorIndex:r.colorIndex})));
    let t=performance.now();
    await a.stage([{type:'pixels.set',frameId:'$active',layerId:'$active',pixels:cells}]);
    const p=performance.now()-t;t=performance.now();
    await applyDrawAiEdits(b,[{kind:'grid',at:{x:0,y:0},colors,rows}]);
    const g=performance.now()-t;
    assert.deepEqual(pixels(a),pixels(b));
    changed=inspectDrawAiQuality(before,b.snapshot()).changed;
    if(round){times.pixels.push(p);times.grid.push(g);}
  }
  console.log(JSON.stringify({name,changed,pixelMedianMs:+median(times.pixels).toFixed(3),gridMedianMs:+median(times.grid).toFixed(3),identical:true,apiCalls:0}));
}
