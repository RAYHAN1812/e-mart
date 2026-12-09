-- Content, reviews, marketing, consent, notifications and background jobs.

create table public.banners (
  id uuid primary key default gen_random_uuid(),
  placement text not null check (placement in ('hero', 'promo_strip', 'category', 'popup')),
  title text not null,
  subtitle text,
  image_path text not null,
  mobile_image_path text,
  link_url text,
  cta_label text,
  position integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index banners_placement_idx on public.banners (placement, position) where is_active;
create trigger banners_touch before update on public.banners for each row execute function public.touch_updated_at();

-- Static pages (policies, about, FAQ) and campaign landing pages share one table.
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug extensions.citext not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null default 'static' check (kind in ('static', 'landing', 'policy')),
  title text not null,
  body jsonb not null default '[]'::jsonb,
  seo_title text,
  seo_description text,
  is_published boolean not null default false,
  published_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger pages_touch before update on public.pages for each row execute function public.touch_updated_at();

create table public.navigation_items (
  id uuid primary key default gen_random_uuid(),
  menu text not null check (menu in ('header', 'footer_shop', 'footer_help', 'footer_company', 'mobile')),
  parent_id uuid references public.navigation_items (id) on delete cascade,
  label text not null,
  url text not null,
  position integer not null default 0,
  is_active boolean not null default true
);
create index navigation_items_menu_idx on public.navigation_items (menu, position);

create table public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'hero', 'categories', 'flash_sale', 'featured', 'best_sellers', 'new_arrivals', 'trending',
    'promo', 'recommended', 'testimonials', 'trust', 'newsletter', 'product_list'
  )),
  title text,
  config jsonb not null default '{}'::jsonb,
  position integer not null,
  is_active boolean not null default true
);
create index homepage_sections_position_idx on public.homepage_sections (position) where is_active;

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  location text,
  body text not null check (char_length(body) <= 600),
  rating smallint check (rating between 1 and 5),
  order_id uuid references public.orders (id) on delete set null,
  is_published boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Reviews: verified when the reviewer has a delivered order containing the product.
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  title text check (char_length(title) <= 120),
  body text check (char_length(body) <= 3000),
  is_verified boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create index reviews_product_idx on public.reviews (product_id, created_at desc) where status = 'approved';
create index reviews_status_idx on public.reviews (status, created_at desc);
create trigger reviews_touch before update on public.reviews for each row execute function public.touch_updated_at();

create table public.review_media (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  storage_path text not null,
  position integer not null default 0
);

-- ---------------------------------------------------------------------------
-- Marketing
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  channel text not null check (channel in ('facebook', 'instagram', 'google', 'tiktok', 'email', 'sms', 'whatsapp', 'influencer', 'other')),
  utm_source text,
  utm_medium text,
  utm_campaign text not null unique,
  landing_page_id uuid references public.pages (id) on delete set null,
  budget bigint check (budget >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  notes text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger campaigns_touch before update on public.campaigns for each row execute function public.touch_updated_at();

-- First and last touch per visitor session; linked to orders via orders.attribution.
create table public.utm_sessions (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null,
  user_id uuid references auth.users (id) on delete set null,
  source text,
  medium text,
  campaign text,
  content text,
  term text,
  fbclid text,
  gclid text,
  landing_path text,
  referrer text,
  created_at timestamptz not null default now()
);
create index utm_sessions_visitor_idx on public.utm_sessions (visitor_id, created_at desc);
create index utm_sessions_campaign_idx on public.utm_sessions (campaign, created_at desc);

-- Server-side copy of tracking events; event_id is shared with the browser pixel for deduplication.
create table public.tracking_events (
  id bigint generated always as identity primary key,
  event_id text not null,
  event_name text not null check (event_name in ('PageView', 'ViewContent', 'Search', 'AddToCart', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase', 'Lead', 'CompleteRegistration')),
  visitor_id text,
  user_id uuid references auth.users (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  value bigint,
  payload jsonb not null default '{}'::jsonb,
  meta_status text check (meta_status in ('pending', 'sent', 'failed', 'skipped')),
  ga4_status text check (ga4_status in ('pending', 'sent', 'failed', 'skipped')),
  attempts smallint not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  unique (event_name, event_id)
);
create index tracking_events_pending_idx on public.tracking_events (created_at) where meta_status = 'pending' or ga4_status = 'pending';
create index tracking_events_name_time_idx on public.tracking_events (event_name, created_at desc);

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique,
  status text not null default 'subscribed' check (status in ('pending', 'subscribed', 'unsubscribed')),
  source text,
  unsubscribe_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);

-- Consent per channel and purpose. Latest row per (subject, channel, purpose) wins.
create table public.consents (
  id bigint generated always as identity primary key,
  customer_id uuid references public.customers (id) on delete cascade,
  visitor_id text,
  channel text not null check (channel in ('email', 'sms', 'whatsapp', 'cookies')),
  purpose text not null check (purpose in ('marketing', 'analytics', 'advertising', 'transactional')),
  granted boolean not null,
  source text,
  created_at timestamptz not null default now(),
  check (customer_id is not null or visitor_id is not null)
);
create index consents_customer_idx on public.consents (customer_id, channel, purpose, created_at desc);
create index consents_visitor_idx on public.consents (visitor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications and jobs
-- ---------------------------------------------------------------------------
create table public.notification_templates (
  key text primary key check (key ~ '^[a-z_.]+$'),
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  audience text not null check (audience in ('customer', 'staff')),
  subject text,
  body text not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_templates_touch before update on public.notification_templates for each row execute function public.touch_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  template_key text references public.notification_templates (key) on delete set null,
  channel text not null check (channel in ('email', 'sms', 'whatsapp')),
  recipient text not null,
  subject text,
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'cancelled')),
  provider text,
  provider_message_id text,
  attempts smallint not null default 0,
  max_attempts smallint not null default 5,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  related_type text,
  related_id uuid,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_due_idx on public.notifications (next_attempt_at) where status = 'queued';
create index notifications_related_idx on public.notifications (related_type, related_id);

create table public.notification_attempts (
  id bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications (id) on delete cascade,
  attempt smallint not null,
  ok boolean not null,
  response text,
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  attempts smallint not null default 0,
  max_attempts smallint not null default 5,
  run_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index jobs_due_idx on public.jobs (run_at) where status = 'queued';

create trigger banners_audit after insert or update or delete on public.banners for each row execute function public.audit_row();
create trigger pages_audit after insert or update or delete on public.pages for each row execute function public.audit_row();
create trigger campaigns_audit after insert or update or delete on public.campaigns for each row execute function public.audit_row();
