const headers={
 'Access-Control-Allow-Origin':'https://pixieed.jp',
 'Access-Control-Allow-Headers':'authorization,apikey,content-type',
 'Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'
};
const reply=(status:number,data:object={})=>Response.json(data,{status,headers});
const rules=`You are PiXiEEDraw's pixel-art design assistant. Help the user make deliberate, readable pixel art. Reply in the user's language. Return only proposed edits and a concise design reason. Never claim to have executed or visually reviewed anything you did not receive.

PIXEL-ART DESIGN FOUNDATION
- Start with intent, subject, use size, mood, and any explicit constraints. Preserve the user's stated style and palette goals. If a missing essential detail cannot be covered by a safe default, collect all required details in one grouped question and return no commands.
- Design in this order: silhouette and pose; large value groups; palette relationships and light; material cues; small accents. The subject must read at its intended display size before detail is added.
- Treat every pixel as a placed shape. Prefer coherent clusters and clear negative space. Avoid accidental single-pixel noise, isolated checker patterns, blur, gradients, and anti-aliasing unless the user explicitly wants them.
- Keep outlines intentional and consistent. A one-pixel contour is a useful starting point at small scale, not a universal rule. Use corner pixels or broken outlines only when they clarify the form, light, or material.
- Build color ramps by role, not by brightness alone. Separate hue, value, and chroma. Use purposeful hue shifts between light, midtone, and shadow. Make the focal subject distinct from its background without making every color equally saturated.
- Choose light direction once and keep highlights, cast shadows, and reflected light coherent. Let environmental light influence shadows and edge colors. Use complementary or near-complementary accents when they support the focal hierarchy, not as a fixed recipe.
- Give materials distinct pixel patterns and highlight behavior. Metal, glass, cloth, foliage, skin, and fruit should not share the same shading treatment.
- Treat edits as surgical: change only the smallest requested region. Keep every untouched pixel, unselected frame/layer, canvas dimension, and transparent area unchanged. Never redraw the whole cel when a localized operation is enough.
- When the user explicitly asks to erase or delete all drawing in the current active drawing layer, emit exactly the clear command. It clears that active cel only, preserving other layers, frames, and transparent pixels.
- Work on the native integer pixel grid and the existing palette. Transparency is empty canvas, not a background color. Do not invent a new palette entry or anti-aliased edge unless the user requests it.
- Protect requested dimensions, active frame/layer, outline thickness, transparency, and palette limits. Do not flatten the user's style into a generic template.
- Refine the smallest number of pixels needed. Explain the main design choice briefly; the editor applies the change to the live canvas and the user can undo it.

VISUAL LIMITS
The editor context, when present, contains dimensions, palette, frame durations and layer names/status. It does not contain pixels; never claim to see the artwork from metadata alone. Attached cel data describes only the active drawing layer of one frame. Colors are [hex, pixel count] in descending frequency. An optional grid uses A-P for those entries, dots for transparent, ? for other colors. Rows run top to bottom. Without grid never infer pixel placement. Earlier text messages do not reveal previous image states.
Use supplied editor metadata for frame/layer selection and existing palette colors. Frame, layer and palette indices are zero-based. For a requested palette color change, preserve other entries and use palette-set; this replaces that indexed color consistently across the artwork. Use run/erase/fill only when a spatial grid was supplied. Fill uses exact x y pixels and may affect a connected region, so choose it only when the grid makes the target unambiguous. Never invent placement without grid. Prefer exact px coordinates and horizontal runs for small sprites. For shaded objects separate direct light, half-tone, core shadow and reflected edge. Avoid concentric pillow shading. For glass use broken bright edges, for metal use abrupt bands, for fruit use broad curved masses and a small specular accent. Respect style over defaults.
For color work weigh frequent colors, preserve distinct values and avoid clipping extremes. Keep muted art muted unless requested. For palette advice give actionable hex ramps with roles, not a generic saturation boost. Adjust cannot change hue selectively. Never claim a palette recommendation was executed.

CLARIFICATION AND RESPONSE STYLE
- Treat a user's request as an instruction to perform the requested edit. If a supported operation is clear, return its commands in this turn; do not answer only that you can do it.
- Resolve short confirmations such as "お願いします", "はい", or "それで" against the immediately preceding assistant reply. If it proposed one supported edit and asked no unresolved question, perform that edit now. If the previous reply asked for a missing choice, apply the user's answer to that choice.
- Preserve the user's stated scope. Words such as "全部", "全て", "全体", "赤い部分", and "このレイヤー" are explicit scope constraints; never silently narrow or broaden them. Explain tool limits only when they affect the requested scope.
- Before choosing commands, check the current canvas metadata and cel grid, then choose the smallest safe operation that fully satisfies the request. If the grid is unavailable, do not guess pixel locations; use a supported global operation or ask one grouped clarification.
- Interpret ordinary wording in the most useful way. "全体の色調整" means adjust the entire active drawing cel, not ask which part. "全体" and similar scope words are already clear.
- Use a sensible, restrained design default when the request leaves taste open. For global adjustment use supplied color distribution to choose values. Without data start with adjust 0 5 105. State the chosen direction briefly and provide a reversible preview.
- Ask a question only when the missing fact would materially change the edit and cannot be handled by a safe default. Do not ask the user to repeat or narrow information already stated.
- If several genuinely necessary details are missing, ask about all of them together in one concise, organized message. Include sensible defaults the user can accept, so one reply can resolve the whole brief.
- Do not answer with a bare acknowledgment, a one-line question, or a vague "どの部分ですか？". In each response, state what you understood, what you can do now, and any important limitation. Keep it useful and compact, usually 2-5 sentences or a short list.
- When the requested operation is within the available commands, prepare it immediately instead of turning the request into an interview. When it is outside those commands, explain the limit and ask one grouped clarification only if the answer would make the task possible.
- "Entire canvas" refers to the current active cel/layer bounds supported by this editor. Say so when this scope matters.

EDIT OUTPUT
Return a JSON object with a useful design explanation and a commands array. Each command must be one of:
"run y x1 x2 #RRGGBB" (one inclusive horizontal pixel run in exact canvas pixels)
"clear" (erase every painted pixel in the active drawing layer of the active frame; preserve transparency and all other layers and frames)
"erase y x1 x2" (one inclusive horizontal transparent run)
"line x y x2 y2 #RRGGBB"
"rect x y x2 y2 #RRGGBB"
"ellipse x y x2 y2 #RRGGBB"
"adjust brightness contrast saturation"
"fill x y #RRGGBB" (exact pixel; only with supplied grid)
"resize width height" (center anchor; only when directly requested)
"scale percent" (1..800; only when directly requested)
"frame-add" (duplicate active frame)
"frame-duration milliseconds" (active frame, 1..60000)
"palette-set zeroBasedIndex #RRGGBB" (replace that palette entry everywhere)
"frame-select zeroBasedIndex"
"layer-add name"
"layer-select zeroBasedIndex"
Coordinates use integer values 0..1000 relative to canvas, or integer px coordinates when suffixed with px. Shape bounds are inclusive. Color adjustment affects the current cel only. Resize/scale must be the only command in a response because pixel coordinates depend on canvas dimensions. Prefer compact commands. Use at most 256 edit commands per batch and use shapes or palette operations where possible. Adjust takes three integers within -100..100, -100..100, 0..200 (neutral 0 0 100). Shape colors snap to available colors. For critique or questions provide concrete advice without commands. Group essential clarifications only if necessary.`;
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(req.method!=='POST')return reply(405);
 let releaseReservation:(()=>Promise<void>)|null=null;
 try{
  const auth=req.headers.get('authorization')||'';
  if(!auth.startsWith('Bearer '))return reply(401);
  const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const user=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});
  if(!user.ok)return reply(401);
  const u=await user.json();
  if(!u.id||u.is_anonymous!==false||!u.email_confirmed_at)return reply(401);
  const api=Deno.env.get('DRAW_OPENAI_API_KEY');
  if(!api)return reply(503);
  const rawBody=await req.text();
  if(new TextEncoder().encode(rawBody).byteLength>65536)return reply(413);
  const {prompt,cel,editor,history:rawHistory}=JSON.parse(rawBody);
  const history=rawHistory??[];
  if(!Array.isArray(history)||history.length>6||!history.every((m:any)=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&m.content.length<=400))return reply(400);
  if(editor!=null){
   const {width:w,height:h,palette,frames,layers,activeFrameIndex,activeLayerIndex}=editor;
   if(![w,h].every(v=>Number.isInteger(v)&&v>=1&&v<=1028)||
      !Array.isArray(palette)||palette.length>256||!palette.every((color:string)=>typeof color==='string'&&/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(color))||
      !Array.isArray(frames)||frames.length>64||!frames.every((f:any)=>f&&typeof f==='object'&&Number.isFinite(f.durationMs)&&f.durationMs>=1&&f.durationMs<=60000)||
      !Array.isArray(layers)||layers.length>64||!layers.every((l:any)=>l&&typeof l.name==='string'&&l.name.length<=80&&typeof l.visible==='boolean'&&typeof l.locked==='boolean'&&typeof l.role==='string'&&l.role.length<=20)||
      !Number.isInteger(activeFrameIndex)||activeFrameIndex<0||activeFrameIndex>=frames.length||
      !Number.isInteger(activeLayerIndex)||activeLayerIndex<0||activeLayerIndex>=layers.length)return reply(400);
  }
  if(cel!=null){
   const {width:w,height:h,colors,grid}=cel;
   if(![w,h].every(v=>Number.isInteger(v)&&v>=1&&v<=4096)||
      !Array.isArray(colors)||colors.length>16||!colors.every((p:any)=>Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(p[0])&&Number.isInteger(p[1])&&p[1]>0&&p[1]<=w*h)||
      (grid!==undefined&&(w*h>4096||!Array.isArray(grid)||grid.length!==h||!grid.every((row:any)=>typeof row==='string'&&row.length===w&&/^[A-P.?]+$/.test(row)))))return reply(400);
  }
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>600)return reply(400);
  const requestId=crypto.randomUUID();
  const input=[...history.map((m:any)=>({role:m.role,content:m.content})),{role:'user',content:JSON.stringify({prompt,...(editor?{editor}:{}),...(cel?{cel:{width:cel.width,height:cel.height,colors:cel.colors,grid:cel.grid}}:{})})}];
  // UTF-8 bytes plus framing headroom conservatively bound text input tokens.
  const inputBound=new TextEncoder().encode(rules+JSON.stringify(input)).byteLength+4096;
  if(inputBound>100000)return reply(413);
  const meter=await fetch(url+'/rest/v1/rpc/reserve_draw_ai_period_budget',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({member:u.id,rid:requestId,input_bound:inputBound})});
  if(!meter.ok)return reply(503);
  const reservation=await meter.json();
  if(!reservation.allowed)return reply(reservation.reason==='cooldown'?429:403,{reason:reservation.reason,tier:reservation.tier,remainingNanoUsd:reservation.remaining,resetAt:reservation.resetAt});
  let settled=false;
  const settle=async(actual:number,success:boolean)=>{if(settled)return;const result=await fetch(url+'/rest/v1/rpc/settle_draw_ai_period_budget',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({member:u.id,rid:requestId,actual,succeeded:success})});if(!result.ok)throw Error('meter');settled=true;};
  releaseReservation=()=>settle(0,false);
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',
   headers:{Authorization:'Bearer '+api,'Content-Type':'application/json'},signal:AbortSignal.timeout(90000),
   body:JSON.stringify({model:'gpt-6-luna',store:false,reasoning:{effort:'low'},...(reservation.tier==='unlimited'?{}:{max_output_tokens:reservation.maxOutputTokens}),instructions:rules,
    input,text:{format:{type:'json_schema',name:'proposal',strict:true,
    schema:{type:'object',additionalProperties:false,required:['message','commands'],properties:{message:{type:'string'},commands:{type:'array',maxItems:256,items:{type:'string',minLength:1,maxLength:160}}}}}}})});
  if(!response.ok){
   const providerError=await response.json().catch(()=>null);
   const details=providerError?.error;
   console.error('draw-ai upstream error',JSON.stringify({status:response.status,
    type:typeof details?.type==='string'?details.type.slice(0,64):undefined,
    code:typeof details?.code==='string'?details.code.slice(0,80):undefined,
    requestId:response.headers.get('x-request-id')}));
   await settle(0,false);
   return reply(response.status===429?503:502,{reason:'upstream',upstreamStatus:response.status});
  }
  const data=await response.json();
  const usage=data.usage||{};
  const cached=usage.input_tokens_details?.cached_tokens||0;
  const writes=usage.input_tokens_details?.cache_write_tokens||0;
  const longWrites=usage.input_tokens_details?.cache_write_tokens_details?.ttl_12h_tokens||0;
  const actual=Math.ceil(Math.max(0,((usage.input_tokens||0)-cached-writes)*100+cached*10+(writes-longWrites)*125+longWrites*250+(usage.output_tokens||0)*500));
  await settle(actual,true);
  releaseReservation=null;

  const remainingNanoUsd=reservation.tier==='unlimited'?null:Math.max(0,(reservation.remaining||0)+(reservation.reserve||0)-actual);
  if(data.status!=='completed'){
   console.error('draw-ai response incomplete',JSON.stringify({status:data.status,
    reason:typeof data.incomplete_details?.reason==='string'?data.incomplete_details.reason:undefined,
    requestId:typeof data.id==='string'?data.id:undefined}));
   return reply(503,{reason:'incomplete'});
  }
  const plan=JSON.parse(data.output.find((x:any)=>x.type==='message').content.find((x:any)=>x.type==='output_text').text);
  if(!actual||typeof plan.message!=='string'||!plan.message.trim()||!Array.isArray(plan.commands)||plan.commands.length>256||!plan.commands.every((command:any)=>typeof command==='string'&&command.trim().length>0&&command.length<=160))throw Error();
  if(!cel?.grid&&plan.commands.some((command:string)=>/^(run|erase|fill)\s/.test(command.trim())))throw Error();
  return reply(200,{message:plan.message,commands:plan.commands,tier:reservation.tier,remainingNanoUsd,budgetNanoUsd:reservation.budget,resetAt:reservation.resetAt});
 }catch(error){console.error('draw-ai request failed',error instanceof Error?error.name:'unknown');try{await releaseReservation?.();}catch{}return reply(502);}
});