-- Unfinished checkouts are removed a few days after their last change (the owner chose five).
-- Adds one function and changes no data itself; the shop calls it once a day (src/app/api/cleanup).
-- Rollback: drop function public.purge_unfinished_checkouts(integer);

create or replace function public.purge_unfinished_checkouts(p_days integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_gone text[];
  -- The change log copies every deleted row. It keeps that a checkout was removed and when, not whose it was.
  v_personal constant text[] := array['customer_name', 'phone', 'email', 'division', 'district', 'area',
    'address_line', 'note', 'staff_note', 'attribution', 'verification'];
begin
  if p_days is null or p_days < 1 then
    raise exception 'purge_unfinished_checkouts: at least one day';
  end if;
  -- Only checkouts nobody submitted. Held, approved, rejected and ordered ones stay, and so does every order.
  with gone as (
    delete from public.checkout_drafts
     where status in ('open', 'dismissed') and order_id is null and held_at is null
       and updated_at < now() - make_interval(days => p_days)
    returning id
  )
  select coalesce(array_agg(id::text), '{}') into v_gone from gone;
  update public.audit_logs
     set old_data = old_data - v_personal, new_data = new_data - v_personal
   where table_name = 'checkout_drafts' and record_id = any (v_gone);
  return cardinality(v_gone);
end $$;

revoke all on function public.purge_unfinished_checkouts(integer) from public, anon, authenticated;
grant execute on function public.purge_unfinished_checkouts(integer) to service_role;
