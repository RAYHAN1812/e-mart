-- Development only: sample orders spread over the last 14 days so the admin has something to show.
-- Every customer is named "Sample customer"; none of this is real business data.
set role service_role;
do $$
declare
  v_variants uuid[] := array(select v.id from public.product_variants v join public.products p on p.id = v.product_id
                             join public.inventory_levels il on il.variant_id = v.id where p.status = 'active' and il.on_hand > 20);
  v_areas text[] := array['dhanmondi', 'mirpur', 'uttara', 'savar', 'gazipur'];
  v_districts text[] := array['Dhaka', 'Dhaka', 'Dhaka', 'Dhaka', 'Gazipur'];
  v_out jsonb;
  v_id uuid;
  v_k int;
  v_steps text[] := array['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
  v_target int;
begin
  perform setseed(0.42);
  for i in 1..48 loop
    v_k := 1 + floor(random() * 5)::int;
    v_out := public.place_order(jsonb_build_object(
      'customer', jsonb_build_object('name', 'Sample customer ' || i, 'phone', '0171' || lpad((1000000 + i)::text, 7, '0')),
      'address', jsonb_build_object('division', 'Dhaka', 'district', v_districts[v_k], 'area', v_areas[v_k], 'address_line', 'House ' || i || ', Road ' || (i % 12 + 1)),
      'payment_method', 'cod',
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_variants[1 + floor(random() * array_length(v_variants, 1))::int], 'quantity', 1 + floor(random() * 2)::int))
    ));
    v_id := (v_out ->> 'order_id')::uuid;
    -- Older orders have moved further along; a few were cancelled.
    v_target := case when i > 42 then 0 when random() < 0.08 then -1 else least(6, 1 + floor((48 - i) / 6.0)::int) end;
    if v_target = -1 then
      perform public.set_order_status(v_id, 'cancelled', 'Sample: customer cancelled');
    else
      for s in 1..v_target loop perform public.set_order_status(v_id, v_steps[s]::public.order_status, null); end loop;
    end if;
    update public.orders set placed_at = now() - make_interval(days => (48 - i) * 14 / 48, hours => floor(random() * 10)::int) where id = v_id;
  end loop;
end $$;
reset role;
