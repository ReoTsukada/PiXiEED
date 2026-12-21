import test from 'node:test';
import assert from 'node:assert/strict';
import {addAnimationFrame,createAnimation,writeAnimationCel,getAnimationCelDocument,setLayerProperties} from '../../js/creation/animation-core.mjs';
import {auditAssets,captureProfile,profileSummary,styleLibrary} from '../../js/creation/draw-style-library.mjs';
import {prepareDrawAgentPlan} from '../../js/creation/draw-agent-plan.mjs';
import {applyDrawAiEdits} from '../../js/creation/draw-ai-tools.mjs';
import {validDrawSessionCommand} from '../../scripts/mcp/draw-session-relay.mjs';
import {packOutputSprites} from '../../js/creation/output-sprites.mjs';

const remember={type:'style.profile',action:'remember',name:'森',style:'4色',character:'赤いマント',world:'夕方'};
const variants=[{name:'青',flipX:false,swaps:[{from:'#ff0000',to:'#0000ff'}]},
  {name:'反転',flipX:true,swaps:[]},{name:'襟',base:'reference',x:0,y:0,rows:['.2']},
  {name:'花',base:'blank',x:1,y:0,rows:['01','12']}];
const batch={type:'asset.variants',variants};
function fixture(){
  let animation=createAnimation({width:4,height:2,palette:['#ff0000','#112233','#0000ff','#ffffff']});
  const active={layerId:animation.layers[0].id,frameId:animation.frames[0].id};
  animation=writeAnimationCel(animation,active.frameId,active.layerId,{width:4,height:2,pixels:new Uint8Array([1,2,0,0,0,1,0,0])});
  return {animation,active,profile:captureProfile(animation,active,remember)};
}
const read=(a,i)=>[...getAnimationCelDocument(a,a.frames[i].id,a.layers[0].id).pixels];
test('library persists only explicitly assigned references across projects and account switches',()=>{
  const {profile}=fixture(),data=new Map();
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const first=styleLibrary(storage,'a','game1'),second=styleLibrary(storage,'a','game2');
  const draft=styleLibrary(storage,'a','unsaved:doc');
  draft.save(profile);
  const saved=styleLibrary(storage,'a','game1','unsaved:doc');
  assert.equal(saved.current().name,profile.name);
  assert.equal(draft.current(),null);
  saved.attach(null);
  assert.equal(styleLibrary(storage,'a','game1','unsaved:doc').current(),null);
  saved.remove(saved.list()[0].id);
  first.save(profile);
  assert.equal(styleLibrary(storage,'a','game1').current().world,'夕方');
  assert.deepEqual(profileSummary(first.current()).rows,['01..','.0..']);
  assert.equal(second.current(),null);
  assert.deepEqual(styleLibrary(storage,'b','game1').list(),[]);
  second.attach(first.list()[0].id);
  assert.deepEqual(first.current(),second.current());
  second.attach(null);assert.equal(second.current(),null);
  second.attach(first.current().id);first.remove(first.current().id);
  assert.equal(second.current(),null);assert.deepEqual(first.list(),[]);
});
test('Luna and MCP reuse an immutable reference and registered palette for both variants and new items',async()=>{
  const {animation,active,profile}=fixture();
  const options={styleProfile:profile};
  const result=await prepareDrawAgentPlan(animation,active,batch,options);
  assert.equal(result.result.start,1);assert.equal(result.result.count,4);
  assert.deepEqual(read(result.animation,0),read(animation,0));
  assert.deepEqual(read(result.animation,1),[2,1,-1,-1,-1,2,-1,-1]);
  assert.deepEqual(read(result.animation,2),[-1,-1,1,0,-1,-1,0,-1]);
  assert.deepEqual(read(result.animation,3),[0,2,-1,-1,-1,0,-1,-1]);
  assert.deepEqual(read(result.animation,4),[-1,0,1,-1,-1,1,2,-1]);
  let state={animation,active};
  const session={snapshot:()=>state,stage:async operations=>{
    const r=await prepareDrawAgentPlan(state.animation,state.active,{type:'batch',operations},options);
    state={animation:r.animation,active:r.active};return r.result;
  }};
  const [summary]=await applyDrawAiEdits(session,[{kind:'variants',variants}]);
  assert.equal(summary.assets[3].name,'花');
  for(let i=0;i<=4;i++)assert.deepEqual(read(result.animation,i),read(state.animation,i));
});
test('locked targets, out of bounds, missing palette and duplicates reject before commit',async()=>{
  const {animation,active,profile}=fixture();
  for(const v of [[variants[0],{...variants[0],name:'同一'}],[{...variants[3],x:3}],[{...variants[2],rows:['Z']}],
    [{...variants[0],swaps:[{from:'#ff0000',to:'#ffff00'}]}],Array(17).fill(variants[1])]){
    await assert.rejects(prepareDrawAgentPlan(animation,active,{type:'asset.variants',variants:v},{styleProfile:profile}));
  }
  await assert.rejects(prepareDrawAgentPlan(animation,active,batch));
  await assert.rejects(prepareDrawAgentPlan(setLayerProperties(animation,active.layerId,{locked:true}),active,batch,{styleProfile:profile}));
  assert.equal(animation.frames.length,1);
});
test('relay limits memory operations and assets',()=>{
  const valid=operation=>validDrawSessionCommand({kind:'operation',projectBinding:{projectId:'art',openEpoch:'epoch'},expectedRevision:0,operation});
  assert.ok(valid(remember));assert.ok(valid(batch));
  assert.equal(valid({...remember,project:'other'}),false);
  assert.equal(valid({type:'batch',operations:[remember]}),false);
  assert.equal(valid({...batch,variants:[]}),false);
});
test('Output packs named coordinates with original timeline numbers, delays, pivot and transparent padding',()=>{
  const frames=[0,1,2].map(i=>({width:1,height:1,data:new Uint8Array([1,2,i,255]),delayMs:100+i}));
  const op={type:'sprite.sheet',start:0,count:3,columns:2,padding:1,pivotX:-1,pivotY:1,rows:['左','右']};
  const {metadata,map,data}=packOutputSprites(frames,op,4);
  assert.equal(metadata.width,6);assert.equal(metadata.height,6);
  assert.equal(data[3],0);assert.equal(data[(4*6+1)*4+2],2);
  assert.equal(map.sprites['右_002'].sourceIndex,6);
  assert.equal(map.sprites['右_002'].durationMs,102);
  assert.deepEqual(map.sprites['右_002'].rect,{x:1,y:4,w:1,h:1});
  assert.deepEqual(map.sprites['右_002'].pivot,{x:0.5,y:1});
});

