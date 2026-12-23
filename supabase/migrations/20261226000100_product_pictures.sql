-- Product pictures: a caption and a description per picture, rows that stay the same row when a picture is moved, edited
-- or replaced, and one place that knows which stored files are still used before one is removed.
--
-- Why: saving a product used to delete all its picture rows and write new ones. That lost each picture's own data, removed
-- pictures a colleague had just added, and left the files of removed pictures in storage for good.
-- Additive: two optional columns, four functions, admin_save_product recreated (same name, same arguments, still accepts
-- what the previous version of the site sends), two storage rules and one more kind of problem in the problem log.
-- No existing row or file is changed.
--
-- Rollback:
--   run "create or replace function public.admin_save_product" from 20261210000100_product_delivery_options.sql again, then
--   drop function if exists public.save_product_pictures(uuid, jsonb, jsonb), public.unused_media(interval, integer),
--     public.media_in_use(text[]), public.media_refs();
--   drop policy if exists "staff see product media" on storage.objects;
--   drop policy if exists "catalogue staff manage category and brand media" on storage.objects;
--   alter table public.product_images drop column if exists caption, drop column if exists description;
--   (the wider list of problem kinds in problem_log can stay)

-- 1. Words that belong to a picture. The alt text (for screen readers and search engines) already exists.
alter table public.product_images
  add column if not exists caption text check (char_length(caption) <= 160),
  add column if not exists description text check (char_length(description) <= 600);

