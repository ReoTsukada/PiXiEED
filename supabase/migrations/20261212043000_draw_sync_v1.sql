create schema if not exists draw_rooms;
revoke all on schema draw_rooms from public,anon,authenticated;
create table draw_rooms.rooms (
 id uuid primary key, owner_id uuid not null, expires timestamptz not null default now()+interval '2 hours',
 seed jsonb not null, rev int not null default 0, cells int not null, colors int not null);
create index draw_room_expiry on draw_rooms.rooms(expires);
create table draw_rooms.events (
 room uuid references draw_rooms.rooms on delete cascade, seq int, op uuid not null, patch jsonb not null,
 primary key(room,seq),unique(room,op));
alter table draw_rooms.rooms enable row level security;
alter table draw_rooms.events enable row level security;
create function public.draw_sync_v1(rid uuid, cursor_seq int, initial jsonb default null, operation uuid default null, changes jsonb default null, finish boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r draw_rooms.rooms; n int; c int; result jsonb;
begin
 if auth.uid() is null or rid is null or cursor_seq is null then raise exception 'invalid'; end if;
 if initial is not null then
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  delete from draw_rooms.rooms where id in (select id from draw_rooms.rooms where expires<now() limit 3);
  if (select count(*) from draw_rooms.rooms where owner_id=auth.uid())>=4 then raise exception 'limit'; end if;
  n:=(initial->>'width')::int*(initial->>'height')::int;
  c:=jsonb_array_length(initial->'palette');
  if (initial->>'width')::int not between 1 and 1028 or (initial->>'height')::int not between 1 and 1028 or
   c not between 1 and 4096 or length(initial::text)>7500000 or jsonb_array_length(initial->'pixels') is distinct from n or jsonb_typeof(initial->'pixels') is null then raise exception 'size'; end if;
  insert into draw_rooms.rooms(id,owner_id,seed,cells,colors) values(rid,auth.uid(),initial,n,c) on conflict do nothing;
 end if;
 if finish then
  delete from draw_rooms.rooms where id=rid and owner_id=auth.uid();
  if not found then raise exception 'owner'; end if;
  return '{}'::jsonb;
 end if;
 if operation is not null then
  select * into r from draw_rooms.rooms where id=rid and expires>now() for update;
  if not found then raise exception 'closed'; end if;
  if not exists(select from draw_rooms.events where room=rid and op=operation) then
   if r.rev>=6000 or changes is null or length(changes::text)>10000 or jsonb_array_length(changes) not between 1 and 512
    or exists(select from jsonb_array_elements(changes) p where jsonb_typeof(p)<>'array' or jsonb_array_length(p)<>2
     or (p->>0)::int not between 0 and r.cells-1 or (p->>1)::int not between -1 and r.colors-1
     or p<>jsonb_build_array((p->>0)::int,(p->>1)::int) or p->>0 is null or p->>1 is null)
    then raise exception 'invalid patch'; end if;
   update draw_rooms.rooms set rev=rev+1 where id=rid returning rev into r.rev;
   insert into draw_rooms.events values(rid,r.rev,operation,changes);
   perform realtime.send(jsonb_build_object('rev',r.rev),'update','pxd-'||md5(rid::text),false);
  end if;
 else
  select * into r from draw_rooms.rooms where id=rid and expires>now();
  if not found then raise exception 'closed'; end if;
 end if;
 select jsonb_agg(jsonb_build_array(seq,op,patch) order by seq) into result from
 (select * from draw_rooms.events where room=rid and seq>cursor_seq and seq<=r.rev order by seq limit 64) e;
 return jsonb_build_object('seed',case when cursor_seq<0 then r.seed end,'rev',r.rev,'events',result,'topic','pxd-'||md5(rid::text),'owner',r.owner_id=auth.uid(),'expires',r.expires);
end $$;
revoke all on function public.draw_sync_v1(uuid,int,jsonb,uuid,jsonb,boolean) from public,anon;
grant execute on function public.draw_sync_v1(uuid,int,jsonb,uuid,jsonb,boolean) to authenticated;
