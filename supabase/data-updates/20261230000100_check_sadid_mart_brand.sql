-- READ ONLY. Changes nothing. Run it on the Sadid Mart database BEFORE 20261230000200_sadid_mart_brand_values.sql.
-- Paste the result back to Claude. It shows what the `brand` setting holds today and which values the shop has been
-- getting from the built-in defaults of the old website code instead of from the database.
select
  s.updated_at,
  jsonb_pretty(s.value) as stored_brand,
  (select coalesce(string_agg(k, ', ' order by k), '(none)') from unnest(array[
      'name', 'legalName', 'tagline', 'footerHiddenCategories', 'hiddenCategories', 'orderNumberPrefix']) k
     where not s.value ? k) as top_level_values_missing,
  (select coalesce(string_agg(k, ', ' order by k), '(none)') from unnest(array[
      'phone', 'whatsapp', 'email', 'address', 'hours']) k
     where not coalesce(s.value -> 'contact', '{}'::jsonb) ? k) as contact_values_missing,
  (select coalesce(string_agg(k, ', ' order by k), '(none)') from unnest(array[
      'titleTemplate', 'defaultTitle', 'defaultDescription']) k
     where not coalesce(s.value -> 'seo', '{}'::jsonb) ? k) as seo_values_missing,
  nullif(s.value #>> '{logo,markUrl}', '') is null as logo_mark_comes_from_default
from public.settings s
where s.key = 'brand';
