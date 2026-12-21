import { checkMaskedTarget, checkMaskedPixels } from '../../js/creation/draw-agent-mask.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createAnimation, getAnimationCelDocument, writeAnimationCel } from '../../js/creation/animation-core.mjs';
import { prepareDrawAgentPlan } from '../../js/creation/draw-agent-plan.mjs';
import { applyDrawAiEdits, describeDrawAi, inspectDrawAi, inspectDrawAiObjects, polygonRuns, drawAiDifference } from '../../js/creation/draw-ai-tools.mjs';
import { runDrawAiAgent, readDrawAiResponse, isDrawAiEditRequest } from '../../js/creation/draw-ai-agent.mjs';

function fixture(width=16,height=16,mask=null) {
  let animation=createAnimation({width,height,palette:['#000000','#ff0000','#ffffff']});
  let active={frameId:animation.frames[0].id,layerId:animation.layers[0].id};
  const original=animation;
  return {
    snapshot:()=>({animation,active:{...active},mask}),
    async stage(operations){
      const result=await prepareDrawAgentPlan(animation,active,{type:'batch',operations});
      animation=result.animation;active=result.active;return result.result;
    },
    original
  };
}
test('flower requests use the same design and review pipeline as other subjects',async()=>{
  const base=fixture(16,16);let commits=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){}})};
  const responses=[
    {tool:'apply_edits',args:{edits:[{kind:'scene',key:'#fff4ce',ambient:'#25152f',light:'nw',parts:[
      {name:'petal',color:'#d43854',material:'round',role:'mass',points:[{x:1,y:2},{x:7,y:0},{x:11,y:9},{x:4,y:8}]}
    ]}]},continuation:'a'},
    {tool:'finish',args:{message:'描画完了'},continuation:'b'},
    {tool:'review_result',args:{accepted:true,issues:[]}}
  ];
  await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'赤い薔薇を描いて',isAuthorized:()=>true,preview:()=>'',fetcher:async()=>Response.json(responses.shift())});
  assert.equal(responses.length,0);assert.equal(commits,1);
});
test('edit requests cannot finish with a promise and no edits',async()=>{
  assert.equal(isDrawAiEditRequest('お願いします',[{role:'user',content:'赤い薔薇を描いてください'}]),true);
  assert.equal(isDrawAiEditRequest('どう描いていますか？'),false);
  const base=fixture();let calls=0,commits=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){},requiresConfirmation:false})};
  await assert.rejects(runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'猫を描いてください',isAuthorized:()=>true,
    preview:()=>'',fetcher:async()=>{calls++;return Response.json({tool:'finish',args:{message:'描きます'},continuation:'next'});}}),/描画を実行できません/);
  assert.equal(commits,0);assert.equal(calls,3);
});
test('exact new colors, polygon, inspect and pixel differences',async()=>{
  const s=fixture(),before=s.snapshot();
  await applyDrawAiEdits(s,[{kind:'polygon',points:[{x:2,y:2},{x:12,y:2},{x:7,y:12}],color:'#12abef'}]);
  const after=s.snapshot(),info=inspectDrawAi(after,{x:0,y:0,width:16,height:16,frame:-1,layer:-1});
  assert.ok(after.animation.palette.includes('#12abef'));
  assert.ok(drawAiDifference(before,after).activePixelDifference>0);
  assert.equal(info.rows.length,16);
  assert.equal(getAnimationCelDocument(s.original,before.active.frameId,before.active.layerId).pixels.every(p=>p===-1),true);
});
test('layer and frame changes resolve against the evolving draft',async()=>{
  const s=fixture();
  await applyDrawAiEdits(s,[
    {kind:'layer',action:'add',name:'Light'},
    {kind:'frame',action:'add',copy:false},
    {kind:'paint',points:[{x:4,y:4},{x:5,y:4}],color:'#ff0000',size:1}
  ]);
  const snap=s.snapshot(),meta=describeDrawAi(snap);
  assert.equal(meta.activeLayer,1);assert.equal(meta.activeFrame,1);
  assert.equal(getAnimationCelDocument(snap.animation,snap.active.frameId,snap.active.layerId).pixels[4*16+4],1);
  assert.equal(getAnimationCelDocument(snap.animation,snap.animation.frames[0].id,snap.active.layerId).pixels[4*16+4],-1);
});
test('dither and polygon respect masks and inspection is bounded',async()=>{
  const mask=new Uint8Array(256);for(let y=0;y<16;y++)for(let x=0;x<8;x++)mask[y*16+x]=1;
  const s=fixture(16,16,mask);
  await applyDrawAiEdits(s,[{kind:'gradient',bounds:{x:0,y:0,width:16,height:16},from:'#000000',to:'#ffffff',steps:4,direction:'horizontal',dither:true}]);
  const snap=s.snapshot(),doc=getAnimationCelDocument(snap.animation,snap.active.frameId,snap.active.layerId);
  for(let i=0;i<256;i++)if(!mask[i])assert.equal(doc.pixels[i],-1);
  assert.throws(()=>inspectDrawAi(snap,{x:0,y:0,width:17,height:1,frame:-1,layer:-1}));
  assert.ok(polygonRuns([{x:1,y:1},{x:12,y:1},{x:6,y:12}],16,16,0,mask).every(r=>r.x2<8));
});
test('raster rejects invalid runs atomically',async()=>{
  const s=fixture(),before=s.snapshot();
  await assert.rejects(s.stage([{type:'raster.paint',frameId:'$active',layerId:'$active',runs:[{y:0,x1:0,x2:20,colorIndex:1}]}]));
  assert.equal(s.snapshot().animation,before.animation);
});
test('1028 canvas raster work is bounded and measured',async()=>{
  const s=fixture(1028,1028),start=performance.now();
  const runs=Array.from({length:1028},(_,y)=>({y,x1:0,x2:1027,colorIndex:1}));
  await s.stage([{type:'raster.paint',frameId:'$active',layerId:'$active',runs}]);
  const elapsed=performance.now()-start;
  const snap=s.snapshot();assert.equal(getAnimationCelDocument(snap.animation,snap.active.frameId,snap.active.layerId).pixels.at(-1),1);
  console.log('1028x1028 raster ms',Math.round(elapsed));
});
test('connected components report native bounds for the requested color',async()=>{
  const s=fixture();
  await applyDrawAiEdits(s,[{kind:'paint',points:[{x:1,y:1}],color:'#ff0000',size:1},{kind:'paint',points:[{x:9,y:8}],color:'#ff0000',size:1}]);
  const result=inspectDrawAiObjects(s.snapshot(),{color:'#ff0000',frame:-1,layer:-1});
  assert.equal(result.total,2);
  assert.deepEqual(result.objects[0],{pixels:1,bounds:{x:1,y:1,width:1,height:1}});
});
test('agent publishes edits before independent review',async()=>{
  const base=fixture(),calls=[];let commits=0,closed=false;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){closed=true;},requiresConfirmation:false})};
  const responses=[
    {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'next'},
    {tool:'finish',args:{message:'赤い点を追加しました。',memory:{goal:'点を描く'}},continuation:'review'},
    {tool:'review_result',args:{accepted:true,issues:[]},continuation:'next'}
  ];
  const fetcher=async(_url,options)=>{calls.push(JSON.parse(options.body));if(calls.at(-1).review)assert.equal(commits,1);return Response.json(responses.shift());};
  const result=await runDrawAiAgent({draw,config:{url:'https://example.test'},token:'test',prompt:'点を描いて',isAuthorized:()=>true,fetcher,preview:()=> 'preview'});
  assert.equal(commits,1);assert.equal(closed,true);assert.equal(calls.length,3);assert.equal(calls[2].review,true);
  assert.equal(calls[1].continuation,'next');assert.equal(calls[1].observations.difference.activePixelDifference,1);
  assert.match(result.message,/Undo/);
  const bad=async()=>Response.json({reason:'upstream'},{status:503});
  await assert.rejects(runDrawAiAgent({draw,config:{url:'https://example.test'},token:'test',prompt:'編集',isAuthorized:()=>true,fetcher:bad,preview:()=> 'preview'}));
  assert.equal(commits,1);
});
test('cancellation prevents edits and requested changes apply without confirmation',async()=>{
  const base=fixture();let commits=0;
  await applyDrawAiEdits(base,[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]);
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){},requiresConfirmation:true})};
  const signal=AbortSignal.abort();
  await assert.rejects(runDrawAiAgent({draw,config:{},prompt:'編集',signal,isAuthorized:()=>true,preview:()=>''}),{name:'AbortError'});
  const responses=[{tool:'apply_edits',args:{edits:[{kind:'clear'}]},continuation:'next'},{tool:'finish',args:{message:'消去しました'},continuation:'review'},{tool:'review_result',args:{accepted:true,issues:[]}}];
  const result=await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'絵を消して',isAuthorized:()=>true,
    preview:()=>'',fetcher:async()=>Response.json(responses.shift())});
  assert.equal(commits,1);assert.match(result.message,/Undo/);
});
test('streamed progress and final result survive split network chunks',async()=>{
  const text='event: progress\ndata: {"phase":"tool"}\n\nevent: result\ndata: {"status":200,"body":{"tool":"finish"}}\n\n';
  const bytes=new TextEncoder().encode(text),events=[];
  const response=new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));c.close();}}),{headers:{'content-type':'text/event-stream'}});
  assert.deepEqual(await readDrawAiResponse(response,s=>events.push(s)),{status:200,body:{tool:'finish'}});
  assert.equal(events.length,1);
  await assert.rejects(readDrawAiResponse(new Response('event: progress\ndata: {}\n\n',{headers:{'content-type':'text/event-stream'}})));
});
test('a productive session can continue beyond twelve steps',async()=>{
  const base=fixture();let calls=0,commits=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){},requiresConfirmation:false})};
  const fetcher=async()=>{
    const i=calls++;
    if(i<15)return Response.json({tool:'inspect_region',args:{x:i,y:0,width:1,height:1,frame:-1,layer:-1},continuation:'next'});
    if(i===15)return Response.json({tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'next'});
    if(i===16)return Response.json({tool:'finish',args:{message:'完成'},continuation:'review'});
    return Response.json({tool:'review_result',args:{accepted:true,issues:[]}});
  };
  await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'点を描いて',isAuthorized:()=>true,preview:()=>'',fetcher});
  assert.equal(calls,18);assert.equal(commits,1);
});
test('budget exhaustion leaves published work in place without a dialog',async()=>{
    const base=fixture();let calls=0,commits=0;
    const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){},requiresConfirmation:false})};
    const fetcher=async()=>calls++===0
      ?Response.json({tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'next'})
      :Response.json({reason:'limit'},{status:403});
    const result=await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'点を描いて',isAuthorized:()=>true,preview:()=> 'image',fetcher});
    assert.equal(commits,1);assert.match(result.message,/反映済み/);
});
test('inspection limit preserves edits already published',async()=>{
  const base=fixture();let calls=0,commits=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){},requiresConfirmation:false})};
  const fetcher=async()=>calls++===0
    ?Response.json({tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:3}],color:'#ff0000',size:1}]},continuation:'next'})
    :Response.json({reason:'inspection_limit'},{status:409});
  const result=await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'点を描いて',isAuthorized:()=>true,preview:()=> 'image',fetcher});
  assert.equal(commits,1);assert.match(result.message,/確認だけが続いたため停止/);assert.match(result.message,/Undoで戻せます/);
});
test('repeated inspection stops without committing',async()=>{
  const base=fixture();let calls=0,commits=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;},close(){},requiresConfirmation:false})};
  await assert.rejects(runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'調べて',isAuthorized:()=>true,preview:()=>'',
    fetcher:async()=>{calls++;return Response.json({tool:'inspect_quality',args:{},continuation:'next'});}}),/繰り返/);
  assert.equal(calls,4);assert.equal(commits,0);
});
test('review corrections update the published canvas locally',async()=>{
  const base=fixture();let commits=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){}})};
  const responses=[
    {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:1,y:1},{x:2,y:1}],color:'#ff0000',size:1}]},continuation:'a'},
    {tool:'finish',args:{message:'描画'},continuation:'b'},
    {tool:'review_result',args:{accepted:false,issues:['右側を白く']},continuation:'c'},
    {tool:'apply_edits',args:{edits:[{kind:'paint',points:[{x:2,y:1}],color:'#ffffff',size:1}]},continuation:'d'},
    {tool:'finish',args:{message:'修正完了'},continuation:'e'},
    {tool:'review_result',args:{accepted:true,issues:[]}}
  ];
  const fetcher=async(_url,options)=>{
    const body=JSON.parse(options.body);
    if(body.review)assert.equal(commits,1,'correction is staged until approved');
    if(responses.length===3||responses.length===2)assert.deepEqual(body.observations.reviewIssues,['右側を白く']);
    return Response.json(responses.shift());
  };
  const result=await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'赤い点を描いて',isAuthorized:()=>true,preview:()=>'',fetcher});
  const snap=base.snapshot(),doc=getAnimationCelDocument(snap.animation,snap.active.frameId,snap.active.layerId);
  assert.equal(doc.pixels[17],1);assert.equal(doc.pixels[18],2);
  assert.equal(commits,2);assert.match(result.message,/修正完了/);
});
test('streamed grid rows are visible before the final tool result and are not applied twice',async()=>{
  const base=fixture();let commits=0,calls=0,visibleDuringStream=false;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){}})};
  const grid={kind:'grid',at:{x:1,y:1},colors:['#ff0000'],rows:['00','00']};
  const event=(name,data)=>'event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n';
  const fetcher=async()=>{
    if(calls++===0){
      const encoder=new TextEncoder();
      return new Response(new ReadableStream({async start(controller){
        const row={kind:'grid',at:{x:1,y:1},colors:['#ff0000'],rows:['00']};
        controller.enqueue(encoder.encode(event('edit_rows',{index:0,offset:0,edit:row})));
        await new Promise(resolve=>setTimeout(resolve,30));visibleDuringStream=commits===1;
        controller.enqueue(encoder.encode(event('edit_rows',{index:0,offset:1,edit:{...row,at:{x:1,y:2}}})+
          event('edit',{index:0,edit:grid,rowsStreamed:true})+
          event('result',{status:200,body:{tool:'apply_edits',args:{edits:[grid]},continuation:'a'}})));
        controller.close();
      }}),{headers:{'content-type':'text/event-stream'}});
    }
    const body=calls===2?{tool:'finish',args:{message:'完成'},continuation:'b'}:{tool:'review_result',args:{accepted:true,issues:[]}};
    return Response.json(body);
  };
  await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'赤い絵を描いて',isAuthorized:()=>true,preview:()=>'',fetcher});
  assert.equal(visibleDuringStream,true);assert.equal(commits,2);
});
test('streamed stroke chunks preserve the connecting segment',async()=>{
  const base=fixture();let commits=0,calls=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){}})};
  const edit={kind:'paint',color:'#ff0000',size:1,points:[{x:1,y:1},{x:4,y:1}]};
  const event=(name,data)=>'event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n';
  const fetcher=async()=>{
    if(calls++===0)return new Response(
      event('edit_points',{index:0,offset:0,edit:{...edit,points:[edit.points[0]]}})+
      event('edit_points',{index:0,offset:1,edit})+
      event('edit',{index:0,edit,pointsStreamed:true})+
      event('result',{status:200,body:{tool:'apply_edits',args:{edits:[edit]},continuation:'a'}}),
      {headers:{'content-type':'text/event-stream'}});
    return Response.json(calls===2?{tool:'finish',args:{message:'完成'},continuation:'b'}:
      {tool:'review_result',args:{accepted:true,issues:[]}});
  };
  await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'線を描いて',isAuthorized:()=>true,preview:()=>'',fetcher});
  const snap=base.snapshot(),doc=getAnimationCelDocument(snap.animation,snap.active.frameId,snap.active.layerId);
  assert.equal(commits,2);assert.deepEqual([...doc.pixels.slice(17,21)],[1,1,1,1]);
});

