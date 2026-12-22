-- Reports for any period, and one meaning for "sales" and "revenue" everywhere in the admin.
--
--   Sales    = orders that were not cancelled, returned or refunded, whether they have arrived yet or not.
--   Revenue  = delivered orders, minus refunds that were paid back on them.
--   Days are Bangladesh days (Asia/Dhaka) and an order belongs to the day it was placed.
--
-- Before this, a returned order still counted as revenue on the dashboard but not in the campaign report, the average
-- order was divided by a smaller group than it was added up from, and the campaign report began its days at 6 AM.
--
-- What it does: replaces three read-only functions under the same names (admin_dashboard, admin_dashboard_totals,
-- admin_campaign_report), adds three (report_summary, report_products, report_couriers) and two indexes. It changes no table and
-- no stored row, works with the older website, and can run twice.
-- Rollback: run the older versions from 20261209001100, 20261220000300 and 20261209001700 again, then
--   drop function if exists public.report_summary(date, date), public.report_products(date, date, text, text, integer, integer),
--     public.report_couriers(date, date);
--   drop index if exists public.order_verifications_created_idx, public.checkout_drafts_held_idx;

create index if not exists order_verifications_created_idx on public.order_verifications (created_at);
create index if not exists checkout_drafts_held_idx on public.checkout_drafts (held_at) where held_at is not null;

-- 1. The dashboard's figures for the last N days.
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

  with cur as materialized (
    select id, status, grand_total, (placed_at at time zone 'Asia/Dhaka')::date as day,
           status not in ('cancelled', 'returned', 'refunded') as sale
      from public.orders where placed_at >= v_from
  ),
  days as (
    select day, count(*) as orders, coalesce(sum(grand_total) filter (where sale), 0) as sales from cur group by day
  ),
  prev as (
    select count(*) as orders,
           coalesce(sum(grand_total) filter (where status not in ('cancelled', 'returned', 'refunded')), 0) as sales
      from public.orders where placed_at >= v_prev_from and placed_at < v_from
  )
  select jsonb_build_object(
    'days', v_days,
    'money', v_money,
    'today', jsonb_build_object(
      'orders', coalesce((select orders from days where day = v_today), 0),
      'revenue', case when v_money then coalesce((select sales from days where day = v_today), 0) end),
    'period', (select jsonb_build_object(
      'orders', count(*),
      'sale_orders', count(*) filter (where sale),
      'revenue', case when v_money then coalesce(sum(grand_total) filter (where sale), 0) end,
      'delivered', count(*) filter (where status = 'delivered'),
      'delivered_value', case when v_money then coalesce(sum(grand_total) filter (where status = 'delivered'), 0)
        - coalesce((select sum(r.amount) from public.refunds r join cur c on c.id = r.order_id
                     where c.status = 'delivered' and r.status = 'completed'), 0) end,
      'cancelled', count(*) filter (where not sale)) from cur),
    'previous', (select jsonb_build_object('orders', orders, 'revenue', case when v_money then sales end) from prev),
    'series', (
      select jsonb_agg(jsonb_build_object('day', d::date, 'orders', coalesce(x.orders, 0),
                                          'revenue', case when v_money then coalesce(x.sales, 0) end) order by d)
        from generate_series(v_today - (v_days - 1), v_today, interval '1 day') d
        left join days x on x.day = d::date),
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
      select coalesce(jsonb_agg(x order by x.units desc, x.name), '[]'::jsonb) from (
        select max(oi.product_name) as name, sum(oi.quantity) as units,
          case when v_money then sum(oi.line_total - oi.discount_allocated) end as revenue
        from public.order_items oi join cur on cur.id = oi.order_id
        where cur.sale
        group by coalesce(oi.product_id::text, oi.product_name) order by sum(oi.quantity) desc, max(oi.product_name) limit 5) x),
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

-- 2. Whole-shop totals. Every order is in exactly one of pending, confirmed, on_the_way, completed, cancelled, other.
create or replace function public.admin_dashboard_totals()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_money boolean := public.has_permission('reports.read');
  v_from timestamptz := ((now() at time zone 'Asia/Dhaka')::date::timestamp at time zone 'Asia/Dhaka');
  v_out jsonb;
