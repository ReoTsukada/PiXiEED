import test from 'node:test';
import assert from 'node:assert/strict';
import {designScene,designBudget,analyzeRegions} from '../../js/creation/draw-native-design.mjs';
import {runDrawAiAgent} from '../../js/creation/draw-ai-agent.mjs';
import {applyDrawAiEdits} from '../../js/creation/draw-ai-tools.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {createAnimation,getAnimationCelDocument,setLayerProperties,addAnimationFrame,addAnimationLayer} from '../../js/creation/animation-core.mjs';
import {profileSummary,captureProfile} from '../../js/creation/draw-style-library.mjs';

const mass={name:'plane',role:'mass',material:'round',color:'#63a8bc',points:[{x:1,y:1},{x:12,y:2},{x:12,y:12},{x:1,y:12}]};
const mark={...mass,name:'glint',role:'accent',color:'#fffabb',points:[{x:4,y:4}]};
const scene={kind:'scene',key:'#fff8be',ambient:'#241633',light:'nw',parts:[mass,mark]};
const cell=({animation:a,active:t})=>getAnimationCelDocument(a,t.frameId,t.layerId);
function fixture(size=16){
 let animation=createAnimation({width:size,height:size,palette:['#000000','#ffffff']});
 const active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
 let state={animation,active};
 return {state:()=>state,beginAiSession(){
   let draft=state;
   return {snapshot:()=>draft,async stage(ops){
     const p=await prepareDrawAgentPlan(draft.animation,draft.active,{type:'batch',operations:ops});
     draft={animation:p.animation,active:p.active};return p.result;
   },close(){},commit(){const changed=draft!==state;state=draft;return {changed};}};
 }};
}
test('native depth, material and semantic pixels respect resolution, order and mask',()=>{
 const a=designScene(scene,16,16),b=designScene({...scene,light:'se'},16,16);
 assert.notDeepEqual(a.pixels,b.pixels);
 assert.equal(a.summary.roles.accent,1);assert.equal(a.owner[68],2);
 assert.equal(a.summary.parts[1].area,1);
 assert.ok(a.summary.roles.shadow>0);
 const mask=new Uint8Array(256);mask[68]=1;
 const sub=designScene(scene,16,16,{mask});
 assert.equal(sub.runs.length,1);assert.equal(sub.runs[0].x1,4);
 assert.deepEqual(sub.summary.hidden,['plane']);
 assert.equal(designScene(scene,16,16,{maxColors:2}).summary.usedColors,2);
 assert.equal(new Set([8,16,24,32,64,128,256].map(s=>designBudget(s,s))).size,7);
 assert.throws(()=>designScene(scene,8,8));assert.throws(()=>designScene({...scene,parts:Array(33).fill(mass)},16,16));
});
test('native design respects locked palette, reference landmarks, other frames and layer locks',async()=>{
 const draw=fixture(64),s=draw.beginAiSession();
 await applyDrawAiEdits(s,[scene],undefined,{locked:['#000000','#ffffff']});
 assert.equal(cell(s.snapshot()).palette.length,2);
 const {animation,active}=s.snapshot();
 const profile=captureProfile(animation,active,{type:'style.profile',action:'remember',name:'design',style:'',character:'',world:''});
 assert.deepEqual(profileSummary(profile).landmarks,analyzeRegions(cell(s.snapshot())));
 const a=addAnimationLayer(addAnimationFrame(animation,{sourceFrameId:active.frameId,copy:true}),{name:'new'});
 const locked=setLayerProperties(a,active.layerId,{locked:true});
 const op={type:'raster.paint',...active,runs:designScene(scene,64,64,{locked:['#000000','#ffffff']}).runs};
 await assert.rejects(prepareDrawAgentPlan(locked,active,op));
 const t=await prepareDrawAgentPlan(a,active,op);
 for(const f of a.frames)for(const l of a.layers)if(f.id!==active.frameId||l.id!==active.layerId)
   assert.deepEqual(getAnimationCelDocument(t.animation,f.id,l.id).pixels,getAnimationCelDocument(a,f.id,l.id).pixels);
});
const edit=e=>({tool:'apply_edits',args:{edits:[e]},continuation:'x'});
const finish={tool:'finish',args:{message:'確認完了'},continuation:'x'};
const reject={tool:'review_result',args:{accepted:false,issues:['改善が必要']},continuation:'x'};
const run=(draw,responses,prompt='描いて')=>runDrawAiAgent({draw,config:{url:'https://example.test'},prompt,isAuthorized:()=>true,preview:()=>'',fetcher:async()=>Response.json(responses.shift()??{reason:'limit'},{status:200})});
test('a rejected correction never overwrites the committed first pass',async()=>{
 const draw=fixture();
 const result=await run(draw,[edit(scene),finish,reject,edit({kind:'paint',points:[{x:0,y:0}],color:'#ffffff',size:1}),finish,reject]);
 assert.ok(result.resumable);assert.equal(cell(draw.state()).pixels[0],-1);assert.ok(cell(draw.state()).pixels[68]>=0);
});
test('unrequested resizing and existing palette changes are not committed',async()=>{
 for(const [prompt,e] of [['8×8の素材を描いて',{kind:'resize',width:8,height:8}],['既存パレットのみで描いて',{kind:'paint',points:[{x:0,y:0}],color:'#ffeecc',size:1}]]){
   const draw=fixture(),before=draw.state();
   await assert.rejects(run(draw,[edit(e),edit(e),edit(e)],prompt));
   assert.equal(draw.state(),before);
 }
});
