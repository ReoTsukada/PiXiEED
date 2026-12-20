import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnimation,writeAnimationCel,addAnimationLayer,getAnimationCelDocument,composeAnimationFrameRgba,setLayerProperties} from '../../js/creation/animation-core.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits} from '../../js/creation/draw-ai-tools.mjs';
import {packSheet} from '../../js/creation/draw-motion.mjs';
import {validDrawSessionCommand} from '../../scripts/mcp/draw-session-relay.mjs';

const width=32,height=32;
function pose(){
  let a=createAnimation({width,height,palette:['#882211','#228811','#4455ff']});
  const frameId=a.frames[0].id;
  const tracks=[];
  for(const [role,x,y,color] of [['body',15,12,1],['leftLeg',13,22,2],['rightLeg',18,22,3],['leftArm',12,12,2],['rightArm',19,12,3]]){
    if(tracks.length)a=addAnimationLayer(a,{name:role});
    const layerId=a.layers.at(-1).id;
    const pixels=new Uint8Array(width*height);
    pixels[y*width+x]=color;pixels[(y+1)*width+x]=color;
    a=writeAnimationCel(a,frameId,layerId,{width,height,pixels});
    tracks.push({layerId,role,offsets:[]});
  }
  return {a,active:{frameId,layerId:tracks[0].layerId},tracks};
}
const cycle={type:'animation.cycle',sourceFrameId:'$active',mode:'walk',count:4,durationMs:125,amplitude:2};
const sheet={type:'sprite.sheet',start:1,count:16,columns:4,padding:0,rows:['down','left','right','up'],pivotX:-1,pivotY:-1};
const read=(a,f,l)=>getAnimationCelDocument(a,a.frames[f].id,a.layers[l].id).pixels;
for(const mode of ['idle','walk','run','jump']){
  test(mode+' appends distinct poses, preserves original and samples without drift',async()=>{
    const {a,active,tracks}=pose();
    const r=await prepareDrawAgentPlan(a,active,{...cycle,mode,tracks});
    assert.equal(r.animation.frames.length,5);
    assert.equal(r.result.start,1);
    assert.equal(a.frames.length,1);
    assert.deepEqual(read(a,0,0),read(r.animation,0,0));
    assert.ok(r.animation.frames.slice(1).every(f=>f.durationMs===125));
    for(let i=1;i<=4;i++)for(let l=0;l<5;l++)assert.equal(read(r.animation,i,l).filter(v=>v>=0).length,2);
    if(mode==='idle'||mode==='jump')assert.notDeepEqual(read(r.animation,1,0),read(r.animation,3,0));
    else{
      assert.equal(read(r.animation,1,1)[22*width+15],1);
      assert.equal(read(r.animation,1,2)[22*width+16],2);
      assert.equal(read(r.animation,1,3)[12*width+10],1);
      assert.notDeepEqual(read(r.animation,1,1),read(r.animation,3,1));
    }
  });
}

test('Luna and MCP custom tracks match, leaving locked hidden backups untouched',async()=>{
  const {a,active,tracks}=pose();
  const init=setLayerProperties(a,tracks[1].layerId,{visible:false,locked:true});
  const offsets=[{x:0,y:0},{x:1,y:-1},{x:2,y:0},{x:0,y:0}];
  let state={animation:init,active};
  const session={snapshot:()=>state,stage:async operations=>{
    const r=await prepareDrawAgentPlan(state.animation,state.active,{type:'batch',operations});
    state={animation:r.animation,active:r.active};return r.result;
  }};
  const [result]=await applyDrawAiEdits(session,[{kind:'cycle',mode:'custom',count:4,durationMs:125,amplitude:1,tracks:[{layer:-1,role:'body',offsets}]}]);
  assert.equal(result.start,1);assert.equal(result.count,4);
  const mcp=await prepareDrawAgentPlan(init,active,{...cycle,mode:'custom',tracks:[{...tracks[0],offsets}]});
  for(let i=0;i<5;i++){
    assert.deepEqual(read(state.animation,i,0),read(mcp.animation,i,0));
    assert.deepEqual(read(state.animation,i,1),read(init,0,1));
  }
  assert.equal(read(state.animation,3,0)[12*width+17],0);
  assert.deepEqual(read(state.animation,0,0),read(state.animation,4,0));
});

test('16 frames round-trip through every 32px rectangle, padding, row and duration',async()=>{
  const {a,active,tracks}=pose();
  const operations=['walk','run','idle','jump'].map((mode,i)=>({...cycle,mode,tracks,durationMs:80+10*i,sourceFrameId:active.frameId}));
  const {animation}=await prepareDrawAgentPlan(a,active,{type:'batch',operations});
  for(const padding of [0,2]){
    const {metadata:m,data}=packSheet(animation,{...sheet,padding});
    assert.equal(m.width,128+8*padding);assert.equal(m.height,m.width);
    for(const f of m.frames){
      assert.equal(f.durationMs,80+10*f.row);
      assert.equal(f.tag,sheet.rows[f.row]);assert.deepEqual(f.pivot,{x:16,y:32});
      const {rgba}=composeAnimationFrameRgba(animation,animation.frames[f.index+1].id);
      for(let y=0;y<32;y++){
        const start=((f.y+y)*m.width+f.x)*4;
        assert.deepEqual([...data.slice(start,start+128)],[...rgba.slice(128*y,128*y+128)]);
      }
      if(padding)assert.equal(data[((f.y-1)*m.width+f.x)*4+3],0);
    }
  }
});

test('invalid poses, clipping, missing limbs, repeated IDs and oversized sheets fail safely',async()=>{
  const {a,active,tracks}=pose();
  for(const extra of [{amplitude:40},{tracks:[tracks[0]]},{tracks:[...tracks,tracks[0]]},{mode:'custom'},{durationMs:0},{count:33}]){
    await assert.rejects(prepareDrawAgentPlan(a,active,{...cycle,tracks,...extra}));
  }
  assert.equal(a.frames.length,1);
  assert.throws(()=>packSheet(a,sheet));
  assert.throws(()=>packSheet(a,{...sheet,start:0,count:1,columns:1,rows:[],pivotX:33}));
  assert.throws(()=>packSheet({...a,width:1028,height:1028,frames:Array(17)},sheet));
});
test('relay rejects nested previews and malformed motion or atlas fields',()=>{
  const {tracks}=pose();
  const valid=operation=>validDrawSessionCommand({kind:'operation',projectBinding:{projectId:'art',openEpoch:'epoch'},expectedRevision:0,operation});
  assert.ok(valid(sheet));assert.ok(valid({...cycle,tracks}));
  assert.equal(valid({...sheet,rows:['only one']}),false);
  assert.equal(valid({type:'batch',operations:[sheet]}),false);
  assert.equal(valid({...cycle,tracks,foo:true}),false);
});

test('an occluded or constant cycle never adds invisible motion',async()=>{
  const {a,active,tracks}=pose();
  const front=addAnimationLayer(a,{name:'cover'});
  const hidden=writeAnimationCel(front,active.frameId,front.layers.at(-1).id,{width,height,pixels:new Uint8Array(width*height).fill(1)});
  await assert.rejects(prepareDrawAgentPlan(hidden,active,{...cycle,tracks}),/動きがありません/);
  await assert.rejects(prepareDrawAgentPlan(a,active,{...cycle,mode:'custom',tracks:[{...tracks[0],offsets:Array(4).fill({x:1,y:1})}]}),/動きがありません/);
  assert.equal(hidden.frames.length,1);
});
