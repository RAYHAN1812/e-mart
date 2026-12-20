-- 1. Sequential customer-facing order numbers: new orders get 10001, 10002, ... from a sequence.
--    The unique text column orders.number is kept (old SM-YYMMDD-NNNNN numbers stay valid); the UI shows "#" + number.
create sequence if not exists public.order_number_seq start 10001 minvalue 10001;

do $$
declare
  d text;
  patched text;
  old_line constant text := $q$v_number := v_prefix || '-' || to_char(v_day, 'YYMMDD') || '-' || lpad(v_seq::text, 5, '0');$q$;
begin
  select pg_get_functiondef('public.place_order(jsonb)'::regprocedure) into d;
  if position(old_line in d) = 0 then
    if position('order_number_seq' in d) > 0 then return; end if; -- already patched
    raise exception 'place_order has an unexpected body; not patched';
  end if;
  patched := replace(d, old_line, $q$v_number := nextval('public.order_number_seq')::text;$q$);
  execute patched;
end $$;

-- 2. Short numeric product tracking id (101..999) for analytics. The uuid stays the primary key.
create sequence if not exists public.product_public_id_seq start 101 minvalue 101 maxvalue 999 no cycle;
alter table public.products add column if not exists public_id smallint;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_public_id_range') then
    alter table public.products add constraint products_public_id_range check (public_id between 101 and 999);
  end if;
end $$;
create unique index if not exists products_public_id_key on public.products (public_id);

create or replace function public.assign_product_public_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.public_id is null then
    begin
      new.public_id := nextval('public.product_public_id_seq');
    exception when sequence_generator_limit_exceeded then
      raise exception 'product_tracking_ids_exhausted: all 101-999 tracking ids are used' using errcode = '54000';
    end;
  end if;
  return new;
end $$;
drop trigger if exists products_assign_public_id on public.products;
create trigger products_assign_public_id before insert on public.products
  for each row execute function public.assign_product_public_id();
-- A tracking id never changes once set.
create or replace function public.keep_product_public_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.public_id is not null and new.public_id is distinct from old.public_id then
    new.public_id := old.public_id;
  end if;
  return new;
end $$;
drop trigger if exists products_keep_public_id on public.products;
create trigger products_keep_public_id before update on public.products
  for each row execute function public.keep_product_public_id();

update public.products p set public_id = nextval('public.product_public_id_seq')
from (select id from public.products where public_id is null order by created_at, id) s
where p.id = s.id;

-- 3. Customer cancellation history, kept by phone number and never overwritten.
create table if not exists public.customer_cancellations (
  id bigint generated always as identity primary key,
  history_id bigint unique references public.order_status_history (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  order_number text not null,
  phone text not null,
  customer_name text,
  reason text,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancelled_at timestamptz not null default now()
);
create index if not exists customer_cancellations_phone_idx on public.customer_cancellations (phone, cancelled_at desc);
alter table public.customer_cancellations enable row level security;
drop policy if exists "staff read cancellations" on public.customer_cancellations;
create policy "staff read cancellations" on public.customer_cancellations for select
  using (public.has_permission('orders.read'));

create or replace function public.record_cancellation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  if new.to_status = 'cancelled' then
    select number, phone, customer_name into o from public.orders where id = new.order_id;
    if o.number is not null then
      insert into public.customer_cancellations (history_id, order_id, order_number, phone, customer_name, reason, cancelled_by, cancelled_at)
      values (new.id, new.order_id, o.number, o.phone, o.customer_name, nullif(trim(new.note), ''), new.actor_id, new.created_at)
      on conflict (history_id) do nothing;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists order_status_history_cancellation on public.order_status_history;
create trigger order_status_history_cancellation after insert on public.order_status_history
  for each row execute function public.record_cancellation();

insert into public.customer_cancellations (history_id, order_id, order_number, phone, customer_name, reason, cancelled_by, cancelled_at)
select h.id, h.order_id, o.number, o.phone, o.customer_name, nullif(trim(h.note), ''), h.actor_id, h.created_at
from public.order_status_history h join public.orders o on o.id = h.order_id
where h.to_status = 'cancelled'
on conflict (history_id) do nothing;
