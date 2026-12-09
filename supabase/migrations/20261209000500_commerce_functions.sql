-- Pricing, checkout quote, order placement and order status changes.
-- All money maths happens here, inside the database, so totals cannot be tampered with by clients.

create or replace function public.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.settings where key = p_key
$$;

create or replace function public.order_transition_allowed(p_from public.order_status, p_to public.order_status)
returns boolean language sql immutable set search_path = '' as $$
  select (p_from, p_to) in (
    ('pending', 'confirmed'), ('pending', 'cancelled'),
    ('confirmed', 'processing'), ('confirmed', 'cancelled'),
    ('processing', 'packed'), ('processing', 'cancelled'),
    ('packed', 'shipped'), ('packed', 'cancelled'),
    ('shipped', 'out_for_delivery'), ('shipped', 'returned'),
    ('out_for_delivery', 'delivered'), ('out_for_delivery', 'returned'),
    ('delivered', 'returned'),
    ('cancelled', 'refunded'), ('returned', 'refunded')
  )
$$;

-- Category plus all of its descendants.
create or replace function public.category_tree(p_ids uuid[]) returns setof uuid
language sql stable set search_path = '' as $$
  with recursive t as (
    select id from public.categories where id = any (p_ids)
    union
    select c.id from public.categories c join t on c.parent_id = t.id
  )
  select id from t
$$;

create or replace function public.resolve_delivery_zone(p_district text, p_area text)
returns public.delivery_zones
language sql stable security definer set search_path = '' as $$
  select z from (
    select z, 0 as pri, (a.area = '') as broad
    from public.delivery_areas a join public.delivery_zones z on z.id = a.zone_id
    where z.is_active and lower(a.district) = lower(trim(p_district)) and a.area in (lower(trim(coalesce(p_area, ''))), '')
    union all
    select z, 1, true from public.delivery_zones z where z.is_default and z.is_active
  ) s order by pri, broad limit 1
$$;

/*
  compute_quote: prices a list of {variant_id, quantity} for a delivery location and optional coupon.
  Returns jsonb with lines, subtotal, discount, delivery_fee, tax, total, zone, coupon, coupon_error and errors.
  Rules:
    - unit price = active flash-sale price if the sale window is open and its quantity limit allows, else variant price
    - delivery fee = zone base fee (waived by a free-shipping coupon or when subtotal minus discount reaches
      the zone's free-shipping threshold) + the largest product-specific surcharge in the cart
    - tax from settings 'checkout.tax' {rate_bps, inclusive}; inclusive tax is reported but not added
*/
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
    v_base_fee := case
      when v_free_ship then 0
      when v_zone.free_shipping_threshold is not null and v_subtotal - v_discount >= v_zone.free_shipping_threshold then 0
      else v_zone.base_fee end;
  end if;
  v_fee := v_base_fee + v_surcharge;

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

