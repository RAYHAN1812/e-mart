-- Development and test data only. Every name says "Sample". Never load this in production.
insert into public.categories (id, name, slug, position) values
  ('00000000-0000-4000-a000-000000000001', 'Sample Electronics', 'sample-electronics', 1),
  ('00000000-0000-4000-a000-000000000002', 'Sample Audio', 'sample-audio', 1),
  ('00000000-0000-4000-a000-000000000003', 'Sample Home and Kitchen', 'sample-home-kitchen', 2)
on conflict do nothing;
update public.categories set parent_id = '00000000-0000-4000-a000-000000000001' where id = '00000000-0000-4000-a000-000000000002';

insert into public.brands (id, name, slug) values ('00000000-0000-4000-b000-000000000001', 'Sample Brand', 'sample-brand') on conflict do nothing;

insert into public.products (id, name, slug, category_id, brand_id, status, published_at, extra_delivery_fee) values
  ('00000000-0000-4000-c000-000000000001', 'Sample wireless headphones', 'sample-wireless-headphones', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-b000-000000000001', 'active', now(), 0),
  ('00000000-0000-4000-c000-000000000002', 'Sample electric kettle', 'sample-electric-kettle', '00000000-0000-4000-a000-000000000003', null, 'active', now(), 0),
  ('00000000-0000-4000-c000-000000000003', 'Sample standing fan', 'sample-standing-fan', '00000000-0000-4000-a000-000000000003', null, 'active', now(), 5000),
  ('00000000-0000-4000-c000-000000000004', 'Sample draft product', 'sample-draft-product', '00000000-0000-4000-a000-000000000003', null, 'draft', null, 0)
on conflict do nothing;

insert into public.product_variants (id, product_id, sku, title, price, compare_at_price, cost_price, is_default) values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001', 'SAMPLE-HP-BLK', 'Black', 345000, 420000, 250000, true),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000002', 'SAMPLE-KT-17', '1.7 L', 165000, 199000, 110000, true),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000003', 'SAMPLE-FAN-16', '16 inch', 420000, null, 300000, true),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-c000-000000000004', 'SAMPLE-DRAFT', 'Default', 10000, null, null, true)
on conflict do nothing;

insert into public.inventory_levels (variant_id, on_hand, low_stock_threshold) values
  ('00000000-0000-4000-d000-000000000001', 5, 2),
  ('00000000-0000-4000-d000-000000000002', 20, 5),
  ('00000000-0000-4000-d000-000000000003', 3, 1),
  ('00000000-0000-4000-d000-000000000004', 10, 1)
on conflict do nothing;
