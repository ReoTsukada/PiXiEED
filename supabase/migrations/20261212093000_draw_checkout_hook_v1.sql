create function public.draw_checkout_hook_v1(token text default null) returns text language plpgsql security definer set search_path='' as $$
declare v text;
begin
 perform pg_advisory_xact_lock(hashtext('draw_checkout_hook_v1'));
 select decrypted_secret into v from vault.decrypted_secrets where name='draw_checkout_hook_v1';
 if token is not null then
  if v is null and token like 'whsec_%' then perform vault.create_secret(token,'draw_checkout_hook_v1'); end if;
  return null;
 end if;
 return v;
end $$;
revoke all on function public.draw_checkout_hook_v1(text) from public,anon,authenticated;
grant execute on function public.draw_checkout_hook_v1(text) to service_role;