create table public.pixieed_pro_billing (
 account uuid primary key references auth.users(id) on delete restrict,
 checkout text unique, subscription text unique,
 currency text check(currency in ('jpy','usd')), until_at timestamptz,
 ending boolean not null default false, cycle uuid not null default gen_random_uuid(),
 updated timestamptz not null default now()
);
alter table public.pixieed_pro_billing enable row level security;
revoke all on public.pixieed_pro_billing from public, anon, authenticated;
grant select,insert,update on public.pixieed_pro_billing to service_role;
create function public.pixieed_pro_until() returns timestamptz language sql stable security definer set search_path='' as $$
 select until_at from public.pixieed_pro_billing where account=auth.uid() and until_at>now()
$$;
revoke all on function public.pixieed_pro_until() from public,anon;
grant execute on function public.pixieed_pro_until() to authenticated;
do $migration$
declare src text:=pg_get_functiondef('public.draw_project_v2(text,uuid,jsonb,bigint)'::regprocedure);
needle text:='select 1+coalesce(sum(slots),0) into capacity from draw_rooms.sales where account=me;';
begin
 if strpos(src,needle)=0 then raise exception 'unexpected capacity logic'; end if;
 execute replace(src,needle,needle||' if public.pixieed_pro_until() is not null then capacity:=capacity+4; end if;');
end $migration$;