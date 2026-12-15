-- Period budgets use the request ledger so historical daily usage carries forward.
create index if not exists draw_ai_usage_requests_account_created_idx
 on public.draw_ai_usage_requests(account, created_at);

create or replace function public.reserve_draw_ai_period_budget(member uuid, rid uuid, input_bound bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 t timestamptz := now();
 local_t timestamp := t at time zone 'Asia/Tokyo';
 pro boolean; unlimited boolean; tier text; cap bigint;
 start_at timestamptz; reset_at timestamptz; used bigint; last_call timestamptz;
 available bigint; output_tokens bigint; reservation bigint;
begin
 if member is null or rid is null or input_bound is null or input_bound < 1 or input_bound > 100000 then
  raise exception 'invalid budget request';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(member::text, 0));
 -- A terminated worker may never settle. Retain its worst-case cost after expiry.
 update public.draw_ai_usage_requests set state='failed', actual_nano_usd=reserved_nano_usd, settled_at=t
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
 if last_call is not null and last_call>t-interval '4 seconds' then
  return jsonb_build_object('allowed',false,'reason','cooldown','tier',tier,'remaining',available,'budget',cap,'resetAt',reset_at);
 end if;
 -- GPT-6 Luna supports up to 128000 output tokens. Limit finite accounts
 -- by remaining period funds. Input is conservatively reserved at cache-write rates.
 output_tokens := case when unlimited then 128000 else least(128000, floor((available-input_bound*250)::numeric/500)::bigint) end;
 if not unlimited and output_tokens < 1 then
  return jsonb_build_object('allowed',false,'reason','limit','tier',tier,'remaining',available,'budget',cap,'resetAt',reset_at);
 end if;
 reservation := input_bound*250 + output_tokens*500;
 insert into public.draw_ai_usage_requests(request_id,account,period,usage_day,reserved_nano_usd,state)
 values(rid,member,date_trunc('month',local_t)::date,(local_t)::date,reservation,'reserved');
 return jsonb_build_object('allowed',true,'tier',tier,'remaining',case when unlimited then null else greatest(0,available-reservation) end,
  'budget',cap,'reserve',reservation,'maxOutputTokens',output_tokens,'resetAt',reset_at);
end $$;

create or replace function public.settle_draw_ai_period_budget(member uuid, rid uuid, actual bigint, succeeded boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if actual is null or actual < 0 then raise exception 'invalid actual cost'; end if;
 update public.draw_ai_usage_requests set actual_nano_usd=actual,
  state=case when succeeded then 'settled' else 'failed' end, settled_at=now()
 where request_id=rid and account=member and state='reserved';
 return found;
end $$;
revoke all on function public.reserve_draw_ai_period_budget(uuid,uuid,bigint) from public, anon, authenticated;
revoke all on function public.settle_draw_ai_period_budget(uuid,uuid,bigint,boolean) from public, anon, authenticated;
grant execute on function public.reserve_draw_ai_period_budget(uuid,uuid,bigint) to service_role;
grant execute on function public.settle_draw_ai_period_budget(uuid,uuid,bigint,boolean) to service_role;
