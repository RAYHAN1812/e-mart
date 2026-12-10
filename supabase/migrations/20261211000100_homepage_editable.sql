-- Every homepage section can be edited from Admin > Storefront content.
-- 1) "All products" and "Follow us" become normal sections you can rename, hide or move.
-- 2) Section texts (Why us, Newsletter, Follow us) live in homepage_sections.config.
-- 3) SVG files are no longer accepted in site media: an SVG can carry script.
-- Nothing is deleted.

alter table public.homepage_sections drop constraint if exists homepage_sections_kind_check;
alter table public.homepage_sections add constraint homepage_sections_kind_check check (kind in (
  'hero', 'categories', 'flash_sale', 'featured', 'best_sellers', 'new_arrivals', 'trending',
  'promo', 'recommended', 'testimonials', 'trust', 'newsletter', 'product_list', 'all_products', 'social'
));

-- The two sections that used to be fixed at the end keep their place there.
insert into public.homepage_sections (kind, title, position, is_active)
select k.kind, null, coalesce((select max(position) from public.homepage_sections), 0) + k.n, true
from (values ('all_products', 1), ('social', 2)) as k(kind, n)
where not exists (select 1 from public.homepage_sections s where s.kind = k.kind);

do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    update storage.buckets
       set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
     where id = 'site-media';
  end if;
end $$;
