import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAnimation, writeAnimationCel, addAnimationFrame, addAnimationLayer,
  getAnimationCelDocument, composeAnimationFrameRgba, setLayerProperties
} from '../../js/creation/animation-core.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits} from '../../js/creation/draw-ai-tools.mjs';
import {validDrawSessionCommand} from '../../scripts/mcp/draw-session-relay.mjs';

const width=6,height=4;
const pixels=[1,1,2,0,0,1, 1,2,2,0,1,0, 0,0,0,0,1,0, 0,0,0,0,0,0];
function fixture(){
  let a=createAnimation({width,height,palette:['#aa3322','#332211','#1122ff']});
  const active={frameId:a.frames[0].id,layerId:a.layers[0].id};
  a=writeAnimationCel(a,active.frameId,active.layerId,{width,height,pixels:Uint8Array.from(pixels)});
  return {a,active};
}
const op={type:'region.edit',frameId:'$active',layerId:'$active',mode:'objects',action:'split',colorIndex:null,
  name:'部品',seed:{x:0,y:0},bounds:{x:0,y:0,width,height}};
const doc=(a,active)=>getAnimationCelDocument(a,active.frameId,active.layerId).pixels;
const rgba=(a,i=0)=>composeAnimationFrameRgba(a,a.frames[i].id).rgba;

for(const [mode,sizes] of Object.entries({objects:[6,1,2],colors:[6,3],island:[6],color:[6],patch:[3],box:[2]})){
  test('lossless region split '+mode,async()=>{
    const {a,active}=fixture();
    const split=await prepareDrawAgentPlan(a,active,mode==='box'?{...op,mode,bounds:{x:0,y:0,width:2,height:1}}:{...op,mode});
    assert.deepEqual(split.result.partSizes,sizes);
    assert.deepEqual(rgba(a),rgba(split.animation));
    assert.deepEqual(doc(a,active),doc(split.animation,active));
    assert.equal(split.animation.layers[0].locked,true);
    assert.equal(split.animation.layers[0].visible,false);
    assert.equal(a.layers.length,1);
    assert.equal(a.layers[0].visible,true);
    assert.equal(split.active.layerId,split.result.partLayerIds[0]);
    for(let i=0;i<pixels.length;i++){
      const values=split.animation.layers.slice(1).map(l=>doc(split.animation,{...active,layerId:l.id})[i]).filter(p=>p>=0);
      assert.deepEqual(values,pixels[i]?[pixels[i]-1]:[]);
    }
  });
}
test('preserves opacity, occlusion order and non-target frames',async()=>{
  let {a,active}=fixture();
  a=setLayerProperties(a,active.layerId,{opacity:0.5});
  a=addAnimationFrame(a,{copy:false});
  a=writeAnimationCel(a,a.frames[1].id,active.layerId,{width,height,pixels:new Uint8Array(24).fill(2)});
  a=addAnimationLayer(a,{name:'front'});
  const front=a.layers.at(-1).id;
  a=writeAnimationCel(a,active.frameId,front,{width,height,pixels:Uint8Array.from(pixels,x=>x===2?3:0)});
  const r=await prepareDrawAgentPlan(a,active,op);
  assert.equal(r.result.verifiedFrames,2);
  assert.equal(r.animation.layers.at(-1).id,front);
  assert.deepEqual(rgba(a),rgba(r.animation));
  assert.deepEqual(rgba(a,1),rgba(r.animation,1));
});
test('bounded recolor preserves matching pixels elsewhere and shared palette',async()=>{
  const {a,active}=fixture();
  const r=await prepareDrawAgentPlan(a,active,{...op,action:'recolor',mode:'patch',colorIndex:2});
  assert.equal(r.result.changedCount,3);
  assert.deepEqual(r.animation.palette,a.palette);
  assert.deepEqual([...doc(r.animation,active)],pixels.map((p,i)=>[0,1,6].includes(i)?2:p-1));
});
test('empty seed, overflow, hidden, locked and invalid action never change the source',async()=>{
  const {a,active}=fixture(),before=rgba(a);
  for(const extra of [{mode:'island',seed:{x:3,y:0}},{action:'recolor',colorIndex:1},{mode:'box'},{seed:{x:6,y:0}},{mode:'unknown'}])
    await assert.rejects(prepareDrawAgentPlan(a,active,{...op,...extra}));
  for(const change of [{visible:false},{locked:true}])
    await assert.rejects(prepareDrawAgentPlan(setLayerProperties(a,active.layerId,change),active,op));
  let full=a;
  while(full.layers.length<7)full=addAnimationLayer(full);
  await assert.rejects(prepareDrawAgentPlan(full,active,op),/上限/);
  assert.deepEqual(rgba(a),before);
});
test('MCP relay accepts valid split and rejects unbounded or conflicting payloads',()=>{
  const valid=changes=>validDrawSessionCommand({kind:'operation',expectedRevision:0,projectBinding:{projectId:'art',openEpoch:'epoch'},operation:{...op,...changes}});
  assert.ok(valid({}));
  for(const bad of [{colorIndex:2},{action:'recolor'},{mode:'?'},{seed:{x:6,y:0}},{other:1}])assert.equal(valid(bad),false);
});
test('Luna and the MCP plan split the same cel and can edit the selected part',async()=>{
  const {a,active}=fixture();let state={animation:a,active};
  const session={snapshot:()=>state,stage:async operations=>{
    const r=await prepareDrawAgentPlan(state.animation,state.active,{type:'batch',operations});
    state={animation:r.animation,active:r.active};return r.result;
  }};
  const [result]=await applyDrawAiEdits(session,[{kind:'region',...op,color:''}]);
  assert.deepEqual(result.partSizes,[6,1,2]);
  const expected=await prepareDrawAgentPlan(a,active,op);
  assert.deepEqual(doc(state.animation,state.active),doc(expected.animation,expected.active));
  await applyDrawAiEdits(session,[{kind:'region',...op,action:'recolor',mode:'island',color:'#1122ff'}]);
  assert.equal(doc(state.animation,state.active).filter(p=>p===2).length,6);
  assert.deepEqual(doc(a,active),doc(state.animation,active));
});

