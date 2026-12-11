-- Run ONLY on a throwaway copy of the local database (never on the original, never on the live one).
-- Leaves the shop's real content: products, categories, settings, pages, homepage and delivery
-- zones. Removes test orders, test customers, sample products and test records so the live shop
-- never shows fake sales or sample items.
\set ON_ERROR_STOP 1
do $$ begin
  if current_database() not like '%live_export%' then
    raise exception 'clean-copy.sql must run on the live_export copy, not on %', current_database();
  end if;
end $$;

-- Orders, customers, carts and activity: all local test data.
truncate public.order_items, public.order_notes, public.order_status_history, public.payment_events,
  public.payments, public.refunds, public.shipment_events, public.shipments, public.coupon_redemptions,
  public.orders, public.order_counters, public.checkout_drafts, public.cart_items, public.carts,
  public.wishlists, public.recently_viewed, public.reviews, public.review_media, public.addresses,
  public.customer_notes, public.customers, public.newsletter_subscribers, public.consents,
  public.utm_sessions, public.tracking_events, public.notifications, public.notification_attempts,
  public.audit_logs, public.stock_movements, public.purchase_order_items, public.purchase_orders,
  public.staff_members, public.profiles, public.jobs, public.rate_limits, public.campaigns,
  public.customer_segments
  cascade;

-- Sample and test catalog items.
delete from public.products p
 using public.categories c
 where c.id = p.category_id and c.slug like 'sample-%';
delete from public.products
 where brand_id in (select id from public.brands where slug like 'test-brand-%' or slug like 'sample-%')
    or slug like 'e2e-%' or name ilike 'e2e %';
delete from public.categories c
 where c.slug like 'sample-%'
   and not exists (select 1 from public.products p where p.category_id = c.id);
delete from public.brands b
 where (b.slug like 'sample-%' or b.slug like 'test-brand-%')
   and not exists (select 1 from public.products p where p.brand_id = b.id);
delete from public.suppliers;
delete from public.banners where image_path like '/samples/%';
delete from public.flash_sales where name ilike 'sample%';
delete from public.testimonials where customer_name ilike 'test%';
delete from public.inventory_levels where on_hand < 0;
delete from public.navigation_items where url like '/c/sample-%' or url like '/lp/%';
insert into public.navigation_items (menu, label, url, position, is_active)
select 'header', c.name, '/c/' || c.slug, 10 + row_number() over (order by c.position, c.name), true
  from public.categories c
 where c.parent_id is null and c.is_active
   and not exists (select 1 from public.navigation_items n where n.url = '/c/' || c.slug);

-- Results, for the person running it to check.
select 'products' as what, count(*) from public.products
union all select 'categories', count(*) from public.categories
union all select 'orders', count(*) from public.orders
union all select 'customers', count(*) from public.customers;
