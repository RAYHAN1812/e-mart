-- Courier booking visibility. Additive only: when a shipment was last checked with the courier,
-- and why a booking attempt failed (the row stays as status 'failed' so staff can retry).
alter table public.shipments add column if not exists last_synced_at timestamptz;
alter table public.shipments add column if not exists booking_error text;
