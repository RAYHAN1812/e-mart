-- Staff management helpers. Emails live in auth.users, which the API can't read, so these
-- SECURITY DEFINER functions expose only what a staff manager needs.
create or replace function public.admin_staff_list()
returns table (user_id uuid, email text, full_name text, role_key text, role_name text, role_rank smallint, active boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, p.full_name, r.key, r.name, r.rank, s.active, s.created_at
  from public.staff_members s
  join auth.users u on u.id = s.user_id
  join public.roles r on r.id = s.role_id
  left join public.profiles p on p.id = s.user_id
  where public.has_permission('staff.manage')
  order by r.rank desc, u.email
$$;

-- Returns the account id for an email, or null. Only staff managers can look accounts up.
create or replace function public.admin_find_user(p_email text)
returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u where public.has_permission('staff.manage') and lower(u.email) = lower(trim(p_email))
$$;

revoke execute on function public.admin_staff_list, public.admin_find_user from public, anon;
grant execute on function public.admin_staff_list, public.admin_find_user to authenticated;
