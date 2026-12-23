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
create policy "read landing drafts" on public.landing_page_drafts for select to authenticated
  using (public.has_permission('marketing.read'));
create policy "write landing drafts" on public.landing_page_drafts for all to authenticated
  using (public.has_permission('marketing.write'))
  with check (public.has_permission('marketing.write') and updated_by = auth.uid());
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
