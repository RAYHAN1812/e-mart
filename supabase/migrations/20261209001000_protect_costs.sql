-- Supplier costs are business-confidential. Row-level security decides which rows a role sees;
-- column grants decide which columns. Shoppers and staff read variants and order lines without cost
-- columns. Staff with catalog or report access read costs through variant_costs() below.

revoke select on public.product_variants from anon, authenticated;
grant select (id, product_id, sku, barcode, title, options, price, compare_at_price, is_default, is_active, position, created_at, updated_at)
  on public.product_variants to anon, authenticated;

revoke select on public.order_items from anon, authenticated;
grant select (id, order_id, product_id, variant_id, product_name, variant_title, sku, image_path, unit_price, quantity, line_total, discount_allocated, flash_sale_id)
  on public.order_items to authenticated;

create or replace function public.variant_costs(p_variant_ids uuid[])
returns table (variant_id uuid, cost_price bigint)
language sql stable security definer set search_path = '' as $$
  select v.id, v.cost_price from public.product_variants v
  where v.id = any (p_variant_ids)
    and (public.has_permission('products.write') or public.has_permission('reports.read'))
$$;
revoke execute on function public.variant_costs from public, anon;
grant execute on function public.variant_costs to authenticated;
