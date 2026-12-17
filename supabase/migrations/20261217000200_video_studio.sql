-- AI Product Video Studio: the workflow, approval and publishing record for product videos.
-- Nothing is published without staff approval; the status here only says "published" after
-- Facebook answered with a post id. Facebook credentials are server environment variables, not
-- database columns. Rollback: drop table public.video_projects;
create table if not exists public.video_projects (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  caption text not null default '' check (char_length(caption) <= 2000),
  language text not null default 'bn' check (language in ('bn', 'en', 'banglish')),
  style text not null default 'clean' check (char_length(style) <= 40),
  duration_seconds integer not null default 15 check (duration_seconds between 5 and 90),
  aspect_ratio text not null default '9:16' check (aspect_ratio in ('9:16', '1:1', '16:9')),
  image_paths text[] not null default '{}' check (cardinality(image_paths) <= 12),
  provider text not null default 'manual' check (char_length(provider) <= 40),
  video_url text check (video_url is null or video_url ~ '^https://'),
  status text not null default 'draft'
    check (status in ('draft', 'generating', 'ready_for_review', 'approved', 'scheduled', 'publishing', 'published', 'failed')),
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  scheduled_at timestamptz,
  facebook_post_id text,
  published_at timestamptz,
  error text check (error is null or char_length(error) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists video_projects_status_idx on public.video_projects (status, created_at desc);
create trigger video_projects_touch before update on public.video_projects for each row execute function public.touch_updated_at();

alter table public.video_projects enable row level security;
create policy "read video projects" on public.video_projects for select using (public.has_permission('marketing.read'));
create policy "write video projects" on public.video_projects for all
  using (public.has_permission('marketing.write')) with check (public.has_permission('marketing.write'));
revoke all on public.video_projects from anon;
