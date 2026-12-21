-- Marutham FMS — 2026-12-21 improvements
-- ADDITIVE ONLY and idempotent: safe to run more than once in the Supabase
-- SQL editor. No existing rows or columns are changed or removed, and
-- login_rate_limits is not touched.

-- ───────────────────────────────────────────────────────────────────────────
-- 1) Dashboard: per-user favourite farms + drag order
--    One row per (auth user, farm). Farms table is NOT altered.
-- ───────────────────────────────────────────────────────────────────────────
create table if not exists public.user_farm_prefs (
  user_id      uuid        not null,
  farm_id      uuid        not null,
  is_favourite boolean     not null default false,
  sort_order   int,
  updated_at   timestamptz not null default now(),
  primary key (user_id, farm_id)
);

-- RLS is already ON for this table in the live project. Keep it on and make
-- sure each signed-in user can read/write only their own rows (the app uses
-- the auth user id). Created only if no policy of this name exists.
alter table public.user_farm_prefs enable row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_farm_prefs' and policyname = 'user_farm_prefs_own_rows'
  ) then
    create policy user_farm_prefs_own_rows on public.user_farm_prefs
      for all to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- 2) Activity log: farm/crop context + faster newest-first listing
--    New nullable columns; old rows keep NULLs and still render.
-- ───────────────────────────────────────────────────────────────────────────
alter table public.activity_logs add column if not exists farm_id        uuid;
alter table public.activity_logs add column if not exists cultivation_id uuid;
alter table public.activity_logs add column if not exists crop_type      text;
alter table public.activity_logs add column if not exists farm_name      text;
alter table public.activity_logs add column if not exists crop_name      text;

create index if not exists activity_logs_created_at_desc_idx
  on public.activity_logs (created_at desc);
create index if not exists activity_logs_farm_id_created_at_idx
  on public.activity_logs (farm_id, created_at desc) where farm_id is not null;
create index if not exists activity_logs_crop_type_created_at_idx
  on public.activity_logs (crop_type, created_at desc) where crop_type is not null;

-- ───────────────────────────────────────────────────────────────────────────
-- 3) Password recovery rate limits (server routes /api/auth/recover*)
--    Separate from login_rate_limits. Only the service role (server) uses it,
--    so RLS is ENABLED with no policies: the public anon key can't read or
--    reset these counters. (Service role bypasses RLS.)
-- ───────────────────────────────────────────────────────────────────────────
create table if not exists public.auth_recovery_rate_limits (
  identifier    text        primary key,
  attempt_count int         not null default 0,
  window_start  timestamptz not null default now(),
  locked_until  timestamptz,
  updated_at    timestamptz not null default now()
);

alter table public.auth_recovery_rate_limits enable row level security;

-- Ask PostgREST to pick up the new columns/tables immediately.
notify pgrst, 'reload schema';
