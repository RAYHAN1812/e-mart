# Go-live data

`export.sh` + `clean-copy.sql` turn the local database into `live-data.sql`: the shop's real products,
categories, settings, pages, homepage and delivery zones, without test orders, test customers or sample
products. Load it into a fresh Supabase project after the migrations (`supabase db push`), with
`psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f live-data.sql`. Never commit live-data.sql.
