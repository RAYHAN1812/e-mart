-- Upgraded landing page builder: typed JSONB config column on landing_pages + storage access for marketing staff.
-- Existing landing pages default to '{}' and render cleanly with backwards-compatible fallbacks.
-- Rollback: alter table public.landing_pages drop column if exists config;
--           drop policy if exists "marketing manage landing media" on storage.objects;

alter table public.landing_pages
  add column if not exists config jsonb not null default '{}'::jsonb
  check (jsonb_typeof(config) = 'object');

do $outer$ begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'storage schema missing, skipping landing media storage policy';
    return;
  end if;

  drop policy if exists "marketing manage landing media" on storage.objects;
  execute $p$create policy "marketing manage landing media" on storage.objects for all to authenticated
    using (
      bucket_id = 'site-media'
      and name like 'landing-pages/%'
      and (public.has_permission('marketing.write') or public.has_permission('products.write'))
    )
    with check (
      bucket_id = 'site-media'
      and name like 'landing-pages/%'
      and (public.has_permission('marketing.write') or public.has_permission('products.write'))
    )$p$;
end $outer$;

notify pgrst, 'reload schema';
