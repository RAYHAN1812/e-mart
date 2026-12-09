-- Foundation: extensions, shared helpers, identity, roles, permissions, settings and audit log.
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Shared trigger: keep updated_at current.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  phone text check (phone ~ '^\+?[0-9]{10,15}$'),
  avatar_url text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'bn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create table public.roles (
  id smallint generated always as identity primary key,
  key text not null unique check (key ~ '^[a-z_]+$'),
  name text not null,
  description text not null default '',
  rank smallint not null check (rank between 1 and 100)
);

create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null
);

create table public.role_permissions (
  role_id smallint not null references public.roles (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role_id, permission_key)
);

create table public.staff_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role_id smallint not null references public.roles (id),
  active boolean not null default true,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index staff_members_role_idx on public.staff_members (role_id);
create trigger staff_members_touch before update on public.staff_members for each row execute function public.touch_updated_at();

-- Permission checks used by RLS and server code. SECURITY DEFINER so policies
-- can read staff tables without granting customers access to them.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_members where user_id = auth.uid() and active)
$$;

create or replace function public.has_permission(perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.staff_members sm
    join public.role_permissions rp on rp.role_id = sm.role_id
    where sm.user_id = auth.uid() and sm.active and rp.permission_key = perm
  )
$$;

create or replace function public.staff_role_rank() returns smallint
language sql stable security definer set search_path = '' as $$
  select r.rank from public.staff_members sm join public.roles r on r.id = sm.role_id
  where sm.user_id = auth.uid() and sm.active
$$;

-- New auth users get a profile row automatically.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.phone ~ '^\+?[0-9]{10,15}$' then new.phone end
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Settings: one row per key, JSON value validated by the app (zod schemas).
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key check (key ~ '^[a-z_.]+$'),
  value jsonb not null,
  is_public boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Audit log: append-only record of staff writes.
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_table_record_idx on public.audit_logs (table_name, record_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(), tg_op, tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'key', rec ->> 'user_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end $$;

create trigger staff_members_audit after insert or update or delete on public.staff_members for each row execute function public.audit_row();
create trigger role_permissions_audit after insert or update or delete on public.role_permissions for each row execute function public.audit_row();
create trigger settings_audit after insert or update or delete on public.settings for each row execute function public.audit_row();
