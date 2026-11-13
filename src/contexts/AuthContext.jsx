// src/contexts/AuthContext.jsx
// Provides Firebase auth state to the whole app via React Context.
// The Supabase client is NOT initialised here — it reads auth.currentUser
// lazily via its own accessToken callback.

import { createContext, useContext, useEffect, useState } from 'react'
import {
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthState,
} from '@/lib/firebase'

const AuthContext = createContext(null)

/**
 * Wrap your app in <AuthProvider> to make useAuth() available everywhere.
 *
 * Exposed values:
 *   user     — Firebase User object (null when signed out)
 *   loading  — true while the initial auth state is being determined
 *   signIn(email, password) — signs in with Firebase, force-refreshes token
 *   signOut()               — signs out of Firebase
 */
export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Subscribe once; onAuthStateChanged fires immediately with the current state.
    const unsubscribe = subscribeToAuthState((firebaseUser) => {
      setUser(firebaseUser)
      setLoading(false)
    })
    return unsubscribe   // cleanup on unmount
  }, [])

  const value = {
    user,
    loading,
    signIn:          signInWithEmail,
    signUp:          signUpWithEmail,
    signInWithGoogle,
    signOut:         signOutUser,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

/** Consume auth state anywhere in the tree. */
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
