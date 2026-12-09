-- Dashboard figures for the admin home. Days are counted in Asia/Dhaka.
-- Staff with orders.read see operational counts and recent orders; money figures need reports.read.
create or replace function public.admin_dashboard(p_days integer default 14)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 14), 1), 90);
  v_money boolean := public.has_permission('reports.read');
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_from timestamptz := ((v_today - (v_days - 1))::timestamp at time zone 'Asia/Dhaka');
  v_prev_from timestamptz := ((v_today - (2 * v_days - 1))::timestamp at time zone 'Asia/Dhaka');
  v_out jsonb;
begin
  if not (public.has_permission('orders.read') or v_money) then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  with o as (
    select id, status, grand_total, placed_at, (placed_at at time zone 'Asia/Dhaka')::date as day
    from public.orders where placed_at >= v_prev_from
  ),
  cur as (select * from o where placed_at >= v_from),
  prev as (select * from o where placed_at < v_from)
  select jsonb_build_object(
    'days', v_days,
    'money', v_money,
    'today', jsonb_build_object(
      'orders', (select count(*) from cur where day = v_today),
      'revenue', case when v_money then (select coalesce(sum(grand_total), 0) from cur where day = v_today and status not in ('cancelled', 'refunded')) end),
    'period', jsonb_build_object(
      'orders', (select count(*) from cur),
      'revenue', case when v_money then (select coalesce(sum(grand_total), 0) from cur where status not in ('cancelled', 'refunded')) end,
      'delivered', (select count(*) from cur where status = 'delivered'),
      'cancelled', (select count(*) from cur where status in ('cancelled', 'returned', 'refunded'))),
    'previous', jsonb_build_object(
      'orders', (select count(*) from prev),
      'revenue', case when v_money then (select coalesce(sum(grand_total), 0) from prev where status not in ('cancelled', 'refunded')) end),
    'series', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'orders', (select count(*) from cur where day = d::date),
        'revenue', case when v_money then (select coalesce(sum(grand_total), 0) from cur where day = d::date and status not in ('cancelled', 'refunded')) end
      ) order by d)
      from generate_series(v_today - (v_days - 1), v_today, interval '1 day') d),
    'queue', (
      select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
      from (select status, count(*) n from public.orders where status in ('pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery') group by status) q),
    'low_stock_count', (
      select count(*) from public.inventory_levels il join public.product_variants v on v.id = il.variant_id
      join public.products p on p.id = v.product_id
      where il.track_inventory and v.is_active and p.status = 'active' and il.on_hand - il.reserved <= il.low_stock_threshold),
    'low_stock', (
      select coalesce(jsonb_agg(x order by x.available), '[]'::jsonb) from (
        select p.name, p.slug, v.sku, v.title, il.on_hand - il.reserved as available, il.low_stock_threshold as threshold
        from public.inventory_levels il join public.product_variants v on v.id = il.variant_id
        join public.products p on p.id = v.product_id
        where il.track_inventory and v.is_active and p.status = 'active' and il.on_hand - il.reserved <= il.low_stock_threshold
        order by il.on_hand - il.reserved limit 8) x),
    'top_products', (
      select coalesce(jsonb_agg(x order by x.units desc), '[]'::jsonb) from (
        select oi.product_name as name, sum(oi.quantity) as units,
          case when v_money then sum(oi.line_total - oi.discount_allocated) end as revenue
        from public.order_items oi join cur on cur.id = oi.order_id
        where cur.status not in ('cancelled', 'refunded')
        group by oi.product_name order by sum(oi.quantity) desc limit 5) x),
    'recent', case when public.has_permission('orders.read') then (
      select coalesce(jsonb_agg(x order by x.placed_at desc), '[]'::jsonb) from (
        select number, customer_name, status, grand_total, payment_method, placed_at
        from public.orders order by placed_at desc limit 8) x) else '[]'::jsonb end,
    'reviews_pending', (select count(*) from public.reviews where status = 'pending')
  ) into v_out;
  return v_out;
end $$;
revoke execute on function public.admin_dashboard from public, anon;
grant execute on function public.admin_dashboard to authenticated;
