-- Keeps every store's owner account safe: the last active Super Admin cannot be removed, switched off or given another
-- role, whoever tries it (a colleague, a mistaken edit, or the deletion of the sign-in account). The Super Admin role
-- itself cannot be deleted, renamed, lowered in rank or stripped of permissions either.
-- Changes no stored data. Existing staff are untouched; only later changes are checked. Safe to run again.
-- Rollback: drop trigger staff_members_keep_super_admin on public.staff_members;
--           drop trigger roles_keep_super_admin on public.roles;
--           drop trigger role_permissions_keep_super_admin on public.role_permissions;
--           drop trigger role_permissions_keep_super_admin_update on public.role_permissions;
--           drop trigger roles_no_truncate on public.roles; drop trigger role_permissions_no_truncate on public.role_permissions;
--           drop trigger staff_members_no_truncate on public.staff_members;
--           drop function public.keep_one_super_admin(), public.keep_super_admin_role(), public.keep_super_admin_permissions(),
--             public.no_truncate_without_override();
-- The database owner can override the guard on purpose, in one SQL-editor transaction only:
--   begin; set local app.allow_last_super_admin_change = 'on'; ...your change...; commit;
-- Nobody signed in through the website can: the override only works for the `postgres` login.

create or replace function public.super_admin_override() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(current_setting('app.allow_last_super_admin_change', true), '') = 'on'
    and session_user = 'postgres'
$$;

-- After the whole statement (so a change to several rows is judged as one): was an active Super Admin removed, and is
-- none left? A store that never had one (before its first owner is created) is not blocked.
create or replace function public.keep_one_super_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_super smallint;
begin
  if public.super_admin_override() then
    return null;
  end if;
  select id into v_super from public.roles where key = 'super_admin';
  if v_super is null or old.role_id is distinct from v_super or not old.active then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.active and new.role_id = v_super then
    return null;
  end if;
  -- Two people removed at the same moment must not both pass: the second waits here and then sees the first.
  perform pg_advisory_xact_lock(hashtext('keep_one_super_admin'));
  if not exists (select 1 from public.staff_members where role_id = v_super and active) then
    raise exception 'The store must keep one active Super Admin. Make someone else a Super Admin first.'
      using errcode = 'P0001', hint = 'last_super_admin';
  end if;
  return null;
end $$;

drop trigger if exists staff_members_keep_super_admin on public.staff_members;
create constraint trigger staff_members_keep_super_admin after update or delete on public.staff_members
  deferrable initially immediate for each row execute function public.keep_one_super_admin();

create or replace function public.keep_super_admin_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.super_admin_override() or old.key <> 'super_admin' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' or new.key <> 'super_admin' or new.rank <> 100 then
    raise exception 'The Super Admin role cannot be deleted, renamed or lowered.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists roles_keep_super_admin on public.roles;
create trigger roles_keep_super_admin before update or delete on public.roles
  for each row execute function public.keep_super_admin_role();

create or replace function public.keep_super_admin_permissions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.super_admin_override() then
    return old;
  end if;
  if exists (select 1 from public.roles r where r.id = old.role_id and r.key = 'super_admin') then
    raise exception 'The Super Admin role keeps every permission.' using errcode = 'P0001';
  end if;
  return old;
end $$;

drop trigger if exists role_permissions_keep_super_admin on public.role_permissions;
create trigger role_permissions_keep_super_admin before delete on public.role_permissions
  for each row execute function public.keep_super_admin_permissions();

-- A permission row of the Super Admin role cannot be moved to another role or another permission either (that would
-- strip it just as a delete does). Adding permissions to Super Admin stays possible, which later updates need.
create or replace function public.keep_super_admin_permissions_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.super_admin_override() then
    return new;
  end if;
  if (new.role_id is distinct from old.role_id or new.permission_key is distinct from old.permission_key)
    and exists (select 1 from public.roles r where r.id = old.role_id and r.key = 'super_admin') then
    raise exception 'The Super Admin role keeps every permission.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists role_permissions_keep_super_admin_update on public.role_permissions;
create trigger role_permissions_keep_super_admin_update before update on public.role_permissions
  for each row execute function public.keep_super_admin_permissions_update();

-- TRUNCATE skips row triggers, so emptying these tables is refused as well (except with the override).
create or replace function public.no_truncate_without_override() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.super_admin_override() then
    return null;
  end if;
  raise exception 'Staff, roles and role permissions cannot be emptied: the store must keep its Super Admin.'
    using errcode = 'P0001';
end $$;

drop trigger if exists staff_members_no_truncate on public.staff_members;
create trigger staff_members_no_truncate before truncate on public.staff_members
  for each statement execute function public.no_truncate_without_override();
drop trigger if exists roles_no_truncate on public.roles;
create trigger roles_no_truncate before truncate on public.roles
  for each statement execute function public.no_truncate_without_override();
drop trigger if exists role_permissions_no_truncate on public.role_permissions;
create trigger role_permissions_no_truncate before truncate on public.role_permissions
  for each statement execute function public.no_truncate_without_override();