begin
  if not (public.has_permission('orders.read') or v_money) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'money', v_money,
    'products', (select count(*) from public.products),
    'active_products', (select count(*) from public.products where status = 'active'),
    'customers', (select count(*) from public.customers),
    'orders', count(*),
    'today_orders', count(*) filter (where placed_at >= v_from),
    'today_sales', case when v_money then coalesce(sum(grand_total) filter (where placed_at >= v_from and sale), 0) end,
    'total_sales', case when v_money then coalesce(sum(grand_total) filter (where sale), 0) end,
    'total_delivered', case when v_money then coalesce(sum(grand_total) filter (where status = 'delivered'), 0)
      - coalesce((select sum(r.amount) from public.refunds r join public.orders o on o.id = r.order_id
                   where o.status = 'delivered' and r.status = 'completed'), 0) end,
    'pending', count(*) filter (where status = 'pending'),
    'confirmed', count(*) filter (where status = 'confirmed'),
    'on_the_way', count(*) filter (where status in ('processing', 'packed', 'shipped', 'out_for_delivery')),
    'processing', count(*) filter (where status in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery')),
    'completed', count(*) filter (where status = 'delivered'),
    'cancelled', count(*) filter (where status = 'cancelled'),
    'other', count(*) filter (where status in ('returned', 'refunded')),
    'incomplete', (select count(*) from public.checkout_drafts where status = 'open'),
    'held', case when public.has_permission('orders.write') then
      (select count(*) from public.checkout_drafts where status = 'held') end
  ) into v_out
  from (select status, grand_total, placed_at, status not in ('cancelled', 'returned', 'refunded') as sale from public.orders) o;
  return v_out;
end $$;
revoke execute on function public.admin_dashboard_totals from public, anon;
grant execute on function public.admin_dashboard_totals to authenticated;

