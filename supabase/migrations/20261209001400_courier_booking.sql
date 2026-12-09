-- Courier booking. Additive only: one live courier booking per order, so a double click or two
-- staff members booking at once can't create two consignments.
create unique index if not exists shipments_one_live_per_order
  on public.shipments (order_id)
  where courier <> 'manual' and status not in ('cancelled', 'failed', 'returned');

create index if not exists shipments_consignment_idx on public.shipments (courier, consignment_id);
