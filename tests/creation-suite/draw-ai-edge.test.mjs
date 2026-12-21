import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import test from 'node:test';
test('Edge streaming, metering and signed continuations',async t=>{
const originalFetch=globalThis.fetch;
t.after(()=>{globalThis.fetch=originalFetch;delete globalThis.Deno;});
const source=stripTypeScriptTypes(await readFile(new URL('../../supabase/functions/draw-ai-agent/index.ts',import.meta.url),'utf8'));
let countedInput;
let handler,mode='complete',requests=new Set(),charges=[],generations=0;
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'secret',DRAW_OPENAI_API_KEY:'key'})[k]},serve:f=>handler=f};
const json=(x,status=200)=>Response.json(x,{status});
globalThis.fetch=async(url,opt={})=>{
  if(url.includes('/auth/v1/user'))return json({id:'00000000-0000-0000-0000-000000000001',is_anonymous:false,email_confirmed_at:'now'});
  if(url.includes('/responses/input_tokens')){const b=JSON.parse(opt.body);countedInput=b.input;assert.equal(b.model,'gpt-6-luna');if(b.tools.length===1)assert.equal(b.tools[0].name,'review_result');else assert.ok(b.tools.length>=4);return json({input_tokens:5000});}
  if(url.includes('/reserve_draw_ai_agent_budget')){
    const b=JSON.parse(opt.body);if(requests.has(b.rid))return json({allowed:false,reason:'replay'});
    requests.add(b.rid);return json({allowed:true,tier:'free',reserve:2000000,remaining:33000000,maxOutputTokens:b.output_bound,budget:35000000,resetAt:'2026-12-21T00:00:00+09:00'});
  }
  if(url.includes('/settle_draw_ai_period_budget')){charges.push(JSON.parse(opt.body));return json(true);}
  if(url.endsWith('/responses')){
    generations++;const b=JSON.parse(opt.body);assert.equal(b.stream,true);assert.equal(b.parallel_tool_calls,false);assert.ok(b.max_output_tokens>0);
    if(mode==='inspection'){
      const args=JSON.stringify({x:0,y:0,width:1,height:1,frame:-1,layer:-1});
      const response={status:'completed',usage:{input_tokens:5000,output_tokens:50},output:[{type:'function_call',name:'inspect_region',arguments:args}]};
      const events=[{type:'response.output_item.added',item:{type:'function_call',id:'fi1',name:'inspect_region'}},
        ...Array.from(args,delta=>({type:'response.function_call_arguments.delta',item_id:'fi1',delta})),
        {type:'response.completed',response}];
      return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
    }
    if(mode==='stream_edit'){
      const args=JSON.stringify({edits:[{kind:'grid',at:{x:1,y:1},colors:['#ff0000'],rows:['00','00']}]});
      const response={status:'completed',usage:{input_tokens:5000,output_tokens:100},
        output:[{type:'function_call',name:'apply_edits',arguments:args}]};
      const events=[{type:'response.output_item.added',item:{type:'function_call',id:'fc1',name:'apply_edits'}},
        ...Array.from(args,delta=>({type:'response.function_call_arguments.delta',item_id:'fc1',delta})),
        {type:'response.completed',response}];
      return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
    }
    const response={status:mode==='complete'?'completed':'incomplete',usage:{input_tokens:5000,input_tokens_details:{cached_tokens:1000,cache_write_tokens:2000},output_tokens:100},
      output:[{type:'function_call',name:b.tools[0].name==='review_result'?'review_result':'finish',arguments:JSON.stringify({message:'完了',memory:{}})}]};
    const text='event: response.function_call_arguments.delta\ndata: '+JSON.stringify({type:'response.function_call_arguments.delta'})+'\n\n'+
      'event: response.'+(mode==='complete'?'completed':'incomplete')+'\ndata: '+JSON.stringify({type:'response.'+(mode==='complete'?'completed':'incomplete'),response})+'\n\n';
    const bytes=new TextEncoder().encode(text);
    return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=11)c.enqueue(bytes.slice(i,i+11));c.close();}}),{headers:{'content-type':'text/event-stream'}});
  }
  throw Error('unexpected '+url);
};
const edge=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const events=[],decoder=edge.createEditStreamDecoder((event,data)=>events.push({event,data}));
const grid={kind:'grid',at:{x:2,y:3},colors:['#ff0000'],rows:['00','00','00','00','00','00']};
const point={kind:'paint',color:'#ff0000',size:1,points:Array.from({length:10},(_,x)=>({x,y:1}))};
const encoded=JSON.stringify({edits:[grid,point]});
for(const c of encoded)decoder.push(c);
assert.deepEqual(events.filter(e=>e.event==='edit').map(e=>e.data.edit),[grid,point]);
assert.deepEqual(events.filter(e=>e.event==='edit_rows').map(e=>[e.data.offset,e.data.edit.rows.length]),[[0,1],[1,4],[5,1]]);
assert.deepEqual(events.filter(e=>e.event==='edit_points').map(e=>[e.data.offset,e.data.edit.points.length]),[[0,1],[1,10]]);
const invalidEvents=[],bad=edge.createEditStreamDecoder((event,data)=>invalidEvents.push({event,data}));
bad.push('{"edits":[{"kind":"clear","unexpected":true}]}');
assert.equal(invalidEvents.length,0);
assert.equal(edge.pixelSkillVersion,'1.1.0');
assert.match(edge.nativeScale({width:128,height:128,selection:{bounds:{width:8,height:8}}}),/glyph/);
assert.equal(new Set([8,16,32,64,128].map(width=>edge.nativeScale({width,height:width}))).size,5);
assert.ok(edge.selectPixelSkills('手足のポーズ').some(s=>s[0]==='anatomy'));
assert.deepEqual(edge.selectPixelSkills('風景の背景を描いて').map(s=>s[0]),['foundation','landscape']);
assert.ok(edge.selectPixelSkills('編集', {selection:{count:2}}).some(s=>s[0]==='editing'));
assert.ok(edge.selectPixelSkills('キャラクター 人体 顔 配色 陰影 アニメ').length<=4);
const {readDrawAiResponse}=await import('../../js/creation/draw-ai-agent.mjs');
const request=async(continuation=null,prompt='赤い部分を青くして')=>{
  const r=await handler(new Request('https://edge.test',{method:'POST',headers:{authorization:'Bearer user'},body:JSON.stringify({prompt,editor:{width:16,height:16},continuation})}));
  return readDrawAiResponse(r);
};
let a=await request();assert.equal(a.status,200);assert.equal(a.body.tool,'finish');assert.ok(a.body.continuation);
assert.equal(charges[0].actual,2000*100+1000*10+2000*125+100*500);
let b=await request(a.body.continuation);assert.equal(b.status,200);assert.equal(b.body.step,1);
let replay=await request(a.body.continuation);assert.equal(replay.status,409);assert.equal(generations,2);
let invalid=await request(a.body.continuation+'x');assert.equal(invalid.status,409);
let mismatch=await request(b.body.continuation,'別の依頼');assert.equal(mismatch.status,409);
mode='incomplete';let partial=await request(b.body.continuation);assert.equal(partial.body.retry,true);assert.equal(charges.length,3);
mode='complete';
let next=null;
for(let step=0;step<24;step++){
  const result=await request(next);
  assert.equal(result.status,200);assert.equal(result.body.step,step);assert.ok(result.body.continuation);
  next=result.body.continuation;
}
const previousCalls=generations,previousReservations=requests.size;
const capped=await request(next);
assert.equal(capped.status,409);assert.equal(capped.body.reason,'production_limit');
assert.equal(generations,previousCalls);assert.equal(requests.size,previousReservations);
mode='inspection';
const beforeInspection=generations,reservedBeforeInspection=requests.size;
let inspectionContinuation=null;
for(let i=0;i<8;i++){
  const inspected=await request(inspectionContinuation);
  assert.equal(inspected.status,200);assert.equal(inspected.body.tool,'inspect_region');
  inspectionContinuation=inspected.body.continuation;
}
const completedInspections=generations;
assert.equal(completedInspections,beforeInspection+8);
const deniedInspection=await request(inspectionContinuation);
assert.equal(deniedInspection.status,409);assert.equal(deniedInspection.body.reason,'inspection_limit');
assert.equal(generations,completedInspections);assert.equal(requests.size,reservedBeforeInspection+8);
mode='stream_edit';
const streamResponse=await handler(new Request('https://edge.test',{method:'POST',headers:{authorization:'Bearer user'},
  body:JSON.stringify({prompt:'点を描いて',editor:{width:16,height:16}})}));
