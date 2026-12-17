-- Courier webhooks are retried, and every delivery used to add a history row because occurred_at was
-- the time of arrival. event_key is a hash of the status and the courier payload, so an identical
-- delivery is recognised and ignored. Existing rows keep a null key (nulls never collide).
alter table public.shipment_events add column if not exists event_key text;
create unique index if not exists shipment_events_event_key_key on public.shipment_events (shipment_id, event_key);
notify pgrst, 'reload schema';
