-- Customers, carts, delivery, promotions, orders, payments and shipments.

-- ---------------------------------------------------------------------------
-- Customers and addresses. Guests become customers keyed by phone number.
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  phone text not null unique check (phone ~ '^01[3-9][0-9]{8}$'),
  email extensions.citext,
  order_count integer not null default 0 check (order_count >= 0),
  delivered_count integer not null default 0 check (delivered_count >= 0),
  total_spent bigint not null default 0 check (total_spent >= 0),
  first_order_at timestamptz,
  last_order_at timestamptz,
  is_blocked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_email_idx on public.customers (email);
create index customers_last_order_idx on public.customers (last_order_at desc);
create trigger customers_touch before update on public.customers for each row execute function public.touch_updated_at();

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  kind text not null default 'note' check (kind in ('note', 'support')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index customer_notes_customer_idx on public.customer_notes (customer_id, created_at desc);

create table public.customer_segments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  rules jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Delivery zones: admin-configurable fees, thresholds and estimates.
-- ---------------------------------------------------------------------------
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name text not null,
  base_fee bigint not null check (base_fee >= 0),
  free_shipping_threshold bigint check (free_shipping_threshold > 0),
  min_days smallint not null check (min_days >= 0),
  max_days smallint not null,
  is_default boolean not null default false,
  is_active boolean not null default true,
  position integer not null default 0,
  updated_at timestamptz not null default now(),
  check (max_days >= min_days)
);
create unique index delivery_zones_one_default on public.delivery_zones (is_default) where is_default;
create trigger delivery_zones_touch before update on public.delivery_zones for each row execute function public.touch_updated_at();

-- Area overrides: a district-wide row has area = '' ; a specific area row wins over it.
create table public.delivery_areas (
  id uuid primary key default gen_random_uuid(),
  division text not null,
  district text not null,
  area text not null default '',
  zone_id uuid not null references public.delivery_zones (id) on delete cascade,
  unique (district, area)
);
create index delivery_areas_zone_idx on public.delivery_areas (zone_id);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null check (phone ~ '^01[3-9][0-9]{8}$'),
  division text not null,
  district text not null,
  area text not null,
  address_line text not null check (char_length(address_line) between 5 and 300),
  postcode text check (postcode ~ '^[0-9]{4}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_customer_idx on public.addresses (customer_id);
create unique index addresses_one_default on public.addresses (customer_id) where is_default;

-- ---------------------------------------------------------------------------
-- Carts, wishlists and recently viewed
-- ---------------------------------------------------------------------------
create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  guest_token_hash text unique,
  status text not null default 'active' check (status in ('active', 'converted', 'abandoned', 'merged')),
  coupon_code extensions.citext,
  contact_phone text,
  contact_email extensions.citext,
  recovery_consent boolean not null default false,
  reminder_count smallint not null default 0,
  last_reminded_at timestamptz,
  last_activity_at timestamptz not null default now(),
  converted_order_id uuid,
  created_at timestamptz not null default now(),
  check (user_id is not null or guest_token_hash is not null)
);
create unique index carts_one_active_per_user on public.carts (user_id) where status = 'active' and user_id is not null;
create index carts_abandoned_idx on public.carts (last_activity_at) where status = 'active';

create table public.cart_items (
  cart_id uuid not null references public.carts (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 99),
  added_at timestamptz not null default now(),
  primary key (cart_id, variant_id)
);

