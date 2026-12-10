-- Per-product delivery options, set in the product editor:
--   delivery_fee_inside / delivery_fee_outside: the product's own delivery charge inside Dhaka city and elsewhere
--     (blank = use the delivery zone charge);
--   free_delivery_min_qty: free delivery when the customer orders at least this many of the product.
-- Additive only: new nullable columns, and the quote and save functions recreated with the same signatures.

alter table public.products
  add column if not exists delivery_fee_inside bigint check (delivery_fee_inside >= 0),
  add column if not exists delivery_fee_outside bigint check (delivery_fee_outside >= 0),
  add column if not exists free_delivery_min_qty integer check (free_delivery_min_qty between 2 and 99);

create or replace function public.quote_internal(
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
      select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_items) e group by 1
    )
    select req.variant_id, req.qty, v.id as vid, v.sku, v.title, v.price, v.cost_price, v.is_active as v_active,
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

    v_unit := case when r.sale_price is not null and (r.remaining is null or r.remaining >= r.qty) then r.sale_price else r.price end;
    v_line_eligible := v_cats is null or r.category_id = any (v_cats);
    v_subtotal := v_subtotal + v_unit * r.qty;
    if v_line_eligible then v_eligible := v_eligible + v_unit * r.qty; end if;
    v_surcharge := greatest(v_surcharge, r.extra_delivery_fee);
    v_lines := v_lines || jsonb_build_object(
      'variant_id', r.vid, 'product_id', r.product_id, 'name', r.name, 'variant_title', r.title, 'sku', r.sku,
      'image_path', r.image_path, 'unit_price', v_unit, 'regular_price', r.price, 'unit_cost', r.cost_price,
      'quantity', r.qty, 'line_total', v_unit * r.qty, 'track', r.track, 'eligible', v_line_eligible,
      'flash_sale_id', case when v_unit = r.sale_price and r.sale_price is not null then r.flash_sale_id end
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
revoke execute on function public.quote_internal from public, anon, authenticated;
revoke execute on function public.quote_internal from public, anon, authenticated;

create or replace function public.admin_save_product(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_status public.product_status := coalesce(p ->> 'status', 'draft')::public.product_status;
  v_keep uuid[] := '{}';
  v_variant jsonb;
  v_vid uuid;
  v_stock integer;
  v_pos integer := 0;
  v_defaults integer;
begin
  if not public.has_permission('products.write') then
    raise exception 'Not allowed to edit products' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p -> 'variants', '[]')) = 0 then
    raise exception 'A product needs at least one variant' using errcode = '22023';
  end if;
  select count(*) into v_defaults from jsonb_array_elements(p -> 'variants') e where (e ->> 'is_default')::boolean;
  if v_defaults <> 1 then
    raise exception 'Exactly one variant must be the default' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.products (name, slug, category_id, brand_id, short_description, description, status, is_featured,
      warranty, delivery_note, extra_delivery_fee, delivery_fee_inside, delivery_fee_outside, free_delivery_min_qty,
      seo_title, seo_description, published_at)
    values (p ->> 'name', p ->> 'slug', (p ->> 'category_id')::uuid, nullif(p ->> 'brand_id', '')::uuid,
      nullif(p ->> 'short_description', ''), nullif(p ->> 'description', ''), v_status, coalesce((p ->> 'is_featured')::boolean, false),
      nullif(p ->> 'warranty', ''), nullif(p ->> 'delivery_note', ''), coalesce((p ->> 'extra_delivery_fee')::bigint, 0),
      nullif(p ->> 'delivery_fee_inside', '')::bigint, nullif(p ->> 'delivery_fee_outside', '')::bigint,
      nullif(p ->> 'free_delivery_min_qty', '')::integer,
      nullif(p ->> 'seo_title', ''), nullif(p ->> 'seo_description', ''), case when v_status = 'active' then now() end)
    returning id into v_id;
  else
    update public.products set
      name = p ->> 'name', slug = p ->> 'slug', category_id = (p ->> 'category_id')::uuid, brand_id = nullif(p ->> 'brand_id', '')::uuid,
      short_description = nullif(p ->> 'short_description', ''), description = nullif(p ->> 'description', ''),
      status = v_status, is_featured = coalesce((p ->> 'is_featured')::boolean, false),
      warranty = nullif(p ->> 'warranty', ''), delivery_note = nullif(p ->> 'delivery_note', ''),
      extra_delivery_fee = coalesce((p ->> 'extra_delivery_fee')::bigint, 0),
      delivery_fee_inside = nullif(p ->> 'delivery_fee_inside', '')::bigint,
      delivery_fee_outside = nullif(p ->> 'delivery_fee_outside', '')::bigint,
      free_delivery_min_qty = nullif(p ->> 'free_delivery_min_qty', '')::integer,
      seo_title = nullif(p ->> 'seo_title', ''), seo_description = nullif(p ->> 'seo_description', ''),
      published_at = case when v_status = 'active' then coalesce(published_at, now()) else published_at end
    where id = v_id;
    if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
  end if;

  -- Clear the default flag first so the one-default index never sees two at once.
  update public.product_variants set is_default = false where product_id = v_id;

  for v_variant in select * from jsonb_array_elements(p -> 'variants') loop
    v_vid := nullif(v_variant ->> 'id', '')::uuid;
    if v_vid is not null then
      update public.product_variants set
        sku = v_variant ->> 'sku', title = coalesce(nullif(v_variant ->> 'title', ''), 'Default'),
        options = coalesce(v_variant -> 'options', '{}'), price = (v_variant ->> 'price')::bigint,
        compare_at_price = nullif(v_variant ->> 'compare_at_price', '')::bigint,
        cost_price = nullif(v_variant ->> 'cost_price', '')::bigint,
        is_default = (v_variant ->> 'is_default')::boolean, is_active = coalesce((v_variant ->> 'is_active')::boolean, true),
        position = v_pos
      where id = v_vid and product_id = v_id;
      if not found then raise exception 'Variant does not belong to this product' using errcode = '22023'; end if;
    else
      insert into public.product_variants (product_id, sku, title, options, price, compare_at_price, cost_price, is_default, is_active, position)
      values (v_id, v_variant ->> 'sku', coalesce(nullif(v_variant ->> 'title', ''), 'Default'), coalesce(v_variant -> 'options', '{}'),
        (v_variant ->> 'price')::bigint, nullif(v_variant ->> 'compare_at_price', '')::bigint, nullif(v_variant ->> 'cost_price', '')::bigint,
        (v_variant ->> 'is_default')::boolean, coalesce((v_variant ->> 'is_active')::boolean, true), v_pos)
      returning id into v_vid;
      insert into public.inventory_levels (variant_id) values (v_vid);
      v_stock := coalesce((v_variant ->> 'initial_stock')::integer, 0);
      if v_stock > 0 then
        if not public.has_permission('inventory.write') then
          raise exception 'Not allowed to set opening stock' using errcode = '42501';
        end if;
        perform public.apply_stock_movement(v_vid, 'initial', v_stock, 0, 'product', v_id, 'Opening stock', nullif(v_variant ->> 'cost_price', '')::bigint);
      end if;
    end if;
    update public.inventory_levels set
      low_stock_threshold = coalesce((v_variant ->> 'low_stock_threshold')::integer, low_stock_threshold),
      track_inventory = coalesce((v_variant ->> 'track_inventory')::boolean, track_inventory)
    where variant_id = v_vid;
    v_keep := v_keep || v_vid;
    v_pos := v_pos + 1;
  end loop;
  update public.product_variants set is_active = false where product_id = v_id and not (id = any (v_keep));

  if p ? 'images' then
    delete from public.product_images where product_id = v_id;
    insert into public.product_images (product_id, storage_path, alt, position)
    select v_id, e ->> 'storage_path', coalesce(e ->> 'alt', ''), ord - 1
    from jsonb_array_elements(p -> 'images') with ordinality as t(e, ord) where coalesce(e ->> 'storage_path', '') <> '';
  end if;
  if p ? 'specs' then
    delete from public.product_specs where product_id = v_id;
    insert into public.product_specs (product_id, group_name, label, value, position)
    select v_id, coalesce(nullif(e ->> 'group_name', ''), 'General'), e ->> 'label', e ->> 'value', ord - 1
    from jsonb_array_elements(p -> 'specs') with ordinality as t(e, ord) where coalesce(e ->> 'label', '') <> '' and coalesce(e ->> 'value', '') <> '';
  end if;
  return v_id;
end $$;
revoke execute on function public.admin_save_product from public, anon;
grant execute on function public.admin_save_product to authenticated;
