-- Catalog, inventory and purchasing. Money is integer paisa (bigint).
create type public.product_status as enum ('draft', 'active', 'archived');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  name_bn text,
  slug extensions.citext not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  image_path text,
  position integer not null default 0,
  is_active boolean not null default true,
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create index categories_parent_idx on public.categories (parent_id, position);
create trigger categories_touch before update on public.categories for each row execute function public.touch_updated_at();

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug extensions.citext not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  logo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger brands_touch before update on public.brands for each row execute function public.touch_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  name_bn text,
  slug extensions.citext not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid not null references public.categories (id) on delete restrict,
  brand_id uuid references public.brands (id) on delete set null,
  short_description text check (char_length(short_description) <= 500),
  description text,
  status public.product_status not null default 'draft',
  is_featured boolean not null default false,
  warranty text,
  delivery_note text,
  extra_delivery_fee bigint not null default 0 check (extra_delivery_fee >= 0),
  weight_grams integer check (weight_grams > 0),
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  rating_avg numeric(3, 2) not null default 0 check (rating_avg between 0 and 5),
  rating_count integer not null default 0 check (rating_count >= 0),
  sold_count integer not null default 0 check (sold_count >= 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(short_description, '')), 'B')
  ) stored
);
create index products_category_idx on public.products (category_id) where status = 'active';
create index products_brand_idx on public.products (brand_id) where status = 'active';
create index products_status_published_idx on public.products (status, published_at desc);
create index products_featured_idx on public.products (is_featured) where status = 'active' and is_featured;
create index products_search_idx on public.products using gin (search_vector);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();

-- Every product has at least one variant; simple products have one default variant.
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku extensions.citext not null unique check (char_length(sku) between 1 and 64),
  barcode text,
  title text not null default 'Default',
  options jsonb not null default '{}'::jsonb check (jsonb_typeof(options) = 'object'),
  price bigint not null check (price >= 0),
  compare_at_price bigint check (compare_at_price is null or compare_at_price > price),
  cost_price bigint check (cost_price >= 0),
  is_default boolean not null default false,
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id, position);
create unique index product_variants_one_default on public.product_variants (product_id) where is_default;
create trigger product_variants_touch before update on public.product_variants for each row execute function public.touch_updated_at();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  storage_path text not null,
  alt text not null default '',
  width integer check (width > 0),
  height integer check (height > 0),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, position);

create table public.product_videos (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  provider text not null check (provider in ('youtube', 'facebook', 'storage')),
  url text not null,
  title text,
  position integer not null default 0
);
create index product_videos_product_idx on public.product_videos (product_id, position);

create table public.product_specs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  group_name text not null default 'General',
  label text not null,
  value text not null,
  position integer not null default 0
);
create index product_specs_product_idx on public.product_specs (product_id, position);

create table public.product_relations (
  product_id uuid not null references public.products (id) on delete cascade,
  related_id uuid not null references public.products (id) on delete cascade,
  kind text not null check (kind in ('related', 'bought_together', 'upsell')),
  position integer not null default 0,
  primary key (product_id, related_id, kind),
  check (product_id <> related_id)
);

-- ---------------------------------------------------------------------------
-- Inventory: on_hand is physical stock; reserved is held by unshipped orders.
-- ---------------------------------------------------------------------------
create table public.inventory_levels (
  variant_id uuid primary key references public.product_variants (id) on delete cascade,
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  track_inventory boolean not null default true,
  updated_at timestamptz not null default now(),
  check (reserved <= on_hand or not track_inventory)
);
create index inventory_low_stock_idx on public.inventory_levels ((on_hand - reserved)) where track_inventory;
create trigger inventory_levels_touch before update on public.inventory_levels for each row execute function public.touch_updated_at();

create type public.stock_movement_reason as enum (
  'purchase', 'adjustment', 'order_reserved', 'order_released', 'order_shipped', 'return_restock', 'damage', 'initial'
);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  reason public.stock_movement_reason not null,
  on_hand_change integer not null default 0,
  reserved_change integer not null default 0,
  unit_cost bigint check (unit_cost >= 0),
  reference_type text,
  reference_id uuid,
  note text,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (on_hand_change <> 0 or reserved_change <> 0)
);
create index stock_movements_variant_idx on public.stock_movements (variant_id, created_at desc);
create index stock_movements_reference_idx on public.stock_movements (reference_type, reference_id);

-- Single entry point for stock changes so every change leaves a movement row.
create or replace function public.apply_stock_movement(
  p_variant_id uuid, p_reason public.stock_movement_reason, p_on_hand_change integer,
  p_reserved_change integer, p_reference_type text default null, p_reference_id uuid default null,
  p_note text default null, p_unit_cost bigint default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.inventory_levels (variant_id) values (p_variant_id) on conflict (variant_id) do nothing;
  update public.inventory_levels
     set on_hand = on_hand + p_on_hand_change, reserved = reserved + p_reserved_change
   where variant_id = p_variant_id;
  insert into public.stock_movements (variant_id, reason, on_hand_change, reserved_change, unit_cost, reference_type, reference_id, note, actor_id)
  values (p_variant_id, p_reason, p_on_hand_change, p_reserved_change, p_unit_cost, p_reference_type, p_reference_id, p_note, auth.uid());
end $$;
revoke execute on function public.apply_stock_movement from public, anon, authenticated;

-- Staff-facing wrapper with a permission check.
create or replace function public.adjust_stock(p_variant_id uuid, p_change integer, p_reason public.stock_movement_reason, p_note text default null, p_unit_cost bigint default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission('inventory.write') then
    raise exception 'Not allowed to change stock' using errcode = '42501';
  end if;
  if p_reason not in ('purchase', 'adjustment', 'damage', 'initial', 'return_restock') then
    raise exception 'Reason % is reserved for order processing', p_reason using errcode = '22023';
  end if;
  perform public.apply_stock_movement(p_variant_id, p_reason, p_change, 0, 'manual', null, p_note, p_unit_cost);
end $$;
revoke execute on function public.adjust_stock from public, anon;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  phone text,
  email extensions.citext,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger suppliers_touch before update on public.suppliers for each row execute function public.touch_updated_at();

create type public.purchase_order_status as enum ('draft', 'ordered', 'partially_received', 'received', 'cancelled');

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  status public.purchase_order_status not null default 'draft',
  expected_at date,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id, created_at desc);
create trigger purchase_orders_touch before update on public.purchase_orders for each row execute function public.touch_updated_at();

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  received_quantity integer not null default 0 check (received_quantity >= 0),
  unit_cost bigint not null check (unit_cost >= 0),
  check (received_quantity <= quantity)
);
create index purchase_order_items_po_idx on public.purchase_order_items (purchase_order_id);

create trigger products_audit after insert or update or delete on public.products for each row execute function public.audit_row();
create trigger product_variants_audit after insert or update or delete on public.product_variants for each row execute function public.audit_row();
create trigger categories_audit after insert or update or delete on public.categories for each row execute function public.audit_row();
