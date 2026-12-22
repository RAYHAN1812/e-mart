#!/usr/bin/env bash
# Rebuilds a throwaway local database for tests: Supabase shim, all migrations, then seed.
# Usage: LOCAL_DB_URL=postgres://postgres@localhost:54322 scripts/db-local-reset.sh [dbname]
# TEST_DB_NAME picks the default name, so test shards can run side by side on their own databases.
set -euo pipefail
DB="${1:-${TEST_DB_NAME:-pasara_test}}"
BASE="${LOCAL_DB_URL:-postgresql://postgres@localhost:54322}"
cd "$(dirname "$0")/.."
psql "$BASE/postgres" -q -v ON_ERROR_STOP=1 -c "drop database if exists $DB with (force)" -c "create database $DB"
URL="$BASE/$DB"
psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/tests/supabase-shim.sql
for f in supabase/migrations/*.sql; do psql "$URL" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed.sql
if [ "${WITH_SAMPLE:-1}" = "1" ]; then psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed-sample-catalog.sql; fi
if [ "${WITH_STOREFRONT:-0}" = "1" ]; then psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed-sample-storefront.sql; fi
if [ "${WITH_ORDERS:-0}" = "1" ]; then psql "$URL" -q -v ON_ERROR_STOP=1 -f supabase/seed-sample-orders.sql; fi
echo "Local database $DB ready at $URL"
