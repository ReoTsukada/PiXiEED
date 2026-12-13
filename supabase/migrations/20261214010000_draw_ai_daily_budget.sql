create table public.draw_ai_usage_daily(
 account uuid not null references auth.users(id) on delete cascade,
 usage_day date not null,
 spent_nano_usd bigint not null default 0 check(spent_nano_usd>=0),
 reserved_nano_usd bigint not null default 0 check(reserved_nano_usd>=0),
 last_call timestamptz,
 primary key(account,usage_day)
);
alter table public.draw_ai_usage_daily enable row level security;
revoke all on public.draw_ai_usage_daily from public,anon,authenticated;
alter table public.draw_ai_usage_requests add column usage_day date;

create or replace function public.reserve_draw_ai_budget(member uuid,rid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 p date:=date_trunc('month',now() at time zone 'Asia/Tokyo')::date;
 d date:=(now() at time zone 'Asia/Tokyo')::date;
 m public.draw_ai_usage_daily%rowtype;
 pro boolean;
 cap bigint;
 rc bigint:=2500000;
begin
 select exists(select 1 from public.pixieed_pro_billing where account=member and until_at>now()) into pro;
 cap:=case when pro then 25000000 else 5000000 end;
 insert into public.draw_ai_usage_daily(account,usage_day) values(member,d) on conflict do nothing;
 select * into m from public.draw_ai_usage_daily where account=member and usage_day=d for update;
 if m.last_call is not null and m.last_call>now()-interval '4 seconds' then
  return jsonb_build_object('allowed',false,'reason','cooldown','tier',case when pro then 'pro' else 'free' end,
   'remaining',greatest(0,cap-m.spent_nano_usd-m.reserved_nano_usd),'budget',cap);
 end if;
 if m.spent_nano_usd+m.reserved_nano_usd+rc>cap then
  return jsonb_build_object('allowed',false,'reason','limit','tier',case when pro then 'pro' else 'free' end,
   'remaining',greatest(0,cap-m.spent_nano_usd-m.reserved_nano_usd),'budget',cap);
 end if;
 insert into public.draw_ai_usage_requests(request_id,account,period,usage_day,reserved_nano_usd,state)
 values(rid,member,p,d,rc,'reserved');
 update public.draw_ai_usage_daily set reserved_nano_usd=reserved_nano_usd+rc,last_call=now()
  where account=member and usage_day=d;
 return jsonb_build_object('allowed',true,'tier',case when pro then 'pro' else 'free' end,
  'remaining',greatest(0,cap-m.spent_nano_usd-m.reserved_nano_usd-rc),'budget',cap,'reserve',rc);
end $$;

create or replace function public.settle_draw_ai_budget(member uuid,rid uuid,actual bigint,succeeded boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 r public.draw_ai_usage_requests%rowtype;
begin
 select * into r from public.draw_ai_usage_requests where request_id=rid and account=member for update;
 if not found or r.state<>'reserved' then return false; end if;
 actual:=case when succeeded then greatest(0,least(actual,r.reserved_nano_usd)) else 0 end;
 if r.usage_day is null then
  update public.draw_ai_usage_monthly
   set reserved_nano_usd=greatest(0,reserved_nano_usd-r.reserved_nano_usd),
       spent_nano_usd=spent_nano_usd+actual
   where account=member and period=r.period;
 else
  update public.draw_ai_usage_daily
   set reserved_nano_usd=greatest(0,reserved_nano_usd-r.reserved_nano_usd),
       spent_nano_usd=spent_nano_usd+actual
   where account=member and usage_day=r.usage_day;
 end if;
 update public.draw_ai_usage_requests set actual_nano_usd=actual,
  state=case when succeeded then 'settled' else 'failed' end,settled_at=now()
  where request_id=rid;
 return true;
end $$;
revoke all on function public.reserve_draw_ai_budget(uuid,uuid),
 public.settle_draw_ai_budget(uuid,uuid,bigint,boolean) from public,anon,authenticated;
grant execute on function public.reserve_draw_ai_budget(uuid,uuid),
 public.settle_draw_ai_budget(uuid,uuid,bigint,boolean) to service_role;