-- Public wrapper: same quote with unit costs removed, so shoppers never see supplier prices.
-- Customer-specific coupon limits are checked only by place_order, so the wrapper takes no customer id.
create or replace function public.compute_quote(p_items jsonb, p_district text, p_area text, p_coupon text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select q || jsonb_build_object('lines', coalesce((select jsonb_agg(l - 'unit_cost') from jsonb_array_elements(q -> 'lines') l), '[]'::jsonb))
  from (select public.quote_internal(p_items, p_district, p_area, p_coupon, null) as q) s
$$;
grant execute on function public.compute_quote to anon, authenticated;

/*
  place_order: the only way to create an order. Called by the Next.js server with the service role after
  validating input and identifying the user. Runs in one transaction: locks stock rows, re-prices, reserves
  stock, records coupon use and writes the order with a unique number like PS-261209-00042.
*/
create or replace function public.place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(p -> 'customer' ->> 'name');
  v_phone text := regexp_replace(coalesce(p -> 'customer' ->> 'phone', ''), '^(\+?88)', '');
  v_email text := nullif(trim(p -> 'customer' ->> 'email'), '');
  v_user uuid := nullif(p ->> 'user_id', '')::uuid;
  v_addr jsonb := p -> 'address';
  v_method public.payment_method := (p ->> 'payment_method')::public.payment_method;
  v_customer public.customers;
  v_quote jsonb;
  v_order_id uuid;
  v_day date := (now() at time zone 'Asia/Dhaka')::date;
  v_seq integer;
  v_prefix text := coalesce(public.setting('brand') ->> 'orderNumberPrefix', 'PS');
  v_number text;
  v_token text;
  v_line jsonb;
  v_discount bigint;
  v_eligible bigint;
  v_allocated bigint := 0;
  v_share bigint;
  v_eligible_lines integer;
  v_seen integer := 0;
  v_variant_ids uuid[];
begin
  if v_name is null or char_length(v_name) < 2 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if v_phone !~ '^01[3-9][0-9]{8}$' then raise exception 'invalid_phone' using errcode = '22023'; end if;
  if v_addr is null or coalesce(trim(v_addr ->> 'district'), '') = '' or coalesce(trim(v_addr ->> 'area'), '') = ''
     or char_length(coalesce(trim(v_addr ->> 'address_line'), '')) < 5 then
    raise exception 'invalid_address' using errcode = '22023';
  end if;

  -- Customer: linked to the signed-in user, otherwise found or created by phone.
  if v_user is not null then
    select * into v_customer from public.customers where user_id = v_user;
  end if;
  if v_customer.id is null then
    insert into public.customers (user_id, full_name, phone, email)
    values (v_user, v_name, v_phone, v_email)
    on conflict (phone) do update
      set user_id = coalesce(public.customers.user_id, excluded.user_id),
          email = coalesce(public.customers.email, excluded.email)
    returning * into v_customer;
  end if;
  if v_customer.is_blocked then raise exception 'customer_blocked' using errcode = '42501'; end if;

  -- Lock stock, flash-sale and coupon rows in a fixed order to avoid deadlocks and overselling.
  select array_agg(distinct (e ->> 'variant_id')::uuid order by (e ->> 'variant_id')::uuid)
    into v_variant_ids from jsonb_array_elements(p -> 'items') e;
  perform 1 from public.inventory_levels where variant_id = any (v_variant_ids) order by variant_id for update;
  perform 1 from public.flash_sale_items where variant_id = any (v_variant_ids) order by flash_sale_id, variant_id for update;
  if nullif(trim(p ->> 'coupon_code'), '') is not null then
    perform 1 from public.coupons where lower(code::text) = lower(trim(p ->> 'coupon_code')) for update;
  end if;

  v_quote := public.quote_internal(p -> 'items', v_addr ->> 'district', v_addr ->> 'area', p ->> 'coupon_code', v_customer.id);
  if jsonb_array_length(v_quote -> 'errors') > 0 then
    raise exception 'checkout_invalid' using errcode = 'P0001', detail = (v_quote -> 'errors')::text;
  end if;
  if v_quote ->> 'coupon_error' is not null then
    raise exception 'coupon_invalid' using errcode = 'P0001', detail = v_quote ->> 'coupon_error';
  end if;
  -- If the client showed a total, it must match what we charge.
  if p ? 'expected_total' and (p ->> 'expected_total')::bigint <> (v_quote ->> 'total')::bigint then
    raise exception 'total_changed' using errcode = 'P0001', detail = v_quote ->> 'total';
  end if;

  insert into public.order_counters (day, last_value) values (v_day, 1)
  on conflict (day) do update set last_value = public.order_counters.last_value + 1
  returning last_value into v_seq;
  v_number := v_prefix || '-' || to_char(v_day, 'YYMMDD') || '-' || lpad(v_seq::text, 5, '0');

  insert into public.orders (
    number, customer_id, user_id, payment_method, payment_status, customer_name, phone, email,
    division, district, area, address_line, postcode, delivery_zone_id, delivery_min_days, delivery_max_days,
    subtotal, discount_total, delivery_fee, tax_total, tax_included, grand_total, coupon_id, coupon_code,
    customer_note, attribution
  ) values (
    v_number, v_customer.id, v_user, v_method, case when v_method = 'cod' then 'unpaid' else 'pending' end::public.payment_status,
    v_name, v_phone, v_email,
    coalesce(v_addr ->> 'division', ''), v_addr ->> 'district', v_addr ->> 'area', v_addr ->> 'address_line', nullif(v_addr ->> 'postcode', ''),
    (v_quote -> 'zone' ->> 'id')::uuid, (v_quote -> 'zone' ->> 'min_days')::smallint, (v_quote -> 'zone' ->> 'max_days')::smallint,
    (v_quote ->> 'subtotal')::bigint, (v_quote ->> 'discount')::bigint, (v_quote ->> 'delivery_fee')::bigint,
    (v_quote ->> 'tax')::bigint, (v_quote ->> 'tax_included')::boolean, (v_quote ->> 'total')::bigint,
    (v_quote -> 'coupon' ->> 'id')::uuid, v_quote -> 'coupon' ->> 'code',
    nullif(trim(p ->> 'note'), ''), coalesce(p -> 'attribution', '{}'::jsonb)
  ) returning id, tracking_token into v_order_id, v_token;

  v_discount := (v_quote ->> 'discount')::bigint;
  v_eligible := (v_quote ->> 'eligible_subtotal')::bigint;
  select count(*) into v_eligible_lines from jsonb_array_elements(v_quote -> 'lines') l where (l ->> 'eligible')::boolean;

  for v_line in select * from jsonb_array_elements(v_quote -> 'lines') loop
    v_share := 0;
    if v_discount > 0 and (v_line ->> 'eligible')::boolean then
      v_seen := v_seen + 1;
      v_share := case when v_seen = v_eligible_lines then v_discount - v_allocated
                      else v_discount * (v_line ->> 'line_total')::bigint / v_eligible end;
      v_allocated := v_allocated + v_share;
    end if;

    insert into public.order_items (order_id, product_id, variant_id, product_name, variant_title, sku, image_path,
      unit_price, unit_cost, quantity, line_total, discount_allocated, flash_sale_id)
    values (v_order_id, (v_line ->> 'product_id')::uuid, (v_line ->> 'variant_id')::uuid, v_line ->> 'name',
      v_line ->> 'variant_title', v_line ->> 'sku', v_line ->> 'image_path', (v_line ->> 'unit_price')::bigint,
      (v_line ->> 'unit_cost')::bigint, (v_line ->> 'quantity')::int, (v_line ->> 'line_total')::bigint, v_share,
      (v_line ->> 'flash_sale_id')::uuid);

    if (v_line ->> 'track')::boolean then
      perform public.apply_stock_movement((v_line ->> 'variant_id')::uuid, 'order_reserved', 0, (v_line ->> 'quantity')::int, 'order', v_order_id);
    end if;
    if v_line ->> 'flash_sale_id' is not null then
      update public.flash_sale_items set sold_quantity = sold_quantity + (v_line ->> 'quantity')::int
      where flash_sale_id = (v_line ->> 'flash_sale_id')::uuid and variant_id = (v_line ->> 'variant_id')::uuid;
    end if;
  end loop;

  if v_quote -> 'coupon' ->> 'id' is not null then
    insert into public.coupon_redemptions (coupon_id, order_id, customer_id, discount)
    values ((v_quote -> 'coupon' ->> 'id')::uuid, v_order_id, v_customer.id, v_discount);
    update public.coupons set used_count = used_count + 1 where id = (v_quote -> 'coupon' ->> 'id')::uuid;
  end if;

  insert into public.order_status_history (order_id, from_status, to_status, note, actor_id)
  values (v_order_id, null, 'pending', 'Order placed', v_user);

  update public.customers
     set order_count = order_count + 1, last_order_at = now(), first_order_at = coalesce(first_order_at, now())
   where id = v_customer.id;

  if nullif(p ->> 'cart_id', '') is not null then
    update public.carts set status = 'converted', converted_order_id = v_order_id
     where id = (p ->> 'cart_id')::uuid and status = 'active';
  end if;

  return jsonb_build_object(
    'order_id', v_order_id, 'number', v_number, 'tracking_token', v_token, 'customer_id', v_customer.id,
    'grand_total', (v_quote ->> 'total')::bigint, 'payment_method', v_method, 'quote', v_quote
  );
end $$;
revoke execute on function public.place_order from public, anon, authenticated;
grant execute on function public.place_order to service_role;

/*
  set_order_status: enforces allowed transitions and applies stock side effects.
    cancelled (before shipping) -> releases reserved stock, voids the coupon use
    shipped                     -> deducts stock (on_hand and reserved)
    returned                    -> restocks on_hand
    delivered                   -> COD marked paid, customer and product sales counters updated
*/
create or replace function public.set_order_status(p_order_id uuid, p_to public.order_status, p_note text default null)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_from public.order_status;
  v_item record;
  v_is_service boolean := coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    or (auth.uid() is null and session_user = 'postgres');
begin
  if not v_is_service and not public.has_permission('orders.write') then
    raise exception 'Not allowed to change order status' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  v_from := v_order.status;
  if v_from = p_to then return v_order; end if;
  if not public.order_transition_allowed(v_from, p_to) then
    raise exception 'invalid_transition' using errcode = '22023', detail = format('%s -> %s', v_from, p_to);
  end if;

  for v_item in
    select oi.variant_id, oi.quantity, oi.product_id, oi.flash_sale_id, coalesce(il.track_inventory, true) as track
    from public.order_items oi left join public.inventory_levels il on il.variant_id = oi.variant_id
    where oi.order_id = p_order_id and oi.variant_id is not null
    order by oi.variant_id
  loop
    if p_to = 'cancelled' and v_item.track then
      perform public.apply_stock_movement(v_item.variant_id, 'order_released', 0, -v_item.quantity, 'order', p_order_id);
    elsif p_to = 'shipped' and v_item.track then
      perform public.apply_stock_movement(v_item.variant_id, 'order_shipped', -v_item.quantity, -v_item.quantity, 'order', p_order_id);
    elsif p_to = 'returned' and v_item.track then
      perform public.apply_stock_movement(v_item.variant_id, 'return_restock', v_item.quantity, 0, 'order', p_order_id);
    end if;
    if p_to = 'cancelled' and v_item.flash_sale_id is not null then
      update public.flash_sale_items set sold_quantity = greatest(sold_quantity - v_item.quantity, 0)
      where flash_sale_id = v_item.flash_sale_id and variant_id = v_item.variant_id;
    end if;
    if p_to = 'delivered' and v_item.product_id is not null then
      update public.products set sold_count = sold_count + v_item.quantity where id = v_item.product_id;
    end if;
  end loop;

  if p_to = 'cancelled' then
    update public.coupon_redemptions set voided = true where order_id = p_order_id and not voided;
    if found then
      update public.coupons set used_count = greatest(used_count - 1, 0) where id = v_order.coupon_id;
    end if;
  end if;

  if p_to = 'delivered' then
    update public.customers set delivered_count = delivered_count + 1, total_spent = total_spent + v_order.grand_total
    where id = v_order.customer_id;
  elsif p_to = 'returned' and v_from = 'delivered' then
    update public.customers set delivered_count = greatest(delivered_count - 1, 0),
      total_spent = greatest(total_spent - v_order.grand_total, 0)
    where id = v_order.customer_id;
  end if;

  update public.orders set
    status = p_to,
    confirmed_at = case when p_to = 'confirmed' then now() else confirmed_at end,
    shipped_at = case when p_to = 'shipped' then now() else shipped_at end,
    delivered_at = case when p_to = 'delivered' then now() else delivered_at end,
    cancelled_at = case when p_to = 'cancelled' then now() else cancelled_at end,
    cancel_reason = case when p_to = 'cancelled' then p_note else cancel_reason end,
    payment_status = case
      when p_to = 'delivered' and payment_method = 'cod' then 'paid'::public.payment_status
      when p_to = 'refunded' and payment_status in ('paid', 'partially_refunded') then 'refunded'::public.payment_status
      else payment_status end
  where id = p_order_id
  returning * into v_order;

  insert into public.order_status_history (order_id, from_status, to_status, note, actor_id)
  values (p_order_id, v_from, p_to, p_note, auth.uid());

  return v_order;
end $$;
revoke execute on function public.set_order_status from public, anon;

-- Guest order tracking needs the order number plus the phone used at checkout.
create or replace function public.track_order(p_number text, p_phone text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', o.number, 'status', o.status, 'placed_at', o.placed_at, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'grand_total', o.grand_total,
    'delivery_window', jsonb_build_array(o.delivery_min_days, o.delivery_max_days),
    'history', (select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at)
                from public.order_status_history h where h.order_id = o.id),
    'shipments', (select jsonb_agg(jsonb_build_object('courier', s.courier, 'tracking_code', s.tracking_code, 'tracking_url', s.tracking_url, 'status', s.status))
                  from public.shipments s where s.order_id = o.id)
  )
  from public.orders o
  where o.number = upper(trim(p_number)) and o.phone = regexp_replace(trim(p_phone), '^(\+?88)', '')
