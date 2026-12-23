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
