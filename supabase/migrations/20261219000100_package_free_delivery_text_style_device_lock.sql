-- 1. Product text styling: per-element display settings the owner picks in the product editor
--    (font size, colour, alignment, bold, hidden). Keys such as "name", "price"; the app validates the values.
--    Existing products get '{}' and look exactly as before.
-- 2. Per-package free delivery. A package is a product variant; the editor stores "_free_delivery": "1" in the
--    variant's options, like the existing "_note" and "_badge", so no variant column is needed. The decision is
--    made here in the database: quote_internal (used by compute_quote and place_order) is wrapped, the old body
--    stays untouched as quote_internal_base, and when any ordered package is marked free the delivery fee is 0.
-- 3. Device order limit: a short database lock so two orders sent at the same moment from one browser can't
--    both pass the 24-hour check. The server claims it before checking and releases it if the order fails.
-- Rollback: drop function public.quote_internal(jsonb,text,text,text,uuid);
--           alter function public.quote_internal_base(jsonb,text,text,text,uuid) rename to quote_internal;
--           drop function public.claim_device_lock(text,integer); drop function public.release_device_lock(text);
--           drop table public.device_order_locks; alter table public.products drop column text_style;

alter table public.products
  add column if not exists text_style jsonb not null default '{}'::jsonb check (jsonb_typeof(text_style) = 'object');

do $$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'quote_internal_base'
  ) then
    alter function public.quote_internal(jsonb, text, text, text, uuid) rename to quote_internal_base;
  end if;
end $$;

create or replace function public.quote_internal(
  p_items jsonb, p_district text, p_area text, p_coupon text default null, p_customer_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q jsonb;
  v_fee bigint;
  v_free boolean;
begin
  q := public.quote_internal_base(p_items, p_district, p_area, p_coupon, p_customer_id);
  v_fee := coalesce((q ->> 'delivery_fee')::bigint, 0);
  if v_fee > 0 and jsonb_typeof(q -> 'zone') = 'object' then
    select exists (
      select 1 from jsonb_array_elements(q -> 'lines') l
      join public.product_variants v on v.id = (l ->> 'variant_id')::uuid
      where v.options ->> '_free_delivery' = '1'
    ) into v_free;
    if v_free then
      q := q || jsonb_build_object(
        'delivery_base_fee', 0, 'delivery_surcharge', 0, 'delivery_fee', 0, 'free_delivery_offer', true,
        'total', (q ->> 'total')::bigint - v_fee
      );
    end if;
  end if;
  return q;
end $$;
revoke execute on function public.quote_internal(jsonb, text, text, text, uuid) from public, anon, authenticated;

create table if not exists public.device_order_locks (
  device_hash text primary key,
  locked_until timestamptz not null
);
create index if not exists device_order_locks_until_idx on public.device_order_locks (locked_until);
alter table public.device_order_locks enable row level security;
revoke all on public.device_order_locks from public, anon, authenticated;

-- True when this call took the lock; false when another order from the same browser is being placed right now.
create or replace function public.claim_device_lock(p_hash text, p_seconds integer default 30)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_taken text;
begin
  if p_hash is null or length(p_hash) < 8 or length(p_hash) > 64 then return true; end if;
  delete from public.device_order_locks where locked_until < now() - interval '1 day';
  insert into public.device_order_locks as l (device_hash, locked_until)
  values (p_hash, now() + make_interval(secs => least(greatest(p_seconds, 1), 120)))
  on conflict (device_hash) do update set locked_until = excluded.locked_until where l.locked_until < now()
  returning device_hash into v_taken;
  return v_taken is not null;
end $$;

create or replace function public.release_device_lock(p_hash text)
returns void language sql security definer set search_path = '' as $$
  update public.device_order_locks set locked_until = now() where device_hash = p_hash
$$;

revoke execute on function public.claim_device_lock(text, integer) from public, anon, authenticated;
revoke execute on function public.release_device_lock(text) from public, anon, authenticated;
grant execute on function public.claim_device_lock(text, integer) to service_role;
grant execute on function public.release_device_lock(text) to service_role;
notify pgrst, 'reload schema';
