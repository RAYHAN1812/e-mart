-- Marketplace search: SKU lookup and discount filter/sort on product cards. Columns are appended,
-- so the view is replaced in place without dropping anything.
create or replace view public.product_cards with (security_invoker = true) as
select
  p.id, p.slug, p.name, p.name_bn, p.short_description, p.category_id, c.slug as category_slug, c.name as category_name,
  p.brand_id, b.name as brand_name, b.slug as brand_slug,
  p.is_featured, p.rating_avg, p.rating_count, p.sold_count, p.published_at, p.search_vector,
  (p.published_at > now() - interval '14 days') as is_new,
  dv.id as variant_id,
  coalesce(fs.sale_price, dv.price) as price,
  dv.price as regular_price,
  case when fs.sale_price is not null then greatest(coalesce(dv.compare_at_price, dv.price), dv.price) else dv.compare_at_price end as compare_at_price,
  fs.ends_at as flash_ends_at,
  (select count(*) from public.product_variants v where v.product_id = p.id and v.is_active) as variant_count,
  (select case when bool_or(not coalesce(il.track_inventory, true)) then 999
               else coalesce(sum(greatest(il.on_hand - il.reserved, 0)), 0) end
     from public.product_variants v left join public.inventory_levels il on il.variant_id = v.id
    where v.product_id = p.id and v.is_active) as available,
  img.storage_path as image_path, img.alt as image_alt,
  -- Added for marketplace search and sorting: all SKUs, and the discount off the crossed-out price.
  (select string_agg(v.sku, ' ') from public.product_variants v where v.product_id = p.id and v.is_active) as skus,
  case when coalesce(case when fs.sale_price is not null then greatest(coalesce(dv.compare_at_price, dv.price), dv.price) else dv.compare_at_price end, 0) > coalesce(fs.sale_price, dv.price)
    then round(100.0 * (1 - coalesce(fs.sale_price, dv.price)::numeric /
      (case when fs.sale_price is not null then greatest(coalesce(dv.compare_at_price, dv.price), dv.price) else dv.compare_at_price end)))::int
    else 0 end as discount_pct
from public.products p
join public.categories c on c.id = p.category_id
left join public.brands b on b.id = p.brand_id
join lateral (
  select v.id, v.price, v.compare_at_price, v.is_default, v.position from public.product_variants v where v.product_id = p.id and v.is_active
  order by v.is_default desc, v.position, v.price limit 1
) dv on true
left join lateral (
  select fsi.sale_price, f.ends_at from public.flash_sale_items fsi join public.flash_sales f on f.id = fsi.flash_sale_id
  where fsi.variant_id = dv.id and f.is_active and now() >= f.starts_at and now() < f.ends_at
    and (fsi.quantity_limit is null or fsi.sold_quantity < fsi.quantity_limit)
  order by fsi.sale_price limit 1
) fs on true
left join lateral (
  select pi.storage_path, pi.alt from public.product_images pi where pi.product_id = p.id order by pi.position limit 1
) img on true
where p.status = 'active';

grant select on public.product_cards to anon, authenticated;
