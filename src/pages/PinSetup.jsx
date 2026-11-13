// src/pages/PinSetup.jsx
// First-time PIN setup — only shown when no PIN exists in the database.
// The diary speaks to the user, not software:
//   Stage 1: "Choose your secret."  → enter any 4 digits
//   Stage 2: "Once more."           → confirm
//   Mismatch → dots shake, reset to stage 1. No text scolding.
//   Match    → set_pin() RPC → onComplete() → cover swings open

import { useState, useCallback, useEffect } from 'react'
import { motion, useAnimation, AnimatePresence } from 'framer-motion'
import { supabase }                     from '@/lib/supabase'
import {
  CREAM, BROWN, MUTED, BRASS,
  PaperTexture, Padlock, PinDots, Keypad,
} from '@/components/PinAtoms'

// The subtitle fades between stage messages — no app-speak anywhere
const STAGE_LABEL = {
  first:   'Choose your secret.',
  confirm: 'Once more.',
  saving:  '',
}

export default function PinSetup({ onComplete }) {
  const [stage,    setStage]    = useState('first')    // first | confirm | saving
  const [firstPin, setFirstPin] = useState('')
  const [pin,      setPin]      = useState('')

  const shakeControls = useAnimation()
  const lockControls  = useAnimation()

  const handleKey = useCallback(async (key) => {
    if (stage === 'saving') return

    if (key === '⌫') {
      setPin(p => p.slice(0, -1))
      return
    }

    const next = pin + key
    setPin(next)
    if (next.length < 4) return

    // ── 4th digit reached ────────────────────────────────────────────────
    if (stage === 'first') {
      setFirstPin(next)
      setPin('')
      setStage('confirm')
      return
    }

    // ── Confirmation stage ───────────────────────────────────────────────
    if (next === firstPin) {
      setStage('saving')

      // Save PIN via SECURITY DEFINER RPC
      const { error } = await supabase.rpc('set_pin', { pin_attempt: next })

      if (!error) {
        // Click animation before handing off to PinGate
        await lockControls.start({
          rotate:     [-4, 4, -2, 1, 0],
          scale:      [1, 1.1, 1.06, 1.03, 1],
          transition: { duration: 0.35 },
        })
        await new Promise(r => setTimeout(r, 440))
        onComplete()
      } else {
        // RPC failed — reset quietly
        setPin('')
        setFirstPin('')
        setStage('first')
      }
    } else {
      // Mismatch — shake only, no text
      await shakeControls.start({
        x:          [-11, 11, -9, 9, -6, 6, -3, 3, 0],
        transition: { duration: 0.45 },
      })
      setPin('')
      setFirstPin('')
      setStage('first')
    }
  }, [pin, stage, firstPin, lockControls, shakeControls, onComplete])

  const isOpen = stage === 'saving'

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

      {/* Date */}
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

      {/* Padlock */}
      <motion.div
        animate={lockControls}
        style={{ position: 'relative', zIndex: 1, marginBottom: 28 }}
      >
        <Padlock isOpen={isOpen} />
      </motion.div>

      {/* Diary-speak subtitle — fades between stage messages */}
      <div style={{ position: 'relative', zIndex: 1, height: 32, marginBottom: 16 }}>
        <AnimatePresence mode="wait">
          <motion.p
            key={stage}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{    opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            style={{
              fontFamily:  "'Playfair Display', Georgia, serif",
              color:       BROWN,
              fontSize:    17,
              fontWeight:  400,
              fontStyle:   'italic',
              textAlign:   'center',
              margin:      0,
            }}
          >
            {STAGE_LABEL[stage]}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* PIN dots + keypad */}
      <div style={{ position: 'relative', zIndex: 1, marginTop: 16 }}>
        <PinDots count={pin.length} shakeControls={shakeControls} />
        <Keypad  onPress={handleKey} disabled={stage === 'saving'} />
      </div>
    </div>
  )
}
