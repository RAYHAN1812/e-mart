-- Read models for the storefront. security_invoker makes the views respect the caller's RLS.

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
  img.storage_path as image_path, img.alt as image_alt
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

-- Trending = most units ordered in the last N days (non-cancelled). Returns ids only, so no order data leaks.
create or replace function public.trending_product_ids(p_days integer default 14, p_limit integer default 12)
returns table (product_id uuid, units bigint)
language sql stable security definer set search_path = '' as $$
  select oi.product_id, sum(oi.quantity) as units
  from public.order_items oi join public.orders o on o.id = oi.order_id
  join public.products p on p.id = oi.product_id and p.status = 'active'
  where o.placed_at >= now() - make_interval(days => least(greatest(p_days, 1), 90)) and o.status not in ('cancelled')
  group by oi.product_id order by units desc limit least(greatest(p_limit, 1), 48)
$$;
grant execute on function public.trending_product_ids to anon, authenticated;

-- Products often bought with a given product (same orders), for "Frequently bought together".
create or replace function public.bought_together_ids(p_product_id uuid, p_limit integer default 3)
returns table (product_id uuid, together bigint)
language sql stable security definer set search_path = '' as $$
  select oi2.product_id, count(distinct oi2.order_id) as together
  from public.order_items oi1
  join public.order_items oi2 on oi2.order_id = oi1.order_id and oi2.product_id <> oi1.product_id
  join public.products p on p.id = oi2.product_id and p.status = 'active'
  where oi1.product_id = p_product_id
  group by oi2.product_id order by together desc limit least(greatest(p_limit, 1), 12)
$$;
grant execute on function public.bought_together_ids to anon, authenticated;

-- Autocomplete: prefix and fuzzy matches on product names plus matching categories.
create or replace function public.search_suggest(p_q text, p_limit integer default 6)
returns jsonb
language sql stable set search_path = '' as $$
  with q as (select trim(p_q) as t)
  select jsonb_build_object(
    'products', coalesce((
      select jsonb_agg(x) from (
        select pc.slug, pc.name, pc.price, pc.image_path
        from public.product_cards pc, q
        where char_length(q.t) >= 2 and (pc.name ilike '%' || q.t || '%' or extensions.similarity(pc.name, q.t) > 0.25)
        order by (pc.name ilike q.t || '%') desc, extensions.similarity(pc.name, q.t) desc, pc.sold_count desc
        limit least(greatest(p_limit, 1), 10)
      ) x), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(y) from (
        select c.slug, c.name from public.categories c, q
        where c.is_active and char_length(q.t) >= 2 and c.name ilike '%' || q.t || '%'
        order by c.position limit 4
      ) y), '[]'::jsonb)
  )
$$;
grant execute on function public.search_suggest to anon, authenticated;
