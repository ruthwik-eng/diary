// src/pages/LockScreen.jsx
// The opening ritual — feels like turning a key, not entering a password.
//
// Animation sequence on correct PIN:
//   1. Lock "clicks" — quick rotate + scale burst (0.35 s)
//   2. Shackle lifts + golden glow (spring, 0.4 s overlap)
//   3. onUnlock() fires — PinGate's AnimatePresence handles the cover swing
//
// Wrong PIN: dots shake gently (0.45 s). No text. No colour change. Nothing else.

import { useState, useCallback, useEffect } from 'react'
import { motion, useAnimation }         from 'framer-motion'
import { supabase }                     from '@/lib/supabase'
import {
  CREAM, BROWN, MUTED,
  PaperTexture, Padlock, PinDots, Keypad,
} from '@/components/PinAtoms'

export default function LockScreen({ onUnlock }) {
  const [pin,   setPin]   = useState('')
  const [phase, setPhase] = useState('idle')   // idle | checking | unlocking

  const shakeControls = useAnimation()
  const lockControls  = useAnimation()

  const handleKey = useCallback(async (key) => {
    if (phase !== 'idle') return

    if (key === '⌫') {
      setPin(p => p.slice(0, -1))
      return
    }

    const next = pin + key
    setPin(next)
    if (next.length < 4) return

    // ── 4th digit entered — verify immediately ────────────────────────────
    setPhase('checking')

    try {
      const { data: correct, error } = await supabase.rpc('verify_pin', { pin_attempt: next })

      if (error) {
        console.error('[LockScreen] verify_pin RPC failed:', error)
        throw error
      }

      if (correct) {
        setPhase('unlocking')

        // Step 1: lock clicks — tiny rotation burst + scale
        await lockControls.start({
          rotate:     [-4, 4, -2, 1, 0],
          scale:      [1, 1.1, 1.06, 1.03, 1],
          transition: { duration: 0.35, ease: 'easeInOut' },
        })

        // Step 2: hold briefly while shackle lifts (Padlock responds to isOpen=true)
        await new Promise(r => setTimeout(r, 440))

        // Step 3: hand off — PinGate's AnimatePresence plays the cover swing
        onUnlock()

      } else {
        // ── Wrong PIN — dots shake, nothing else ─────────────────────────
        await shakeControls.start({
          x:          [-11, 11, -9, 9, -6, 6, -3, 3, 0],
          transition: { duration: 0.45, ease: 'easeInOut' },
        })
        setPin('')
        setPhase('idle')
      }
    } catch (err) {
      console.error('[LockScreen] verify_pin caught error:', err)
      // Network / RPC error — reset silently
      setPin('')
      setPhase('idle')
    }
  }, [pin, phase, lockControls, shakeControls, onUnlock])

  const isOpen = phase === 'unlocking'

  // ── Keyboard support ────────────────────────────────────────────────────────
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key >= '0' && e.key <= '9') {
        handleKey(e.key)
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        handleKey('⌫')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleKey])

  return (
    <div
      style={{
        backgroundColor: CREAM,
        minHeight:       '100vh',
        display:         'flex',
        flexDirection:   'column',
        alignItems:      'center',
        justifyContent:  'center',
        position:        'relative',
      }}
    >
      <PaperTexture />

      {/* Date — diary header style */}
      <p
        style={{
          position:      'relative',
          zIndex:        1,
          fontFamily:    "'Playfair Display', Georgia, serif",
          color:         MUTED,
          fontSize:      11,
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          marginBottom:  52,
        }}
      >
        {new Date().toLocaleDateString('en-US', {
          weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
        })}
      </p>

      {/* Padlock — wrapped in lockControls for the click animation */}
      <motion.div
        animate={lockControls}
        style={{ position: 'relative', zIndex: 1, marginBottom: 28 }}
      >
        <Padlock isOpen={isOpen} />
      </motion.div>

      {/* Title */}
      <h1
        style={{
          position:      'relative',
          zIndex:        1,
          fontFamily:    "'Playfair Display', Georgia, serif",
          color:         BROWN,
          fontSize:      22,
          fontWeight:    400,
          fontStyle:     'italic',
          marginBottom:  40,
          letterSpacing: '0.02em',
        }}
      >
        My Diary
      </h1>

      {/* PIN dots + keypad */}
      <div style={{ position: 'relative', zIndex: 1 }}>
        <PinDots count={pin.length} shakeControls={shakeControls} />
        <Keypad  onPress={handleKey} disabled={phase !== 'idle'} />
      </div>
    </div>
  )
}
