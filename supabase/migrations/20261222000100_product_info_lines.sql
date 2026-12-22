-- Two optional per-product lines for the product page: a status line and an estimated delivery line.
-- Additive only: nullable text columns, nothing existing is changed. Blank/NULL means the line is not shown.
alter table public.products
  add column if not exists status_line text check (status_line is null or char_length(status_line) <= 200),
  add column if not exists estimated_delivery_line text check (estimated_delivery_line is null or char_length(estimated_delivery_line) <= 200);