-- 3. Orders and sales by campaign source, now from midnight to midnight in Bangladesh.
create or replace function public.admin_campaign_report(p_from date, p_to date)
returns table (source text, medium text, campaign text, landing text, orders bigint, delivered bigint, revenue bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_permission('marketing.read') or public.has_permission('reports.read')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  select coalesce(nullif(o.attribution ->> 'utm_source', ''), 'সরাসরি / অজানা'),
         coalesce(o.attribution ->> 'utm_medium', ''),
         coalesce(o.attribution ->> 'utm_campaign', ''),
         coalesce(o.attribution ->> 'source', 'checkout'),
         count(*),
         count(*) filter (where o.status = 'delivered'),
         coalesce(sum(o.grand_total) filter (where o.status not in ('cancelled', 'returned', 'refunded')), 0)::bigint
  from public.orders o
  where o.placed_at >= (p_from::timestamp at time zone 'Asia/Dhaka')
    and o.placed_at < ((p_to + 1)::timestamp at time zone 'Asia/Dhaka')
  group by 1, 2, 3, 4
  order by 5 desc, 1, 2, 3, 4
  limit 1000;
end $$;
revoke execute on function public.admin_campaign_report from public, anon;
grant execute on function public.admin_campaign_report to authenticated;

-- 4. Everything on the Reports page except products and couriers. Checks at checkout need orders.write, like the checks themselves.
create or replace function public.report_summary(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := (p_from::timestamp at time zone 'Asia/Dhaka');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Dhaka');
  v_out jsonb;
begin
  if not public.has_permission('reports.read') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'bad_period' using errcode = '22023';
  end if;

  with o as materialized (
    select id, status, grand_total, delivery_fee, payment_method, delivery_zone_id, placed_at, confirmed_at, delivered_at,
           (placed_at at time zone 'Asia/Dhaka')::date as day,
           status not in ('cancelled', 'returned', 'refunded') as sale,
           status = 'delivered' and delivered_at is not null as arrived,
           (delivered_at at time zone 'Asia/Dhaka')::date <= (placed_at at time zone 'Asia/Dhaka')::date + delivery_max_days as in_time
      from public.orders where placed_at >= v_from and placed_at < v_to
  ),
  days as (
    select day, count(*) as orders, coalesce(sum(grand_total) filter (where sale), 0) as sales,
           coalesce(sum(grand_total) filter (where status = 'delivered'), 0) as delivered
      from o group by day
  )
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'statuses', (select coalesce(jsonb_object_agg(s.status, jsonb_build_object('orders', s.n, 'value', s.value)), '{}'::jsonb)
                   from (select status, count(*) as n, sum(grand_total) as value from o group by status) s),
    'delivery_charges', (select coalesce(sum(delivery_fee), 0) from o where status = 'delivered'),
    'refunded', (select coalesce(sum(r.amount), 0) from public.refunds r join o on o.id = r.order_id
                  where o.status = 'delivered' and r.status = 'completed'),
    'methods', (select coalesce(jsonb_agg(m order by m.orders desc, m.method), '[]'::jsonb)
                  from (select payment_method as method, count(*) as orders, coalesce(sum(grand_total) filter (where sale), 0) as sales
                          from o group by payment_method) m),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'orders', coalesce(x.orders, 0), 'sales', coalesce(x.sales, 0),
                                                 'delivered', coalesce(x.delivered, 0)) order by d)
               from generate_series(p_from, p_to, interval '1 day') d left join days x on x.day = d::date),
    'speed', (select jsonb_build_object(
        'confirm_hours', percentile_cont(0.5) within group (order by extract(epoch from confirmed_at - placed_at) / 3600.0)
                           filter (where confirmed_at is not null),
        'arrived', count(*) filter (where arrived),
        'in_time', count(*) filter (where arrived and in_time),
        'days_to_arrive', percentile_cont(0.5) within group (order by extract(epoch from delivered_at - placed_at) / 86400.0)
                            filter (where arrived)) from o),
    'zones', (select coalesce(jsonb_agg(z order by z.orders desc, z.name), '[]'::jsonb) from (
        select coalesce(dz.name, 'Unknown') as name, count(*) as orders,
               count(*) filter (where o.status = 'delivered') as delivered,
               count(*) filter (where o.status in ('returned', 'refunded')) as returned,
               count(*) filter (where o.arrived) as arrived,
               count(*) filter (where o.arrived and o.in_time) as in_time,
               percentile_cont(0.5) within group (order by extract(epoch from o.delivered_at - o.placed_at) / 86400.0)
                 filter (where o.arrived) as days_to_arrive
          from o left join public.delivery_zones dz on dz.id = o.delivery_zone_id
         group by dz.id, dz.name) z),
    'unfinished', (select jsonb_build_object(
        'open', count(*) filter (where status = 'open'),
        'open_value', coalesce(sum(subtotal) filter (where status = 'open'), 0),
        'recovered', count(*) filter (where status = 'recovered'),
        'dismissed', count(*) filter (where status = 'dismissed'))
      from public.checkout_drafts where created_at >= v_from and created_at < v_to and held_at is null),
    'checks', case when public.has_permission('orders.write') then (
      -- Each checkout once: a held one is counted from its own record, also after staff approved it.
      with c as (
        select 'passed' as outcome, verification from public.order_verifications
         where created_at >= v_from and created_at < v_to and verification ->> 'decision' = 'pass'
        union all
        select status, verification from public.checkout_drafts where held_at >= v_from and held_at < v_to
      )
      select jsonb_build_object(
        'passed', count(*) filter (where outcome = 'passed'),
        'waiting', count(*) filter (where outcome = 'held'),
        'approved', count(*) filter (where outcome = 'approved'),
        'rejected', count(*) filter (where outcome = 'rejected'),
        'steadfast_down', count(*) filter (where verification -> 'steadfast' ->> 'state' = 'unavailable'),
        'fraudchecker_down', count(*) filter (where verification -> 'fraudchecker' ->> 'state' = 'unavailable'),
        'results', (select coalesce(jsonb_object_agg(r.decision, jsonb_build_object('orders', r.n, 'delivered', r.delivered, 'lost', r.lost)), '{}'::jsonb)
          from (select v.verification ->> 'decision' as decision, count(*) as n,
                       count(*) filter (where ord.status = 'delivered') as delivered,
                       count(*) filter (where ord.status in ('cancelled', 'returned', 'refunded')) as lost
                  from public.order_verifications v join public.orders ord on ord.id = v.order_id
                 where v.created_at >= v_from and v.created_at < v_to and v.verification ? 'decision'
                 group by 1) r)
      ) from c) end
  ) into v_out;
  return v_out;
end $$;
revoke execute on function public.report_summary from public, anon;
grant execute on function public.report_summary to authenticated;

