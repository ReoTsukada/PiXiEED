create table public.draw_ai_meter (
 account uuid primary key references auth.users(id) on delete cascade,
 period date not null, used int not null, last_call timestamptz not null
);
alter table public.draw_ai_meter enable row level security;
revoke all on public.draw_ai_meter from public,anon,authenticated;
create function public.reserve_draw_ai(member uuid) returns int language plpgsql security definer set search_path='' as $$
declare m date:=date_trunc('month',now() at time zone 'Asia/Tokyo')::date; n int;
begin
 if not exists(select from public.pixieed_pro_billing where account=member and until_at>now()) then return -1; end if;
 insert into public.draw_ai_meter as a values(member,m,1,now())
 on conflict(account) do update set period=m,used=case when a.period=m then a.used+1 else 1 end,last_call=now()
 where a.last_call<now()-interval '4 seconds' and (a.period<>m or a.used<100)
 returning used into n;
 if n is null then return case when exists(select from public.draw_ai_meter where account=member and period=m and used>=100) then -2 else -3 end; end if;
 return 100-n;
end $$;
revoke all on function public.reserve_draw_ai(uuid) from public,anon,authenticated;
grant execute on function public.reserve_draw_ai(uuid) to service_role;