test('selection guard refuses cross-cel and out-of-mask changes before publication',()=>{
  const op={type:'pixels.set',frameId:'f',layerId:'l'};
  checkMaskedTarget(op,'f','l');
  for(const override of [{layerId:'other'},{frameId:'other'},{type:'palette.replace'},{type:'color.adjust',scope:'whole'},{type:'undo'}]){
    assert.throws(()=>checkMaskedTarget({...op,...override},'f','l'));
  }
  checkMaskedPixels([1,0],[0,0],[1,0]);
  assert.throws(()=>checkMaskedPixels([1,0],[0,0],[1,1]));
  assert.throws(()=>checkMaskedPixels([1],[0,0],[1,0]));
});

test('interrupted destructive stream and dependent edits never reach the editor',async()=>{
  const base=fixture();let commits=0,stages=0;
  const draw={beginAiSession:()=>({...base,async stage(){stages++;},commit(){commits++;return {changed:true};},close(){}})};
  const edits=[{kind:'clear'},{kind:'grid',at:{x:0,y:0},colors:['#ff0000'],rows:['0']}];
  const fetcher=async()=>new Response(edits.map((edit,index)=>'event: edit\ndata: '+JSON.stringify({index,edit})+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
  await assert.rejects(runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'赤い点を描いて',isAuthorized:()=>true,preview:()=>'',fetcher}),/途中/);
  assert.equal(commits,0);assert.equal(stages,0);
});

