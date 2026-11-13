-- supabase/migrations/001_init.sql
-- ============================================================
-- Phase 1: Diary app — initial schema
-- Run this in: Supabase Dashboard → SQL Editor → New Query → Run
-- ============================================================

-- ──────────────────────────────────────────────────────────────
-- 0. Extensions first — pgcrypto must exist before verify_pin
--    references public.crypt().  Moving it to the top guarantees
--    the extension is present regardless of execution order.
-- ──────────────────────────────────────────────────────────────
create extension if not exists pgcrypto schema public;

-- ──────────────────────────────────────────────────────────────
-- 1. entries
--    Stores one diary entry per calendar day per user.
--    user_id is TEXT (not uuid) because Firebase UIDs are not UUIDs.
-- ──────────────────────────────────────────────────────────────
create table if not exists entries (
  id          uuid        primary key default gen_random_uuid(),
  user_id     text        not null,           -- Firebase UID from auth.jwt()->>'sub'
  entry_date  date        not null,
  content     text,
  mood        text,
  photo_url   text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  unique (user_id, entry_date)                -- one entry per day per user
);

alter table entries enable row level security;

-- Single policy covers SELECT / INSERT / UPDATE / DELETE.
-- auth.jwt()->>'sub' extracts the Firebase UID from the Bearer token
-- supplied via the accessToken callback in the Supabase client.
create policy "user can access own entries"
  on entries
  for all
  to authenticated                            -- requires role:'authenticated' custom claim
  using      (user_id = (auth.jwt() ->> 'sub'))
  with check (user_id = (auth.jwt() ->> 'sub'));


-- (pgcrypto already created above — keeping comment for reference)
-- pgcrypto provides: crypt(), gen_salt() installed into public schema


-- ──────────────────────────────────────────────────────────────
-- 3. pins
--    Stores a bcrypt hash of the user's 4-digit PIN.
--    NO client-facing RLS policies — fully locked to every client.
--    The ONLY way in is through verify_pin() below.
-- ──────────────────────────────────────────────────────────────
create table if not exists pins (
  user_id   text primary key,                -- Firebase UID
  pin_hash  text not null                    -- crypt(pin, gen_salt('bf'))
);

-- RLS on, zero policies = every client query is rejected silently.
alter table pins enable row level security;

-- ⚠️  DO NOT add any SELECT/INSERT/UPDATE/DELETE policies to pins.
--     Direct client access must always be impossible.


-- ──────────────────────────────────────────────────────────────
-- 4. verify_pin RPC
--    SECURITY DEFINER — runs with the permissions of the function
--    owner (postgres), bypassing the zero-policy lock on pins.
--    Returns true only when the supplied PIN matches the stored hash
--    for the calling Firebase user.
--
--    Client calls:  supabase.rpc('verify_pin', { pin_attempt: '1234' })
-- ──────────────────────────────────────────────────────────────
create or replace function public.verify_pin(pin_attempt text)
  returns boolean
  language sql
  security definer
  -- Pin search_path to exactly the three schemas we trust.
  -- This prevents search-path injection (same goal as search_path = '')
  -- while still letting auth.jwt() and crypt() resolve without
  -- needing full schema prefixes inside the function body.
  --   auth      — Supabase auth helpers (auth.jwt())
  --   public    — our tables + pgcrypto functions (crypt, gen_salt)
  --   extensions — pgcrypto may also be installed here on some plans
  set search_path = auth, public, extensions
as $$
  select exists (
    select 1
    from   public.pins
    where  user_id  = (auth.jwt() ->> 'sub')
    and    pin_hash = crypt(pin_attempt, pin_hash)
  );
$$;

-- Revoke public execute; grant to authenticated role only.
revoke execute on function public.verify_pin(text) from public;
grant  execute on function public.verify_pin(text) to  authenticated;


-- ──────────────────────────────────────────────────────────────
-- 5. updated_at trigger for entries
--    Keeps entries.updated_at in sync automatically.
-- ──────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
  returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists entries_updated_at on public.entries;
create trigger entries_updated_at
  before update on public.entries
  for each row execute function public.set_updated_at();


-- ──────────────────────────────────────────────────────────────
-- Verification queries — run these after the migration to confirm
-- everything is wired correctly:
--
--   SELECT * FROM pins;          → should return 0 rows (RLS blocks)
--   SELECT verify_pin('test');   → should return false (no PIN set yet)
--   \df verify_pin               → function should exist
-- ──────────────────────────────────────────────────────────────
