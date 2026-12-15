import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnimation,getAnimationCelDocument} from '../../js/creation/animation-core.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits,inspectDrawAiQuality} from '../../js/creation/draw-ai-tools.mjs';
import {gridRuns,mirroredRuns,outlineRuns,perceptualRamp,colorDistance,cubicPoints,sparkRuns} from '../../js/creation/draw-ai-pixel-methods.mjs';
import {stampRuns} from '../../js/creation/draw-ai-stamp.mjs';

function fixture(mask=null){
  let animation=createAnimation({width:8,height:8,palette:['#000000','#ff0000','#ffffff']});
  let active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
  return {snapshot:()=>({animation,active,mask}),async stage(operations){
    const r=await prepareDrawAgentPlan(animation,active,{type:'batch',operations});
    animation=r.animation;active=r.active;return r.result;
  }};
}
const doc=s=>{const {animation:a,active}=s.snapshot();return getAnimationCelDocument(a,active.frameId,active.layerId);};
test('stamps rotate, mirror, scale and preserve selection',async()=>{
  const placement={at:{x:1,y:1},scale:2,turns:1,flipX:false};
  const s=fixture();
  await applyDrawAiEdits(s,[{kind:'stamp',colors:['#ff0000','#ffffff'],rows:['01','0.'],placements:[placement]}]);
  assert.equal(doc(s).pixels[1*8+1],1);
  assert.equal(doc(s).pixels[1*8+3],1);
  assert.equal(doc(s).pixels[3*8+1],-1);
  assert.equal(doc(s).pixels[3*8+3],2);
  const mask=new Uint8Array(64);mask[9]=1;
  assert.deepEqual(stampRuns(['0'],['#ff0000'],[{at:{x:1,y:1},scale:2,turns:0,flipX:true}],8,8,mask),
    [{y:1,x1:1,x2:1,colorIndex:0}]);
  assert.throws(()=>stampRuns(['0'],['#ff0000'],[{...placement,at:{x:8,y:8}}],8,8));
  assert.throws(()=>stampRuns(['0'],['#ff0000'],Array(33).fill(placement),8,8));
});
test('grid supports skips, erasure, bounds and selection',async()=>{
  const mask=new Uint8Array(64);mask[9]=1;mask[10]=1;
  const s=fixture(mask),before=s.snapshot();
  await applyDrawAiEdits(s,[{kind:'grid',at:{x:1,y:1},colors:['#ff0000','#ffffff'],rows:['01.','_00']}]);
  assert.equal(doc(s).pixels[9],1);assert.equal(doc(s).pixels[10],2);assert.equal(doc(s).pixels[18],-1);
  assert.equal(inspectDrawAiQuality(before,s.snapshot()).outsideSelection,0);
  assert.throws(()=>gridRuns(['0','00'],['#ffffff'],{x:0,y:0},8,8));
  assert.throws(()=>gridRuns(['z'],['#ffffff'],{x:0,y:0},8,8));
  assert.throws(()=>gridRuns(['00'],['#ffffff'],{x:7,y:0},8,8));
  assert.equal(gridRuns(['_'],['#ffffff'],{x:0,y:0},8,8)[0].colorIndex,null);
});
test('outline only fills empty neighbors and mirror reads the original',async()=>{
  const s=fixture();
  await applyDrawAiEdits(s,[{kind:'grid',at:{x:2,y:2},colors:['#ff0000'],rows:['00','00']}]);
  const box={x:0,y:0,width:8,height:8},d=doc(s);
  assert.equal(outlineRuns(d,box,0,false).reduce((n,r)=>n+r.x2-r.x1+1,0),8);
  await applyDrawAiEdits(s,[{kind:'outline',bounds:box,color:'#000000',diagonal:false}]);
  assert.equal(doc(s).pixels[2*8+2],1);
  const before=doc(s),runs=mirroredRuns(before,box,'horizontal');
  await applyDrawAiEdits(s,[{kind:'mirror',bounds:box,axis:'horizontal'}]);
  assert.equal(doc(s).pixels[2*8+5],1);assert.ok(runs.length);
});
test('perceptual ramps, curves and seeded effects are deterministic',async()=>{
  assert.deepEqual(perceptualRamp('#000000','#ffffff',3).filter((_,i)=>i!==1),['#000000','#ffffff']);
  assert.equal(colorDistance('#123456','#123456'),0);
  assert.ok(colorDistance('#000000','#ffffff')>0.99);
  const points=[{x:0,y:0},{x:1,y:7},{x:6,y:7},{x:7,y:0}],curve=cubicPoints(points);
  assert.deepEqual(curve[0],points[0]);assert.deepEqual(curve.at(-1),points[3]);
  const args=[{x:4,y:4},4,20,42,8,8];
  assert.deepEqual(sparkRuns(...args),sparkRuns(...args));assert.ok(sparkRuns(...args).every(p=>p.x>=0&&p.x<8&&p.y>=0&&p.y<8));
  const s=fixture();await applyDrawAiEdits(s,[{kind:'curve',points,color:'#ff0000',size:1}]);
  assert.ok(doc(s).pixels.some(p=>p>=0));
});
test('rejected review keeps the published canvas when no correction is made',async()=>{
  const {runDrawAiAgent}=await import('../../js/creation/draw-ai-agent.mjs');
  const s=fixture();let commits=0;
  const responses=[
    {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:1,y:1}],color:'#ff0000',size:1}]},continuation:'a'},
    {tool:'finish',args:{message:'完了'},continuation:'b'},
    {tool:'review_result',args:{accepted:false,issues:['輪郭を修正']},continuation:'c'},
    {tool:'finish',args:{message:'完了'},continuation:'d'}
  ];
  const draw={beginAiSession:()=>({...s,commit(){commits++;return {changed:true};},close(){}})};
  const result=await runDrawAiAgent({draw,config:{url:'https://test.invalid'},prompt:'点を描いて',
    isAuthorized:()=>true,preview:()=> 'image',fetcher:async()=>Response.json(responses.shift())});
  assert.match(result.message,/反映済み/);assert.equal(commits,1);
});
