-- The "Delete permanently" button on the order page.
-- Adds one function and changes no data itself. An order is only removed when staff press the button and confirm.
-- Rollback: drop function public.delete_order(uuid);

/*
  delete_order: removes one order and everything that belongs to it, all or nothing. Returns the order's number.
    - needs orders.write, the same right as cancelling;
    - refuses while a parcel is with a courier or the goods are on their way;
    - an order that is still open is cancelled first, so held stock, flash sale places and the coupon use go back;
    - a delivered order leaves the customer's and the product's sales counters; its stock stays sold;
    - the orders_audit trigger records who deleted it, when, and the order as it was;
    - numbers come from order_number_seq, which only counts up, so the number is never given again.
*/
create or replace function public.delete_order(p_order_id uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if not public.has_permission('orders.write') then
    raise exception 'Not allowed to delete orders' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'order_not_found' using errcode = 'P0002'; end if;

  if exists (
    select 1 from public.shipments s
    where s.order_id = p_order_id
      and regexp_replace(lower(s.status), '[^a-z]+', '-', 'g')
        not in ('cancelled', 'cancel', 'pickup-cancelled', 'failed', 'returned')
  ) then
    raise exception 'order_has_parcel' using errcode = '55000';
  end if;
  if v_order.status in ('shipped', 'out_for_delivery') then
    raise exception 'order_is_shipped' using errcode = '55000';
  end if;

  if v_order.status in ('pending', 'confirmed', 'processing', 'packed') then
    perform public.set_order_status(p_order_id, 'cancelled', 'Deleted permanently');
  end if;

  if v_order.status = 'delivered' then
    update public.products p set sold_count = greatest(p.sold_count - i.quantity, 0)
    from (
      select product_id, sum(quantity)::integer as quantity from public.order_items
      where order_id = p_order_id and product_id is not null group by product_id
    ) i
    where p.id = i.product_id;
  end if;

  -- Not yet given back only when the order was delivered or returned.
  if exists (select 1 from public.coupon_redemptions where order_id = p_order_id and not voided) then
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = v_order.coupon_id;
  end if;

  delete from public.customer_cancellations where order_id = p_order_id;
  delete from public.checkout_drafts where order_id = p_order_id;
  delete from public.notifications where related_type = 'order' and related_id = p_order_id;
  delete from public.payment_events where payment_id in (select id from public.payments where order_id = p_order_id);
  delete from public.refunds where order_id = p_order_id;
  delete from public.payments where order_id = p_order_id;
  delete from public.shipments where order_id = p_order_id; -- with shipment_events
  -- With order_items, order_status_history, order_notes, order_verifications and coupon_redemptions.
  delete from public.orders where id = p_order_id;

  update public.customers c set
    order_count = greatest(c.order_count - 1, 0),
    delivered_count = greatest(c.delivered_count - (v_order.status = 'delivered')::integer, 0),
    total_spent = greatest(c.total_spent - case when v_order.status = 'delivered' then v_order.grand_total else 0 end, 0),
    first_order_at = (select min(o.placed_at) from public.orders o where o.customer_id = c.id),
    last_order_at = (select max(o.placed_at) from public.orders o where o.customer_id = c.id)
  where c.id = v_order.customer_id;

  return v_order.number;
end $$;

revoke all on function public.delete_order(uuid) from public, anon;
grant execute on function public.delete_order(uuid) to authenticated;
