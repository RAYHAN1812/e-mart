-- Whole-shop dashboard totals. Sales exclude cancelled and refunded orders (same rule as admin_dashboard).
-- Each order is counted once, in exactly one status bucket.
create or replace function public.admin_dashboard_totals()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_money boolean := public.has_permission('reports.read');
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_from timestamptz := (v_today::timestamp at time zone 'Asia/Dhaka');
begin
  if not (public.has_permission('orders.read') or v_money) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'money', v_money,
    'products', (select count(*) from public.products),
    'customers', (select count(*) from public.customers),
    'orders', (select count(*) from public.orders),
    'today_orders', (select count(*) from public.orders where placed_at >= v_from),
    'today_sales', case when v_money then (select coalesce(sum(grand_total), 0) from public.orders where placed_at >= v_from and status not in ('cancelled', 'refunded')) end,
    'total_sales', case when v_money then (select coalesce(sum(grand_total), 0) from public.orders where status not in ('cancelled', 'refunded')) end,
    'pending', (select count(*) from public.orders where status = 'pending'),
    'processing', (select count(*) from public.orders where status in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery')),
    'completed', (select count(*) from public.orders where status = 'delivered'),
    'cancelled', (select count(*) from public.orders where status = 'cancelled'),
    'other', (select count(*) from public.orders where status in ('returned', 'refunded'))
  );
end $$;
revoke execute on function public.admin_dashboard_totals from public, anon;
grant execute on function public.admin_dashboard_totals to authenticated;
