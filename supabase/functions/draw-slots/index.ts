const api=Deno.env.get('SUPABASE_URL')!;
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const secret=[Deno.env.get('PIXIEED_STRIPE_SECRET_KEY'),Deno.env.get('STRIPE_SECRET_KEY')].map(v=>v?.trim().match(/^(?:sk|rk)_live_[A-Za-z0-9]{20,}/)?.[0]).find(Boolean);
async function vault(token:string|null=null){
 const r=await fetch(api+'/rest/v1/rpc/draw_checkout_hook_v1',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({token})});
 if(!r.ok)throw Error('vault');
 return token?null:await r.json();
}
async function signingKey(){return await vault()||Deno.env.get('PIXIEED_STRIPE_WEBHOOK_SECRET');}
async function readiness(){
 if(!secret||!/^([rs]k)_live_/.test(secret))return 'unavailable';
 const r=await fetch('https://api.stripe.com/v1/webhook_endpoints?limit=100',{headers:{Authorization:'Bearer '+secret}});
 if(!r.ok)return 'no-access';
 const {data}=await r.json();
 const url=api+'/functions/v1/draw-slots';
 const hooked=data.some((v:any)=>v.url===url&&v.status==='enabled'&&v.livemode&&['checkout.session.completed','checkout.session.async_payment_succeeded'].every(n=>v.enabled_events.includes('*')||v.enabled_events.includes(n)));
 return hooked&&await signingKey()?'ready':'no-route';
}
const headers={'Access-Control-Allow-Origin':'https://pixieed.jp','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
async function stripe(path:string,params?:URLSearchParams){
  const r=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{method:params?'POST':'GET',headers:{Authorization:'Bearer '+secret},body:params});
  if(!r.ok)throw Error('stripe');
  return r.json();
}
async function fulfill(id:string,user?:string){
  if(!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id))return false;
  const s=await stripe('/'+id);
  const m=s.metadata;
  if(!s.livemode||m?.product!=='pixieed_draw_slots_v2'||(user&&m.buyer!==user)||s.payment_status!=='paid'||s.status!=='complete'||s.mode!=='payment')return false;
  const slots=Number(m.slots);
  if(![1,11].includes(slots)||!['usd','jpy'].includes(s.currency)||s.amount_total!==(slots===1?100:1000))return false;
  const r=await fetch(api+'/rest/v1/rpc/draw_slot_credit',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({sid:s.id,buyer:m.buyer,quantity:slots})});
  if(!r.ok)throw Error('credit');
  return true;
}
Deno.serve(async req=>{
  if(req.method==='GET')return reply({checkout:await readiness().catch(()=>"offline")});
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST')return reply({},405);
  try{
    const raw=await req.text();
    const sig=req.headers.get('stripe-signature');
    if(sig){
      const signing=await signingKey();
      if(!signing||!secret)return reply({},503);
      const items=sig.split(','),t=items.find(v=>v.startsWith('t='))?.slice(2);
      if(!t||!Number.isFinite(+t)||Math.abs(Date.now()/1000-Number(t))>300)return reply({},400);
      const enc=new TextEncoder();
      const hmac=await crypto.subtle.importKey('raw',enc.encode(signing),{name:'HMAC',hash:'SHA-256'},false,['verify']);
      let ok=false;
      for(const v of items.filter(v=>/^v1=[a-f0-9]{64}$/.test(v))){
        if(await crypto.subtle.verify('HMAC',hmac,Uint8Array.from(v.slice(3).match(/../g)!,b=>parseInt(b,16)),enc.encode(t+'.'+raw)))ok=true;
      }
      if(!ok)return reply({},400);
      const event=JSON.parse(raw);
      if(!event.livemode)return reply({received:true});
      if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)&&event.data.object.metadata?.product==='pixieed_draw_slots_v2')await fulfill(event.data.object.id);
      return reply({received:true});
    }
    const auth=await fetch(api+'/auth/v1/user',{headers:{apikey:key,Authorization:req.headers.get('authorization')||''}});
    if(!auth.ok)return reply({},401);
    const user=await auth.json();
    if(!user.id||user.is_anonymous!==false)return reply({},403);
    const data=JSON.parse(raw);
    if(data.check)return reply({ready:await readiness()==='ready'});
    if(!secret)return reply({},503);
    if(data.order)return reply({paid:await fulfill(data.order,user.id)});
    const {count,currency}=data;
    if(![1,11].includes(count)||!['jpy','usd'].includes(currency)||await readiness()!=='ready')return reply({},400);
    const s=await stripe('',new URLSearchParams({mode:'payment',success_url:'https://pixieed.jp/draw/',cancel_url:'https://pixieed.jp/draw/',
      'metadata[buyer]':user.id,'metadata[product]':'pixieed_draw_slots_v2','metadata[slots]':String(count),
      'line_items[0][quantity]':'1','line_items[0][price_data][currency]':currency,
      'line_items[0][price_data][unit_amount]':count===1?'100':'1000',
      'line_items[0][price_data][product_data][name]':'PiXiEEDraw · '+count+' shared canvas slots'}));
    return reply({order:s.id,url:s.url});
  }catch{return reply({},502);}
});