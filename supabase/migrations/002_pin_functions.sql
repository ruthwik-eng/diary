-- supabase/migrations/002_pin_functions.sql
-- ============================================================
-- Two SECURITY DEFINER functions to manage the PIN from the client:
--   has_pin()  — returns true if the current Firebase user has a PIN stored
--   set_pin()  — upserts a bcrypt hash of the supplied PIN
--
-- These are the ONLY client-facing entry points into the pins table.
-- The table itself has zero RLS policies — all direct access is blocked.
--
-- Run in: Supabase Dashboard → SQL Editor → New Query → Run
-- ============================================================

-- ──────────────────────────────────────────────────────────────
-- has_pin()
-- Called on app load to decide whether to show LockScreen or PinSetup.
-- ──────────────────────────────────────────────────────────────
create or replace function public.has_pin()
  returns boolean
  language sql
  security definer
  set search_path = auth, public, extensions
as $$
  select exists (
    select 1
    from   public.pins
    where  user_id = (auth.jwt() ->> 'sub')
  );
$$;

revoke execute on function public.has_pin()         from public;
grant  execute on function public.has_pin()         to   authenticated;

-- ──────────────────────────────────────────────────────────────
-- set_pin(pin_attempt)
-- Stores a bcrypt hash of the PIN.  Upserts so re-setup works.
-- The plaintext PIN is NEVER stored — only crypt(pin, gen_salt('bf')).
-- ──────────────────────────────────────────────────────────────
create or replace function public.set_pin(pin_attempt text)
  returns void
  language sql
  security definer
  set search_path = auth, public, extensions
as $$
  insert into public.pins (user_id, pin_hash)
  values (
    (auth.jwt() ->> 'sub'),
    crypt(pin_attempt, gen_salt('bf'))
  )
  on conflict (user_id)
  do update set pin_hash = crypt(pin_attempt, gen_salt('bf'));
$$;

revoke execute on function public.set_pin(text)     from public;
grant  execute on function public.set_pin(text)     to   authenticated;