-- 2. Pictures of one product. p_pictures is the new list in order; each entry has storage_path and optionally id, alt,
-- caption, description, width and height. An entry is matched with its row by id, or else by path, and keeps that row.
-- p_removed lists the ids staff took away: rows in neither list were added by someone else in the meantime and stay, at
-- the end. Without p_removed (the previous version of the site) the list is the whole truth, as before.
create or replace function public.save_product_pictures(p_product uuid, p_pictures jsonb, p_removed jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_entry jsonb;
  v_path text;
  v_row uuid;
  v_done uuid[] := '{}';
  v_pos integer := 0;
begin
  if jsonb_typeof(p_pictures) is distinct from 'array' or jsonb_array_length(p_pictures) > 20 then
    raise exception 'A product can have up to 20 pictures' using errcode = '22023';
  end if;
  -- Two people saving the same product take turns.
  perform 1 from public.products where id = p_product for update;

  for v_entry in select * from jsonb_array_elements(p_pictures) loop
    v_path := btrim(coalesce(v_entry ->> 'storage_path', ''));
    continue when v_path = '';
    v_row := null;
    select i.id into v_row from public.product_images i
    where i.product_id = p_product and i.id = nullif(v_entry ->> 'id', '')::uuid and not (i.id = any (v_done));
    if v_row is null then
      select i.id into v_row from public.product_images i
      where i.product_id = p_product and i.storage_path = v_path and not (i.id = any (v_done))
        and not exists (select 1 from jsonb_array_elements(p_pictures) e where e ->> 'id' = i.id::text)
      order by i.position limit 1;
    end if;
    if v_row is null then
      insert into public.product_images (product_id, storage_path, alt, caption, description, width, height, position)
      values (p_product, v_path, coalesce(v_entry ->> 'alt', ''), nullif(btrim(v_entry ->> 'caption'), ''),
        nullif(btrim(v_entry ->> 'description'), ''), nullif(v_entry ->> 'width', '')::integer,
        nullif(v_entry ->> 'height', '')::integer, v_pos)
      returning id into v_row;
    else
      update public.product_images i set
        alt = coalesce(v_entry ->> 'alt', i.alt),
        caption = case when v_entry ? 'caption' then nullif(btrim(v_entry ->> 'caption'), '') else i.caption end,
        description = case when v_entry ? 'description' then nullif(btrim(v_entry ->> 'description'), '') else i.description end,
        -- A size belongs to a file, so a replaced file never keeps the old one's size.
        width = case when v_entry ? 'width' then nullif(v_entry ->> 'width', '')::integer
          when i.storage_path = v_path then i.width end,
        height = case when v_entry ? 'height' then nullif(v_entry ->> 'height', '')::integer
          when i.storage_path = v_path then i.height end,
        storage_path = v_path,
        position = v_pos
      where i.id = v_row;
    end if;
    v_done := v_done || v_row;
    v_pos := v_pos + 1;
  end loop;

  delete from public.product_images i
  where i.product_id = p_product and not (i.id = any (v_done))
    and (jsonb_typeof(p_removed) is distinct from 'array' or p_removed ? i.id::text);
  update public.product_images i set position = v_pos + late.n
  from (
    select l.id, (row_number() over (order by l.position, l.created_at))::integer - 1 as n
    from public.product_images l where l.product_id = p_product and not (l.id = any (v_done))
  ) late
  where i.id = late.id;
  if (select count(*) from public.product_images where product_id = p_product) > 20 then
    raise exception 'A product can have up to 20 pictures' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.save_product_pictures(uuid, jsonb, jsonb) from public, anon, authenticated;

-- 3. Same function as before, except: pictures go through the function above, and the package choice, letter styles and
-- the two product page lines are saved in the same step instead of afterwards.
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
      warranty, delivery_note, extra_delivery_fee, delivery_fee_inside, delivery_fee_outside, free_delivery_min_qty,
      seo_title, seo_description, published_at)
    values (p ->> 'name', p ->> 'slug', (p ->> 'category_id')::uuid, nullif(p ->> 'brand_id', '')::uuid,
      nullif(p ->> 'short_description', ''), nullif(p ->> 'description', ''), v_status, coalesce((p ->> 'is_featured')::boolean, false),
      nullif(p ->> 'warranty', ''), nullif(p ->> 'delivery_note', ''), coalesce((p ->> 'extra_delivery_fee')::bigint, 0),
      nullif(p ->> 'delivery_fee_inside', '')::bigint, nullif(p ->> 'delivery_fee_outside', '')::bigint,
      nullif(p ->> 'free_delivery_min_qty', '')::integer,
      nullif(p ->> 'seo_title', ''), nullif(p ->> 'seo_description', ''), case when v_status = 'active' then now() end)
    returning id into v_id;
  else
    update public.products set
      name = p ->> 'name', slug = p ->> 'slug', category_id = (p ->> 'category_id')::uuid, brand_id = nullif(p ->> 'brand_id', '')::uuid,
      short_description = nullif(p ->> 'short_description', ''), description = nullif(p ->> 'description', ''),
      status = v_status, is_featured = coalesce((p ->> 'is_featured')::boolean, false),
      warranty = nullif(p ->> 'warranty', ''), delivery_note = nullif(p ->> 'delivery_note', ''),
      extra_delivery_fee = coalesce((p ->> 'extra_delivery_fee')::bigint, 0),
      delivery_fee_inside = nullif(p ->> 'delivery_fee_inside', '')::bigint,
      delivery_fee_outside = nullif(p ->> 'delivery_fee_outside', '')::bigint,
      free_delivery_min_qty = nullif(p ->> 'free_delivery_min_qty', '')::integer,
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

  -- Switches and texts that used to be saved one by one after this function. Now all of it is saved, or nothing.
  update public.products set
    package_select = case when p ? 'package_select' then coalesce((p ->> 'package_select')::boolean, false) else package_select end,
    text_style = case when jsonb_typeof(p -> 'text_style') = 'object' then p -> 'text_style' else text_style end,
    status_line = case when p ? 'status_line' then nullif(btrim(p ->> 'status_line'), '') else status_line end,
    estimated_delivery_line = case when p ? 'estimated_delivery_line' then nullif(btrim(p ->> 'estimated_delivery_line'), '')
      else estimated_delivery_line end
  where id = v_id and (p ? 'package_select' or p ? 'text_style' or p ? 'status_line' or p ? 'estimated_delivery_line');

  if p ? 'images' then
    perform public.save_product_pictures(v_id, p -> 'images', p -> 'removed_images');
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

