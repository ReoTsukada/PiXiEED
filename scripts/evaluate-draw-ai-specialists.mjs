// Paid live evaluation. Run explicitly with DRAW_OPENAI_API_KEY set in the server environment.
import {subjects,sizes,study} from './draw-art-studies.mjs';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import {join} from 'node:path';
import {inspectDrawAiQuality} from '../js/creation/draw-ai-tools.mjs';
import { stripTypeScriptTypes } from 'node:module';
import { performance } from 'node:perf_hooks';
import { deflateSync } from 'node:zlib';
import { createAnimation, getAnimationCelDocument, writeAnimationCel, composeAnimationFrameRgba } from '../js/creation/animation-core.mjs';
import { prepareDrawAgentPlan } from '../js/creation/draw-agent-plan.mjs';
import { runDrawAiAgent } from '../js/creation/draw-ai-agent.mjs';

const matrix=process.argv.includes('--matrix');
const selfTest=process.argv.includes('--self-test');
const key=selfTest?'local-test':process.env.DRAW_OPENAI_API_KEY;
if(!selfTest&&(!process.argv.includes('--live')||!key))throw new Error('Requires --live and DRAW_OPENAI_API_KEY. This incurs API charges.');
const nativeFetch=globalThis.fetch;
let handler,charges=[],calls=0,experiment={},tokens={input:0,output:0},spent=0;
const capNanoUsd=Number(process.env.PIXIEED_EVAL_CAP_NANOUSD||1000000000);
if(!Number.isSafeInteger(capNanoUsd)||capNanoUsd<1)throw Error('Invalid evaluation cap');
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://eval.invalid',SUPABASE_SERVICE_ROLE_KEY:'local',DRAW_OPENAI_API_KEY:key})[k]},serve:f=>handler=f};
const json=value=>Response.json(value);
globalThis.fetch=async(url,options={})=>{
  if(String(url).startsWith('https://api.openai.com/')){
    const payload=JSON.parse(options.body);
    if(experiment.skills===false){
      payload.instructions=payload.instructions.split('\nSelected guidance (advisory only): ')[0];
    }
    if(experiment.geometry===false){
      for(const tool of payload.tools||[])if(tool.name==='apply_edits'){
        const choices=tool.parameters.properties.edits.items.anyOf;
        tool.parameters.properties.edits.items.anyOf=choices.filter(v=>!['grid','mirror','outline','curve','sparks'].includes(v.properties.kind.enum[0]));
      }
    }
    options={...options,body:JSON.stringify(payload)};
    if(String(url).endsWith('/responses')){
      calls++;
      if(experiment.effort)payload.reasoning={effort:experiment.effort};
      options={...options,body:JSON.stringify(payload)};
      // Conservative upper bound at the same rates used by the Edge meter.
      if(!selfTest&&spent+(experiment.inputBound||249744)*250+(payload.max_output_tokens||8192)*500>capNanoUsd)
        throw Error('Evaluation cost cap reached');
    }
    if(selfTest){
      if(String(url).endsWith('/input_tokens'))return json({input_tokens:2000});
      const body=JSON.parse(options.body),context=JSON.parse(body.input.at(-1).content[0].text);
      const edit=matrix?{kind:'scene',light:'nw',key:'#fff1b8',ambient:'#24163f',parts:study(experiment.subject,experiment.size)}:!context.prompt.includes('赤い四角')?{kind:'paint',points:[{x:1,y:1}],color:'#ffffff',size:1}:
        {kind:'palette',action:'replace',index:1,color:'#0000ff'};
      const tool=body.tools[0]?.name==='review_result'?{name:'review_result',arguments:JSON.stringify({accepted:true,issues:[]})}:context.step===0?{name:'apply_edits',arguments:JSON.stringify({edits:[edit]})}:
        {name:'finish',arguments:JSON.stringify({message:'完了',memory:{}})};
      tokens.input+=2000;tokens.output+=100;
      const response={status:'completed',usage:{input_tokens:2000,output_tokens:100},output:[{type:'function_call',...tool}]};
      return new Response('data: '+JSON.stringify({type:'response.completed',response})+'\n\n',{headers:{'content-type':'text/event-stream'}});
    }
    const response=await nativeFetch(url,options);
    if(String(url).endsWith('/input_tokens')&&response.ok){
      const count=Number((await response.clone().json()).input_tokens);
      experiment.inputBound=count;
    }
    if(String(url).endsWith('/responses')&&response.ok){
      const stream=await response.clone().text();
      for(const line of stream.split('\n'))if(line.startsWith('data: ')){
        let event;try{event=JSON.parse(line.slice(6));}catch{continue;}
        if(event.response?.usage&&['response.completed','response.incomplete','response.failed'].includes(event.type)){
          tokens.input+=event.response.usage.input_tokens||0;tokens.output+=event.response.usage.output_tokens||0;
        }
      }
    }
    return response;
  }
  if(String(url).includes('/auth/v1/user'))return json({id:'00000000-0000-4000-8000-000000000001',is_anonymous:false,email_confirmed_at:'test'});
  if(String(url).includes('/reserve_draw_ai_agent_budget'))return json({allowed:true,tier:'unlimited',reserve:0,maxOutputTokens:JSON.parse(options.body).output_bound});
  if(String(url).includes('/settle_draw_ai_period_budget')){const charge=JSON.parse(options.body).actual;charges.push(charge);spent+=charge;return json(true);}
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
function fixture(withSquare=false,size=16){
  let animation=createAnimation({width:size,height:size,palette:['#000000','#ff0000','#0000ff','#ffffff']});
  let active={frameId:animation.frames[0].id,layerId:animation.layers[0].id},pixels=new Uint8Array(size*size);
  if(withSquare)for(let y=4;y<12;y++)for(let x=4;x<12;x++)pixels[y*16+x]=2; // Stored 0 is transparent; palette index 1 is red.
  animation=writeAnimationCel(animation,active.frameId,active.layerId,{width:size,height:size,pixels});
  const initial=animation;
  const session={snapshot:()=>({animation,active,mask:null}),requiresConfirmation:false,
    async stage(operations){const r=await prepareDrawAgentPlan(animation,active,{type:'batch',operations});animation=r.animation;active=r.active;return r.result;},
    commit(){return {changed:animation!==initial};},close(){}};
  return {draw:{beginAiSession:()=>session},snapshot:()=>session.snapshot(),pixels:()=>{const d=getAnimationCelDocument(animation,active.frameId,active.layerId);return Array.from(d.pixels,p=>p<0?null:d.palette[p].toLowerCase());}};
}

const cases=matrix?subjects.flatMap((subject,i)=>sizes.map(size=>({
  name:'study-'+i+'-'+size,subject,size,prompt:size+'×'+size+'で'+subject+'を描いてください。原寸の輪郭、重なり、主光源を確認してください。'
}))):[
  {name:'character',prompt:'16×16の勇者を全身で描いてください。'},
  {name:'landscape',prompt:'16×16で夕焼けの山と湖を描いてください。'},
  {name:'item',prompt:'16×16の青い宝石のアイコンを描いてください。'},
  {name:'architecture',prompt:'16×16で窓のある小さな家を描いてください。'},
  {name:'creature',prompt:'16×16で緑のスライムを描いてください。'},
  {name:'animation',prompt:'16×16で点が左右に動く4フレームのアニメを作ってください。'},
  {name:'effects',prompt:'16×16で中心から広がる火花のエフェクトを描いてください。'},
  {name:'partial-edit',prompt:'赤い四角だけ青くしてください。透明部分は維持してください。',square:true}
];
const variants=matrix?[{name:'native',skills:true,geometry:true,review:true}]:[
  {name:'baseline',skills:false,geometry:false,review:false,effort:'medium'},
  {name:'skills',skills:true,geometry:false,review:false,effort:'medium'},
  {name:'geometry',skills:true,geometry:true,review:false,effort:'medium'},
  {name:'review',skills:true,geometry:true,review:true,effort:'medium'},
  {name:'low',skills:true,geometry:true,review:true,effort:'low'},
  {name:'high',skills:true,geometry:true,review:true,effort:'high'}
];
// --self-test validates the harness only. --live makes paid requests.
experimentLoop: for(const variant of variants)for(const item of cases){
  experiment={...variant,subject:item.subject,size:item.size};charges=[];calls=0;tokens={input:0,output:0};
  const f=fixture(Boolean(item.square),item.size),initial=f.snapshot(),start=performance.now();let error=null,metrics=[];
  try{
    const result=await runDrawAiAgent({draw:f.draw,config:{url:'https://eval.invalid'},token:'test',prompt:item.prompt,isAuthorized:()=>true,preview:png,
      onMetrics:m=>metrics.push(m),
      fetcher:async(_url,options)=>{
        const body=JSON.parse(options.body);
        if(body.review&&!variant.review)return Response.json({tool:'review_result',args:{accepted:true,issues:[]}});
        return handler(new Request('https://eval.invalid',{...options,headers:{authorization:'Bearer test'}}));
      }});
    if(matrix&&result.resumable)error='Incomplete production';
  }catch(e){error=String(e.message).slice(0,200);}
  const quality=inspectDrawAiQuality(initial,f.snapshot());
  if(matrix&&!error&&!quality.opaque)error='Empty canvas';
  if(item.square&&!error){
    const matches=f.pixels().every((color,i)=>{
      const x=i%16,y=Math.floor(i/16);
      return color===(x>=4&&x<12&&y>=4&&y<12?'#0000ff':null);
    });
    if(!matches||quality.changed!==64||quality.transparentAdded||quality.transparentRemoved)
      error='Expected exactly 64 red-to-blue edits and unchanged transparency';
  }
  if(process.env.PIXIEED_EVAL_OUTPUT){
    await mkdir(process.env.PIXIEED_EVAL_OUTPUT,{recursive:true});
    await writeFile(join(process.env.PIXIEED_EVAL_OUTPUT,variant.name+'-'+item.name+'.png'),Buffer.from(png(f.snapshot(),false).split(',')[1],'base64'));
  }
  console.log(JSON.stringify({quality,reviewAccepted:metrics.filter(m=>m.review).map(m=>m.reviewAccepted),frames:f.snapshot().animation.frames.length,mode:selfTest?'mock':'live',variant:variant.name,case:item.name,ms:Math.round(performance.now()-start),
    apiCalls:calls,nanoUsd:charges.reduce((a,b)=>a+b,0),tokens,skills:[...new Set(metrics.flatMap(m=>m.skills.map(s=>s.id)))],error}));
  if(error){process.exitCode=1;if(spent>=capNanoUsd||error.includes('cost cap'))break experimentLoop;}
}