const streamed=[];
const result=await readDrawAiResponse(streamResponse,()=>{},async(event,data)=>streamed.push({event,data}));
assert.equal(result.body.tool,'apply_edits');
assert.ok(streamed.some(e=>e.event==='edit_rows'));
assert.ok(streamed.some(e=>e.event==='edit'));
mode='complete';
const afterEdit=await request(result.body.continuation,'点を描いて');
assert.equal(afterEdit.status,200);assert.equal(afterEdit.body.tool,'finish');
let reviewToken=(await request()).body.continuation;
for(let i=0;i<4;i++){
  const before=generations;
  const res=await handler(new Request('https://edge.test',{method:'POST',headers:{authorization:'Bearer user'},
    body:JSON.stringify({prompt:'赤い部分を青くして',editor:{width:16,height:16},review:true,continuation:reviewToken})}));
  const reply=await readDrawAiResponse(res);
  if(i===3){
    assert.equal(reply.body.reason,'production_limit');
    assert.equal(generations,before);
  }else{
    assert.equal(reply.status,200);
    reviewToken=reply.body.continuation;
  }
}
const image='data:image/png;base64,AAAA';
for(const review of [false,true]){
  const res=await handler(new Request('https://edge.test',{method:'POST',headers:{authorization:'Bearer user'},
    body:JSON.stringify({prompt:'点を描いて',editor:{width:16,height:16},images:[image,image],review,
      continuation:review?afterEdit.body.continuation:null})}));
  assert.equal((await readDrawAiResponse(res)).status,200);
  assert.equal(countedInput.flatMap(item=>item.content).filter(c=>c.type==='input_image').length,review?2:1);
}
});
