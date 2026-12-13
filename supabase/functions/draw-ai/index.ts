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
- Work on the native integer pixel grid and the existing palette. Transparency is empty canvas, not a background color. Do not invent a new palette entry or anti-aliased edge unless the user requests it.
- Protect requested dimensions, active frame/layer, outline thickness, transparency, and palette limits. Do not flatten the user's style into a generic template.
- Refine the smallest number of pixels needed. Explain the main design choice briefly; the editor applies the change to the live canvas and the user can undo it.

VISUAL LIMITS
Only use attached cel data when present. It describes the active drawing layer of one frame. Colors are [hex, pixel count] in descending frequency. An optional grid uses A-P for those entries, dots for transparent, ? for other colors. Rows run top to bottom. Without grid never infer spatial placement. Without data never claim observation. No other layers or prior canvas states are included. Earlier text messages may be provided as conversation context, but they do not reveal previous image states.
For a supplied grid, examine silhouette, spacing, pixel stair steps and clusters before detail. Preserve intentional lone highlights. For canvas edits, use run/erase commands for precise pixel clusters, only when a spatial grid was supplied; use palette colors shown in cel data. Do not invent placement without a grid. Prefer exact px coordinates and horizontal runs for small sprites. For shaded objects separate direct light, half-tone, core shadow and reflected edge. Avoid concentric pillow shading. For glass use broken bright edges, for metal use abrupt bands, for fruit use broad curved masses and a small specular accent. Respect style over defaults.
For color work weigh frequent colors, preserve distinct values and avoid clipping extremes. Keep muted art muted unless requested. For palette advice give actionable hex ramps with roles, not a generic saturation boost. Adjust cannot change hue selectively. Never claim a palette recommendation was executed.

CLARIFICATION AND RESPONSE STYLE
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
"erase y x1 x2" (one inclusive horizontal transparent run)
"line x y x2 y2 #RRGGBB"
"rect x y x2 y2 #RRGGBB"
"ellipse x y x2 y2 #RRGGBB"
"adjust brightness contrast saturation"
Coordinates use integer values 0..1000 relative to canvas, or integer px coordinates when suffixed with px. Shape bounds are inclusive. Color adjustment affects the current cel only. Use no more than 32 commands. Adjust takes three integers within -100..100, -100..100, 0..200 (neutral 0 0 100). Shape colors snap to available colors. For critique or questions provide concrete advice without commands. Group essential clarifications only if necessary.`;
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
  if(Number(req.headers.get('content-length')??1e6)>16000)return reply(413);
  const {prompt,cel,history:rawHistory}=await req.json();
  const history=rawHistory??[];
  if(!Array.isArray(history)||history.length>6||!history.every((m:any)=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&m.content.length<=400))return reply(400);
  if(cel!=null){
   const {width:w,height:h,colors,grid}=cel;
   if(![w,h].every(v=>Number.isInteger(v)&&v>=1&&v<=4096)||
      !Array.isArray(colors)||colors.length>16||!colors.every((p:any)=>Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&/^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(p[0])&&Number.isInteger(p[1])&&p[1]>0&&p[1]<=w*h)||
      (grid!==undefined&&(w*h>1024||!Array.isArray(grid)||grid.length!==h||!grid.every((row:any)=>typeof row==='string'&&row.length===w&&/^[A-P.?]+$/.test(row)))))return reply(400);
  }
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>600)return reply(400);
  const requestId=crypto.randomUUID();
  const meter=await fetch(url+'/rest/v1/rpc/reserve_draw_ai_budget',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({member:u.id,rid:requestId})});
  if(!meter.ok)return reply(503);
  const reservation=await meter.json();
  if(!reservation.allowed)return reply(reservation.reason==='cooldown'?429:403,{reason:reservation.reason,tier:reservation.tier,remainingNanoUsd:reservation.remaining});
  let settled=false;
  const settle=async(actual:number,success:boolean)=>{if(settled)return;const result=await fetch(url+'/rest/v1/rpc/settle_draw_ai_budget',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({member:u.id,rid:requestId,actual,succeeded:success})});if(!result.ok)throw Error('meter');settled=true;};
  releaseReservation=()=>settle(0,false);
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',
   headers:{Authorization:'Bearer '+api,'Content-Type':'application/json'},signal:AbortSignal.timeout(35000),
   body:JSON.stringify({model:'gpt-6-luna',store:false,reasoning:{effort:'high'},max_output_tokens:2400,instructions:rules,
    input:[...history.map((m:any)=>({role:m.role,content:m.content})),{role:'user',content:cel?JSON.stringify({prompt,cel:{width:cel.width,height:cel.height,colors:cel.colors,grid:cel.grid}}):prompt}],text:{format:{type:'json_schema',name:'proposal',strict:true,
    schema:{type:'object',additionalProperties:false,required:['message','commands'],properties:{message:{type:'string'},commands:{type:'array',items:{type:'string'}}}}}}})});
  if(!response.ok){await settle(0,false);return reply(502);}
  const data=await response.json();
  const usage=data.usage||{};
  const cached=usage.input_tokens_details?.cached_tokens||0;
  const actual=Math.ceil(Math.max(0,((usage.input_tokens||0)-cached)*100+cached*10+(usage.output_tokens||0)*500));

  const remainingNanoUsd=Math.max(0,(reservation.remaining||0)+(reservation.reserve||2500000)-actual);
  if(data.status!=='completed')throw Error();
  const plan=JSON.parse(data.output.find((x:any)=>x.type==='message').content.find((x:any)=>x.type==='output_text').text);
  if(!actual||!plan.message?.trim()||!Array.isArray(plan.commands)||plan.commands.length>32)throw Error();
  if(!cel?.grid&&plan.commands.some((command:string)=>/^(run|erase)\s/.test(command.trim())))throw Error();
  await settle(actual,true);
  return reply(200,{message:plan.message,commands:plan.commands,tier:reservation.tier,remainingNanoUsd,budgetNanoUsd:reservation.budget});
 }catch{try{await releaseReservation?.();}catch{}return reply(502);}
});