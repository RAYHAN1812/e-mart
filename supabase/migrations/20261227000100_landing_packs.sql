-- Packs written by staff on a landing page: checkout charges the price and quantity stored on the published page.
-- Safe to run again. No stored order, product or price is changed.

-- A pack price such as 799 for 3 pieces has no exact unit price. The unit price is rounded down, so a line may be
-- worth less than one paisa per piece more than unit price times quantity.
alter table public.order_items drop constraint if exists order_items_check;
alter table public.order_items add constraint order_items_check
  check (line_total >= unit_price * quantity and line_total < (unit_price + 1) * quantity);

create or replace function public.quote_internal_base(
  p_items jsonb, p_district text, p_area text, p_coupon text default null, p_customer_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  v_lines jsonb := '[]'::jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_eligible bigint := 0;
  v_discount bigint := 0;
  v_surcharge bigint := 0;
  v_base_fee bigint := 0;
  v_fee bigint;
  v_zone public.delivery_zones;
  v_coupon public.coupons;
  v_coupon_error text;
  v_free_ship boolean := false;
  v_tax_cfg jsonb := coalesce(public.setting('checkout.tax'), '{"rate_bps":0,"inclusive":true}'::jsonb);
  v_rate bigint := coalesce((v_tax_cfg ->> 'rate_bps')::bigint, 0);
  v_inclusive boolean := coalesce((v_tax_cfg ->> 'inclusive')::boolean, true);
  v_taxable bigint;
  v_tax bigint := 0;
  v_cats uuid[];
  v_unit bigint;
  v_line_eligible boolean;
  v_custom_fee bigint;
  v_all_custom boolean;
  v_qty_offer boolean := false;
  v_ov bigint;
  v_pack jsonb;
  v_total bigint;
  v_title text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('code', 'empty_cart')));
  end if;
  if jsonb_array_length(p_items) > 50 then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('code', 'too_many_items')));
  end if;

  if p_coupon is not null and trim(p_coupon) <> '' then
    select * into v_coupon from public.coupons where lower(code::text) = lower(trim(p_coupon));
    if v_coupon.id is not null and cardinality(v_coupon.category_ids) > 0 then
      select array_agg(id) into v_cats from public.category_tree(v_coupon.category_ids) as id;
    end if;
  end if;

  for r in
    with req as (
      select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty,
             max(nullif(e ->> 'landing', '')) as landing, max(nullif(e ->> 'pack', '')) as pack
      from jsonb_array_elements(p_items) e group by 1
    )
    select req.variant_id, req.qty, req.landing, req.pack, v.id as vid, v.sku, v.title, v.price, v.cost_price, v.is_active as v_active,
           p.id as product_id, p.name, p.status, p.category_id, p.extra_delivery_fee,
           coalesce(il.on_hand - il.reserved, 0) as available, coalesce(il.track_inventory, true) as track,
           fs.flash_sale_id, fs.sale_price, fs.remaining,
           (select pi.storage_path from public.product_images pi where pi.product_id = p.id order by pi.position limit 1) as image_path
    from req
    left join public.product_variants v on v.id = req.variant_id
    left join public.products p on p.id = v.product_id
    left join public.inventory_levels il on il.variant_id = v.id
    left join lateral (
      select fsi.flash_sale_id, fsi.sale_price,
             case when fsi.quantity_limit is null then null else fsi.quantity_limit - fsi.sold_quantity end as remaining
      from public.flash_sale_items fsi join public.flash_sales f on f.id = fsi.flash_sale_id
      where fsi.variant_id = v.id and f.is_active and now() >= f.starts_at and now() < f.ends_at
      order by fsi.sale_price limit 1
    ) fs on true
    order by req.variant_id
  loop
    if r.qty is null or r.qty < 1 or r.qty > 99 then
      v_errors := v_errors || jsonb_build_object('code', 'invalid_quantity', 'variant_id', r.variant_id);
      continue;
    end if;
    if r.vid is null or not r.v_active or r.status is distinct from 'active' then
      v_errors := v_errors || jsonb_build_object('code', 'unavailable', 'variant_id', r.variant_id);
      continue;
    end if;
    if r.track and r.available < r.qty then
      v_errors := v_errors || jsonb_build_object('code', 'insufficient_stock', 'variant_id', r.variant_id, 'available', greatest(r.available, 0));
    end if;

    -- A pack staff wrote on a landing page. Its price and quantity are read from the published page, never from the
    -- browser; an unknown, hidden or unfinished pack, another quantity or another product option is refused.
    v_pack := null;
    if r.pack is not null then
      select t into v_pack
      from public.landing_pages lp
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(lp.config -> 'pricing' -> 'tiers') = 'array' then lp.config -> 'pricing' -> 'tiers' else '[]'::jsonb end
      ) t
      where lp.slug = r.landing and lp.is_published and lp.product_id = r.product_id
        and lp.config -> 'pricing' ->> 'mode' = 'pax'
        and t ->> 'id' = r.pack and coalesce(t ->> 'enabled', 'true') <> 'false'
        and (t ->> 'price') ~ '^[1-9][0-9]{0,8}$' and t ->> 'quantity' = r.qty::text
        and r.vid::text = coalesce(nullif(t ->> 'variant_id', ''), (
          select d.id::text from public.product_variants d
          where d.product_id = r.product_id and d.is_active order by d.is_default desc, d.position, d.id limit 1))
      limit 1;
      if v_pack is null then
        v_errors := v_errors || jsonb_build_object('code', 'pack_changed', 'variant_id', r.variant_id);
        continue;
      end if;
    end if;

    v_unit := case when r.sale_price is not null and (r.remaining is null or r.remaining >= r.qty) then r.sale_price else r.price end;
    -- A landing page's own promotional price: only when the item names a published landing page of this very product
    -- that lists this variant. Never above what the shopper would pay anyway, and the store price itself is untouched.
    v_ov := null;
    if r.landing is not null and v_pack is null then
      select (o ->> 'price')::bigint into v_ov
      from public.landing_pages lp
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(lp.config -> 'offers' -> 'items') = 'array' then lp.config -> 'offers' -> 'items' else '[]'::jsonb end
      ) o
      where lp.slug = r.landing and lp.is_published and lp.product_id = r.product_id
        and public.landing_campaign_open(lp.config)
        and o ->> 'variant_id' = r.vid::text and coalesce(o ->> 'enabled', 'true') <> 'false'
        and (o ->> 'price') ~ '^[0-9]{1,9}$'
      limit 1;
      if v_ov is not null and v_ov < 1 then v_ov := null; end if;
      -- Safety floor against typing mistakes: never below 10% of the store price, nor below the cost price when one is set.
      if v_ov is not null and v_ov < greatest(coalesce(r.cost_price, 0), ceil(r.price * 0.10)) then v_ov := null; end if;
    end if;
    if v_ov is not null and v_ov < v_unit then v_unit := v_ov; else v_ov := null; end if;
    v_total := v_unit * r.qty;
    v_title := r.title;
    if v_pack is not null then
      -- The pack price is what is paid, even when it doesn't divide evenly: the unit price is only rounded down.
      v_total := (v_pack ->> 'price')::bigint;
      v_unit := v_total / r.qty;
      v_title := coalesce(nullif(trim(v_pack ->> 'label'), ''), r.title);
      -- Staff must see which option to send when they chose one for this pack.
      if nullif(v_pack ->> 'variant_id', '') is not null and r.title not in ('Default', v_title) then
        v_title := v_title || ' (' || r.title || ')';
      end if;
    end if;
    v_line_eligible := v_cats is null or r.category_id = any (v_cats);
    v_subtotal := v_subtotal + v_total;
    if v_line_eligible then v_eligible := v_eligible + v_total; end if;
    v_surcharge := greatest(v_surcharge, r.extra_delivery_fee);
    v_lines := v_lines || jsonb_build_object(
      'variant_id', r.vid, 'product_id', r.product_id, 'name', r.name, 'variant_title', v_title, 'sku', r.sku,
      'image_path', r.image_path, 'unit_price', v_unit, 'regular_price', r.price, 'unit_cost', r.cost_price,
      'quantity', r.qty, 'line_total', v_total, 'track', r.track, 'eligible', v_line_eligible,
      'flash_sale_id', case when v_pack is null and v_ov is null and v_unit = r.sale_price and r.sale_price is not null then r.flash_sale_id end,
      'landing_price_applied', v_ov is not null, 'pack', v_pack ->> 'id'
    );
  end loop;

  -- Coupon validation
  if p_coupon is not null and trim(p_coupon) <> '' then
    if v_coupon.id is null or not v_coupon.is_active then
      v_coupon_error := 'not_found';
    elsif v_coupon.starts_at is not null and now() < v_coupon.starts_at then
      v_coupon_error := 'not_started';
    elsif v_coupon.ends_at is not null and now() >= v_coupon.ends_at then
      v_coupon_error := 'expired';
    elsif v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then
      v_coupon_error := 'usage_limit_reached';
    elsif v_subtotal < v_coupon.min_subtotal then
      v_coupon_error := 'below_minimum';
    elsif v_eligible = 0 then
      v_coupon_error := 'not_applicable';
    elsif p_customer_id is not null and (
      select count(*) from public.coupon_redemptions cr
      where cr.coupon_id = v_coupon.id and cr.customer_id = p_customer_id and not cr.voided
    ) >= v_coupon.per_customer_limit then
      v_coupon_error := 'already_used';
    elsif v_coupon.first_order_only and p_customer_id is not null and exists (
      select 1 from public.orders o where o.customer_id = p_customer_id and o.status not in ('cancelled')
    ) then
      v_coupon_error := 'first_order_only';
    else
      v_discount := case v_coupon.kind
        when 'percent' then least(v_eligible * v_coupon.value / 100, coalesce(v_coupon.max_discount, v_eligible))
        when 'fixed' then least(v_coupon.value, v_eligible)
        else 0 end;
      v_free_ship := v_coupon.kind = 'free_shipping';
    end if;
  end if;

  v_zone := public.resolve_delivery_zone(p_district, p_area);
  if v_zone.id is null then
    v_errors := v_errors || jsonb_build_object('code', 'no_delivery_zone');
  else
    -- Per-product delivery: a product can set its own charge inside Dhaka (the dhaka_city zone) and elsewhere,
    -- and can offer free delivery when enough of it is ordered. The order pays the highest charge that applies.
    select max(case when v_zone.code = 'dhaka_city' then p.delivery_fee_inside else p.delivery_fee_outside end),
           bool_and((case when v_zone.code = 'dhaka_city' then p.delivery_fee_inside else p.delivery_fee_outside end) is not null),
           coalesce(bool_or(p.free_delivery_min_qty is not null and q.qty >= p.free_delivery_min_qty), false)
      into v_custom_fee, v_all_custom, v_qty_offer
    from (select (l ->> 'product_id')::uuid as pid, sum((l ->> 'quantity')::int) as qty
          from jsonb_array_elements(v_lines) l group by 1) q
    join public.products p on p.id = q.pid;
    v_base_fee := case
      when v_free_ship or v_qty_offer then 0
      when v_zone.free_shipping_threshold is not null and v_subtotal - v_discount >= v_zone.free_shipping_threshold then 0
      when v_all_custom then v_custom_fee
      else greatest(v_zone.base_fee, coalesce(v_custom_fee, 0)) end;
  end if;
  v_fee := v_base_fee + case when v_free_ship or v_qty_offer then 0 else v_surcharge end;

  v_taxable := v_subtotal - v_discount;
  if v_rate > 0 then
    v_tax := case when v_inclusive
      then (v_taxable * v_rate + (10000 + v_rate) / 2) / (10000 + v_rate)
      else (v_taxable * v_rate + 5000) / 10000 end;
  end if;

  return jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'eligible_subtotal', v_eligible,
    'delivery_base_fee', v_base_fee,
    'delivery_surcharge', v_surcharge,
    'delivery_fee', v_fee,
    'free_delivery_offer', v_qty_offer,
    'tax', v_tax,
    'tax_included', v_inclusive,
    'total', v_subtotal - v_discount + v_fee + case when v_inclusive then 0 else v_tax end,
    'zone', case when v_zone.id is null then null else jsonb_build_object(
      'id', v_zone.id, 'code', v_zone.code, 'name', v_zone.name, 'min_days', v_zone.min_days, 'max_days', v_zone.max_days,
      'free_shipping_threshold', v_zone.free_shipping_threshold) end,
    'coupon', case when v_coupon.id is not null and v_coupon_error is null
      then jsonb_build_object('id', v_coupon.id, 'code', v_coupon.code, 'kind', v_coupon.kind) end,
    'coupon_error', v_coupon_error,
    'errors', v_errors
  );
end $$;
revoke execute on function public.quote_internal_base(jsonb, text, text, text, uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';