-- 5. How each product did: every active product, plus any other product that was ordered in the period.
create or replace function public.report_products(
  p_from date, p_to date, p_search text default null, p_sort text default 'sales', p_limit integer default 25, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := (p_from::timestamp at time zone 'Asia/Dhaka');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Dhaka');
  v_find text := lower(btrim(coalesce(p_search, '')));
  v_out jsonb;
begin
  if not public.has_permission('reports.read') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'bad_period' using errcode = '22023';
  end if;

  with sold as (
    select i.product_id, case when i.product_id is null then i.product_name end as old_name,
           count(distinct o.id) filter (where o.sale) as orders,
           coalesce(sum(i.quantity) filter (where o.sale), 0) as pieces,
           coalesce(sum(i.line_total - i.discount_allocated) filter (where o.sale), 0) as sales,
           coalesce(sum(i.quantity) filter (where o.status = 'delivered'), 0) as delivered,
           coalesce(sum(i.line_total - i.discount_allocated) filter (where o.status = 'delivered'), 0) as revenue,
           coalesce(sum(i.quantity) filter (where o.status = 'cancelled'), 0) as cancelled,
           coalesce(sum(i.quantity) filter (where o.status in ('returned', 'refunded')), 0) as returned
      from (select id, status, status not in ('cancelled', 'returned', 'refunded') as sale
              from public.orders where placed_at >= v_from and placed_at < v_to) o
      join public.order_items i on i.order_id = o.id
     group by 1, 2
  ),
  listed as (
    select p.id, p.name, p.slug::text as slug, p.status::text as status,
           coalesce(s.orders, 0) as orders, coalesce(s.pieces, 0) as pieces, coalesce(s.sales, 0) as sales,
           coalesce(s.delivered, 0) as delivered, coalesce(s.revenue, 0) as revenue,
           coalesce(s.cancelled, 0) as cancelled, coalesce(s.returned, 0) as returned
      from public.products p left join sold s on s.product_id = p.id
     where p.status = 'active' or s.product_id is not null
    union all
    select null, s.old_name, null, 'deleted', s.orders, s.pieces, s.sales, s.delivered, s.revenue, s.cancelled, s.returned
      from sold s where s.product_id is null
  ),
  found as (select * from listed where v_find = '' or position(v_find in lower(name)) > 0)
  select jsonb_build_object(
    'total', (select count(*) from found),
    'unsold', (select count(*) from listed where status = 'active' and pieces = 0),
    'rows', coalesce((select jsonb_agg(r order by r.place) from (
        select f.*, row_number() over (order by
                 case p_sort when 'pieces' then f.pieces when 'delivered' then f.delivered when 'returned' then f.returned
                             when 'least' then -f.pieces else f.sales end desc, f.name, f.id) as place
          from found f order by place
         limit least(greatest(coalesce(p_limit, 25), 1), 1000) offset greatest(coalesce(p_offset, 0), 0)) r), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function public.report_products from public, anon;
grant execute on function public.report_products to authenticated;

-- 6. Parcels per courier and status for the days they were booked (no dates: all time). delivery_hours adds up the time from
--    booking to arrival for the parcels in timed.
create or replace function public.report_couriers(p_from date default null, p_to date default null)
returns table (courier text, status text, parcels bigint, cod_value bigint, last_update timestamptz, timed bigint, delivery_hours numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_permission('orders.read') or public.has_permission('reports.read')) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  return query
  select s.courier::text, s.status, count(*), coalesce(sum(s.cod_amount), 0)::bigint, max(greatest(s.updated_at, s.last_synced_at)),
         count(*) filter (where o.status = 'delivered' and o.delivered_at >= s.booked_at),
         round(coalesce(sum(extract(epoch from o.delivered_at - s.booked_at) / 3600.0)
                          filter (where o.status = 'delivered' and o.delivered_at >= s.booked_at), 0), 1)
    from public.shipments s join public.orders o on o.id = s.order_id
   where (p_from is null or s.booked_at >= (p_from::timestamp at time zone 'Asia/Dhaka'))
     and (p_to is null or s.booked_at < ((p_to + 1)::timestamp at time zone 'Asia/Dhaka'))
   group by 1, 2
   order by 1, 2;
end $$;
revoke execute on function public.report_couriers from public, anon;
grant execute on function public.report_couriers to authenticated;
