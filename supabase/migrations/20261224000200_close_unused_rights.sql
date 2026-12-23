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