test('asset audit measures native colors, transparent margins and opposing edges without editing',()=>{
  const {animation,active,profile}=fixture();
  const before=read(animation,0);
  const {items}=auditAssets(animation,active,{...profile,palette:['#ff0000ff']});
  assert.deepEqual(items,[{frame:1,colors:2,shape:{solidity:.857,splitRows:0,splitColumns:0},outsidePalette:1,margins:[0,0,2,0],leftRight:1,topBottom:2}]);
  assert.equal(auditAssets(animation,active,null).items[0].outsidePalette,null);
  assert.deepEqual(read(animation,0),before);
  const empty=writeAnimationCel(animation,active.frameId,active.layerId,{width:4,height:2,pixels:new Uint8Array(8)});
  assert.equal(auditAssets(empty,active,profile).items[0].margins,null);
  assert.equal(auditAssets(animation,{...active,frameId:'missing'},profile),null);
});

test('audit starts at the selected frame, stops at 16 and never wraps',()=>{
  let {animation,active,profile}=fixture();
  for(let i=0;i<18;i++)animation=addAnimationFrame(animation,{sourceFrameId:active.frameId,copy:true});
  const inspect=index=>auditAssets(animation,{...active,frameId:animation.frames[index].id},profile).items.map(item=>item.frame);
  assert.deepEqual(inspect(1),Array.from({length:16},(_,i)=>i+2));
  assert.deepEqual(inspect(17),[18,19]);
});

test('single asset repair leaves the other eleven frames and the source unchanged',async()=>{
  let {animation,active,profile}=fixture();
  for(let i=1;i<12;i++)animation=addAnimationFrame(animation,{sourceFrameId:active.frameId,copy:true});
  active.frameId=animation.frames[6].id;
  const patch={name:'襟',base:'active',x:0,y:0,rows:['.2','.-']};
  const op={type:'asset.variants',variants:[patch]};
  const options={styleProfile:profile};
  const result=await prepareDrawAgentPlan(animation,active,op,options);
  assert.equal(result.animation.frames.length,12);
  assert.equal(result.result.changedPixels,2);
  assert.equal(result.result.quality[0].frame,7);
  assert.equal(result.result.before.margins[3],0);
  assert.equal(result.result.quality[0].margins[3],1);
  for(let i=0;i<12;i++){
    assert.deepEqual(read(animation,i),[0,1,-1,-1,-1,0,-1,-1]);
    assert.deepEqual(read(result.animation,i),i===6?[0,2,-1,-1,-1,-1,-1,-1]:read(animation,i));
  }
  const valid=operation=>validDrawSessionCommand({kind:'operation',projectBinding:{projectId:'art',openEpoch:'epoch'},expectedRevision:0,operation});
  assert.ok(valid(op));
  assert.equal(valid({...op,variants:[patch,variants[0]]}),false);
  assert.equal(valid({...op,variants:[{...patch,base:'blank'}]}),false);
  await assert.rejects(prepareDrawAgentPlan(animation,active,op,{...options,regionMask:new Uint8Array(8)}),/選択範囲外/);
  await assert.rejects(prepareDrawAgentPlan(result.animation,active,op,options),/変化/);
  await assert.rejects(prepareDrawAgentPlan(animation,active,{...op,variants:[{...patch,rows:['----','----']}]},options),/空/);
  const session={snapshot:()=>({animation,active}),stage:async ops=>(await prepareDrawAgentPlan(animation,active,{type:'batch',operations:ops},options)).result};
  const [summary]=await applyDrawAiEdits(session,[{kind:'variants',variants:[patch]}]);
  assert.equal(summary.repair,true);
  assert.deepEqual(summary.quality,result.result.quality);
});

test('quality feedback locates isolated pixels and enclosed holes without removing them',()=>{
  let animation=createAnimation({width:6,height:3,palette:['#ff0000']});
  const active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
  animation=writeAnimationCel(animation,active.frameId,active.layerId,{width:6,height:3,pixels:new Uint8Array([1,1,1,0,0,0,1,0,1,0,0,1,1,1,1,0,0,0])});
  const item=auditAssets(animation,active,null).items[0];
  assert.deepEqual(item.specks.samples,[{x:5,y:1}]);
  assert.deepEqual(item.pinholes.samples,[{x:1,y:1}]);
  assert.equal(read(animation,0)[11],0);
});
