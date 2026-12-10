-- Rate limits for sign-in, sign-up, password reset, order placing, order tracking, reviews and
-- newsletter sign-ups, so bots can't guess passwords, spam fake cash-on-delivery orders or look up
-- other people's orders. Only the server (service role) can call it: a visitor can't use up
-- someone else's allowance through the public API.
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (left(p_key, 200), now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  -- Old rows are cleared now and then so the table stays small.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_limit;
end $$;

revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- Order tracking and price quotes now go only through the server, which applies the rate limits
-- above. Called straight from the public API they could be used to guess order numbers or coupon
-- codes without limit. setting() could also read private settings (such as staff e-mail lists);
-- it is only needed inside other database functions.
revoke execute on function public.track_order(text, text) from public, anon, authenticated;
revoke execute on function public.compute_quote(jsonb, text, text, text) from public, anon, authenticated;
revoke execute on function public.setting(text) from public, anon, authenticated;
grant execute on function public.track_order(text, text) to service_role;
grant execute on function public.compute_quote(jsonb, text, text, text) to service_role;
grant execute on function public.setting(text) to service_role;
