create table draw_rooms.comments(
 id bigint generated always as identity primary key, project uuid not null references draw_rooms.projects on delete cascade,
 author uuid not null, body text not null check(length(body) between 1 and 500), written timestamptz not null default now());
create index on draw_rooms.comments(project,id desc);
alter table draw_rooms.comments enable row level security;
create function public.draw_discussion_v1(action text,pid uuid,payload jsonb default '{}',expected bigint default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); own boolean;
begin
 if me is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'denied';end if;
 select creator=me into own from draw_rooms.projects where id=pid for share;
 if not found or not exists(select from draw_rooms.members where project=pid and account=me and not blocked) then raise exception 'denied';end if;
 if action='post' then
  perform pg_advisory_xact_lock(hashtext(me::text));
  if exists(select from draw_rooms.comments where project=pid and author=me and written>now()-interval '1 second') then raise exception 'slow';end if;
  insert into draw_rooms.comments(project,author,body) values(pid,me,btrim(payload->>'body'));
 elsif action='remove' then
  delete from draw_rooms.comments where project=pid and id=(payload->>'id')::bigint and (author=me or own);
 end if;
 return jsonb_build_object('owner',own,'members',(select jsonb_agg(jsonb_build_object('label',left(account::text,8),'mine',account=me,'owner',account=p.creator) order by account) from draw_rooms.members join draw_rooms.projects p on p.id=project where project=pid and not blocked),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'name',left(author::text,8),'mine',author=me,'body',body,'time',written) order by id) from (select * from draw_rooms.comments where project=pid and (expected=0 or id<expected) order by id desc limit 40) c),'[]'));
end $$;
revoke all on function public.draw_discussion_v1 from public,anon;
grant execute on function public.draw_discussion_v1 to authenticated;