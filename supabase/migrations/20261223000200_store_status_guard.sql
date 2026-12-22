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