test('nonrectangular selection clips both splitting and local color replacement',async()=>{
  const {a,active}=fixture();
  const mask=Uint8Array.from(pixels,(_,i)=>Number([0,1,6].includes(i)));
  const one={...op,mode:'box'};
  const r=await prepareDrawAgentPlan(a,active,one,{regionMask:mask});
  assert.deepEqual(r.result.partSizes,[3]);
  assert.deepEqual(rgba(r.animation),rgba(a));
  const recolored=await prepareDrawAgentPlan(a,active,{...one,action:'recolor',colorIndex:2},{regionMask:mask});
  assert.deepEqual([...doc(recolored.animation,active)],pixels.map((p,i)=>mask[i]?2:p-1));
  await assert.rejects(prepareDrawAgentPlan(a,active,{...op,mode:'patch',seed:{x:2,y:0}},{regionMask:mask}));
  await assert.rejects(prepareDrawAgentPlan(a,active,{type:'batch',operations:[one,one]},{regionMask:mask}));
  await assert.rejects(prepareDrawAgentPlan(a,active,one,{regionMask:mask.slice(1)}));
});

test('serialized split preserves the backup and editable layers',async()=>{
  const {serializeAnimationPool,createAnimationFromSerialized}=await import('../../js/creation/animation-core.mjs');
  const {a,active}=fixture();
  const {animation,active:part}=await prepareDrawAgentPlan(a,active,op);
  const restored=createAnimationFromSerialized(animation,serializeAnimationPool(animation));
  assert.deepEqual(doc(restored,active),doc(a,active));
  assert.deepEqual(doc(restored,part),doc(animation,part));
  assert.deepEqual(rgba(restored),rgba(a));
  assert.equal(restored.layers[0].locked,true);
  assert.equal(restored.layers[0].visible,false);
});

test('an all-or-nothing batch can reposition an extracted sprite without touching its backup',async()=>{
  const {a,active}=fixture();
  const moved=await prepareDrawAgentPlan(a,active,{type:'batch',operations:[
    {...op,mode:'island'},
    {type:'selection.transform',frameId:'$active',layerId:'$active',bounds:{x:0,y:0,width:3,height:2},x:0,y:2}
  ]});
  assert.deepEqual(doc(moved.animation,active),doc(a,active));
  assert.equal(doc(moved.animation,moved.active)[0],-1);
  assert.equal(doc(moved.animation,moved.active)[12],0);
  const remainder=moved.result.results[0].remainderLayerId;
  assert.equal(doc(moved.animation,{...active,layerId:remainder})[5],0);
});
