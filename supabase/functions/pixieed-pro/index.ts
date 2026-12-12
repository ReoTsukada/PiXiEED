const api=Deno.env.get('SUPABASE_URL')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const secret=(Deno.env.get('PIXIEED_STRIPE_SECRET_KEY')||Deno.env.get('STRIPE_SECRET_KEY')||'').trim();
const origin='https://pixieed.jp', profile=origin+'/profile/';
const disclosure=Deno.env.get('PIXIEED_PRO_DISCLOSURE_URL')||'';
const live=/^(sk|rk)_live_/.test(secret);
const enabled=Boolean(secret)&&(!live||(/^https:\/\/pixieed\.jp\/[^?#]+/.test(disclosure)&&Deno.env.get('PIXIEED_PRO_LIVE')==='enabled'));
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
const amount=(c:string)=>c==='jpy'?500:499;
async function stripe(path:string,params?:Record<string,string>,idem?:string){
 const res=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:{Authorization:'Bearer '+secret,...(idem?{'Idempotency-Key':idem}:{})},body:params?new URLSearchParams(params):undefined,signal:AbortSignal.timeout(9000)});
 if(!res.ok)throw Error('billing');
 return res.json();
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(req.method!=='POST')return reply({},405);
 try{
  const token=req.headers.get('Authorization')||'';
  if(!token.startsWith('Bearer '))return reply({},401);
  const auth=await fetch(api+'/auth/v1/user',{headers:{Authorization:token,apikey:service}});
  if(!auth.ok)return reply({},401);
  const user=await auth.json(),id=user.id;
  if(!id||user.is_anonymous!==false||!user.email_confirmed_at)return reply({},403);
  const {action,currency}=await req.json();
  if(!['status','checkout','cancel','resume'].includes(action))return reply({},400);
  const db=async(method='GET',body?:Record<string,unknown>,filter='')=>{
    const res=await fetch(api+'/rest/v1/pixieed_pro_billing'+(method==='POST'?'':'?account=eq.'+id+filter),{
      method,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=representation'},
      body:body?JSON.stringify(body):undefined});
    if(!res.ok)throw Error('database');
    return (await res.json())[0];
  };
  let row=await db();
  const info=()=>({active:Date.parse(row?.until_at)>Date.now(),until:row?.until_at,ending:row?.ending,currency:row?.currency,available:enabled&&live,disclosure:enabled?disclosure:null});
  if(!row&&action==='status')return reply(info());
  if(action==='checkout'&&(!enabled||!['jpy','usd'].includes(currency)))return reply(info(),409);
  if(!row&&action!=='checkout')return reply({},409);
  if(!row)row=await db('POST',{account:id,currency});
  async function update(patch:Record<string,unknown>){
    row=await db('PATCH',{...patch,updated:new Date().toISOString()},'&cycle=eq.'+row.cycle+'&updated=eq.'+encodeURIComponent(row.updated));
    if(!row)throw Error('retry');
  }
  if(row.checkout&&!row.subscription){
    const cs=await stripe('checkout/sessions/'+row.checkout);
    if(cs.client_reference_id!==id||cs.mode!=='subscription'||cs.livemode!==live)throw Error('identity');
    if(cs.status==='complete'&&cs.subscription)await update({subscription:cs.subscription});
    else if(cs.status==='expired')await update({checkout:null,cycle:crypto.randomUUID(),currency:null});
    else if(cs.status==='open'){
      if(action==='checkout'&&currency!==row.currency)return reply({...info(),pending:true},409);
      return reply({...info(),pending:true,url:action==='checkout'?cs.url:undefined});
    }else return reply({...info(),pending:true});
  }
  if(row.subscription){
    const path='subscriptions/'+row.subscription;
    let sub=await stripe(path+'?expand[]=latest_invoice');
    const item=sub.items.data[0],price=item.price;
    if(sub.metadata.account!==id||sub.metadata.plan!=='pixieed_pro'||sub.livemode!==live||sub.items.data.length!==1||price.currency!==row.currency||price.unit_amount!==amount(row.currency)||price.recurring.interval!=='month'||item.quantity!==1)throw Error('plan');
    if(['canceled','incomplete_expired'].includes(sub.status)){
      await update({subscription:null,checkout:null,currency:null,cycle:crypto.randomUUID(),until_at:null,ending:false});
      return reply(info());
    }
    if(action==='cancel'||action==='resume'){
      sub=await stripe(path,{cancel_at_period_end:String(action==='cancel'),'expand[]':'latest_invoice'});
    }
    const end=item.current_period_end||sub.current_period_end;
    const paid=live&&sub.status==='active'&&sub.latest_invoice?.status==='paid'&&end>0;
    const until=paid?new Date(end*1000).toISOString():row.until_at;
    await update({until_at:until,ending:sub.cancel_at_period_end});
    return reply({...info(),managed:true});
  }
  if(action!=='checkout')return reply(info());
  if(!row.currency)await update({currency});
  if(row.currency!==currency)return reply({...info(),pending:true},409);
  const cs=await stripe('checkout/sessions',{
   mode:'subscription',client_reference_id:id,customer_email:user.email,
   'subscription_data[metadata][account]':id,'subscription_data[metadata][plan]':'pixieed_pro',
   'line_items[0][price_data][currency]':currency,'line_items[0][quantity]':'1',
   'line_items[0][price_data][recurring][interval]':'month',
   'line_items[0][price_data][product_data][name]':'PiXiEED Pro',
   'line_items[0][price_data][unit_amount]':String(amount(currency)),
   'payment_method_types[0]':'card',success_url:profile+'?pro=return',cancel_url:profile+'#pro',
   'custom_text[submit][message]':'毎月自動更新。マイページで次回更新前に解約できます。解約後も支払済み期間の末日まで利用できます。'
  },'pixieed-pro-'+row.cycle);
  await update({checkout:cs.id});
  return reply({...info(),url:cs.url});
 }catch{return reply({error:'unavailable'},503);}
});
