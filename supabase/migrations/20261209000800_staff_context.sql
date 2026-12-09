-- Returns the signed-in staff member's role and permissions in one call (null for non-staff).
create or replace function public.my_staff_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'role', r.key,
    'permissions', coalesce((select jsonb_agg(rp.permission_key order by rp.permission_key)
                             from public.role_permissions rp where rp.role_id = r.id), '[]'::jsonb)
  )
  from public.staff_members sm join public.roles r on r.id = sm.role_id
  where sm.user_id = auth.uid() and sm.active
$$;
revoke execute on function public.my_staff_context from public, anon;
grant execute on function public.my_staff_context to authenticated;
