-- A record of which database updates this store has had, by file name and content fingerprint (SHA-256 of the file with
-- line endings normalised to LF). scripts/release/apply-migrations.mjs fills it and compares it with the files in the
-- repository, so a store can be shown to be on the same version as another, and a file edited after use is noticed.
-- Adds one empty table. Nothing reads it while the shop runs. Safe to run again.
-- Rollback: drop table public.schema_migrations;

create table if not exists public.schema_migrations (
  name text primary key check (name ~ '^[0-9]{14}_[a-z0-9_]+\.sql$'),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  applied_at timestamptz not null default now(),
  applied_by text not null default current_user,
  note text not null default ''
);

-- Only the database owner (the SQL editor and the release script) reads or writes it: no policy, no grant.
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from anon, authenticated;

-- A recorded name and fingerprint never change; a wrong row is removed and written again by the database owner.
create or replace function public.schema_migrations_fixed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.name is distinct from old.name or new.sha256 is distinct from old.sha256 then
    raise exception 'A recorded database update cannot be changed. Remove the row and record it again.';
  end if;
  return new;
end $$;

drop trigger if exists schema_migrations_fixed on public.schema_migrations;
create trigger schema_migrations_fixed before update on public.schema_migrations
  for each row execute function public.schema_migrations_fixed();
