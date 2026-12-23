-- Internal comments on incomplete orders, and database-level protection of fraud-check details. Additive only.
-- Rollback: drop table public.checkout_draft_comments;
--           drop policy "risk details need orders.write" on public.checkout_drafts;

-- 1. One row per comment, with its author and time, instead of one note that everybody overwrites.
create table if not exists public.checkout_draft_comments (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.checkout_drafts (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists checkout_draft_comments_draft_idx
  on public.checkout_draft_comments (draft_id, created_at);
alter table public.checkout_draft_comments enable row level security;

-- The subquery runs under the reader's own access to the incomplete order, so nobody sees comments on a record
-- they can't open. Comments can't be edited; they go only when the incomplete order itself is deleted.
drop policy if exists "staff read draft comments" on public.checkout_draft_comments;
create policy "staff read draft comments" on public.checkout_draft_comments for select
  using (exists (select 1 from public.checkout_drafts d where d.id = draft_id));
drop policy if exists "staff add draft comments" on public.checkout_draft_comments;
create policy "staff add draft comments" on public.checkout_draft_comments for insert
  with check (
    (select public.has_permission('orders.write'))
    and author_id = (select auth.uid())
    and exists (select 1 from public.checkout_drafts d where d.id = draft_id)
  );
-- Supabase grants everything by default: comments are add-only.
revoke all on public.checkout_draft_comments from anon, authenticated;
grant select, insert on public.checkout_draft_comments to authenticated;
grant all on public.checkout_draft_comments to service_role;

-- 2. Held, approved and rejected checkouts carry provider results. The admin pages already hide them from staff who
--    can't act on orders; this makes the database refuse too. Restrictive: it narrows the existing read policy.
drop policy if exists "risk details need orders.write" on public.checkout_drafts;
create policy "risk details need orders.write" on public.checkout_drafts as restrictive for select
  using (status not in ('held', 'approved', 'rejected') or (select public.has_permission('orders.write')));
