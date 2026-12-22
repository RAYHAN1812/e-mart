-- Customer Reviews on the homepage: an optional photo for each admin-written review.
-- Additive only. Reviews live in public.testimonials (RLS: published rows are public, content.write manages them).
alter table public.testimonials
  add column if not exists photo_path text check (photo_path is null or char_length(photo_path) <= 300);
create index if not exists testimonials_published_position_idx on public.testimonials (position) where is_published;