create table public.wishlists (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.recently_viewed (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index recently_viewed_user_idx on public.recently_viewed (user_id, viewed_at desc);

-- ---------------------------------------------------------------------------
-- Flash sales and coupons
-- ---------------------------------------------------------------------------
create table public.flash_sales (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index flash_sales_window_idx on public.flash_sales (starts_at, ends_at) where is_active;

create table public.flash_sale_items (
  flash_sale_id uuid not null references public.flash_sales (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  sale_price bigint not null check (sale_price >= 0),
  quantity_limit integer check (quantity_limit > 0),
  sold_quantity integer not null default 0 check (sold_quantity >= 0),
  primary key (flash_sale_id, variant_id)
);
create index flash_sale_items_variant_idx on public.flash_sale_items (variant_id);

create type public.coupon_kind as enum ('percent', 'fixed', 'free_shipping');

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code extensions.citext not null unique check (code ~* '^[A-Z0-9_-]{3,32}$'),
  description text,
  kind public.coupon_kind not null,
  value bigint not null default 0 check (value >= 0),
  max_discount bigint check (max_discount > 0),
  min_subtotal bigint not null default 0 check (min_subtotal >= 0),
  category_ids uuid[] not null default '{}',
  first_order_only boolean not null default false,
  usage_limit integer check (usage_limit > 0),
  per_customer_limit integer not null default 1 check (per_customer_limit > 0),
  used_count integer not null default 0 check (used_count >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'percent' or value between 1 and 100),
  check (kind <> 'fixed' or value > 0),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create trigger coupons_touch before update on public.coupons for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create type public.order_status as enum (
  'pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'
);
create type public.payment_method as enum ('cod', 'sslcommerz', 'bkash', 'nagad', 'rocket');
create type public.payment_status as enum ('unpaid', 'pending', 'paid', 'partially_refunded', 'refunded', 'failed');

create table public.order_counters (
  day date primary key,
  last_value integer not null default 0
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  customer_id uuid not null references public.customers (id) on delete restrict,
  user_id uuid references auth.users (id) on delete set null,
  status public.order_status not null default 'pending',
  payment_method public.payment_method not null,
  payment_status public.payment_status not null default 'unpaid',
  customer_name text not null,
  phone text not null check (phone ~ '^01[3-9][0-9]{8}$'),
  email extensions.citext,
  division text not null,
  district text not null,
  area text not null,
  address_line text not null,
  postcode text,
  delivery_zone_id uuid not null references public.delivery_zones (id) on delete restrict,
  delivery_min_days smallint not null,
  delivery_max_days smallint not null,
  subtotal bigint not null check (subtotal >= 0),
  discount_total bigint not null default 0 check (discount_total >= 0),
  delivery_fee bigint not null default 0 check (delivery_fee >= 0),
  tax_total bigint not null default 0 check (tax_total >= 0),
  tax_included boolean not null default true,
  grand_total bigint not null check (grand_total >= 0),
  coupon_id uuid references public.coupons (id) on delete set null,
  coupon_code extensions.citext,
  customer_note text check (char_length(customer_note) <= 1000),
  tracking_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  attribution jsonb not null default '{}'::jsonb,
  placed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  updated_at timestamptz not null default now(),
  check (discount_total <= subtotal),
  check (grand_total = subtotal - discount_total + delivery_fee + case when tax_included then 0 else tax_total end)
);
create index orders_customer_idx on public.orders (customer_id, placed_at desc);
create index orders_user_idx on public.orders (user_id, placed_at desc);
create index orders_status_idx on public.orders (status, placed_at desc);
create index orders_placed_idx on public.orders (placed_at desc);
create index orders_phone_idx on public.orders (phone);
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name text not null,
  variant_title text not null,
  sku text not null,
  image_path text,
  unit_price bigint not null check (unit_price >= 0),
  unit_cost bigint check (unit_cost >= 0),
  quantity integer not null check (quantity > 0),
  line_total bigint not null,
  discount_allocated bigint not null default 0 check (discount_allocated >= 0),
  flash_sale_id uuid references public.flash_sales (id) on delete set null,
  check (line_total = unit_price * quantity),
  check (discount_allocated <= line_total)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_variant_idx on public.order_items (variant_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  note text,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table public.order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index order_notes_order_idx on public.order_notes (order_id, created_at);

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete cascade,
  order_id uuid not null unique references public.orders (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  discount bigint not null check (discount >= 0),
  voided boolean not null default false,
  created_at timestamptz not null default now()
);
create index coupon_redemptions_coupon_customer_idx on public.coupon_redemptions (coupon_id, customer_id) where not voided;

-- ---------------------------------------------------------------------------
-- Payments, refunds and shipments
-- ---------------------------------------------------------------------------
create type public.payment_attempt_status as enum ('initiated', 'pending', 'succeeded', 'failed', 'cancelled', 'refunded');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  provider public.payment_method not null,
  amount bigint not null check (amount > 0),
  status public.payment_attempt_status not null default 'initiated',
  provider_payment_id text,
  provider_reference text,
  idempotency_key text not null unique,
  validated_at timestamptz,
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);
create index payments_order_idx on public.payments (order_id);
create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();

create table public.payment_events (
  id bigint generated always as identity primary key,
  payment_id uuid references public.payments (id) on delete set null,
  provider public.payment_method not null,
  event_type text not null,
  dedupe_key text not null unique,
  signature_valid boolean,
  payload jsonb not null,
  received_at timestamptz not null default now()
);
create index payment_events_payment_idx on public.payment_events (payment_id);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  payment_id uuid references public.payments (id) on delete set null,
  amount bigint not null check (amount > 0),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'processing', 'completed', 'failed')),
  provider_refund_id text,
  requested_by uuid references auth.users (id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
create index refunds_order_idx on public.refunds (order_id);

create type public.courier as enum ('steadfast', 'pathao', 'redx', 'manual');

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  courier public.courier not null,
  consignment_id text,
  tracking_code text,
  tracking_url text,
  status text not null default 'booked',
  cod_amount bigint not null default 0 check (cod_amount >= 0),
  courier_charge bigint check (courier_charge >= 0),
  raw jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  booked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (courier, consignment_id)
);
create index shipments_order_idx on public.shipments (order_id);
create trigger shipments_touch before update on public.shipments for each row execute function public.touch_updated_at();

create table public.shipment_events (
  id bigint generated always as identity primary key,
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  status text not null,
  description text,
  occurred_at timestamptz not null,
  raw jsonb not null default '{}'::jsonb,
  unique (shipment_id, status, occurred_at)
);

create trigger orders_audit after update or delete on public.orders for each row execute function public.audit_row();
create trigger coupons_audit after insert or update or delete on public.coupons for each row execute function public.audit_row();
create trigger delivery_zones_audit after insert or update or delete on public.delivery_zones for each row execute function public.audit_row();
create trigger refunds_audit after insert or update or delete on public.refunds for each row execute function public.audit_row();

-- Functions run with an empty search_path, where citext operators are not visible, so they match on lower(code).
create unique index coupons_code_lower_idx on public.coupons (lower(code::text));