$$;
grant execute on function public.track_order to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reviews: verification and product rating aggregates.
-- ---------------------------------------------------------------------------
create or replace function public.reviews_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_order uuid;
begin
  select o.id into v_order
  from public.orders o join public.order_items oi on oi.order_id = o.id
  where o.user_id = new.user_id and oi.product_id = new.product_id and o.status = 'delivered'
  order by o.delivered_at desc limit 1;
  new.order_id := v_order;
  new.is_verified := v_order is not null;
  if tg_op = 'INSERT' and not public.has_permission('reviews.moderate') then
    new.status := 'pending';
    new.reply := null;
  end if;
  return new;
end $$;
create trigger reviews_verify before insert or update on public.reviews for each row execute function public.reviews_before_write();

create or replace function public.reviews_refresh_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_product uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p set
    rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where product_id = v_product and status = 'approved'), 0),
    rating_count = (select count(*) from public.reviews where product_id = v_product and status = 'approved')
  where p.id = v_product;
  return null;
end $$;
create trigger reviews_rating after insert or update or delete on public.reviews for each row execute function public.reviews_refresh_rating();

revoke execute on function public.reviews_before_write, public.reviews_refresh_rating, public.audit_row,
  public.handle_new_user, public.touch_updated_at from public, anon, authenticated;
