-- Admin operations: receive purchase orders, complete refunds, campaign report. Additive only.

create or replace function public.receive_purchase_order(p_po uuid)
returns public.purchase_orders
language plpgsql security definer set search_path = '' as $$
declare
  v_po public.purchase_orders;
  v_item record;
begin
  if not public.has_permission('inventory.write') then
    raise exception 'Not allowed to receive stock' using errcode = '42501';
  end if;
  select * into v_po from public.purchase_orders where id = p_po for update;
  if v_po.id is null then raise exception 'po_not_found' using errcode = 'P0002'; end if;
  if v_po.status in ('received', 'cancelled') then raise exception 'po_closed' using errcode = '22023'; end if;
  for v_item in
    select * from public.purchase_order_items where purchase_order_id = p_po and received_quantity < quantity
    order by variant_id for update
  loop
    perform public.apply_stock_movement(v_item.variant_id, 'purchase', v_item.quantity - v_item.received_quantity, 0,
      'purchase_order', p_po, v_po.number, v_item.unit_cost);
    update public.purchase_order_items set received_quantity = quantity where id = v_item.id;
  end loop;
  update public.purchase_orders set status = 'received' where id = p_po returning * into v_po;
  return v_po;
end $$;
revoke execute on function public.receive_purchase_order from public, anon;
grant execute on function public.receive_purchase_order to authenticated;

-- Marks a refund as paid back to the customer and updates the order's payment status.
create or replace function public.complete_refund(p_refund uuid, p_reference text default null)
returns public.refunds
language plpgsql security definer set search_path = '' as $$
declare
  v_refund public.refunds;
  v_order public.orders;
  v_total bigint;
begin
  if not public.has_permission('orders.refund') then
    raise exception 'Not allowed to complete refunds' using errcode = '42501';
  end if;
  select * into v_refund from public.refunds where id = p_refund for update;
  if v_refund.id is null then raise exception 'refund_not_found' using errcode = 'P0002'; end if;
  if v_refund.status = 'completed' then return v_refund; end if;
  select * into v_order from public.orders where id = v_refund.order_id for update;
  select coalesce(sum(amount), 0) + v_refund.amount into v_total
    from public.refunds where order_id = v_order.id and status = 'completed';
  if v_total > v_order.grand_total then raise exception 'refund_exceeds_total' using errcode = '22023'; end if;
  update public.refunds
     set status = 'completed', processed_at = now(), provider_refund_id = coalesce(nullif(trim(p_reference), ''), provider_refund_id)
   where id = p_refund returning * into v_refund;
  update public.orders
     set payment_status = case when v_total >= v_order.grand_total then 'refunded' else 'partially_refunded' end::public.payment_status
   where id = v_order.id;
  return v_refund;
end $$;
revoke execute on function public.complete_refund from public, anon;
grant execute on function public.complete_refund to authenticated;

-- Orders and revenue by campaign source, from the attribution saved on each order.
create or replace function public.admin_campaign_report(p_from date, p_to date)
returns table (source text, medium text, campaign text, landing text, orders bigint, delivered bigint, revenue bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_permission('marketing.read') or public.has_permission('reports.read')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  select coalesce(nullif(o.attribution ->> 'utm_source', ''), 'সরাসরি / অজানা'),
         coalesce(o.attribution ->> 'utm_medium', ''),
         coalesce(o.attribution ->> 'utm_campaign', ''),
         coalesce(o.attribution ->> 'source', 'checkout'),
         count(*),
         count(*) filter (where o.status = 'delivered'),
         coalesce(sum(o.grand_total) filter (where o.status not in ('cancelled', 'returned', 'refunded')), 0)::bigint
  from public.orders o
  where o.placed_at >= p_from::timestamptz and o.placed_at < (p_to + 1)::timestamptz
  group by 1, 2, 3, 4
  order by 5 desc
  limit 200;
end $$;
revoke execute on function public.admin_campaign_report from public, anon;
grant execute on function public.admin_campaign_report to authenticated;

-- Purchase order numbers: PO-YYMMDD-NNN.
create sequence if not exists public.purchase_order_seq;
grant usage on sequence public.purchase_order_seq to authenticated;

create or replace function public.next_purchase_order_number()
returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission('inventory.write') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return 'PO-' || to_char(now() at time zone 'Asia/Dhaka', 'YYMMDD') || '-'
    || lpad(nextval('public.purchase_order_seq')::text, 3, '0');
end $$;
revoke execute on function public.next_purchase_order_number from public, anon;
grant execute on function public.next_purchase_order_number to authenticated;

-- Staff with refund permission can mark a pending refund as failed.
create policy "update refunds" on public.refunds for update
  using (public.has_permission('orders.refund') and status in ('requested', 'processing'))
  with check (public.has_permission('orders.refund') and status in ('requested', 'processing', 'failed'));
