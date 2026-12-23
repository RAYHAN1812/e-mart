-- Sadid Mart: ONE database script for the nine updates of pull requests #28 to #37. (#35 and #38 have no database update.)
-- NOT RUN YET. Claude never runs it. Run it yourself, and only when you have decided to go live.
--
-- How: open the WHOLE file, copy everything, paste it in Supabase > SQL Editor of the project "e-mart", press Run once.
--      If Supabase asks about a "destructive" query, confirm: the script replaces rules and functions, it deletes no data.
-- Good result: a table with one row that begins with "ALL 9 UPDATES ARE IN".
-- Any error: nothing was changed. Copy the red message to Claude.
--
-- What it does: adds six empty tables (comments on unfinished orders, landing page and home page drafts and versions, problem
-- list), five optional fields for picture words and placing, adds and
-- replaces functions (landing pages, reports, product saving, home page publishing, the price calculation with campaign dates),
-- and changes access rules, including who may manage pictures in storage.
-- It changes no order, product, price, customer or setting. The website that is live now keeps working with it.
-- It is one step: either everything is kept or nothing. It is safe to run twice. Best time: a quiet moment; it takes a few seconds.
-- The updates below are the same as in the pull requests, plus four lines marked "added for this script".
begin;
set local lock_timeout = '5s';

-- ===== CHECKS BEFORE: any difference from what was tested stops the script =====
do $before$
declare
  v text;
  v_price oid := to_regprocedure('public.quote_internal_base(jsonb,text,text,text,uuid)');
  v_columns text;
  r record;
begin
  foreach v in array array['orders','order_items','customers','products','product_variants','inventory_levels','checkout_drafts','order_verifications','landing_pages','reviews','refunds','shipments','settings','delivery_areas','product_images','banners','homepage_sections','categories','brands','order_verifications','delivery_zones','review_media','audit_logs','coupons','flash_sales','flash_sale_items','product_images',
    'banners','homepage_sections','categories','brands','pages','video_projects'] loop
    if to_regclass('public.' || v) is null then raise exception 'BEFORE 1: the table % is missing. Nothing was changed.', v; end if;
  end loop;
  foreach v in array array['public.audit_row()','public.touch_updated_at()','public.has_permission(text)','public.staff_role_rank()','public.setting(text)',
    'public.category_tree(uuid[])','public.resolve_delivery_zone(text,text)','public.compute_quote(jsonb,text,text,text)','public.place_order(jsonb)',
    'public.admin_dashboard(integer)','public.admin_dashboard_totals()','public.admin_campaign_report(date,date)','public.admin_save_product(jsonb)'] loop
    if to_regprocedure(v) is null then raise exception 'BEFORE 2: the function % is missing. Nothing was changed.', v; end if;
  end loop;
  -- The price calculation must be the one that went live on 22 December, or the one from this script when it runs again.
  if v_price is null then raise exception 'BEFORE 3: the price calculation is missing. Nothing was changed.'; end if;
  v := md5(replace(pg_get_functiondef(v_price), E'\r', ''));
  if v not in ('a7d9c5b3f813aedd7c9435a58e981cbd', 'd02da7b2bdd8254c389390fe6ec7b857') then
    raise exception 'BEFORE 3: the live price calculation is a different version (%). Nothing was changed.', v; end if;
  -- Saving a product must be the version that is live now, or the one from this script when it runs again.
  v := (select md5(replace(prosrc, E'\r', '')) from pg_proc where oid = to_regprocedure('public.admin_save_product(jsonb)'));
  if v not in ('647a4fa2a1e86b421cfcd6565db370bd', '7b8abc0a874da0619eabd2c10b65c648') then
    raise exception 'BEFORE 6: saving a product is a different version (%). Nothing was changed.', v; end if;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'checkout_drafts'
        and column_name in ('status', 'subtotal', 'created_at', 'held_at', 'verification', 'reviewed_at')) <> 6
     or (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'landing_pages'
        and column_name in ('product_id', 'slug', 'title', 'headline', 'subheadline', 'hero_image_path', 'video_url', 'benefits', 'faqs', 'offer_text',
          'offer_ends_at', 'cta_label', 'show_reviews', 'config', 'is_published', 'created_by', 'updated_at')) <> 17 then
    raise exception 'BEFORE 4: checkout_drafts or landing_pages has other columns than expected. Nothing was changed.'; end if;
  -- A table this script adds may exist already only if it is exactly the same (a second run).
  for r in select * from (values
      ('checkout_draft_comments', 'id:uuid:NO,draft_id:uuid:NO,author_id:uuid:YES,body:text:NO,created_at:timestamp with time zone:NO'),
      ('landing_page_drafts', 'landing_page_id:uuid:NO,data:jsonb:NO,updated_at:timestamp with time zone:NO,updated_by:uuid:YES'),
      ('landing_page_versions', 'id:bigint:NO,landing_page_id:uuid:NO,version:integer:NO,action:text:NO,restored_from:integer:YES,note:text:YES,data:jsonb:NO,created_by:uuid:YES,created_at:timestamp with time zone:NO'),
      ('homepage_draft', 'id:smallint:NO,data:jsonb:NO,updated_at:timestamp with time zone:NO,updated_by:uuid:YES'),
      ('homepage_versions', 'id:bigint:NO,action:text:NO,data:jsonb:NO,created_by:uuid:YES,created_at:timestamp with time zone:NO'),
      ('problem_log', 'id:bigint:NO,day:date:NO,kind:text:NO,place:text:NO,message:text:NO,reference:text:YES,times:integer:NO,first_at:timestamp with time zone:NO,last_at:timestamp with time zone:NO')
    ) as t(name, columns) loop
    select string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' order by ordinal_position) into v_columns
      from information_schema.columns where table_schema = 'public' and table_name = r.name;
    if v_columns is not null and v_columns <> r.columns then
      raise exception 'BEFORE 5: a different table called % exists already. Nothing was changed.', r.name; end if;
  end loop;

  -- Remembered for the checks after: how many rows there are, and what every product on sale costs.
  perform set_config('sadid.rows', (array[(select count(*) from public.orders),
      (select count(*) from public.order_items),
      (select count(*) from public.customers),
      (select count(*) from public.products),
      (select count(*) from public.product_variants),
      (select count(*) from public.inventory_levels),
      (select count(*) from public.checkout_drafts),
      (select count(*) from public.order_verifications),
      (select count(*) from public.landing_pages),
      (select count(*) from public.reviews),
      (select count(*) from public.refunds),
      (select count(*) from public.shipments),
      (select count(*) from public.settings),
      (select count(*) from public.delivery_areas),
      (select count(*) from public.product_images),
      (select count(*) from public.banners),
      (select count(*) from public.homepage_sections),
      (select count(*) from public.categories),
      (select count(*) from public.brands)])::text, true);
  perform set_config('sadid.prices', (select md5(coalesce(string_agg(q::text, '|' order by vid, place, qty), '')) || ' ' || count(*) from (
    select v.id as vid, a.place, n.qty, public.quote_internal_base(jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
             'variant_id', v.id, 'quantity', n.qty, 'landing', lp.slug))), a.place, '', null, null) as q
      from (select id, product_id from public.product_variants where is_active order by id limit 200) v
      left join lateral (select slug from public.landing_pages where is_published and product_id = v.product_id order by slug limit 1) lp on true
     cross join (values ('Dhaka'), ('Chattogram')) a(place) cross join (values (1), (3)) n(qty)) s), true);
