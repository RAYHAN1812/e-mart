-- Checkout delivery-history verification. Additive only; nothing here changes how orders are placed until an admin turns it on.

-- 1. Held checkouts reuse the incomplete-orders table (checkout_drafts). New statuses and the fields needed to
--    create the exact order later.
alter table public.checkout_drafts drop constraint if exists checkout_drafts_status_check;
alter table public.checkout_drafts
  add constraint checkout_drafts_status_check
  check (status in ('open', 'converted', 'recovered', 'dismissed', 'held', 'approved', 'rejected'));
alter table public.checkout_drafts
  add column if not exists checkout_key uuid,
  add column if not exists payment_method text check (payment_method is null or char_length(payment_method) <= 20),
  add column if not exists coupon_code text check (coupon_code is null or char_length(coupon_code) <= 32),
  add column if not exists expected_total bigint check (expected_total is null or expected_total >= 0),
  add column if not exists quote jsonb,
  add column if not exists verification jsonb,
  add column if not exists hold_reason text check (hold_reason is null or char_length(hold_reason) <= 600),
  add column if not exists held_at timestamptz,
  add column if not exists reviewed_at timestamptz;
-- One held record per checkout attempt, whatever happens with repeated submits.
create unique index if not exists checkout_drafts_checkout_key_idx
  on public.checkout_drafts (checkout_key) where checkout_key is not null;

-- Audit only what staff decide: status changes (held, approved, rejected, dismissed) and deletions. Shoppers' drafts are
-- re-saved every time they pause typing, and auditing each save would flood the log with copies of their personal details.
drop trigger if exists checkout_drafts_audit on public.checkout_drafts;
drop trigger if exists checkout_drafts_audit_delete on public.checkout_drafts;
create trigger checkout_drafts_audit after update on public.checkout_drafts
  for each row when (old.status is distinct from new.status) execute function public.audit_row();
create trigger checkout_drafts_audit_delete after delete on public.checkout_drafts
  for each row execute function public.audit_row();

-- 2. The verification result kept with each normal order. A separate staff-only table, so it can never be returned
--    by any customer-facing read of the orders table.
create table if not exists public.order_verifications (
  order_id uuid primary key references public.orders (id) on delete cascade,
  verification jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.order_verifications enable row level security;
create policy "staff read order verifications" on public.order_verifications
  for select using (public.has_permission('orders.write'));
-- No other policy: the server writes with the service role.

-- 3. Default settings row: off, so behaviour is unchanged until an admin enables it.
insert into public.settings (key, value)
values ('checkout.verification', '{"enabled": false}'::jsonb)
on conflict (key) do nothing;
