#!/bin/sh
# One-shot setup for the local Docker database. Builds pasara_dev only the first time,
# so your local orders and edits survive restarts. Run `pnpm local:reset` to start over.
set -eu
BASE="postgresql://postgres@db:5432"
DB=pasara_dev
if psql "$BASE/postgres" -tAc "select 1 from pg_database where datname = '$DB'" | grep -q 1 && [ "${RESET:-0}" != "1" ]; then
  echo "Database $DB already exists, keeping it."
  exit 0
fi
cd /work
psql "$BASE/postgres" -q -v ON_ERROR_STOP=1 -c "drop database if exists $DB with (force)" -c "create database $DB"
URL="$BASE/$DB"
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
echo "Database $DB is ready."
