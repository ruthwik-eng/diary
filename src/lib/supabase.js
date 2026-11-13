// src/lib/supabase.js
// Supabase client wired for Third-Party Auth (Firebase JWT bridge).
//
// KEY DESIGN:
//   • accessToken callback — Supabase never issues its own session.
//   • Every request automatically carries the current Firebase ID token.
//   • RLS policies read auth.jwt()->>'sub' to get the Firebase UID.
//   • The Supabase anon key is public by design; RLS is the security layer.
//
// NEVER import or call createClient with a service-role key in frontend code.

import { createClient } from '@supabase/supabase-js'
import { auth } from '@/lib/firebase'

const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    '[supabase.js] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local'
  )
}

/**
 * The accessToken callback is called by the Supabase JS client before every
 * request. It returns the current Firebase ID token (JWT), which Supabase
 * validates using the Third-Party Auth / Firebase integration configured in
 * the Supabase Dashboard (Authentication → Third-Party Auth → Firebase).
 *
 * If there is no signed-in Firebase user, returns null — Supabase will fall
 * back to the anon role and RLS will block all protected rows.
 */
async function getFirebaseToken() {
  const user = auth.currentUser
  if (!user) return null
  // Don't force-refresh on every request — Firebase caches and auto-renews.
  return user.getIdToken(false)
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  accessToken: getFirebaseToken,
})
