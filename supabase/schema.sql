-- Japan PhD Funding Hub: private single-user workspace schema
-- Run this entire file in Supabase Dashboard > SQL Editor.
-- Security model:
-- 1) Disable public sign-ups in Supabase Auth.
-- 2) Create the owner's account manually in Authentication > Users.
-- 3) Every data row is owned by auth.uid(); RLS blocks all other users.
-- 4) Never expose the service_role key in frontend code.

create extension if not exists pgcrypto;

create table if not exists public.funding_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  category text not null default '生活费奖学金',
  funding_type text not null default '个人资助',
  amount_text text,
  status text not null default '待确认',
  application_route text,
  eligibility text,
  deadline_external date,
  deadline_internal date,
  start_date date,
  end_date date,
  doctoral_stage text,
  source_url text,
  official_reference text,
  last_verified date,
  notes text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deadline_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  funding_item_id uuid references public.funding_items(id) on delete set null,
  title text not null,
  deadline_date date not null,
  deadline_time text,
  timezone text not null default 'Asia/Tokyo',
  deadline_kind text not null default '外部截止',
  status text not null default '待处理',
  source_url text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.application_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  funding_item_id uuid references public.funding_items(id) on delete set null,
  title text not null,
  due_date date,
  status text not null default '待完成',
  notes text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.daily_briefs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  brief_date date not null,
  title text not null,
  body_markdown text not null default '',
  source_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique(owner_id, brief_date, title)
);

create table if not exists public.change_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  funding_item_id uuid references public.funding_items(id) on delete set null,
  change_date date not null default current_date,
  change_type text not null,
  summary text not null,
  source_url text,
  created_at timestamptz not null default now()
);

create index if not exists funding_items_owner_idx on public.funding_items(owner_id);
create index if not exists funding_items_deadline_idx on public.funding_items(deadline_external);
create index if not exists deadline_items_owner_date_idx on public.deadline_items(owner_id, deadline_date);
create index if not exists application_tasks_owner_idx on public.application_tasks(owner_id);
create index if not exists daily_briefs_owner_date_idx on public.daily_briefs(owner_id, brief_date desc);
create index if not exists change_log_owner_date_idx on public.change_log(owner_id, change_date desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists funding_items_updated_at on public.funding_items;
create trigger funding_items_updated_at before update on public.funding_items
for each row execute function public.set_updated_at();

alter table public.funding_items enable row level security;
alter table public.deadline_items enable row level security;
alter table public.application_tasks enable row level security;
alter table public.daily_briefs enable row level security;
alter table public.change_log enable row level security;

-- Only the authenticated owner of a row can read or modify it.
-- With public sign-ups disabled and only one manually-created Auth user,
-- this is a private single-user database.
drop policy if exists "owner only funding" on public.funding_items;
create policy "owner only funding" on public.funding_items
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "owner only deadlines" on public.deadline_items;
create policy "owner only deadlines" on public.deadline_items
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "owner only tasks" on public.application_tasks;
create policy "owner only tasks" on public.application_tasks
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "owner only briefs" on public.daily_briefs;
create policy "owner only briefs" on public.daily_briefs
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "owner only changelog" on public.change_log;
create policy "owner only changelog" on public.change_log
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

-- Recommended Auth settings (configure in Supabase Dashboard):
-- Authentication > Providers > Email:
--   Enable Email provider
--   Disable "Allow new users to sign up"
-- Authentication > URL Configuration:
--   Add the final GitHub Pages URL to Site URL and Redirect URLs.


-- Automated discovery inbox. The daily GitHub Actions collector inserts here.
-- owner_id is explicitly supplied by the scheduled workflow using the Supabase
-- service-role key stored ONLY as a GitHub Actions secret.
create table if not exists public.discovered_notices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  snippet text,
  source_url text not null,
  source_domain text,
  published_at timestamptz,
  discovered_at timestamptz not null default now(),
  search_query text,
  language text,
  review_status text not null default '待审核'
    check (review_status in ('待审核','已核实','已发布','已排除')),
  review_notes text,
  unique(owner_id, source_url)
);

create index if not exists discovered_notices_owner_date_idx
  on public.discovered_notices(owner_id, discovered_at desc);
create index if not exists discovered_notices_owner_status_idx
  on public.discovered_notices(owner_id, review_status);

alter table public.discovered_notices enable row level security;
drop policy if exists "owner only discovered notices" on public.discovered_notices;
create policy "owner only discovered notices" on public.discovered_notices
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

-- The collector uses the service_role key from GitHub Actions Secrets.
-- Never expose that key in config.js or in the repository.
