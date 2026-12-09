-- Saves a product with its variants, images and specifications in one transaction.
-- Variants are never deleted (orders point at them); ones left out are deactivated.
-- Opening stock for new variants needs inventory.write; later stock changes go through adjust_stock.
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
      warranty, delivery_note, extra_delivery_fee, seo_title, seo_description, published_at)
    values (p ->> 'name', p ->> 'slug', (p ->> 'category_id')::uuid, nullif(p ->> 'brand_id', '')::uuid,
      nullif(p ->> 'short_description', ''), nullif(p ->> 'description', ''), v_status, coalesce((p ->> 'is_featured')::boolean, false),
      nullif(p ->> 'warranty', ''), nullif(p ->> 'delivery_note', ''), coalesce((p ->> 'extra_delivery_fee')::bigint, 0),
      nullif(p ->> 'seo_title', ''), nullif(p ->> 'seo_description', ''), case when v_status = 'active' then now() end)
    returning id into v_id;
  else
    update public.products set
      name = p ->> 'name', slug = p ->> 'slug', category_id = (p ->> 'category_id')::uuid, brand_id = nullif(p ->> 'brand_id', '')::uuid,
      short_description = nullif(p ->> 'short_description', ''), description = nullif(p ->> 'description', ''),
      status = v_status, is_featured = coalesce((p ->> 'is_featured')::boolean, false),
      warranty = nullif(p ->> 'warranty', ''), delivery_note = nullif(p ->> 'delivery_note', ''),
      extra_delivery_fee = coalesce((p ->> 'extra_delivery_fee')::bigint, 0),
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

-- Product list for the admin with stock totals in one round trip.
create or replace view public.admin_product_rows with (security_invoker = true) as
select p.id, p.name, p.slug, p.status, p.is_featured, p.updated_at, p.category_id, c.name as category_name, b.name as brand_name,
  (select count(*) from public.product_variants v where v.product_id = p.id and v.is_active) as variant_count,
  (select min(v.price) from public.product_variants v where v.product_id = p.id and v.is_active) as min_price,
  (select max(v.price) from public.product_variants v where v.product_id = p.id and v.is_active) as max_price,
  (select coalesce(sum(il.on_hand - il.reserved), 0) from public.product_variants v join public.inventory_levels il on il.variant_id = v.id
    where v.product_id = p.id and v.is_active and il.track_inventory) as available,
  (select bool_or(il.track_inventory and il.on_hand - il.reserved <= il.low_stock_threshold) from public.product_variants v
    join public.inventory_levels il on il.variant_id = v.id where v.product_id = p.id and v.is_active) as low_stock,
  (select i.storage_path from public.product_images i where i.product_id = p.id order by i.position limit 1) as image_path
from public.products p join public.categories c on c.id = p.category_id left join public.brands b on b.id = p.brand_id;
grant select on public.admin_product_rows to authenticated;
