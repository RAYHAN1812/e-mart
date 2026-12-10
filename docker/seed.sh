#!/bin/sh
# One-shot setup for the local Docker database. Builds pasara_dev only the first time,
# so your local orders and edits survive restarts. Run `pnpm local:reset` to start over.
set -eu
BASE="postgresql://postgres@db:5432"
DB=pasara_dev
cd /work
URL="$BASE/$DB"

# Applies migrations and data updates the database has not had yet, so `git pull` + `pnpm local`
# brings an existing local database up to date without losing orders or edits.
catch_up() {
  psql "$URL" -q -v ON_ERROR_STOP=1 -c "create schema if not exists local_meta" -c "create table if not exists local_meta.applied_files (name text primary key, applied_at timestamptz not null default now())"
  for f in supabase/migrations/*.sql supabase/data-updates/*.sql; do
    [ -f "$f" ] || continue
    if [ -z "$(psql "$URL" -tAc "select 1 from local_meta.applied_files where name = '$f'")" ]; then
      echo "Applying $f"
      psql "$URL" -q -v ON_ERROR_STOP=1 -1 -f "$f"
      psql "$URL" -q -c "insert into local_meta.applied_files (name) values ('$f')"
    fi
  done
  psql "$URL" -q -c "notify pgrst, 'reload schema'"
}

if psql "$BASE/postgres" -tAc "select 1 from pg_database where datname = '$DB'" | grep -q 1 && [ "${RESET:-0}" != "1" ]; then
  echo "Database $DB already exists, keeping it."
  # Databases made before this tracking existed already have every migration up to 20261209001700.
  if [ -z "$(psql "$URL" -tAc "select to_regclass('local_meta.applied_files')")" ]; then
    psql "$URL" -q -v ON_ERROR_STOP=1 -c "create schema if not exists local_meta" -c "create table local_meta.applied_files (name text primary key, applied_at timestamptz not null default now())"
    for f in supabase/migrations/*.sql; do
      case "$(basename "$f")" in
        2026120900[0]*|2026120900[1][0-7]*) psql "$URL" -q -c "insert into local_meta.applied_files (name) values ('$f')" ;;
      esac
    done
  fi
  catch_up
  exit 0
fi
psql "$BASE/postgres" -q -v ON_ERROR_STOP=1 -c "drop database if exists $DB with (force)" -c "create database $DB"
psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/tests/supabase-shim.sql
for f in supabase/migrations/*.sql; do psql "$URL" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed.sql
psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed-sample-storefront.sql
psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed-sample-orders.sql
# Local sign-in accounts (password comes from the gateway, default local-dev-password).
psql "$URL" -q -v ON_ERROR_STOP=1 <<'SQL'
with u as (insert into auth.users (email) values ('owner@pasara.local')
  on conflict (email) do update set email = excluded.email returning id)
insert into public.staff_members (user_id, role_id)
select u.id, r.id from u, public.roles r where r.key = 'super_admin'
on conflict (user_id) do update set role_id = excluded.role_id, active = true;
insert into auth.users (email) values ('shopper@pasara.local') on conflict (email) do nothing;
SQL
# A fresh database already has everything; record it so later starts only apply what is new.
psql "$URL" -q -v ON_ERROR_STOP=1 -c "create schema if not exists local_meta" -c "create table if not exists local_meta.applied_files (name text primary key, applied_at timestamptz not null default now())"
for f in supabase/migrations/*.sql supabase/data-updates/*.sql; do
  [ -f "$f" ] && psql "$URL" -q -c "insert into local_meta.applied_files (name) values ('$f') on conflict do nothing"
done
echo "Database $DB is ready."
