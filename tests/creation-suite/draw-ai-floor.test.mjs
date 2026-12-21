import assert from 'node:assert/strict';
import test from 'node:test';
import {generateFloor,validFloor,parseFloor,themes} from '../../js/creation/draw-floor.mjs';
import {packFloor} from '../../js/creation/output-floor.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits} from '../../js/creation/draw-ai-tools.mjs';
import {createAnimation,composeAnimationFrameRgba} from '../../js/creation/animation-core.mjs';

const op={type:'floor.generate',theme:'ruins',seed:23,chests:4,tile:16};
const active=a=>({frameId:a.frames[0].id,layerId:a.layers[0].id});
test('floor connects all events, seals perimeter and has reproducible chip IDs',()=>{
 for(const theme of themes)for(const [w,h,tile] of [[9,9,8],[20,15,16],[24,32,8],[64,64,16]]){
  const spec={...op,theme,tile,chests:6};
  const a=generateFloor(w*tile,h*tile,spec);
  const seen=new Set([w+1]);
  for(const i of seen)for(const j of [i-1,i+1,i+w,i-w])if(a.collision[j]===0)seen.add(j);
  assert.equal(a.events.filter(e=>e.name==='chest').length,6);
  assert.equal(new Set(a.events.map(e=>e.y*w+e.x)).size,a.events.length);
  for(const e of a.events)assert.ok(seen.has(e.y*w+e.x));
  for(let i=0;i<w*h;i++){
    if(!i||i<w||i>=w*(h-1)||i%w===0||i%w===w-1)assert.equal(a.collision[i],1);
    assert.equal(a.names[a.terrain[i]-1].startsWith('wall'),!!a.collision[i]);
  }
  assert.deepEqual(a.terrain,generateFloor(w*tile,h*tile,spec).terrain);
 }
});
test('Luna and Draw command produce the same editable floor and verified Tiled layers',async()=>{
 const a=createAnimation({width:320,height:240});
 const p=await prepareDrawAgentPlan(a,active(a),op);
 let state={animation:a,active:active(a)};
 const session={snapshot:()=>state,stage:async operations=>{
   state=await prepareDrawAgentPlan(a,state.active,{type:'batch',operations});return state.result;
 }};
 const [result]=await applyDrawAiEdits(session,[{kind:'floor',...op}]);
 assert.equal(result.columns,20);assert.equal(result.rows,15);
 assert.equal(a.layers.length,1);assert.equal(p.animation.layers.length,2);
 const frame=animation=>composeAnimationFrameRgba(animation,a.frames[0].id,{excludeMusic:true});
 const rgba=frame(state.animation).rgba;
 assert.deepEqual(rgba,frame(p.animation).rgba);
 assert.deepEqual(parseFloor(p.animation.layers[1].name),op);
 const f={width:320,height:240,data:rgba};
 const {map,collision,rgba:atlas,imagewidth}=packFloor(f,op);
 assert.equal(map.tilesets[0].tilecount,40);
 for(let i=0;i<320*240;i++){
   const x=i%320,y=Math.floor(i/320),k=Math.floor(y/16)*20+Math.floor(x/16);
   const pixel=id=>((Math.floor((id-1)/8)*16+y%16)*imagewidth+((id-1)%8)*16+x%16)*4;
   const top=map.layers[1].data[k],j=pixel(top&&atlas[pixel(top)+3]?top:map.layers[0].data[k]);
   for(let c=0;c<4;c++)assert.equal(atlas[j+c],rgba[i*4+c]);
 }
 assert.equal(collision.blocked.length,300);
 rgba[0]^=1;assert.throws(()=>packFloor(f,op),/変更/);
});
test('invalid settings, selection, nonempty and locked layers are rejected',async()=>{
 const a=createAnimation({width:160,height:160});
 assert.equal(validFloor({...op,extra:true}),false);
 assert.throws(()=>generateFloor(161,160,op));
 await assert.rejects(prepareDrawAgentPlan(a,active(a),op,{regionMask:new Uint8Array(25600)}));
 await assert.rejects(prepareDrawAgentPlan({...a,layers:[{...a.layers[0],locked:true}]},active(a),op));
 const painted=await prepareDrawAgentPlan(a,active(a),{type:'pixel.set',...active(a),x:0,y:0,colorIndex:0});
 await assert.rejects(prepareDrawAgentPlan(painted.animation,active(a),op));
});