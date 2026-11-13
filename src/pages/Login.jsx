// src/pages/Login.jsx
// Polished Firebase auth page — sign in / sign up with friendly error messages.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { CREAM, MUTED, BROWN, BRASS, PaperTexture } from '@/components/PinAtoms'

// ── Friendly error mapper ─────────────────────────────────────────────────────
function friendlyError(err) {
  const code = err?.code || ''
  const map = {
    'auth/invalid-credential':        'Incorrect email or password. Please try again.',
    'auth/wrong-password':            'Incorrect password. Please try again.',
    'auth/user-not-found':            'No account found with this email.',
    'auth/invalid-email':             'Please enter a valid email address.',
    'auth/email-already-in-use':      'An account with this email already exists. Try signing in instead.',
    'auth/weak-password':             'Password must be at least 6 characters.',
    'auth/too-many-requests':         'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed':    'Network error. Check your connection and try again.',
    'auth/popup-closed-by-user':      null, // silent — user cancelled
    'auth/cancelled-popup-request':   null,
    'auth/popup-blocked':             'Pop-up was blocked by your browser. Please allow pop-ups for this site.',
    'auth/account-exists-with-different-credential':
      'An account already exists with a different sign-in method. Try another way.',
  }
  if (code in map) return map[code]
  // Fallback: strip the "Firebase: " prefix and the (auth/...) suffix
  const raw = err?.message || 'Something went wrong. Please try again.'
  return raw
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\(auth\/[^)]+\)\.?$/, '')
    .trim()
}

// ── SVG Icons ─────────────────────────────────────────────────────────────────
function GoogleIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'block', flexShrink: 0 }}>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  )
}

function EyeIcon({ open }) {
  return open ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

// ── Shared styles ─────────────────────────────────────────────────────────────
const SERIF = "'Playfair Display', Georgia, serif"
const BODY  = "'EB Garamond', Georgia, serif"

const btnBase = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '10px',
  backgroundColor: 'rgba(255, 255, 255, 0.6)',
  border: '1px solid rgba(201, 162, 39, 0.3)',
  color: BROWN,
  fontFamily: SERIF,
  fontSize: '15px',
  fontWeight: 500,
  padding: '12px',
  borderRadius: '6px',
  transition: 'all 0.2s ease',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.8), 0 2px 4px rgba(0,0,0,0.05)',
}

