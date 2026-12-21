import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnimation,writeAnimationCel,getAnimationCelDocument,setLayerProperties} from '../../js/creation/animation-core.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits} from '../../js/creation/draw-ai-tools.mjs';
import {validDrawSessionCommand} from '../../scripts/mcp/draw-session-relay.mjs';
import {finishPixels,validFinish} from '../../js/creation/draw-pixel-finish.mjs';

const op={type:'pixel.finish',mode:'shade',light:'nw',strength:1,from:'#808080',to:'#333344',bounds:{x:0,y:0,width:4,height:4}};
function fixture(){
  let a=createAnimation({width:4,height:4,palette:['#808080','#ff000080']});
  const active={frameId:a.frames[0].id,layerId:a.layers[0].id};
  a=writeAnimationCel(a,active.frameId,active.layerId,{width:4,height:4,pixels:new Uint8Array(16).fill(1)});
  return {animation:a,active};
}
const read=({animation:a,active:t})=>getAnimationCelDocument(a,t.frameId,t.layerId);
const relay=operation=>validDrawSessionCommand({kind:'operation',projectBinding:{projectId:'art',openEpoch:'epoch'},expectedRevision:0,operation});
test('Luna and MCP shade opposite the light without changing their source',async()=>{
  const base=fixture();
  assert.ok(relay(op));
  const direct=await prepareDrawAgentPlan(base.animation,base.active,op);
  assert.equal(direct.result.changedCount,7);
  assert.deepEqual([...read(direct).pixels],[0,0,0,2,0,0,0,2,0,0,0,2,2,2,2,2]);
  assert.equal(read(direct).palette[2],op.to);
  assert.ok(read(base).pixels.every(p=>p===0));
  let state=base;
  const session={snapshot:()=>state,stage:async operations=>{
    state=await prepareDrawAgentPlan(state.animation,state.active,{type:'batch',operations});
    return state.result;
  }};
  const {type,...fields}=op;
  const [result]=await applyDrawAiEdits(session,[{kind:'finish',...fields}]);
  assert.equal(result.changedCount,7);
  assert.deepEqual(read(state).pixels,read(direct).pixels);
  const rim=finishPixels(read(base),{...op,mode:'rim',light:'se',to:'#ffffff'});
  assert.deepEqual(rim.pixels,read(direct).pixels);
});
test('finish clips writes without fabricating edges; protects alpha, selection and locks',async()=>{
  const {animation,active}=fixture();
  const partial={...op,bounds:{x:1,y:1,width:2,height:2}};
  const noOp=await prepareDrawAgentPlan(animation,active,partial);
  assert.equal(noOp.animation,animation);
  const mask=new Uint8Array(16);mask[15]=1;
  const one=await prepareDrawAgentPlan(animation,active,op,{regionMask:mask});
  assert.equal(one.result.changedCount,1);
  const doc=read({animation,active});
  doc.pixels[14]=-1;doc.pixels[15]=1;
  const {pixels}=finishPixels(doc,op);
  assert.equal(pixels[14],-1);assert.equal(pixels[15],1);
  await assert.rejects(prepareDrawAgentPlan(setLayerProperties(animation,active.layerId,{locked:true}),active,op));
  assert.throws(()=>finishPixels(doc,{...op,to:'#ffffff'}));
  for(const bad of [{strength:0},{light:'left'},{to:'#ffffff00'},{mode:'blur'},{extra:1},{bounds:{...op.bounds,x:1027}}]){
    assert.equal(relay({...op,...bad}),false);
    assert.equal(validFinish({...op,...bad}),false);
  }
});
test('ordered texture has exact density and remains aligned across adjacent regions',()=>{
  const doc=read(fixture());
  for(let strength=1;strength<=4;strength++){
    const d={...op,mode:'dither',strength};
    const full=finishPixels(doc,d);
    assert.equal(full.changedCount,strength*2);
    for(const x of [0,2]){
      const part=finishPixels(doc,{...d,bounds:{...op.bounds,x,width:2}});
      for(let y=0;y<4;y++)for(let i=x;i<x+2;i++)assert.equal(part.pixels[4*y+i],full.pixels[4*y+i]);
    }
  }
});
test('corner AA requires an opaque adjacent pair and intermediate lightness',()=>{
  const doc={width:3,height:3,palette:['#808080','#ffffff'],pixels:Int16Array.from([-1,1,-1,0,0,1,-1,0,-1])};
  const aa={...op,mode:'aa',to:'#aaaaaa',bounds:{x:0,y:0,width:3,height:3}};
  assert.equal(finishPixels(doc,aa).pixels[4],2);
  assert.equal(finishPixels(doc,{...aa,to:'#333333'}).changedCount,0);
  doc.pixels[1]=-1;
  assert.equal(finishPixels(doc,aa).changedCount,0);
});

import {inspectAlpha} from '../../js/creation/draw-pixel-audit.mjs';
test('flat contour review reports coordinates, preserves deliberate diagonals',()=>{
  const inspect=rows=>inspectAlpha(rows[0].length,rows.length,Uint8Array.from(rows.join(''),Number)).edgeSpurs;
  assert.deepEqual(inspect(['00000','00100','11111']),{count:1,samples:[{x:2,y:1}]});
  assert.deepEqual(inspect(['100','100','110','100','100']).samples,[{x:1,y:2}]);
  assert.equal(inspect(['00001','00010','00100','01000','10000']).count,0);
});