test('partial event prefix still applies the validated tool suffix once',async()=>{
  const base=fixture();let commits=0,calls=0;
  const draw={beginAiSession:()=>({...base,commit(){commits++;return {changed:true};},close(){}})};
  const edits=[1,2].map(x=>({kind:'grid',at:{x,y:0},colors:['#ff0000'],rows:['0']}));
  const event=(type,data)=>'event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n';
  const fetcher=async()=>{
    if(calls++===0)return new Response(event('edit',{index:0,edit:edits[0]})+event('result',{status:200,body:{tool:'apply_edits',args:{edits},continuation:'a'}}),{headers:{'content-type':'text/event-stream'}});
    return Response.json(calls===2?{tool:'finish',args:{message:'完成'},continuation:'b'}:{tool:'review_result',args:{accepted:true,issues:[]}});
  };
  await runDrawAiAgent({draw,config:{url:'https://example.test'},prompt:'赤い点を描いて',isAuthorized:()=>true,preview:()=>'',fetcher});
  assert.equal(commits,2);
  const {animation,active}=base.snapshot();
  assert.deepEqual([...getAnimationCelDocument(animation,active.frameId,active.layerId).pixels.slice(1,3)],[1,1]);
});

test('organic ink and MCP stroke agree without erasing the existing corner pixel',async()=>{
  const points=[{x:1,y:1},{x:2,y:1},{x:2,y:2},{x:3,y:2},{x:3,y:3}];
  const stroke={type:'stroke',frameId:'$active',layerId:'$active',points,colorIndex:1,pixelPerfect:true};
  const setup=async()=>{
    const base=fixture(8,8);
    await base.stage([{type:'pixel.set',frameId:'$active',layerId:'$active',x:2,y:1,colorIndex:2}]);
    return base;
  };
  const pixels=base=>{
    const {animation,active}=base.snapshot();
    return [...getAnimationCelDocument(animation,active.frameId,active.layerId).pixels];
  };
  const luna=await setup(),mcp=await setup(),plain=await setup();
  await applyDrawAiEdits(luna,[{kind:'ink',points,color:'#ff0000'}]);
  await mcp.stage([stroke]);
  await plain.stage([{...stroke,pixelPerfect:false}]);
  const out=pixels(luna);
  assert.deepEqual(out,pixels(mcp));
  assert.equal(out[10],2);
  assert.equal(out.filter(c=>c===1).length,3);
  assert.equal(pixels(plain).filter(c=>c===1).length,5);
  for(const x of [1,2,3])assert.equal(out[x*9],1);
  for(const override of [{brushSize:2},{colorIndex:null},{points:[{x:8,y:0}]},{points:[{x:0.1,y:0}]}]){
    await assert.rejects(mcp.stage([{...stroke,...override}]));
  }
  assert.deepEqual(out,pixels(mcp));
});

test('frame changes retain native geometry and measure the loop without inventing pixel differences',async()=>{
  const {inspectDrawAiQuality}=await import('../../js/creation/draw-ai-tools.mjs');
  const base=fixture(8,8);
  const grid=y=>({kind:'grid',at:{x:2,y},colors:['#ff0000'],rows:['00','00']});
  await applyDrawAiEdits(base,[grid(2)]);
  const before=base.snapshot();
  await applyDrawAiEdits(base,[{kind:'frame',action:'add',copy:false},grid(3)]);
  const quality=inspectDrawAiQuality(before,base.snapshot());
  assert.equal(quality.comparable,false);
  assert.equal(quality.geometry.bounds.area,4);
  assert.deepEqual(quality.animation.bottomAndAreaDeltas,[[1,0],[-1,0]]);
  assert.equal(quality.animation.seam,4);
});
