-- Live website analytics: anonymous, first-party page events. No names, phones, addresses or order
-- numbers are stored; visitors are random ids made in the browser. Only the server (service role)
-- can write or read this table, so nothing here is reachable from the public API.
-- Rollback: drop function public.analytics_overview(timestamptz); drop table public.analytics_events;
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null check (char_length(visitor_id) between 8 and 64),
  session_id text not null check (char_length(session_id) between 8 and 64),
  kind text not null check (kind in ('home','category','product','search','cart','checkout','order_complete','other')),
  path text not null check (char_length(path) <= 200),
  source text not null default 'direct' check (char_length(source) <= 80),
  device text not null default 'desktop' check (device in ('mobile','tablet','desktop')),
  country text check (country is null or char_length(country) = 2),
  is_new_visitor boolean not null default false
);
create index if not exists analytics_events_created_idx on public.analytics_events (created_at desc);
create index if not exists analytics_events_session_idx on public.analytics_events (session_id, created_at desc);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;

-- One call returns everything the admin dashboard shows. "Today" is the Dhaka calendar day.
create or replace function public.analytics_overview()
returns jsonb
language plpgsql security definer set search_path = '' stable as $$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'Asia/Dhaka') at time zone 'Asia/Dhaka';
  r jsonb;
begin
  select jsonb_build_object(
    'active_now', (select count(distinct session_id) from public.analytics_events where created_at > now() - interval '2 minutes'),
    'last_5_min', (select count(distinct session_id) from public.analytics_events where created_at > now() - interval '5 minutes'),
    'visitors_today', (select count(distinct visitor_id) from public.analytics_events where created_at >= v_today),
    'sessions_today', (select count(distinct session_id) from public.analytics_events where created_at >= v_today),
    'page_views_today', (select count(*) from public.analytics_events where created_at >= v_today),
    'product_views_today', (select count(*) from public.analytics_events where created_at >= v_today and kind = 'product'),
    'checkout_visits_today', (select count(distinct session_id) from public.analytics_events where created_at >= v_today and kind = 'checkout'),
    -- Real orders, not page events, so nobody can inflate it through the public beacon.
    'orders_today', (select count(*) from public.orders where placed_at >= v_today),
    'new_visitors_today', (select count(distinct visitor_id) from public.analytics_events where created_at >= v_today and is_new_visitor),
    'top_pages', coalesce((select jsonb_agg(t order by t.views desc) from (
        select path, count(*) as views from public.analytics_events where created_at >= v_today group by path order by views desc limit 10) t), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(t order by t.sessions desc) from (
        select source, count(distinct session_id) as sessions from public.analytics_events where created_at >= v_today group by source order by sessions desc limit 8) t), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(t order by t.sessions desc) from (
        select device, count(distinct session_id) as sessions from public.analytics_events where created_at >= v_today group by device order by sessions desc) t), '[]'::jsonb),
    'countries', coalesce((select jsonb_agg(t order by t.sessions desc) from (
        select country, count(distinct session_id) as sessions from public.analytics_events where created_at >= v_today and country is not null group by country order by sessions desc limit 6) t), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(t order by t.day) from (
        select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(x.visitors, 0) as visitors, coalesce(x.page_views, 0) as page_views
        from (select g::date as day from generate_series(
              (v_today at time zone 'Asia/Dhaka')::date - 6, (v_today at time zone 'Asia/Dhaka')::date, interval '1 day') g) d
        left join (
          select (created_at at time zone 'Asia/Dhaka')::date as day, count(distinct visitor_id) as visitors, count(*) as page_views
          from public.analytics_events where created_at >= v_today - interval '6 days' group by 1) x on x.day = d.day) t), '[]'::jsonb),
    'feed', coalesce((select jsonb_agg(t order by t.created_at desc) from (
        select left(session_id, 6) as session, kind, path, device, created_at
        from public.analytics_events order by created_at desc, id desc limit 30) t), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.analytics_overview() from public, anon, authenticated;
grant execute on function public.analytics_overview() to service_role;
