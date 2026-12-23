-- Free delivery per landing page pack, and whether a sold package came with it on the order line.
-- Additive: one new column (false for every existing line) and two functions. No stored order, price or page changes.
-- Safe to run again.
-- Rollback: run the quote_internal part of 20261228000100_landing_delivery.sql again; the column and the saved flag can stay.

alter table public.order_items add column if not exists free_delivery boolean not null default false;
comment on column public.order_items.free_delivery is 'This package was sold with free delivery (set when the order is placed)';
-- This table's columns are granted one by one (cost_price is not); who may see which rows does not change.
grant select (free_delivery) on public.order_items to authenticated;

create or replace function public.quote_internal(
  p_items jsonb, p_district text, p_area text, p_coupon text default null, p_customer_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q jsonb;
  v_fee bigint;
  v_lines jsonb;
  v_page text;
begin
  q := public.quote_internal_base(p_items, p_district, p_area, p_coupon, p_customer_id);
  v_fee := coalesce((q ->> 'delivery_fee')::bigint, 0);

  -- Which lines come with free delivery: the product's own package is marked so, or the landing page pack is. A line
  -- names a pack only after quote_internal_base found it on the published page, so the browser can't claim one.
  if jsonb_typeof(q -> 'lines') = 'array' and jsonb_array_length(q -> 'lines') > 0 then
    select jsonb_agg(l || jsonb_build_object('free_delivery',
      exists (
        select 1 from public.product_variants v
        where v.id = (l ->> 'variant_id')::uuid and v.options ->> '_free_delivery' = '1'
      )
      or (l ->> 'pack' is not null and exists (
        select 1
        from jsonb_array_elements(p_items) i
        join public.landing_pages lp on lp.slug = i ->> 'landing' and lp.is_published
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(lp.config -> 'pricing' -> 'tiers') = 'array' then lp.config -> 'pricing' -> 'tiers' else '[]'::jsonb end
        ) t
        where i ->> 'variant_id' = l ->> 'variant_id' and i ->> 'pack' = l ->> 'pack'
          and lp.product_id::text = l ->> 'product_id'
          and t ->> 'id' = l ->> 'pack' and t ->> 'free_delivery' = 'true'
      ))
    ) order by n) into v_lines
    from jsonb_array_elements(q -> 'lines') with ordinality x(l, n);
    q := q || jsonb_build_object('lines', v_lines);
  end if;

  -- A page's own charge. Only when every item comes from the same published page and is that page's product. An offer
  -- that already makes delivery free (enough pieces, a coupon) stays free.
  if jsonb_typeof(q -> 'zone') = 'object' and jsonb_array_length(q -> 'lines') > 0
     and not coalesce((q ->> 'free_delivery_offer')::boolean, false)
     and q -> 'coupon' ->> 'kind' is distinct from 'free_shipping' then
    select lp.config -> 'delivery' ->> case when q -> 'zone' ->> 'code' = 'dhaka_city' then 'inside' else 'outside' end
      into v_page
    from public.landing_pages lp
    where lp.slug = p_items -> 0 ->> 'landing' and lp.is_published
      and lp.config -> 'delivery' ->> 'custom' = 'true'
      and not exists (select 1 from jsonb_array_elements(p_items) i where i ->> 'landing' is distinct from lp.slug)
      and not exists (select 1 from jsonb_array_elements(q -> 'lines') l where l ->> 'product_id' <> lp.product_id::text);
    if v_page ~ '^[0-9]{1,7}$' then
      q := q || jsonb_build_object(
        'delivery_base_fee', v_page::bigint, 'delivery_surcharge', 0, 'delivery_fee', v_page::bigint,
        'total', (q ->> 'total')::bigint - v_fee + v_page::bigint
      );
      v_fee := v_page::bigint;
    end if;
  end if;

  if v_fee > 0 and jsonb_typeof(q -> 'zone') = 'object'
     and exists (select 1 from jsonb_array_elements(q -> 'lines') l where (l ->> 'free_delivery')::boolean) then
    q := q || jsonb_build_object(
      'delivery_base_fee', 0, 'delivery_surcharge', 0, 'delivery_fee', 0, 'free_delivery_offer', true,
      'total', (q ->> 'total')::bigint - v_fee
    );
  end if;
  return q;
end $$;
revoke execute on function public.quote_internal(jsonb, text, text, text, uuid) from public, anon, authenticated;

-- place_order writes the flag with each line. Everything else in it stays as it is.
do $$
declare
  d text;
  old_columns constant text := 'discount_allocated, flash_sale_id)';
  old_value constant text := $q$(v_line ->> 'flash_sale_id')::uuid);$q$;
begin
  select pg_get_functiondef('public.place_order(jsonb)'::regprocedure) into d;
  if position('flash_sale_id, free_delivery)' in d) > 0 then return; end if; -- already done
  if (length(d) - length(replace(d, old_columns, ''))) <> length(old_columns)
     or (length(d) - length(replace(d, old_value, ''))) <> length(old_value) then
    raise exception 'place_order has an unexpected body; not changed';
  end if;
  d := replace(d, old_columns, 'discount_allocated, flash_sale_id, free_delivery)');
  d := replace(d, old_value,
    $q$(v_line ->> 'flash_sale_id')::uuid, coalesce((v_line ->> 'free_delivery')::boolean, false));$q$);
  execute d;
end $$;

notify pgrst, 'reload schema';
