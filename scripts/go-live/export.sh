#!/bin/sh
# Makes live-data.sql: the shop's real content from the local database, ready to load into
# Supabase after the migrations. Runs inside the local Docker database container:
#   docker cp scripts/go-live/. pasara-local-db-1:/tmp/go-live/
#   docker exec pasara-local-db-1 sh /tmp/go-live/export.sh
#   docker cp pasara-local-db-1:/tmp/go-live/live-data.sql ./live-data.sql
# The original database is never changed: everything happens in a copy called live_export.
set -eu
cd /tmp/go-live
psql -U postgres -q -c "drop database if exists live_export with (force)" -c "create database live_export"
pg_dump -U postgres pasara_dev | psql -U postgres -q live_export > /dev/null
psql -U postgres -d live_export -f clean-copy.sql
TABLES="permissions roles role_permissions settings delivery_zones delivery_areas categories brands products
  product_variants product_images product_specs product_videos product_relations inventory_levels
  pages homepage_sections banners navigation_items testimonials landing_pages coupons flash_sales
  flash_sale_items notification_templates"
ARGS=""
for t in $TABLES; do ARGS="$ARGS --table=public.$t"; done
# shellcheck disable=SC2086
pg_dump -U postgres -d live_export --data-only --inserts --on-conflict-do-nothing --no-owner --no-privileges \
  $ARGS > live-data.body.sql
# Rows load in table order, so foreign keys (like sub-categories) are checked after loading, in one go.
{ echo "begin;"; echo "set local session_replication_role = replica;"; cat live-data.body.sql; echo "commit;"; } > live-data.sql
rm live-data.body.sql
psql -U postgres -q -c "drop database live_export with (force)"
echo "live-data.sql written: $(wc -l < live-data.sql) lines"
