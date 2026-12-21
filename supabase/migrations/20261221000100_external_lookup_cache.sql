-- Saved answers from outside customer-history providers (FraudChecker.link), one row per provider and phone.
-- Lets the order page show a saved answer without calling the provider, and lets two orders from the same
-- customer share one lookup. Only the server (service role) can read or write it. Additive only.
create table if not exists public.external_lookup_cache (
  provider text not null,
  phone text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  primary key (provider, phone)
);
alter table public.external_lookup_cache enable row level security;
revoke all on public.external_lookup_cache from anon, authenticated;
