#!/usr/bin/env bash
# Builds the new database from the repo migrations, then copies the data. Safe to re-run: it empties the new database's shop tables first.
set -euo pipefail
: "${OLD_DB_URL:?run: source env.sh}"; : "${NEW_DB_URL:?}"; : "${REPO_DIR:?}"
psql_new() { psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 -q "$@"; }

echo "1/4 Applying migrations to the new database (skipped if already applied)..."
if [ "$(psql_new -Atc "select to_regclass('public.products') is not null")" = "f" ]; then
  for f in "$REPO_DIR"/supabase/migrations/*.sql; do echo "  $(basename "$f")"; psql_new -f "$f"; done
else
  echo "  products table exists already; schema left as it is"
fi

echo "2/4 Emptying the shop tables in the new database..."
tables=$(psql_new -Atc "select string_agg(format('%I.%I', schemaname, tablename), ', ') from pg_tables where schemaname='public'")
psql_new -c "truncate $tables restart identity cascade"
psql_new -c "delete from auth.identities; delete from auth.users;" || true

echo "3/4 Copying login accounts..."
pg_dump "$OLD_DB_URL" --data-only --no-owner --no-privileges --column-inserts --rows-per-insert=200 \
  --table=auth.users --table=auth.identities \
  | PGOPTIONS='-c session_replication_role=replica' psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 -q

echo "4/4 Copying shop data (products, orders, customers, settings)..."
pg_dump "$OLD_DB_URL" --data-only --no-owner --no-privileges --schema=public \
  --exclude-table=public.hit_rate_limit --exclude-table-data=public.hit_rate_limit \
  | PGOPTIONS='-c session_replication_role=replica' psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 -q
echo "Done. Next: node 03-copy-storage.mjs"
