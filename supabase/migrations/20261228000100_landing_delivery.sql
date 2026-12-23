-- A landing page's own delivery charges: inside Dhaka and outside Dhaka, 0 for free. Read from the published page only.
-- Changes one function and no stored data. Safe to run again.
-- Rollback: run the quote_internal part of 20261219000100_package_free_delivery_text_style_device_lock.sql again.

create or replace function public.quote_internal(
  p_items jsonb, p_district text, p_area text, p_coupon text default null, p_customer_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q jsonb;
  v_fee bigint;
  v_free boolean;
  v_page text;
begin
  q := public.quote_internal_base(p_items, p_district, p_area, p_coupon, p_customer_id);
  v_fee := coalesce((q ->> 'delivery_fee')::bigint, 0);

  -- Only when every item comes from the same published page and is that page's product. An offer that already makes
  -- delivery free (enough pieces, a coupon) stays free.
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
notify pgrst, 'reload schema';