-- 4. Which stored files are still used. media_refs() is the one list of places that can name a picture; a test compares it
-- with the tables. Past orders and old versions of landing pages count as use, so their pictures are kept.
create or replace function public.media_refs() returns setof text
language sql stable security definer set search_path = '' as $$
  select storage_path from public.product_images
  union select image_path from public.order_items where image_path is not null
  union select image_path from public.banners
  union select mobile_image_path from public.banners where mobile_image_path is not null
  union select image_path from public.categories where image_path is not null
  union select logo_path from public.brands where logo_path is not null
  union select storage_path from public.review_media
  union select unnest(image_paths) from public.video_projects
  union select hero_image_path from public.landing_pages where hero_image_path is not null
  union all select config::text from public.landing_pages
  union all select data::text from public.landing_page_drafts
  union all select data::text from public.landing_page_versions
  union all select config::text from public.homepage_sections
  union all select body::text from public.pages
  union all select value::text from public.settings
$$;

-- The given paths that something still uses. A reference may be a whole address, so the path only has to be in it.
create or replace function public.media_in_use(p_paths text[]) returns setof text
language sql stable security definer set search_path = '' as $$
  with refs as materialized (select r from public.media_refs() as r)
  select p from unnest(p_paths) as p where p <> '' and exists (select 1 from refs where strpos(refs.r, p) > 0)
$$;

-- Stored pictures nothing uses, oldest first. Young files are left out: someone may still be working with them.
create or replace function public.unused_media(p_older_than interval default interval '1 day', p_limit integer default 500)
returns table (bucket text, path text, bytes bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  return query
    with old as materialized (
      select o.bucket_id::text as b, o.name::text as n, coalesce((o.metadata ->> 'size')::bigint, 0) as s, o.created_at as c
      from storage.objects o
      where o.bucket_id in ('product-media', 'site-media') and o.created_at < now() - p_older_than
    ), used as materialized (
      select u from public.media_in_use(array(select n from old)) as u
    )
    select b, n, s, c from old where not exists (select 1 from used where used.u = old.n)
    order by c limit greatest(1, least(p_limit, 1000));
end $$;
revoke execute on function public.media_refs(), public.media_in_use(text[]), public.unused_media(interval, integer)
  from public, anon, authenticated;
grant execute on function public.media_in_use(text[]), public.unused_media(interval, integer) to service_role;

-- 5. Storage rules. Removing a file needs the right to see it too, which product media lacked: files of deleted products
-- stayed behind. Category and brand pictures are the work of the people who edit the catalogue.
do $outer$ begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema missing, skipping storage rules';
    return;
  end if;
  execute 'drop policy if exists "staff see product media" on storage.objects';
  execute $p$create policy "staff see product media" on storage.objects for select to authenticated
    using (bucket_id = 'product-media' and (select public.has_permission('products.write')))$p$;
  execute 'drop policy if exists "catalogue staff manage category and brand media" on storage.objects';
  execute $p$create policy "catalogue staff manage category and brand media" on storage.objects for all to authenticated
    using (bucket_id = 'site-media' and (name like 'categories/%' or name like 'brands/%')
      and (select public.has_permission('products.write')))
    with check (bucket_id = 'site-media' and (name like 'categories/%' or name like 'brands/%')
      and (select public.has_permission('products.write')))$p$;
end $outer$;

-- 6. Trouble with the picture storage is listed with the other problems under Settings.
alter table public.problem_log drop constraint if exists problem_log_kind_check;
alter table public.problem_log add constraint problem_log_kind_check
  check (kind in ('page', 'order', 'courier', 'fraud_check', 'webhook', 'media'));

notify pgrst, 'reload schema';
