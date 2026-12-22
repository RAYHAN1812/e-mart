-- A short list of what went wrong on the server, for the "System health" section in Settings.
-- One row per problem per day with a counter, kept 30 days. It holds no customer details: the app removes phone
-- numbers, emails, keys and page addresses before saving, and only names the part of the shop that failed.
-- Additive: nothing existing changes. The app works without it (problems then appear only in the hosting logs).
-- To undo: drop function public.note_problem(text, text, text, text); drop table public.problem_log;
create table if not exists public.problem_log (
  id bigint generated always as identity primary key,
  day date not null default (now() at time zone 'Asia/Dhaka')::date,
  kind text not null check (kind in ('page', 'order', 'courier', 'fraud_check', 'webhook')),
  place text not null check (char_length(place) between 1 and 120),
  message text not null check (char_length(message) between 1 and 300),
  reference text check (char_length(reference) <= 60),
  times integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  unique (day, kind, place, message)
);
create index if not exists problem_log_last_at_idx on public.problem_log (last_at desc);

alter table public.problem_log enable row level security;
revoke all on public.problem_log from anon, authenticated;
grant select on public.problem_log to authenticated;
drop policy if exists "read problem log" on public.problem_log;
create policy "read problem log" on public.problem_log for select to authenticated
  using ((select public.has_permission('audit.read')));

-- Only the server writes here. A flood of different problems stops at 200 rows a day.
create or replace function public.note_problem(p_kind text, p_place text, p_message text, p_reference text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today constant date := (now() at time zone 'Asia/Dhaka')::date;
begin
  update public.problem_log
     set times = times + 1, last_at = now(), reference = coalesce(left(p_reference, 60), reference)
   where day = today and kind = p_kind and place = left(p_place, 120) and message = left(p_message, 300);
  if found then return; end if;
  if (select count(*) from public.problem_log where day = today) >= 200 then return; end if;
  delete from public.problem_log where last_at < now() - interval '30 days';
  insert into public.problem_log (day, kind, place, message, reference)
  values (today, p_kind, left(p_place, 120), left(p_message, 300), left(p_reference, 60))
  on conflict (day, kind, place, message) do update set times = public.problem_log.times + 1, last_at = now();
end;
$$;
revoke all on function public.note_problem(text, text, text, text) from public, anon, authenticated;
grant execute on function public.note_problem(text, text, text, text) to service_role;