end
$before$;

-- ===== 1/9 20261223000100_incomplete_order_comments.sql (PR #28) =====
-- Internal comments on incomplete orders, and database-level protection of fraud-check details. Additive only.
-- Rollback: drop table public.checkout_draft_comments;
--           drop policy "risk details need orders.write" on public.checkout_drafts;

-- 1. One row per comment, with its author and time, instead of one note that everybody overwrites.
create table if not exists public.checkout_draft_comments (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.checkout_drafts (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists checkout_draft_comments_draft_idx
  on public.checkout_draft_comments (draft_id, created_at);
alter table public.checkout_draft_comments enable row level security;

-- The subquery runs under the reader's own access to the incomplete order, so nobody sees comments on a record
-- they can't open. Comments can't be edited; they go only when the incomplete order itself is deleted.
drop policy if exists "staff read draft comments" on public.checkout_draft_comments;
create policy "staff read draft comments" on public.checkout_draft_comments for select
  using (exists (select 1 from public.checkout_drafts d where d.id = draft_id));
drop policy if exists "staff add draft comments" on public.checkout_draft_comments;
create policy "staff add draft comments" on public.checkout_draft_comments for insert
  with check (
    (select public.has_permission('orders.write'))
    and author_id = (select auth.uid())
    and exists (select 1 from public.checkout_drafts d where d.id = draft_id)
  );
-- Supabase grants everything by default: comments are add-only.
revoke all on public.checkout_draft_comments from anon, authenticated;
grant select, insert on public.checkout_draft_comments to authenticated;
grant all on public.checkout_draft_comments to service_role;

-- 2. Held, approved and rejected checkouts carry provider results. The admin pages already hide them from staff who
--    can't act on orders; this makes the database refuse too. Restrictive: it narrows the existing read policy.
drop policy if exists "risk details need orders.write" on public.checkout_drafts;
create policy "risk details need orders.write" on public.checkout_drafts as restrictive for select
  using (status not in ('held', 'approved', 'rejected') or (select public.has_permission('orders.write')));

-- ===== 2/9 20261223000200_store_status_guard.sql (PR #30) =====
-- Only Super Admins may pause or reopen ordering (settings key 'store.status'). Other settings keep their rules.
-- Adds three restrictive policies; changes no data and no existing policy.
-- Rollback:
--   drop policy if exists "store status insert" on public.settings;
--   drop policy if exists "store status update" on public.settings;
--   drop policy if exists "store status delete" on public.settings;
drop policy if exists "store status insert" on public.settings;
drop policy if exists "store status update" on public.settings;
drop policy if exists "store status delete" on public.settings;

create policy "store status insert" on public.settings as restrictive for insert to authenticated
  with check (key <> 'store.status' or coalesce(public.staff_role_rank(), 0) >= 100);
create policy "store status update" on public.settings as restrictive for update to authenticated
  using (key <> 'store.status' or coalesce(public.staff_role_rank(), 0) >= 100)
  with check (key <> 'store.status' or coalesce(public.staff_role_rank(), 0) >= 100);
create policy "store status delete" on public.settings as restrictive for delete to authenticated
  using (key <> 'store.status' or coalesce(public.staff_role_rank(), 0) >= 100);

-- ===== 3/9 20261224000100_landing_publishing.sql (PR #31) =====
-- Landing pages: unpublished drafts, version history, publish and roll back in one step, and a campaign window for prices.
--
-- Why: saving used to change the live page at once. Now edits go to landing_page_drafts (never readable by visitors) and
-- reach the page only through publish_landing_page(), which swaps everything in a single transaction.
-- Additive: two new tables, three functions, and quote_internal_base recreated with one extra condition (a landing price
-- counts only inside its page's campaign window). No existing row is changed. Needs the owner's approval to be applied.
--
-- Rollback:
--   run 20261222000400_landing_price_offers.sql again (the previous quote_internal_base), then
--   drop function if exists public.publish_landing_page(uuid, timestamptz, bigint, text);
--   drop function if exists public.unpublish_landing_page(uuid);
--   drop trigger if exists landing_pages_delete_audit on public.landing_pages;
--   drop function if exists public.landing_campaign_open(jsonb);
--   drop function if exists public.landing_snapshot(public.landing_pages);
--   drop table if exists public.landing_page_drafts, public.landing_page_versions;

-- 1. Drafts: one per page. Kept out of landing_pages because visitors can read every column of a published row.
create table if not exists public.landing_page_drafts (
  landing_page_id uuid primary key references public.landing_pages (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.landing_page_drafts enable row level security;
drop policy if exists "read landing drafts" on public.landing_page_drafts; -- added for this script
create policy "read landing drafts" on public.landing_page_drafts for select to authenticated
  using (public.has_permission('marketing.read'));
drop policy if exists "write landing drafts" on public.landing_page_drafts; -- added for this script
create policy "write landing drafts" on public.landing_page_drafts for all to authenticated
  using (public.has_permission('marketing.write'))
  with check (public.has_permission('marketing.write') and updated_by = auth.uid());
drop trigger if exists landing_page_drafts_touch on public.landing_page_drafts; -- added for this script
create trigger landing_page_drafts_touch before update on public.landing_page_drafts
  for each row execute function public.touch_updated_at();
revoke all on public.landing_page_drafts from anon, authenticated;
grant select, insert, update, delete on public.landing_page_drafts to authenticated;

-- 2. History: written only by the functions below, so staff can read it but not edit or erase it.
create table if not exists public.landing_page_versions (
  id bigint generated always as identity primary key,
  landing_page_id uuid not null references public.landing_pages (id) on delete cascade,
  version integer not null check (version > 0),
  action text not null check (action in ('first', 'published', 'restored', 'unpublished')),
  restored_from integer,
  note text check (char_length(note) <= 200),
  data jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (landing_page_id, version)
);
alter table public.landing_page_versions enable row level security;
drop policy if exists "read landing versions" on public.landing_page_versions; -- added for this script
create policy "read landing versions" on public.landing_page_versions for select to authenticated
  using (public.has_permission('marketing.read'));
revoke all on public.landing_page_versions from anon, authenticated;
grant select on public.landing_page_versions to authenticated;

-- Deleting a page also deletes its history, so the deletion itself goes to the audit log with the full content.
drop trigger if exists landing_pages_delete_audit on public.landing_pages;
create trigger landing_pages_delete_audit after delete on public.landing_pages
  for each row execute function public.audit_row();

-- 3. Publishing.
create or replace function public.landing_snapshot(p public.landing_pages) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'product_id', p.product_id, 'slug', p.slug, 'title', p.title, 'headline', p.headline, 'subheadline', p.subheadline,
    'hero_image_path', p.hero_image_path, 'video_url', p.video_url, 'benefits', p.benefits, 'faqs', p.faqs,
    'offer_text', p.offer_text, 'offer_ends_at', p.offer_ends_at, 'cta_label', p.cta_label,
    'show_reviews', p.show_reviews, 'config', p.config)
$$;

-- Puts the draft (or, with p_version, an older version) online in one transaction. p_expected is the draft's
-- updated_at the caller saw: a newer draft by someone else is refused instead of being published unseen.
create or replace function public.publish_landing_page(
  p_id uuid, p_expected timestamptz default null, p_version bigint default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_page public.landing_pages;
  v_draft public.landing_page_drafts;
  v_old public.landing_page_versions;
  v_data jsonb;
  v_next integer;
  v_action text := 'published';
  v_slug text;
begin
  if not public.has_permission('marketing.write') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_page from public.landing_pages where id = p_id for update;
  if v_page.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  v_slug := v_page.slug;

  if p_version is not null then
    select * into v_old from public.landing_page_versions where id = p_version and landing_page_id = p_id;
    if v_old.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
    v_data := v_old.data;
    v_action := 'restored';
  else
    select * into v_draft from public.landing_page_drafts where landing_page_id = p_id for update;
    if v_draft.updated_at is distinct from p_expected then raise exception 'stale_draft' using errcode = 'P0001'; end if;
    v_data := coalesce(v_draft.data, public.landing_snapshot(v_page));
  end if;

  select coalesce(max(version), 0) into v_next from public.landing_page_versions where landing_page_id = p_id;
  -- Keep what was online before the first publish through this function.
  if v_next = 0 and v_page.is_published then
    v_next := 1;
    insert into public.landing_page_versions (landing_page_id, version, action, data, created_by, created_at)
    values (p_id, 1, 'first', public.landing_snapshot(v_page), v_page.created_by, v_page.updated_at);
  end if;

  update public.landing_pages set
    product_id = (v_data ->> 'product_id')::uuid,
    slug = v_data ->> 'slug',
    title = v_data ->> 'title',
    headline = v_data ->> 'headline',
    subheadline = v_data ->> 'subheadline',
    hero_image_path = v_data ->> 'hero_image_path',
    video_url = v_data ->> 'video_url',
    benefits = coalesce(v_data -> 'benefits', '[]'::jsonb),
    faqs = coalesce(v_data -> 'faqs', '[]'::jsonb),
    offer_text = v_data ->> 'offer_text',
    offer_ends_at = (v_data ->> 'offer_ends_at')::timestamptz,
    cta_label = v_data ->> 'cta_label',
    show_reviews = coalesce((v_data ->> 'show_reviews')::boolean, true),
    config = coalesce(v_data -> 'config', '{}'::jsonb),
    is_published = true
  where id = p_id returning * into v_page;

  insert into public.landing_page_versions (landing_page_id, version, action, restored_from, note, data, created_by)
  values (p_id, v_next + 1, v_action, v_old.version, nullif(trim(p_note), ''), public.landing_snapshot(v_page), auth.uid());
  if p_version is null then delete from public.landing_page_drafts where landing_page_id = p_id; end if;

  return jsonb_build_object('version', v_next + 1, 'slug', v_page.slug, 'old_slug', v_slug);
end $$;

-- Takes the page offline. The content stays, so it can be published again.
create or replace function public.unpublish_landing_page(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_page public.landing_pages;
  v_next integer;
begin
  if not public.has_permission('marketing.write') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_page from public.landing_pages where id = p_id for update;
  if v_page.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not v_page.is_published then return v_page.slug; end if;
  select coalesce(max(version), 0) + 1 into v_next from public.landing_page_versions where landing_page_id = p_id;
  update public.landing_pages set is_published = false where id = p_id;
  insert into public.landing_page_versions (landing_page_id, version, action, data, created_by)
  values (p_id, v_next, 'unpublished', public.landing_snapshot(v_page), auth.uid());
  return v_page.slug;
end $$;

-- 4. Campaign window. config.campaign.starts_at / ends_at are Dhaka times like 2026-12-25T18:30; empty means no limit.
-- An impossible date (31 February) closes the window instead of breaking checkout: the store price is charged.
create or replace function public.landing_campaign_open(p_config jsonb) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  v_from text := nullif(p_config #>> '{campaign,starts_at}', '');
  v_to text := nullif(p_config #>> '{campaign,ends_at}', '');
begin
  return (v_from is null or now() >= v_from::timestamp at time zone 'Asia/Dhaka')
    and (v_to is null or now() < v_to::timestamp at time zone 'Asia/Dhaka');
exception when others then
  return false;
end $$;

revoke execute on function public.landing_snapshot(public.landing_pages), public.landing_campaign_open(jsonb),
  public.publish_landing_page(uuid, timestamptz, bigint, text), public.unpublish_landing_page(uuid)
  from public, anon, authenticated;
grant execute on function public.publish_landing_page(uuid, timestamptz, bigint, text),
  public.unpublish_landing_page(uuid) to authenticated;

-- 5. Same function as 20261222000400 with one added condition: public.landing_campaign_open(lp.config).
create or replace function public.quote_internal_base(
  p_items jsonb, p_district text, p_area text, p_coupon text default null, p_customer_id uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  v_lines jsonb := '[]'::jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_eligible bigint := 0;
  v_discount bigint := 0;
  v_surcharge bigint := 0;
  v_base_fee bigint := 0;
  v_fee bigint;
  v_zone public.delivery_zones;
  v_coupon public.coupons;
  v_coupon_error text;
  v_free_ship boolean := false;
  v_tax_cfg jsonb := coalesce(public.setting('checkout.tax'), '{"rate_bps":0,"inclusive":true}'::jsonb);
  v_rate bigint := coalesce((v_tax_cfg ->> 'rate_bps')::bigint, 0);
  v_inclusive boolean := coalesce((v_tax_cfg ->> 'inclusive')::boolean, true);
  v_taxable bigint;
  v_tax bigint := 0;
  v_cats uuid[];
  v_unit bigint;
  v_line_eligible boolean;
  v_custom_fee bigint;
  v_all_custom boolean;
  v_qty_offer boolean := false;
  v_ov bigint;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('code', 'empty_cart')));
  end if;
  if jsonb_array_length(p_items) > 50 then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('code', 'too_many_items')));
  end if;

  if p_coupon is not null and trim(p_coupon) <> '' then
    select * into v_coupon from public.coupons where lower(code::text) = lower(trim(p_coupon));
    if v_coupon.id is not null and cardinality(v_coupon.category_ids) > 0 then
      select array_agg(id) into v_cats from public.category_tree(v_coupon.category_ids) as id;
    end if;
  end if;

  for r in
    with req as (
      select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty,
             max(nullif(e ->> 'landing', '')) as landing
      from jsonb_array_elements(p_items) e group by 1
    )
    select req.variant_id, req.qty, req.landing, v.id as vid, v.sku, v.title, v.price, v.cost_price, v.is_active as v_active,
           p.id as product_id, p.name, p.status, p.category_id, p.extra_delivery_fee,
           coalesce(il.on_hand - il.reserved, 0) as available, coalesce(il.track_inventory, true) as track,
           fs.flash_sale_id, fs.sale_price, fs.remaining,
           (select pi.storage_path from public.product_images pi where pi.product_id = p.id order by pi.position limit 1) as image_path
    from req
    left join public.product_variants v on v.id = req.variant_id
    left join public.products p on p.id = v.product_id
    left join public.inventory_levels il on il.variant_id = v.id
    left join lateral (
      select fsi.flash_sale_id, fsi.sale_price,
             case when fsi.quantity_limit is null then null else fsi.quantity_limit - fsi.sold_quantity end as remaining
      from public.flash_sale_items fsi join public.flash_sales f on f.id = fsi.flash_sale_id
      where fsi.variant_id = v.id and f.is_active and now() >= f.starts_at and now() < f.ends_at
      order by fsi.sale_price limit 1
    ) fs on true
    order by req.variant_id
  loop
    if r.qty is null or r.qty < 1 or r.qty > 99 then
      v_errors := v_errors || jsonb_build_object('code', 'invalid_quantity', 'variant_id', r.variant_id);
      continue;
    end if;
    if r.vid is null or not r.v_active or r.status is distinct from 'active' then
      v_errors := v_errors || jsonb_build_object('code', 'unavailable', 'variant_id', r.variant_id);
      continue;
    end if;
    if r.track and r.available < r.qty then
      v_errors := v_errors || jsonb_build_object('code', 'insufficient_stock', 'variant_id', r.variant_id, 'available', greatest(r.available, 0));
    end if;

    v_unit := case when r.sale_price is not null and (r.remaining is null or r.remaining >= r.qty) then r.sale_price else r.price end;
    -- A landing page's own promotional price: only when the item names a published landing page of this very product
    -- that lists this variant. Never above what the shopper would pay anyway, and the store price itself is untouched.
    v_ov := null;
    if r.landing is not null then
      select (o ->> 'price')::bigint into v_ov
      from public.landing_pages lp
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(lp.config -> 'offers' -> 'items') = 'array' then lp.config -> 'offers' -> 'items' else '[]'::jsonb end
      ) o
      where lp.slug = r.landing and lp.is_published and lp.product_id = r.product_id
        and public.landing_campaign_open(lp.config)
        and o ->> 'variant_id' = r.vid::text and coalesce(o ->> 'enabled', 'true') <> 'false'
        and (o ->> 'price') ~ '^[0-9]{1,9}$'
      limit 1;
      if v_ov is not null and v_ov < 1 then v_ov := null; end if;
      -- Safety floor against typing mistakes: never below 10% of the store price, nor below the cost price when one is set.
      if v_ov is not null and v_ov < greatest(coalesce(r.cost_price, 0), ceil(r.price * 0.10)) then v_ov := null; end if;
    end if;
    if v_ov is not null and v_ov < v_unit then v_unit := v_ov; else v_ov := null; end if;
    v_line_eligible := v_cats is null or r.category_id = any (v_cats);
    v_subtotal := v_subtotal + v_unit * r.qty;
    if v_line_eligible then v_eligible := v_eligible + v_unit * r.qty; end if;
    v_surcharge := greatest(v_surcharge, r.extra_delivery_fee);
    v_lines := v_lines || jsonb_build_object(
      'variant_id', r.vid, 'product_id', r.product_id, 'name', r.name, 'variant_title', r.title, 'sku', r.sku,
      'image_path', r.image_path, 'unit_price', v_unit, 'regular_price', r.price, 'unit_cost', r.cost_price,
      'quantity', r.qty, 'line_total', v_unit * r.qty, 'track', r.track, 'eligible', v_line_eligible,
      'flash_sale_id', case when v_ov is null and v_unit = r.sale_price and r.sale_price is not null then r.flash_sale_id end,
      'landing_price_applied', v_ov is not null
    );
  end loop;

  -- Coupon validation
  if p_coupon is not null and trim(p_coupon) <> '' then
    if v_coupon.id is null or not v_coupon.is_active then
      v_coupon_error := 'not_found';
    elsif v_coupon.starts_at is not null and now() < v_coupon.starts_at then
      v_coupon_error := 'not_started';
    elsif v_coupon.ends_at is not null and now() >= v_coupon.ends_at then
      v_coupon_error := 'expired';
    elsif v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then
      v_coupon_error := 'usage_limit_reached';
    elsif v_subtotal < v_coupon.min_subtotal then
      v_coupon_error := 'below_minimum';
    elsif v_eligible = 0 then
      v_coupon_error := 'not_applicable';
    elsif p_customer_id is not null and (
      select count(*) from public.coupon_redemptions cr
      where cr.coupon_id = v_coupon.id and cr.customer_id = p_customer_id and not cr.voided
    ) >= v_coupon.per_customer_limit then
      v_coupon_error := 'already_used';
    elsif v_coupon.first_order_only and p_customer_id is not null and exists (
      select 1 from public.orders o where o.customer_id = p_customer_id and o.status not in ('cancelled')
    ) then
      v_coupon_error := 'first_order_only';
    else
      v_discount := case v_coupon.kind
        when 'percent' then least(v_eligible * v_coupon.value / 100, coalesce(v_coupon.max_discount, v_eligible))
        when 'fixed' then least(v_coupon.value, v_eligible)
        else 0 end;
      v_free_ship := v_coupon.kind = 'free_shipping';
    end if;
  end if;

  v_zone := public.resolve_delivery_zone(p_district, p_area);
  if v_zone.id is null then
    v_errors := v_errors || jsonb_build_object('code', 'no_delivery_zone');
  else
    -- Per-product delivery: a product can set its own charge inside Dhaka (the dhaka_city zone) and elsewhere,
    -- and can offer free delivery when enough of it is ordered. The order pays the highest charge that applies.
    select max(case when v_zone.code = 'dhaka_city' then p.delivery_fee_inside else p.delivery_fee_outside end),
           bool_and((case when v_zone.code = 'dhaka_city' then p.delivery_fee_inside else p.delivery_fee_outside end) is not null),
           coalesce(bool_or(p.free_delivery_min_qty is not null and q.qty >= p.free_delivery_min_qty), false)
      into v_custom_fee, v_all_custom, v_qty_offer
    from (select (l ->> 'product_id')::uuid as pid, sum((l ->> 'quantity')::int) as qty
          from jsonb_array_elements(v_lines) l group by 1) q
    join public.products p on p.id = q.pid;
    v_base_fee := case
      when v_free_ship or v_qty_offer then 0
      when v_zone.free_shipping_threshold is not null and v_subtotal - v_discount >= v_zone.free_shipping_threshold then 0
      when v_all_custom then v_custom_fee
      else greatest(v_zone.base_fee, coalesce(v_custom_fee, 0)) end;
  end if;
  v_fee := v_base_fee + case when v_free_ship or v_qty_offer then 0 else v_surcharge end;

  v_taxable := v_subtotal - v_discount;
  if v_rate > 0 then
    v_tax := case when v_inclusive
      then (v_taxable * v_rate + (10000 + v_rate) / 2) / (10000 + v_rate)
      else (v_taxable * v_rate + 5000) / 10000 end;
  end if;

  return jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'eligible_subtotal', v_eligible,
    'delivery_base_fee', v_base_fee,
    'delivery_surcharge', v_surcharge,
    'delivery_fee', v_fee,
    'free_delivery_offer', v_qty_offer,
    'tax', v_tax,
    'tax_included', v_inclusive,
    'total', v_subtotal - v_discount + v_fee + case when v_inclusive then 0 else v_tax end,
    'zone', case when v_zone.id is null then null else jsonb_build_object(
      'id', v_zone.id, 'code', v_zone.code, 'name', v_zone.name, 'min_days', v_zone.min_days, 'max_days', v_zone.max_days,
      'free_shipping_threshold', v_zone.free_shipping_threshold) end,
    'coupon', case when v_coupon.id is not null and v_coupon_error is null
      then jsonb_build_object('id', v_coupon.id, 'code', v_coupon.code, 'kind', v_coupon.kind) end,
    'coupon_error', v_coupon_error,
    'errors', v_errors
  );
end $$;
revoke execute on function public.quote_internal_base(jsonb, text, text, text, uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';

-- ===== 4/9 20261224000200_close_unused_rights.sql (PR #32) =====
-- Takes away database rights that nothing in the shop uses. No table, column or stored row changes, and it can run twice.
--
-- Rollback (only if something turns out to need them):
--   grant truncate, trigger, references on all tables in schema public to anon, authenticated;
--   drop trigger if exists delivery_areas_audit on public.delivery_areas;
--   drop trigger if exists reviews_audit on public.reviews;
--   drop policy "add own review media" on public.review_media;
--   create policy "add own review media" on public.review_media for insert to authenticated
--     with check (exists (select 1 from public.reviews r where r.id = review_id and r.user_id = (select auth.uid())));
--   create policy "customers upload review media" on storage.objects for insert to authenticated
--     with check (bucket_id = 'review-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- 1. Emptying a table ignores row level security. The shop never empties tables, so visitors and accounts can't either.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- 2. Any account could put unlimited public pictures in the shop's storage under the review pictures. The shop has no
--    such upload form, so the right goes until there is one. Pictures already stored stay.
do $outer$ begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema missing, skipping storage policy';
    return;
  end if;
  execute 'drop policy if exists "customers upload review media" on storage.objects';
end $outer$;

-- 3. A picture can be added to a review only until staff have looked at the review.
drop policy if exists "add own review media" on public.review_media;
create policy "add own review media" on public.review_media for insert to authenticated
  with check (exists (
    select 1 from public.reviews r
    where r.id = review_id and r.user_id = (select auth.uid()) and r.status = 'pending'
  ));

-- 4. Changes to delivery charges and decisions on reviews are recorded in the audit log like other staff changes.
drop trigger if exists delivery_areas_audit on public.delivery_areas;
create trigger delivery_areas_audit after insert or update or delete on public.delivery_areas
  for each row execute function public.audit_row();
drop trigger if exists reviews_audit on public.reviews;
create trigger reviews_audit after update or delete on public.reviews
  for each row execute function public.audit_row();

-- ===== 5/9 20261224000300_quicker_access_rules.sql (PR #33) =====
-- Asks "may this person see this?" once per query instead of once per row.
--
-- The access rules call functions such as has_permission('orders.read'). Written like that, PostgreSQL calls the
-- function again for every row it looks at. In a practice shop with 50,000 orders one count took up to 2.9 seconds.
-- Written as (select has_permission('orders.read')) it is called once and the answer is reused.
--
-- Who may see or change what stays exactly the same: this only wraps those calls. After each change the rule is read
-- back, and if anything besides the wrapping differs, the whole migration stops and nothing is changed.
-- It can run again safely. No data changes.
-- To undo: run this file with "wrap" set to false. An older version of the app works with both forms.
do $$
declare
  wrap constant boolean := true;
  -- Calls that give the same answer for every row, because no column is used inside the brackets.
  call constant text :=
    '((?:public\.)?has_permission\(''[a-z_.]+''::text\)|(?:public\.)?(?:is_staff|staff_role_rank|my_customer_id)\(\)|auth\.uid\(\))';
  wrapped constant text := '\( ?SELECT ' || call || '(?: AS [a-z_]+)?\)';
  p record;
  new_using text;
  new_check text;
  now_using text;
  now_check text;
  changed int := 0;
begin
  -- Never make shoppers wait: if a table stays busy for 5 seconds, stop, change nothing, and try again later.
  perform set_config('lock_timeout', '5s', true);

  for p in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2 loop
    -- Nothing to do: every call is wrapped already (or, when undoing, none is).
    continue when wrap and regexp_replace(concat(p.qual, ' ', p.with_check), wrapped, '', 'g') !~ call;
    continue when not wrap and concat(p.qual, ' ', p.with_check) !~ wrapped;
    -- Take the wrapping off everywhere first, so nothing gets wrapped twice.
    new_using := regexp_replace(p.qual, wrapped, '\1', 'g');
    new_check := regexp_replace(p.with_check, wrapped, '\1', 'g');
    if wrap then
      new_using := regexp_replace(new_using, call, '(select \1)', 'g');
      new_check := regexp_replace(new_check, call, '(select \1)', 'g');
    end if;

    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
         || coalesce(' using (' || new_using || ')', '')
         || coalesce(' with check (' || new_check || ')', '');

    select qual, with_check into now_using, now_check
      from pg_policies where schemaname = 'public' and tablename = p.tablename and policyname = p.policyname;
    if regexp_replace(now_using, wrapped, '\1', 'g') is distinct from regexp_replace(p.qual, wrapped, '\1', 'g')
       or regexp_replace(now_check, wrapped, '\1', 'g') is distinct from regexp_replace(p.with_check, wrapped, '\1', 'g') then
      raise exception 'The rule "%" on % would change its meaning. Nothing was changed.', p.policyname, p.tablename;
    end if;
    changed := changed + 1;
  end loop;
  raise notice 'access rules rewritten: %', changed;
end $$;

-- ===== 6/9 20261224000400_problem_log.sql (PR #33) =====
-- A short list of what went wrong on the server, for the "System health" section in Settings.
-- One row per problem per day with a counter, kept 30 days. It holds no customer details: the app removes phone
-- numbers, emails, keys and page addresses before saving, and only names the part of the shop that failed.
-- Additive: nothing existing changes. The app works without it (problems then appear only in the hosting logs).
-- To undo: drop function public.note_problem(text, text, text, text); drop table public.problem_log;
create table if not exists public.problem_log (
  id bigint generated always as identity primary key,
  day date not null default (now() at time zone 'Asia/Dhaka')::date,
  kind text not null check (kind in ('page', 'order', 'courier', 'fraud_check', 'webhook')),
  place text not null check (char_length(place) between 1 and 120),
  message text not null check (char_length(message) between 1 and 300),
  reference text check (char_length(reference) <= 60),
  times integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  unique (day, kind, place, message)
);
create index if not exists problem_log_last_at_idx on public.problem_log (last_at desc);

alter table public.problem_log enable row level security;
revoke all on public.problem_log from anon, authenticated;
grant select on public.problem_log to authenticated;
drop policy if exists "read problem log" on public.problem_log;
create policy "read problem log" on public.problem_log for select to authenticated
  using ((select public.has_permission('audit.read')));

-- Only the server writes here. A flood of different problems stops at 200 rows a day.
create or replace function public.note_problem(p_kind text, p_place text, p_message text, p_reference text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today constant date := (now() at time zone 'Asia/Dhaka')::date;
begin
  update public.problem_log
     set times = times + 1, last_at = now(), reference = coalesce(left(p_reference, 60), reference)
   where day = today and kind = p_kind and place = left(p_place, 120) and message = left(p_message, 300);
  if found then return; end if;
  if (select count(*) from public.problem_log where day = today) >= 200 then return; end if;
  delete from public.problem_log where last_at < now() - interval '30 days';
  insert into public.problem_log (day, kind, place, message, reference)
  values (today, p_kind, left(p_place, 120), left(p_message, 300), left(p_reference, 60))
  on conflict (day, kind, place, message) do update set times = public.problem_log.times + 1, last_at = now();
end;
$$;
revoke all on function public.note_problem(text, text, text, text) from public, anon, authenticated;
grant execute on function public.note_problem(text, text, text, text) to service_role;

-- ===== 7/9 20261225000100_reports.sql (PR #34) =====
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

-- ===== 8/9 20261226000100_product_pictures.sql (PR #36) =====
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

-- ===== 9/9 20261226000200_home_page_drafts.sql (PR #37) =====
-- Home page and banners: a draft that only staff can see, publishing in one step, earlier versions, a phone picture and
-- words on a banner, banners for one category, and two new home page sections (a promotional picture, the brands).
--
-- Why: every change to a banner or section was online at once, a subtitle and button text could be typed but were never
-- shown, and deleting a banner could not be taken back.
-- Additive: three optional columns on banners, two tables, two functions, a longer list of section kinds, media_refs()
-- recreated with the two new tables. No existing row or file is changed, and banners look the same until staff edit them.
--
-- Rollback:
--   delete from public.homepage_sections where kind in ('banner', 'brands');  -- only if such sections were added
--   alter table public.homepage_sections drop constraint homepage_sections_kind_check, then add it again as in
--     20261211000100_homepage_editable.sql;
--   run "create or replace function public.media_refs" from 20261226000100_product_pictures.sql again, then
--   drop function if exists public.publish_homepage(timestamptz), public.homepage_snapshot();
--   drop table if exists public.homepage_draft, public.homepage_versions;
--   alter table public.banners drop column if exists alt, drop column if exists text_position, drop column if exists category_id;

-- 1. Banners. text_position 'none' keeps a banner as it is today: the picture alone.
alter table public.banners
  add column if not exists alt text check (char_length(alt) <= 200),
  add column if not exists text_position text not null default 'none'
    check (text_position in ('none', 'left', 'center', 'right')),
  add column if not exists category_id uuid references public.categories (id) on delete cascade;
create index if not exists banners_category_idx on public.banners (category_id) where category_id is not null;

-- 2. Section kinds: 'banner' is a promotional picture with its own words and link, 'brands' shows the brand logos.
alter table public.homepage_sections drop constraint if exists homepage_sections_kind_check;
alter table public.homepage_sections add constraint homepage_sections_kind_check check (kind in (
  'hero', 'categories', 'flash_sale', 'featured', 'best_sellers', 'new_arrivals', 'trending', 'promo', 'recommended',
  'testimonials', 'trust', 'newsletter', 'product_list', 'all_products', 'social', 'banner', 'brands'));

-- 3. The draft: one for the whole home page, shared by the staff who edit it. A table of its own, because visitors may
-- read every column of a banner that is online.
create table if not exists public.homepage_draft (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null
    check (coalesce(jsonb_typeof(data -> 'banners') = 'array' and jsonb_typeof(data -> 'sections') = 'array', false)),
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.homepage_draft enable row level security;
drop policy if exists "content staff edit the draft" on public.homepage_draft;
create policy "content staff edit the draft" on public.homepage_draft for all to authenticated
  using ((select public.has_permission('content.write')))
  with check ((select public.has_permission('content.write')) and updated_by = (select auth.uid()));
drop trigger if exists homepage_draft_touch on public.homepage_draft;
create trigger homepage_draft_touch before update on public.homepage_draft
  for each row execute function public.touch_updated_at();
revoke all on public.homepage_draft from anon, authenticated;
grant select, insert, update, delete on public.homepage_draft to authenticated;

-- 4. History, written only by publish_homepage().
create table if not exists public.homepage_versions (
  id bigint generated always as identity primary key,
  action text not null check (action in ('first', 'published')),
  data jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists homepage_versions_created_by_idx on public.homepage_versions (created_by);
create index if not exists homepage_draft_updated_by_idx on public.homepage_draft (updated_by);
alter table public.homepage_versions enable row level security;
drop policy if exists "content staff read versions" on public.homepage_versions;
create policy "content staff read versions" on public.homepage_versions for select to authenticated
  using ((select public.has_permission('content.write')));
revoke all on public.homepage_versions from anon, authenticated;
grant select on public.homepage_versions to authenticated;

create or replace function public.homepage_snapshot() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'banners', coalesce((
      select jsonb_agg(to_jsonb(b) - 'created_at' - 'updated_at' order by b.placement, b.position, b.created_at, b.id)
      from public.banners b), '[]'::jsonb),
    'sections', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.position, s.id) from public.homepage_sections s), '[]'::jsonb))
$$;

-- 5. Puts the draft online in one transaction: all of it, or nothing. p_expected is the draft's updated_at the caller saw,
-- so a newer draft by someone else is refused instead of being published unseen. Rows that did not change are not touched.
create or replace function public.publish_homepage(p_expected timestamptz) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_draft public.homepage_draft;
  v_version bigint;
begin
  if not public.has_permission('content.write') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_draft from public.homepage_draft where id = 1 for update;
  if v_draft.id is null or v_draft.updated_at is distinct from p_expected then
    raise exception 'stale_draft' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.homepage_versions) then
    insert into public.homepage_versions (action, data) values ('first', public.homepage_snapshot());
  end if;

  delete from public.banners b where not exists (
    select 1 from jsonb_array_elements(v_draft.data -> 'banners') e where (e ->> 'id')::uuid = b.id);
  insert into public.banners as b (id, placement, title, subtitle, alt, image_path, mobile_image_path, text_position,
    link_url, cta_label, category_id, position, starts_at, ends_at, is_active)
  select (e ->> 'id')::uuid, e ->> 'placement', e ->> 'title', nullif(e ->> 'subtitle', ''), nullif(e ->> 'alt', ''),
    coalesce(e ->> 'image_path', ''), nullif(e ->> 'mobile_image_path', ''), coalesce(e ->> 'text_position', 'none'),
    nullif(e ->> 'link_url', ''), nullif(e ->> 'cta_label', ''), nullif(e ->> 'category_id', '')::uuid,
    row_number() over (partition by e ->> 'placement' order by ord),
    nullif(e ->> 'starts_at', '')::timestamptz, nullif(e ->> 'ends_at', '')::timestamptz,
    coalesce((e ->> 'is_active')::boolean, false)
  from jsonb_array_elements(v_draft.data -> 'banners') with ordinality as t(e, ord)
  on conflict (id) do update set placement = excluded.placement, title = excluded.title, subtitle = excluded.subtitle,
    alt = excluded.alt, image_path = excluded.image_path, mobile_image_path = excluded.mobile_image_path,
    text_position = excluded.text_position, link_url = excluded.link_url, cta_label = excluded.cta_label,
    category_id = excluded.category_id, position = excluded.position, starts_at = excluded.starts_at,
    ends_at = excluded.ends_at, is_active = excluded.is_active
  where (b.placement, b.title, b.subtitle, b.alt, b.image_path, b.mobile_image_path, b.text_position, b.link_url,
      b.cta_label, b.category_id, b.position, b.starts_at, b.ends_at, b.is_active)
    is distinct from (excluded.placement, excluded.title, excluded.subtitle, excluded.alt, excluded.image_path,
      excluded.mobile_image_path, excluded.text_position, excluded.link_url, excluded.cta_label, excluded.category_id,
      excluded.position, excluded.starts_at, excluded.ends_at, excluded.is_active);

  delete from public.homepage_sections s where not exists (
    select 1 from jsonb_array_elements(v_draft.data -> 'sections') e where (e ->> 'id')::uuid = s.id);
  insert into public.homepage_sections as s (id, kind, title, config, position, is_active)
  select (e ->> 'id')::uuid, e ->> 'kind', nullif(e ->> 'title', ''), coalesce(e -> 'config', '{}'::jsonb), ord,
    coalesce((e ->> 'is_active')::boolean, false)
  from jsonb_array_elements(v_draft.data -> 'sections') with ordinality as t(e, ord)
  on conflict (id) do update set kind = excluded.kind, title = excluded.title, config = excluded.config,
    position = excluded.position, is_active = excluded.is_active;

  insert into public.homepage_versions (action, data, created_by)
  values ('published', public.homepage_snapshot(), auth.uid()) returning id into v_version;
  -- Fifty steps back are enough. Pictures that only older versions used can then be cleaned up.
  delete from public.homepage_versions
  where id <= (select v.id from public.homepage_versions v order by v.id desc offset 50 limit 1);
  delete from public.homepage_draft where id = 1;
  return v_version;
end $$;
revoke execute on function public.homepage_snapshot(), public.publish_homepage(timestamptz) from public, anon, authenticated;
grant execute on function public.publish_homepage(timestamptz) to authenticated;

-- 6. Pictures that only a draft or an earlier version uses are kept.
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
  union all select data::text from public.homepage_draft
  union all select data::text from public.homepage_versions
  union all select body::text from public.pages
  union all select value::text from public.settings
$$;
revoke execute on function public.media_refs() from public, anon, authenticated;

notify pgrst, 'reload schema';

-- ===== Pasting from Windows adds invisible characters inside functions. Take them out, so the versions can be compared. =====
do $clean$
declare
  r record;
begin
  for r in select p.oid from pg_proc p where p.oid in (
      'public.quote_internal_base(jsonb,text,text,text,uuid)'::regprocedure,
      'public.landing_snapshot(public.landing_pages)'::regprocedure,
      'public.landing_campaign_open(jsonb)'::regprocedure,
      'public.publish_landing_page(uuid,timestamptz,bigint,text)'::regprocedure,
      'public.unpublish_landing_page(uuid)'::regprocedure,
      'public.note_problem(text,text,text,text)'::regprocedure,
      'public.admin_dashboard(integer)'::regprocedure,
      'public.admin_dashboard_totals()'::regprocedure,
      'public.admin_campaign_report(date,date)'::regprocedure,
      'public.report_summary(date,date)'::regprocedure,
      'public.report_products(date,date,text,text,integer,integer)'::regprocedure,
      'public.report_couriers(date,date)'::regprocedure,
      'public.admin_save_product(jsonb)'::regprocedure,
      'public.save_product_pictures(uuid,jsonb,jsonb)'::regprocedure,
      'public.media_refs()'::regprocedure,
      'public.media_in_use(text[])'::regprocedure,
      'public.unused_media(interval,integer)'::regprocedure,
      'public.homepage_snapshot()'::regprocedure,
      'public.publish_homepage(timestamptz)'::regprocedure
    ) and position(E'\r' in p.prosrc) > 0 loop
    execute replace(pg_get_functiondef(r.oid), E'\r', '');
  end loop;
end
$clean$;

-- ===== CHECKS AFTER: if one fails, everything above is taken back =====
do $after$
declare
  r record;
  f record;
  v text;
  n int;
begin
  for r in select * from (values
      ('public.quote_internal_base(jsonb,text,text,text,uuid)', 'c6db6dbc0e28b8fd9ab50f4116eb4da7', true, 's', false, false),
      ('public.landing_snapshot(public.landing_pages)', '8644e4671b7d0f8c8d8db8c172fb4275', false, 'i', false, false),
      ('public.landing_campaign_open(jsonb)', 'd783dcdfdb7d9ba236d7e7cdd0f51bb2', false, 's', false, false),
      ('public.publish_landing_page(uuid,timestamptz,bigint,text)', '0fb9467cc0a0d644423349871531714a', true, 'v', false, true),
      ('public.unpublish_landing_page(uuid)', 'ad076c0245ce68dafb8409c05c1a06e0', true, 'v', false, true),
      ('public.note_problem(text,text,text,text)', 'a249ce89eac40cec0f8b483ee2d21c40', true, 'v', false, false),
      ('public.admin_dashboard(integer)', 'a2be7599d6c68eac33f4f4330da008a7', true, 's', false, true),
      ('public.admin_dashboard_totals()', '0287de90f699be467273e9f896ce6635', true, 's', false, true),
      ('public.admin_campaign_report(date,date)', 'a5afeb2647948315c9b3653e4a5bf5d6', true, 's', false, true),
      ('public.report_summary(date,date)', 'e33a4086029e70bfecdd60358005fc93', true, 's', false, true),
      ('public.report_products(date,date,text,text,integer,integer)', '82eadafffb0c967badd06da99c3cf9a9', true, 's', false, true),
      ('public.report_couriers(date,date)', '78e61fa140d5e56b5d6bcad0f199a9b8', true, 's', false, true),
      ('public.admin_save_product(jsonb)', '7b8abc0a874da0619eabd2c10b65c648', true, 'v', false, true),
      ('public.save_product_pictures(uuid,jsonb,jsonb)', 'fff2386d8c047cd1aac267ea56f820bd', true, 'v', false, false),
      ('public.media_refs()', '292fee5a40725b0e240dae569bd0e673', true, 's', false, false),
      ('public.media_in_use(text[])', '1ccbe17b7a0cf3529346e32cc6c4fadc', true, 's', false, false),
      ('public.unused_media(interval,integer)', 'e826e73d93079705f10b2c685c8c264e', true, 's', false, false),
      ('public.homepage_snapshot()', 'b8733d8b894bb622366d6950ccc9d605', true, 's', false, false),
      ('public.publish_homepage(timestamptz)', '6fc0cd6b0c5e4d7a814956e47ef417d5', true, 'v', false, true)
    ) as x(name, body, definer, volatility, visitors, accounts) loop
    select p.oid, p.prosecdef, p.provolatile, p.proconfig, md5(p.prosrc) as body into f from pg_proc p where p.oid = to_regprocedure(r.name);
    if f.oid is null or f.body <> r.body or f.prosecdef <> r.definer or f.provolatile::text <> r.volatility or f.proconfig::text <> '{"search_path=\"\""}' then
      raise exception 'AFTER 1: the function % is not the tested version. Everything was taken back.', r.name; end if;
    if has_function_privilege('anon', f.oid, 'execute') <> r.visitors or has_function_privilege('authenticated', f.oid, 'execute') <> r.accounts
       or not has_function_privilege('service_role', f.oid, 'execute') then
      raise exception 'AFTER 2: the wrong people could call %. Everything was taken back.', r.name; end if;
  end loop;
  if md5(pg_get_functiondef('public.quote_internal_base(jsonb,text,text,text,uuid)'::regprocedure)) <> 'd02da7b2bdd8254c389390fe6ec7b857' then
    raise exception 'AFTER 1: the price calculation is not the tested version. Everything was taken back.'; end if;

  for r in select * from (values
      ('checkout_draft_comments', 'id:uuid:NO,draft_id:uuid:NO,author_id:uuid:YES,body:text:NO,created_at:timestamp with time zone:NO'),
      ('landing_page_drafts', 'landing_page_id:uuid:NO,data:jsonb:NO,updated_at:timestamp with time zone:NO,updated_by:uuid:YES'),
      ('landing_page_versions', 'id:bigint:NO,landing_page_id:uuid:NO,version:integer:NO,action:text:NO,restored_from:integer:YES,note:text:YES,data:jsonb:NO,created_by:uuid:YES,created_at:timestamp with time zone:NO'),
      ('homepage_draft', 'id:smallint:NO,data:jsonb:NO,updated_at:timestamp with time zone:NO,updated_by:uuid:YES'),
      ('homepage_versions', 'id:bigint:NO,action:text:NO,data:jsonb:NO,created_by:uuid:YES,created_at:timestamp with time zone:NO'),
      ('problem_log', 'id:bigint:NO,day:date:NO,kind:text:NO,place:text:NO,message:text:NO,reference:text:YES,times:integer:NO,first_at:timestamp with time zone:NO,last_at:timestamp with time zone:NO')
    ) as t(name, columns) loop
    select string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' order by ordinal_position) into v
      from information_schema.columns where table_schema = 'public' and table_name = r.name;
    if v is distinct from r.columns or not (select relrowsecurity from pg_class where oid = to_regclass('public.' || r.name)) then
      raise exception 'AFTER 3: the table % is not as tested. Everything was taken back.', r.name; end if;
    if has_table_privilege('anon', 'public.' || r.name, 'select, insert, update, delete') then
      raise exception 'AFTER 3: visitors could open %. Everything was taken back.', r.name; end if;
  end loop;

  for r in select * from (values
      ('checkout_draft_comments', 'staff read draft comments', 'SELECT', 'PERMISSIVE'),
      ('checkout_draft_comments', 'staff add draft comments', 'INSERT', 'PERMISSIVE'),
      ('checkout_drafts', 'risk details need orders.write', 'SELECT', 'RESTRICTIVE'),
      ('settings', 'store status insert', 'INSERT', 'RESTRICTIVE'),
      ('settings', 'store status update', 'UPDATE', 'RESTRICTIVE'),
      ('settings', 'store status delete', 'DELETE', 'RESTRICTIVE'),
      ('landing_page_drafts', 'read landing drafts', 'SELECT', 'PERMISSIVE'),
      ('landing_page_drafts', 'write landing drafts', 'ALL', 'PERMISSIVE'),
      ('landing_page_versions', 'read landing versions', 'SELECT', 'PERMISSIVE'),
      ('review_media', 'add own review media', 'INSERT', 'PERMISSIVE'),
      ('problem_log', 'read problem log', 'SELECT', 'PERMISSIVE'),
      ('homepage_draft', 'content staff edit the draft', 'ALL', 'PERMISSIVE'),
      ('homepage_versions', 'content staff read versions', 'SELECT', 'PERMISSIVE')
    ) as x(tab, name, cmd, kind) loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.tab and policyname = r.name and cmd = r.cmd and permissive = r.kind) then
      raise exception 'AFTER 4: the access rule "%" is missing. Everything was taken back.', r.name; end if;
  end loop;
  select count(*) into n from pg_policies where schemaname = 'public'
     and regexp_replace(concat(qual, ' ', with_check), '\( ?SELECT ((?:public\.)?has_permission\(''[a-z_.]+''::text\)|(?:public\.)?(?:is_staff|staff_role_rank|my_customer_id)\(\)|auth\.uid\(\)) AS [a-z_]+\)', '', 'g') ~ '((?:public\.)?has_permission\(''[a-z_.]+''::text\)|(?:public\.)?(?:is_staff|staff_role_rank|my_customer_id)\(\)|auth\.uid\(\))';
  if n > 0 then raise exception 'AFTER 5: % access rules are still in the slow form. Everything was taken back.', n; end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'customers upload review media') then
    raise exception 'AFTER 6: the open upload rule for review pictures is still there. Everything was taken back.'; end if;
  select string_agg(c.relname, ', ') into v from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and pg_get_userbyid(c.relowner) = current_user
     and (has_table_privilege('anon', c.oid, 'truncate') or has_table_privilege('authenticated', c.oid, 'truncate'));
  if v is not null then raise exception 'AFTER 7: these tables can still be emptied from outside: %. Everything was taken back.', v; end if;
  select count(*) into n from pg_trigger where not tgisinternal and tgname in ('landing_page_drafts_touch', 'landing_pages_delete_audit', 'delivery_areas_audit', 'reviews_audit', 'homepage_draft_touch');
  if n <> 5 then raise exception 'AFTER 8: % of 5 change records are in place. Everything was taken back.', n; end if;

  select count(*) into n from information_schema.columns where table_schema = 'public'
    and (table_name, column_name) in (('product_images', 'caption'), ('product_images', 'description'),
      ('banners', 'alt'), ('banners', 'text_position'), ('banners', 'category_id'));
  if n <> 5 then raise exception 'AFTER 11: % of 5 new columns are there. Everything was taken back.', n; end if;
  if to_regclass('storage.objects') is not null and (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname in ('staff see product media', 'catalogue staff manage category and brand media')) <> 2 then
    raise exception 'AFTER 12: the two new picture storage rules are missing. Everything was taken back.'; end if;
  -- No row was lost (new orders may have come in meanwhile), and everything on sale costs exactly what it did.
  for r in select old, new, place from unnest(current_setting('sadid.rows')::bigint[], array[(select count(*) from public.orders),
      (select count(*) from public.order_items),
      (select count(*) from public.customers),
      (select count(*) from public.products),
      (select count(*) from public.product_variants),
      (select count(*) from public.inventory_levels),
      (select count(*) from public.checkout_drafts),
      (select count(*) from public.order_verifications),
      (select count(*) from public.landing_pages),
      (select count(*) from public.reviews),
      (select count(*) from public.refunds),
      (select count(*) from public.shipments),
      (select count(*) from public.settings),
      (select count(*) from public.delivery_areas),
      (select count(*) from public.product_images),
      (select count(*) from public.banners),
      (select count(*) from public.homepage_sections),
      (select count(*) from public.categories),
      (select count(*) from public.brands)]) with ordinality as c(old, new, place) loop
    if r.new < r.old then raise exception 'AFTER 9: table % has fewer rows than before (% and %). Everything was taken back.', r.place, r.old, r.new; end if;
  end loop;
  select (select md5(coalesce(string_agg(q::text, '|' order by vid, place, qty), '')) || ' ' || count(*) from (
    select v.id as vid, a.place, n.qty, public.quote_internal_base(jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
             'variant_id', v.id, 'quantity', n.qty, 'landing', lp.slug))), a.place, '', null, null) as q
      from (select id, product_id from public.product_variants where is_active order by id limit 200) v
      left join lateral (select slug from public.landing_pages where is_published and product_id = v.product_id order by slug limit 1) lp on true
     cross join (values ('Dhaka'), ('Chattogram')) a(place) cross join (values (1), (3)) n(qty)) s) into v;
  if v <> current_setting('sadid.prices') then raise exception 'AFTER 10: a price or delivery charge changed. Everything was taken back.'; end if;
end
$after$;

commit;

select 'ALL 9 UPDATES ARE IN' as result,
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('checkout_draft_comments', 'landing_page_drafts', 'landing_page_versions', 'homepage_draft', 'homepage_versions', 'problem_log')) || ' of 6' as new_tables,
  (select least(count(*), 200) * 4 from public.product_variants where is_active) || ' prices compared, all the same' as prices,
  (select count(*) from public.orders) as orders_kept,
  (select count(*) from public.products) as products_kept,
  md5(pg_get_functiondef('public.quote_internal_base(jsonb,text,text,text,uuid)'::regprocedure)) as price_calculation,
  -- For your information, nothing here was changed. These start to show on the website once it is deployed:
  (select coalesce(string_agg(placement || ': ' || coalesce(title, '(no title)'), '; ' order by placement, position), 'none')
     from public.banners where is_active and (placement in ('category', 'popup') or mobile_image_path is not null)) as banners_that_start_showing,
  (select count(*) from public.banners where is_active and placement = 'promo_strip') as announcement_lines,
  (select string_agg(id || ' ' || case when public then 'public' else 'private' end || ' ' || coalesce(file_size_limit / 1048576, 0) || ' MB', '; ' order by id)
     from storage.buckets) as picture_storage;
