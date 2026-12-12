create table draw_rooms.projects(
 id uuid primary key default gen_random_uuid(), creator uuid not null, invite uuid unique default gen_random_uuid(),
 title text not null, revision bigint not null default 1, document jsonb not null, updated timestamptz default now());
create table draw_rooms.members(
 project uuid references draw_rooms.projects on delete cascade, account uuid not null,
 blocked boolean not null default false, primary key(project,account));
create table draw_rooms.sales(
 session_id text primary key, account uuid not null, slots int not null check(slots in (1,11)), created timestamptz default now());
create index on draw_rooms.members(account);
create index on draw_rooms.projects(creator);
alter table draw_rooms.projects enable row level security;
alter table draw_rooms.members enable row level security;
alter table draw_rooms.sales enable row level security;
create function public.draw_slot_credit(sid text, buyer uuid, quantity int) returns void
language sql security definer set search_path='' as $$
 insert into draw_rooms.sales values(sid,buyer,quantity,now()) on conflict do nothing;
$$;
revoke all on function public.draw_slot_credit from public,anon,authenticated;
grant execute on function public.draw_slot_credit to service_role;
create table draw_rooms.latest(project uuid primary key references draw_rooms.projects on delete cascade, revision bigint, delta jsonb);
alter table draw_rooms.latest enable row level security;
create function public.draw_project_v2(action text, pid uuid default null, payload jsonb default '{}', expected bigint default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); p draw_rooms.projects; capacity int; target uuid; d jsonb; k text;
begin
 if me is null then raise exception 'login'; end if;
 if coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'registered'; end if;
 if action in ('list','create') then
  perform pg_advisory_xact_lock(hashtext(me::text));
  select 1+coalesce(sum(slots),0) into capacity from draw_rooms.sales where account=me;
  if action='list' then
   return jsonb_build_object('slots',capacity,'projects',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'owner',a.creator=me) order by a.updated desc)
   from draw_rooms.projects a join draw_rooms.members b on b.project=a.id where b.account=me and not b.blocked),'[]'));
  end if;
  if (select count(*) from draw_rooms.projects where creator=me)>=capacity then raise exception 'capacity'; end if;
  d:=payload->'document';
  if jsonb_typeof(d->'meta') is distinct from 'object' or jsonb_typeof(d->'tiles') is distinct from 'object' or length(d::text)>12000000 then raise exception 'size'; end if;
  insert into draw_rooms.projects(creator,title,document) values(me,left(payload->>'title',60),d) returning * into p;
  insert into draw_rooms.members values(p.id,me,false);
  return jsonb_build_object('id',p.id);
 end if;
 if action='join' then
  select * into p from draw_rooms.projects where invite=pid for update;
  if not found then raise exception 'denied'; end if;
  insert into draw_rooms.members values(p.id,me,false) on conflict do nothing;
  pid:=p.id;
 end if;
 if action in ('push','delete','block','allow','rotate','leave') then
  select * into p from draw_rooms.projects where id=pid for update;
 else
  select * into p from draw_rooms.projects where id=pid;
 end if;
 if p.id is null or not exists(select from draw_rooms.members where project=pid and account=me and not blocked) then raise exception 'denied'; end if;
 if action='join' then return jsonb_build_object('id',pid); end if;
 if action='leave' and p.creator<>me then delete from draw_rooms.members where project=pid and account=me;return '{}';end if;
 if action='pull' or action='push' then
  if action='push' and p.revision=expected then
   d:=p.document;
   if payload?'meta' then d:=jsonb_set(d,'{meta}',payload->'meta');end if;
   d:=jsonb_set(d,'{tiles}',((d->'tiles')-array(select jsonb_array_elements_text(payload->'remove')))||(payload->'tiles'));
   if jsonb_typeof(d->'meta') is distinct from 'object' or jsonb_typeof(d->'tiles') is distinct from 'object' or length(d::text)>12000000 then raise exception 'size'; end if;
   update draw_rooms.projects set document=d,revision=revision+1,updated=now() where id=pid;
   insert into draw_rooms.latest values(pid,expected+1,payload) on conflict(project) do update set revision=excluded.revision,delta=excluded.delta;
   perform realtime.send('{}','changed','draw-'||md5(pid::text),false);
   return jsonb_build_object('accepted',true,'revision',expected+1);
  end if;
  if expected>0 and expected=p.revision-1 then
   select delta into d from draw_rooms.latest where project=pid and revision=p.revision;
   if found then return jsonb_build_object('revision',p.revision,'delta',d); end if;
  end if;
  return jsonb_build_object('revision',p.revision,'topic','draw-'||md5(pid::text),'document',case when expected<>p.revision then p.document end);
 end if;
 if p.creator<>me then raise exception 'denied'; end if;
 if action='delete' then delete from draw_rooms.projects where id=pid;return '{}';end if;
 if action in ('block','allow') then
  target:=(payload->>'target')::uuid;
  update draw_rooms.members set blocked=(action='block') where project=pid and account=target and account<>me;
 end if;
 if action in ('rotate','block') then update draw_rooms.projects set invite=gen_random_uuid() where id=pid returning invite into p.invite; end if;
 return jsonb_build_object('invite',p.invite,'members',coalesce((select jsonb_agg(jsonb_build_object('id',account,'blocked',blocked)) from draw_rooms.members where project=pid and account<>me),'[]'));
end $$;
revoke all on function public.draw_project_v2 from public,anon;
grant execute on function public.draw_project_v2 to authenticated;