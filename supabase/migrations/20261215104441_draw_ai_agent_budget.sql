-- Each signed continuation uses its own unique request id in the existing cost ledger.
create or replace function public.reserve_draw_ai_agent_budget(
 member uuid, rid uuid, input_bound bigint, output_bound bigint, continuation boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 t timestamptz := now(); local_t timestamp := t at time zone 'Asia/Tokyo';
 pro boolean; unlimited boolean; tier text; cap bigint; start_at timestamptz; reset_at timestamptz;
 used bigint; last_call timestamptz; available bigint; output_tokens bigint; reservation bigint;
begin
 if member is null or rid is null or input_bound is null or input_bound < 1 or input_bound > 250000
   or output_bound is null or output_bound < 1 or output_bound > 8192 or continuation is null then
  raise exception 'invalid agent budget request';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(member::text,0));
 if exists(select 1 from public.draw_ai_usage_requests where request_id=rid) then
  return jsonb_build_object('allowed',false,'reason','replay');
 end if;
 update public.draw_ai_usage_requests set state='failed',actual_nano_usd=reserved_nano_usd,settled_at=t
  where account=member and state='reserved' and created_at<t-interval '5 minutes';
 select exists(select 1 from public.pixieed_pro_billing where account=member and until_at>t) into pro;
 select exists(select 1 from draw_ai_private.unlimited_accounts where account=member) into unlimited;
 tier := case when unlimited then 'unlimited' when pro then 'pro' else 'free' end;
 cap := case when unlimited then null when pro then 750000000 else 35000000 end;
 if pro or unlimited then
  start_at := date_trunc('month',local_t) at time zone 'Asia/Tokyo';
  reset_at := (date_trunc('month',local_t)+interval '1 month') at time zone 'Asia/Tokyo';
 else
  start_at := date_trunc('week',local_t) at time zone 'Asia/Tokyo';
  reset_at := (date_trunc('week',local_t)+interval '1 week') at time zone 'Asia/Tokyo';
 end if;
 select max(created_at) into last_call from public.draw_ai_usage_requests where account=member;
 select coalesce(sum(case when state='reserved' then reserved_nano_usd else coalesce(actual_nano_usd,0) end),0)
  into used from public.draw_ai_usage_requests where account=member and created_at>=start_at;
 available := greatest(0,cap-used);
 if not continuation and last_call is not null and last_call>t-interval '4 seconds' then
  return jsonb_build_object('allowed',false,'reason','cooldown','tier',tier,'remaining',available,'budget',cap,'resetAt',reset_at);
 end if;
 output_tokens := case when unlimited then output_bound else least(output_bound, floor((available-input_bound*125)::numeric/500)::bigint) end;
 if output_tokens<1 then
  return jsonb_build_object('allowed',false,'reason','limit','tier',tier,'remaining',available,'budget',cap,'resetAt',reset_at);
 end if;
 reservation := input_bound*125+output_tokens*500;
 insert into public.draw_ai_usage_requests(request_id,account,period,usage_day,reserved_nano_usd,state)
 values(rid,member,date_trunc('month',local_t)::date,local_t::date,reservation,'reserved');
 return jsonb_build_object('allowed',true,'tier',tier,'budget',cap,'reserve',reservation,'maxOutputTokens',output_tokens,
  'remaining',case when unlimited then null else greatest(0,available-reservation) end,'resetAt',reset_at);
end $$;
revoke all on function public.reserve_draw_ai_agent_budget(uuid,uuid,bigint,bigint,boolean) from public,anon,authenticated;
grant execute on function public.reserve_draw_ai_agent_budget(uuid,uuid,bigint,bigint,boolean) to service_role;
