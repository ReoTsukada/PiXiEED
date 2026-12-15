// Paid live evaluation. Run explicitly with DRAW_OPENAI_API_KEY set in the server environment.
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { performance } from 'node:perf_hooks';
import { deflateSync } from 'node:zlib';
import { createAnimation, getAnimationCelDocument, writeAnimationCel, composeAnimationFrameRgba } from '../js/creation/animation-core.mjs';
import { prepareDrawAgentPlan } from '../js/creation/draw-agent-plan.mjs';
import { runDrawAiAgent } from '../js/creation/draw-ai-agent.mjs';

const selfTest=process.argv.includes('--self-test');
const key=selfTest?'local-test':process.env.DRAW_OPENAI_API_KEY;
if(!selfTest&&(!process.argv.includes('--live')||!key))throw new Error('Requires --live and DRAW_OPENAI_API_KEY. This incurs API charges.');
const nativeFetch=globalThis.fetch;
let handler,charges=[],calls=0;
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://eval.invalid',SUPABASE_SERVICE_ROLE_KEY:'local',DRAW_OPENAI_API_KEY:key})[k]},serve:f=>handler=f};
const json=value=>Response.json(value);
globalThis.fetch=async(url,options={})=>{
  if(String(url).startsWith('https://api.openai.com/')){
    if(String(url).endsWith('/responses'))calls++;
    if(selfTest){
      if(String(url).endsWith('/input_tokens'))return json({input_tokens:2000});
      const body=JSON.parse(options.body),context=JSON.parse(body.input.at(-1).content[0].text);
      const edit=context.prompt.includes('白い点')?{kind:'paint',points:[{x:1,y:1}],color:'#ffffff',size:1}:
        {kind:'palette',action:'replace',index:1,color:'#0000ff'};
      const tool=body.tools[0]?.name==='review_result'?{name:'review_result',arguments:JSON.stringify({accepted:true,issues:[]})}:context.step===0?{name:'apply_edits',arguments:JSON.stringify({edits:[edit]})}:
        {name:'finish',arguments:JSON.stringify({message:'完了',memory:{}})};
      const response={status:'completed',usage:{input_tokens:2000,output_tokens:100},output:[{type:'function_call',...tool}]};
      return new Response('data: '+JSON.stringify({type:'response.completed',response})+'\n\n',{headers:{'content-type':'text/event-stream'}});
    }
    return nativeFetch(url,options);
  }
  if(String(url).includes('/auth/v1/user'))return json({id:'00000000-0000-4000-8000-000000000001',is_anonymous:false,email_confirmed_at:'test'});
  if(String(url).includes('/reserve_draw_ai_agent_budget'))return json({allowed:true,tier:'unlimited',reserve:0,maxOutputTokens:JSON.parse(options.body).output_bound});
  if(String(url).includes('/settle_draw_ai_period_budget')){charges.push(JSON.parse(options.body).actual);return json(true);}
  throw new Error('Unexpected evaluation request');
};
const ts=await readFile(new URL('../supabase/functions/draw-ai-agent/index.ts',import.meta.url),'utf8');
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(ts)).toString('base64'));

function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),n=Buffer.alloc(4),crc=Buffer.alloc(4);n.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([n,t,data,crc]);}
function png(snapshot,layerOnly){
  const {animation:a,active}=snapshot;
  const {rgba}=composeAnimationFrameRgba(a,active.frameId,layerOnly?{layerIds:[active.layerId],excludeMusic:true}:{excludeMusic:true});
  const header=Buffer.alloc(13);header.writeUInt32BE(a.width,0);header.writeUInt32BE(a.height,4);header[8]=8;header[9]=6;
  const rows=Buffer.alloc((a.width*4+1)*a.height);
  for(let y=0;y<a.height;y++)Buffer.from(rgba.buffer,rgba.byteOffset+y*a.width*4,a.width*4).copy(rows,y*(a.width*4+1)+1);
  return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
function fixture(){
  let animation=createAnimation({width:16,height:16,palette:['#000000','#ff0000','#0000ff','#ffffff']});
  let active={frameId:animation.frames[0].id,layerId:animation.layers[0].id},pixels=new Uint8Array(256);
  for(let y=4;y<12;y++)for(let x=4;x<12;x++)pixels[y*16+x]=2;
  animation=writeAnimationCel(animation,active.frameId,active.layerId,{width:16,height:16,pixels});
  const initial=animation;
  const session={snapshot:()=>({animation,active,mask:null}),requiresConfirmation:false,
    async stage(operations){const r=await prepareDrawAgentPlan(animation,active,{type:'batch',operations});animation=r.animation;active=r.active;return r.result;},
    commit(){return {changed:animation!==initial};},close(){}};
  return {draw:{beginAiSession:()=>session},pixels:()=>{const d=getAnimationCelDocument(animation,active.frameId,active.layerId);return Array.from(d.pixels,p=>p<0?null:d.palette[p].toLowerCase());}};
}
const cases=[
  {prompt:'赤い四角だけを青に変えてください。透明部分はそのまま。',check:p=>p.every((c,i)=>{const x=i%16,y=Math.floor(i/16);return c===(x>=4&&x<12&&y>=4&&y<12?'#0000ff':null);})},
  {prompt:'透明な左上の (1,1) に白い点を1つ描いてください。他は変更しないでください。',check:p=>p[17]==='#ffffff'&&p.filter(Boolean).length===65&&p[4*16+4]==='#ff0000'}
];
for(const item of cases){
  charges=[];calls=0;const f=fixture(),start=performance.now();let error=null;
  try{await runDrawAiAgent({draw:f.draw,config:{url:'https://eval.invalid'},token:'test',prompt:item.prompt,isAuthorized:()=>true,preview:png,
    fetcher:async(_url,options)=>handler(new Request('https://eval.invalid',{...options,headers:{authorization:'Bearer test'}}))});}
  catch(e){error=String(e.message).slice(0,200);}
  const passed=!error&&item.check(f.pixels());
  if(!passed)process.exitCode=1;
  console.log(JSON.stringify({prompt:item.prompt,passed,error,ms:Math.round(performance.now()-start),apiCalls:calls,nanoUsd:charges.reduce((a,b)=>a+b,0)}));
}