function hoverHandlers(busy) {
  return {
    onMouseOver:  e => !busy && (e.currentTarget.style.backgroundColor = 'rgba(201,162,39,0.1)'),
    onMouseOut:   e => !busy && (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.6)'),
    onMouseDown:  e => !busy && (e.currentTarget.style.transform = 'scale(0.98)'),
    onMouseUp:    e => !busy && (e.currentTarget.style.transform = 'scale(1)'),
  }
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function Login() {
  const { signIn, signUp, signInWithGoogle, user } = useAuth()
  const navigate = useNavigate()

  const [mode,         setMode]         = useState('signin') // 'signin' | 'signup'
  const [email,        setEmail]        = useState('')
  const [password,     setPassword]     = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error,        setError]        = useState(null)
  const [busy,         setBusy]         = useState(false)

  if (user) {
    navigate('/', { replace: true })
    return null
  }

  const isSignUp = mode === 'signup'

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    // Client-side validation for friendlier UX
    if (isSignUp && password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setBusy(true)
    try {
      if (isSignUp) {
        await signUp(email.trim(), password)
      } else {
        await signIn(email.trim(), password)
      }
      navigate('/', { replace: true })
    } catch (err) {
      const msg = friendlyError(err)
      if (msg) setError(msg)
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogleSignIn() {
    setError(null)
    setBusy(true)
    try {
      await signInWithGoogle()
      navigate('/', { replace: true })
    } catch (err) {
      const msg = friendlyError(err)
      if (msg) setError(msg)
    } finally {
      setBusy(false)
    }
  }

  function toggleMode() {
    setMode(m => m === 'signin' ? 'signup' : 'signin')
    setError(null)
  }

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: CREAM,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      padding: '20px'
    }}>
      <PaperTexture />

      <div style={{
        position: 'relative',
        zIndex: 10,
        width: '100%',
        maxWidth: '380px',
        background: 'rgba(255, 255, 255, 0.45)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(201, 162, 39, 0.2)',
        borderRadius: '8px',
        padding: '40px 32px 28px',
        boxShadow: '0 8px 32px rgba(92, 74, 42, 0.08)'
      }}>

        {/* Title */}
        <h1 style={{
          fontFamily: SERIF,
          fontSize: '28px',
          color: BROWN,
          textAlign: 'center',
          marginBottom: '6px',
          fontWeight: 600,
          letterSpacing: '0.5px'
        }}>
          My Diary
        </h1>

        {/* Subtitle */}
        <p style={{
          fontFamily: BODY,
          fontSize: '15px',
          color: MUTED,
          textAlign: 'center',
          fontStyle: 'italic',
          marginBottom: '28px'
        }}>
          {isSignUp ? 'Create your diary account' : 'Welcome back'}
        </p>

        {/* Error banner */}
        {error && (
          <div style={{
            background: 'rgba(168, 50, 50, 0.06)',
            border: '1px solid rgba(168, 50, 50, 0.15)',
            borderRadius: '6px',
            padding: '10px 14px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px'
          }}>
            <span style={{ color: '#A83232', fontSize: '16px', lineHeight: 1, flexShrink: 0, marginTop: '1px' }}>✦</span>
            <span style={{
              color: '#A83232',
              fontSize: '14px',
              fontFamily: BODY,
              lineHeight: 1.4
            }}>
              {error}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>

          {/* Email */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontFamily: SERIF, fontSize: '14px', color: MUTED, fontStyle: 'italic' }}>
              Email
            </span>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={busy}
              placeholder="you@example.com"
              style={{
                background: 'transparent',
                border: 'none',
                borderBottom: `1px solid ${MUTED}`,
                outline: 'none',
                padding: '6px 0',
                fontSize: '16px',
                color: BROWN,
                fontFamily: 'inherit',
              }}
            />
          </label>

          {/* Password */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontFamily: SERIF, fontSize: '14px', color: MUTED, fontStyle: 'italic' }}>
              Password
            </span>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                disabled={busy}
                placeholder={isSignUp ? 'At least 6 characters' : '••••••••'}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: `1px solid ${MUTED}`,
                  outline: 'none',
                  padding: '6px 32px 6px 0',
                  fontSize: '16px',
                  color: BROWN,
                  fontFamily: 'inherit',
                }}
              />
              <button
                type="button"
                tabIndex="-1"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: '8px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: MUTED,
                  padding: 0,
                  display: 'flex',
                }}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                <EyeIcon open={showPassword} />
              </button>
            </div>
          </label>

          {/* Submit */}
          <button
            id="sign-in-btn"
            type="submit"
            disabled={busy}
            style={{
              ...btnBase,
              marginTop: '4px',
              fontSize: '16px',
              cursor: busy ? 'default' : 'pointer',
              opacity: busy ? 0.6 : 1,
            }}
            {...hoverHandlers(busy)}
          >
            {busy
              ? (isSignUp ? 'Creating account...' : 'Opening...')
              : (isSignUp ? 'Create Account' : 'Open Diary')
            }
          </button>
        </form>

        {/* Divider */}
        <div style={{ display: 'flex', alignItems: 'center', margin: '18px 0', gap: '12px' }}>
          <div style={{ flex: 1, height: '1px', background: 'rgba(201, 162, 39, 0.2)' }} />
          <span style={{ fontFamily: BODY, fontSize: '14px', color: MUTED, fontStyle: 'italic' }}>or</span>
          <div style={{ flex: 1, height: '1px', background: 'rgba(201, 162, 39, 0.2)' }} />
        </div>

        {/* Google */}
        <button
          id="google-sign-in-btn"
          type="button"
          onClick={handleGoogleSignIn}
          disabled={busy}
          style={{
            ...btnBase,
            cursor: busy ? 'default' : 'pointer',
            opacity: busy ? 0.6 : 1,
          }}
          {...hoverHandlers(busy)}
        >
          <GoogleIcon size={18} />
          <span>Continue with Google</span>
        </button>

        {/* Toggle sign-in / sign-up */}
        <p style={{
          textAlign: 'center',
          marginTop: '20px',
          fontFamily: BODY,
          fontSize: '14px',
          color: MUTED,
        }}>
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button
            type="button"
            onClick={toggleMode}
            style={{
              background: 'none',
              border: 'none',
              color: BROWN,
              fontFamily: BODY,
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              textDecoration: 'underline',
              textUnderlineOffset: '2px',
              padding: 0,
            }}
          >
            {isSignUp ? 'Sign in' : 'Sign up'}
          </button>
        </p>
      </div>
    </div>
  )
}
