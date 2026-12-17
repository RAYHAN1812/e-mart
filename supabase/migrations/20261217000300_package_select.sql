-- Optional "package selection" per product. Packages are the product's variants (title = package name,
-- price / compare_at_price / is_active / position), so cart, quote and order code are unchanged and
-- order_items keep the package name and price they were sold at.
-- Rollback: alter table public.products drop column package_select;
alter table public.products add column if not exists package_select boolean not null default false;

-- Which categories appear as buttons in the main navigation bar (admin picks up to three).
-- Rollback: alter table public.categories drop column show_in_nav;
alter table public.categories add column if not exists show_in_nav boolean not null default false;
