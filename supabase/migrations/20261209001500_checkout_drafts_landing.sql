-- Checkout hardening, incomplete orders (checkout drafts) and product landing pages. Additive only.

-- 1. One order per checkout attempt: the browser sends a random checkout key with each submit.
create unique index if not exists orders_checkout_key_idx
  on public.orders ((attribution ->> 'checkout_key'))
  where attribution ? 'checkout_key';

-- 2. No district, no zone: the shop never falls back to a fee before the shopper chooses a district.
create or replace function public.resolve_delivery_zone(p_district text, p_area text)
returns public.delivery_zones
language sql stable security definer set search_path = '' as $$
  select z from (
    select z, 0 as pri, (a.area = '') as broad
    from public.delivery_areas a join public.delivery_zones z on z.id = a.zone_id
    where z.is_active and lower(a.district) = lower(trim(p_district)) and a.area in (lower(trim(coalesce(p_area, ''))), '')
    union all
    select z, 1, true from public.delivery_zones z where z.is_default and z.is_active
  ) s
  where coalesce(trim(p_district), '') <> ''
  order by pri, broad limit 1
$$;

-- 3. Incomplete orders: what a shopper typed at checkout before leaving. Written only by the server.
create table if not exists public.checkout_drafts (
  id uuid primary key default gen_random_uuid(),
  session_key uuid not null unique,
  source text not null default 'checkout' check (char_length(source) <= 120),
  customer_name text check (char_length(customer_name) <= 120),
  phone text check (char_length(phone) <= 20),
  email text check (char_length(email) <= 200),
  division text check (char_length(division) <= 60),
  district text check (char_length(district) <= 60),
  area text check (char_length(area) <= 120),
  address_line text check (char_length(address_line) <= 300),
  note text check (char_length(note) <= 1000),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  subtotal bigint not null default 0 check (subtotal >= 0),
  attribution jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'converted', 'recovered', 'dismissed')),
  order_id uuid references public.orders (id) on delete set null,
  staff_note text check (char_length(staff_note) <= 1000),
  handled_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists checkout_drafts_open_idx on public.checkout_drafts (status, updated_at desc);
create index if not exists checkout_drafts_phone_idx on public.checkout_drafts (phone);
create trigger checkout_drafts_touch before update on public.checkout_drafts
  for each row execute function public.touch_updated_at();

alter table public.checkout_drafts enable row level security;
create policy "staff read drafts" on public.checkout_drafts for select using (public.has_permission('orders.read'));
create policy "staff update drafts" on public.checkout_drafts for update
  using (public.has_permission('orders.write')) with check (public.has_permission('orders.write'));
-- No insert or delete policy: the storefront writes through the server with the service role.

-- When an order is placed, close the open drafts for that phone number.
create or replace function public.close_drafts_for_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.checkout_drafts
     set status = 'converted', order_id = new.id
   where status = 'open'
     and (phone = new.phone or session_key::text = new.attribution ->> 'draft_key');
  return new;
end $$;
create trigger orders_close_drafts after insert on public.orders
  for each row execute function public.close_drafts_for_order();

-- 4. Product landing pages for ads: one long page per product with an order form.
create table if not exists public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 2 and 120),
  headline text not null check (char_length(headline) between 2 and 200),
  subheadline text check (char_length(subheadline) <= 400),
  hero_image_path text,
  video_url text check (video_url is null or video_url ~ '^https://'),
  benefits jsonb not null default '[]'::jsonb check (jsonb_typeof(benefits) = 'array'),
  faqs jsonb not null default '[]'::jsonb check (jsonb_typeof(faqs) = 'array'),
  offer_text text check (char_length(offer_text) <= 200),
  offer_ends_at timestamptz,
  cta_label text not null default 'অর্ডার করুন' check (char_length(cta_label) <= 40),
  show_reviews boolean not null default true,
  is_published boolean not null default false,
  view_count bigint not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists landing_pages_product_idx on public.landing_pages (product_id);
create trigger landing_pages_touch before update on public.landing_pages
  for each row execute function public.touch_updated_at();

alter table public.landing_pages enable row level security;
create policy "read published landing pages" on public.landing_pages for select
  using (is_published or public.has_permission('marketing.read') or public.has_permission('products.read'));
create policy "write landing pages" on public.landing_pages for all
  using (public.has_permission('marketing.write') or public.has_permission('products.write'))
  with check (public.has_permission('marketing.write') or public.has_permission('products.write'));

grant select on public.landing_pages to anon, authenticated;
grant select, update on public.checkout_drafts to authenticated;
grant insert, update, delete on public.landing_pages to authenticated;
