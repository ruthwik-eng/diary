// src/lib/firebase.js
// Firebase v9 modular SDK — Auth only. No compat layer.
// No Firebase Firestore / Storage — Supabase handles all data.

import { initializeApp } from 'firebase/app'
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth'

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
}

// Initialize Firebase app (singleton)
const app = initializeApp(firebaseConfig)

// Export the Auth instance — shared across the whole app
export const auth = getAuth(app)

// ── Auth helpers ──────────────────────────────────────────────────────────────

/**
 * Sign in with email + password.
 * After sign-in, force-refresh the ID token so the
 * role: 'authenticated' custom claim is picked up immediately.
 */
export async function signInWithEmail(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email, password)
  // Force-refresh ensures the Supabase accessToken callback immediately
  // gets a token that carries the role: 'authenticated' custom claim.
  await credential.user.getIdToken(/* forceRefresh */ true)
  return credential.user
}

/**
 * Create a new account with email + password.
 * Force-refreshes the token after creation.
 */
export async function signUpWithEmail(email, password) {
  const credential = await createUserWithEmailAndPassword(auth, email, password)
  await credential.user.getIdToken(/* forceRefresh */ true)
  return credential.user
}

/**
 * Sign in with Google popup.
 * Force-refreshes the token so custom claims are available.
 */
export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider()
  const credential = await signInWithPopup(auth, provider)
  await credential.user.getIdToken(/* forceRefresh */ true)
  return credential.user
}

/** Sign out the current Firebase user. */
export async function signOutUser() {
  await signOut(auth)
}

/** Subscribe to Firebase auth state changes. Returns the unsubscribe function. */
export function subscribeToAuthState(callback) {
  return onAuthStateChanged(auth, callback)
}
