#!/usr/bin/env bash
set -euo pipefail
: "${OLD_DB_URL:?run: source env.sh}"
out="shop-backup-$(date +%Y%m%d-%H%M).dump"
pg_dump "$OLD_DB_URL" --format=custom --no-owner --no-privileges --schema=public --schema=auth -f "$out"
ls -lh "$out"
echo "Backup saved: $out (keep this file safe)"
