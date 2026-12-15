-- Account-specific exceptions are managed on the server.
create schema if not exists draw_ai_private;
revoke all on schema draw_ai_private from public, anon, authenticated;

create table if not exists draw_ai_private.unlimited_accounts (
  account uuid primary key references auth.users(id) on delete cascade
);
alter table draw_ai_private.unlimited_accounts enable row level security;
revoke all on table draw_ai_private.unlimited_accounts from public, anon, authenticated;

create or replace function public.reserve_draw_ai_budget(member uuid, rid uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
 p date:=date_trunc('month',now() at time zone 'Asia/Tokyo')::date;
 d date:=(now() at time zone 'Asia/Tokyo')::date;
 m public.draw_ai_usage_daily%rowtype;
 pro boolean;
 unlimited boolean;
 tier text;
 cap bigint;
 rc bigint:=2500000;
begin
 select exists(select 1 from public.pixieed_pro_billing where account=member and until_at>now()) into pro;
 select exists(select 1 from draw_ai_private.unlimited_accounts where account=member) into unlimited;
 tier:=case when unlimited then 'unlimited' when pro then 'pro' else 'free' end;
 cap:=case when unlimited then null when pro then 25000000 else 5000000 end;
 insert into public.draw_ai_usage_daily(account,usage_day) values(member,d) on conflict do nothing;
 select * into m from public.draw_ai_usage_daily where account=member and usage_day=d for update;
 if m.last_call is not null and m.last_call>now()-interval '4 seconds' then
  return jsonb_build_object('allowed',false,'reason','cooldown','tier',tier,
   'remaining',case when unlimited then null else greatest(0,cap-m.spent_nano_usd-m.reserved_nano_usd) end,'budget',cap);
 end if;
 if not unlimited and m.spent_nano_usd+m.reserved_nano_usd+rc>cap then
  return jsonb_build_object('allowed',false,'reason','limit','tier',tier,
   'remaining',greatest(0,cap-m.spent_nano_usd-m.reserved_nano_usd),'budget',cap);
 end if;
 insert into public.draw_ai_usage_requests(request_id,account,period,usage_day,reserved_nano_usd,state)
 values(rid,member,p,d,rc,'reserved');
 update public.draw_ai_usage_daily set reserved_nano_usd=reserved_nano_usd+rc,last_call=now()
  where account=member and usage_day=d;
 return jsonb_build_object('allowed',true,'tier',tier,
  'remaining',case when unlimited then null else greatest(0,cap-m.spent_nano_usd-m.reserved_nano_usd-rc) end,
  'budget',cap,'reserve',rc);
end $function$;
revoke all on function public.reserve_draw_ai_budget(uuid,uuid) from public, anon, authenticated;
grant execute on function public.reserve_draw_ai_budget(uuid,uuid) to service_role;
