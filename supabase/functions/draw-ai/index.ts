const headers={
 'Access-Control-Allow-Origin':'https://pixieed.jp',
 'Access-Control-Allow-Headers':'authorization,apikey,content-type',
 'Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'
};
const reply=(status:number,data:object={})=>Response.json(data,{status,headers});
const rules=`You assist pixel artists in PiXiEEDraw. Answer briefly in the user's language. Only propose edits, never claim execution. Current layer only. Top left is (0,0). You cannot see the artwork. Use integer coordinates 0..1000 relative to canvas extents, or suffix each coordinate with px for absolute pixel positions. For questions, ambiguity or unsupported actions return empty commands. Each command is a string: "line x y x2 y2 #RRGGBB", "rect x y x2 y2 #RRGGBB", "ellipse x y x2 y2 #RRGGBB" (filled shapes, inclusive bounds, single pixel via rect), or "adjust brightness contrast saturation" (cel only, first two -100..100, saturation 0..200 neutral 100). Colors snap to nearest existing palette locally. Max 32 commands. Keep silhouettes clear, use limited shades. Each request is independent.`;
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
  const {prompt}=await req.json();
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
   body:JSON.stringify({model:'gpt-6-luna',store:false,max_output_tokens:1600,instructions:rules,
    input:prompt,text:{format:{type:'json_schema',name:'proposal',strict:true,
    schema:{type:'object',additionalProperties:false,required:['message','commands'],properties:{message:{type:'string'},commands:{type:'array',items:{type:'string'}}}}}}})});
  if(!response.ok){await settle(0,false);return reply(502);}
  const data=await response.json();
  const usage=data.usage||{};
  const cached=usage.input_tokens_details?.cached_tokens||0;
  const actual=Math.ceil(Math.max(0,((usage.input_tokens||0)-cached)*100+cached*10+(usage.output_tokens||0)*500));
  await settle(actual,actual>0);
  const remainingNanoUsd=Math.max(0,(reservation.remaining||0)+1500000-actual);
  if(data.status!=='completed')return reply(502,{remainingNanoUsd});
  const plan=JSON.parse(data.output.find((x:any)=>x.type==='message').content.find((x:any)=>x.type==='output_text').text);
  return reply(200,{message:plan.message,commands:plan.commands,tier:reservation.tier,remainingNanoUsd});
 }catch{try{await releaseReservation?.();}catch{}return reply(502);}
});