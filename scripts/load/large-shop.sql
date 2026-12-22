-- A large practice shop for load tests: made-up products, customers and orders. Never run this on a real shop.
-- Usage: scripts/db-local-reset.sh sadid_load, then psql -v orders=50000 -v products=800 -f scripts/load/large-shop.sql
\set ON_ERROR_STOP 1
\if :{?orders}
\else
  \set orders 50000
\endif
\if :{?products}
\else
  \set products 800
\endif
do $$ begin
  if current_database() not like '%load%' then
    raise exception 'large-shop.sql fills a database with made-up orders. Its name must contain "load"; this is %.', current_database();
  end if;
end $$;
begin;
select setseed(0.42) \g /dev/null
set local session_replication_role = replica; -- no triggers: the rows below are already complete

create temp table base on commit drop as
  select row_number() over (order by p.id) as n, p.*, v.price, v.compare_at_price, v.sku::text as sku, im.storage_path, im.alt
    from public.products p
    join lateral (select * from public.product_variants where product_id = p.id order by is_default desc, position limit 1) v on true
    left join lateral (select * from public.product_images where product_id = p.id order by position limit 1) im on true
   where p.status = 'active' and p.public_id is not null and p.slug::text not like 'load-%';

create temp table made on commit drop as
  select gen_random_uuid() as id, gen_random_uuid() as variant_id, i, b.n
    from generate_series(1, least(:products, 999 - (select max(public_id) from public.products))) i
    join base b on b.n = 1 + i % (select count(*) from base);
insert into public.products (id, name, slug, category_id, brand_id, short_description, description, status, is_featured,
                             rating_avg, rating_count, sold_count, published_at, created_at, public_id)
  select m.id, b.name || ' ' || m.i, 'load-' || m.i, b.category_id, b.brand_id, b.short_description, b.description, 'active', m.i % 40 = 0,
         0, 0, (random() * 200)::int, now() - random() * interval '300 days', now() - random() * interval '300 days',
         (select max(public_id) from public.products) + m.i
    from made m join base b using (n);
insert into public.product_variants (id, product_id, sku, title, price, compare_at_price, cost_price, is_default, is_active, position)
  select m.variant_id, m.id, 'LOAD-' || m.i, 'Default', b.price + (m.i % 20) * 1000, case when m.i % 3 = 0 then b.price + 40000 end, b.price / 2, true, true, 0
    from made m join base b using (n);
insert into public.inventory_levels (variant_id, on_hand, reserved, low_stock_threshold, track_inventory)
  select variant_id, 100000, 0, 5, true from made;
insert into public.product_images (product_id, storage_path, alt, position)
  select m.id, b.storage_path, b.name, 0 from made m join base b using (n) where b.storage_path is not null;
select setval('public.product_public_id_seq', (select max(public_id) from public.products)) \g /dev/null

create temp table buyers on commit drop as
  select gen_random_uuid() as id, i, '01' || (3 + i % 7) || lpad(i::text, 8, '0') as phone from generate_series(1, greatest(1, :orders * 4 / 5)) i;
insert into public.customers (id, full_name, phone, created_at) select id, 'Load Customer ' || i, phone, now() - interval '1 year' from buyers;

create temp table sales on commit drop as
  select gen_random_uuid() as id, g.i, b.id as customer_id, b.i as buyer, b.phone,
         now() - (:orders - g.i) * interval '365 days' / :orders as at,
         case when g.i > :orders * 99 / 100 then 'pending' when g.i % 25 = 0 then 'cancelled' when g.i % 40 = 0 then 'returned'
              when g.i > :orders * 97 / 100 then 'shipped' else 'delivered' end::public.order_status as status,
         1 + g.i % 2 as quantity, 7000 + (g.i % 2) * 6000 as fee, m.id as product_id, m.variant_id, m.i as p, v.price, pr.name
    from generate_series(1, :orders) g(i)
    join buyers b on b.i = 1 + (g.i * 7919::bigint) % greatest(1, :orders * 4 / 5)
    join made m on m.i = 1 + (g.i * 104729::bigint) % (select count(*) from made)
    join public.product_variants v on v.id = m.variant_id
    join public.products pr on pr.id = m.id;
insert into public.orders (id, number, customer_id, status, payment_method, payment_status, customer_name, phone, division, district, area,
                           address_line, delivery_zone_id, delivery_min_days, delivery_max_days, subtotal, delivery_fee, grand_total,
                           placed_at, confirmed_at, delivered_at, cancelled_at, updated_at)
  select s.id, nextval('public.order_number_seq')::text, s.customer_id, s.status, 'cod',
         (case when s.status = 'delivered' then 'paid' else 'unpaid' end)::public.payment_status, 'Load Customer ' || s.buyer, s.phone,
         'Dhaka', 'Dhaka', 'dhanmondi', 'House ' || s.i, z.id, 1, 2, s.price * s.quantity, s.fee, s.price * s.quantity + s.fee,
         s.at, case when s.status not in ('pending', 'cancelled') then s.at + interval '2 hours' end,
         case when s.status = 'delivered' then s.at + interval '2 days' end,
         case when s.status = 'cancelled' then s.at + interval '3 hours' end, s.at
    from sales s cross join (select id from public.delivery_zones order by id limit 1) z order by s.i;
insert into public.order_items (order_id, product_id, variant_id, product_name, variant_title, sku, unit_price, unit_cost, quantity, line_total)
  select id, product_id, variant_id, name, 'Default', 'LOAD-' || p, price, price / 2, quantity, price * quantity from sales;
insert into public.order_status_history (order_id, from_status, to_status, created_at)
  select id, null::public.order_status, 'pending'::public.order_status, at from sales
  union all select id, 'pending', 'confirmed', at + interval '2 hours' from sales where status not in ('pending', 'cancelled')
  union all select id, 'confirmed', status, at + interval '2 days' from sales where status in ('shipped', 'delivered', 'returned', 'cancelled');
insert into public.audit_logs (action, table_name, record_id, old_data, new_data, created_at)
  select 'UPDATE', 'orders', o.id::text, to_jsonb(o), to_jsonb(o), o.updated_at from public.orders o where o.address_line like 'House %';
update public.customers c set order_count = x.n, delivered_count = x.d, total_spent = x.t, first_order_at = x.a, last_order_at = x.z
  from (select customer_id, count(*)::int n, (count(*) filter (where status = 'delivered'))::int d,
               coalesce(sum(grand_total) filter (where status = 'delivered'), 0) t, min(placed_at) a, max(placed_at) z
          from public.orders group by 1) x where x.customer_id = c.id;
commit;
analyze;
select (select count(*) from public.products) as products, (select count(*) from public.customers) as customers,
       (select count(*) from public.orders) as orders, pg_size_pretty(pg_database_size(current_database())) as size;
