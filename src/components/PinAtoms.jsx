// src/components/PinAtoms.jsx
// Shared UI atoms used by both LockScreen and PinSetup.
// Kept in one file so both screens look and feel identical.

import { motion } from 'framer-motion'

export const BRASS   = '#C9A227'
export const BRASS_D = '#8B6914'
export const BRASS_L = '#E8C04A'
export const CREAM   = '#F6EEE0'
export const BROWN   = '#5C4A2A'
export const MUTED   = '#9E8B72'
export const LINE    = 'rgba(201,162,39,0.10)'

// ── Paper ruled-line texture ──────────────────────────────────────────────────
export function PaperTexture() {
  return (
    <div
      aria-hidden
      style={{
        position:        'fixed',
        inset:           0,
        pointerEvents:   'none',
        zIndex:          0,
        backgroundImage: `repeating-linear-gradient(
          transparent,
          transparent 27px,
          ${LINE} 27px,
          ${LINE} 28px
        )`,
      }}
    />
  )
}

// ── Brass padlock SVG ─────────────────────────────────────────────────────────
// isOpen: boolean — lifts the shackle and adds a gold glow
export function Padlock({ isOpen = false }) {
  return (
    <motion.svg
      width="72" height="90"
      viewBox="0 0 72 90"
      animate={{
        filter: isOpen
          ? 'drop-shadow(0 0 14px rgba(201,162,39,0.85)) brightness(1.25)'
          : 'drop-shadow(0 4px 10px rgba(0,0,0,0.22)) brightness(1)',
      }}
      transition={{ duration: 0.4 }}
    >
      <defs>
        <linearGradient id="brass-body" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor={BRASS_L} />
          <stop offset="45%"  stopColor={BRASS}   />
          <stop offset="100%" stopColor={BRASS_D}  />
        </linearGradient>
        <linearGradient id="brass-shackle" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%"   stopColor={BRASS_L} />
          <stop offset="100%" stopColor={BRASS}   />
        </linearGradient>
      </defs>

      {/* Shackle — lifts when open */}
      <motion.g
        animate={{ y: isOpen ? -20 : 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      >
        <path
          d="M 16 46 L 16 24 A 20 18 0 0 1 56 24 L 56 46"
          stroke="url(#brass-shackle)"
          strokeWidth="9"
          strokeLinecap="round"
          fill="none"
        />
      </motion.g>

      {/* Body */}
      <rect x="4" y="40" width="64" height="48" rx="11" fill="url(#brass-body)" />

      {/* Rivet details — top corners */}
      <circle cx="14" cy="50" r="3" fill={BRASS_L} opacity="0.5" />
      <circle cx="58" cy="50" r="3" fill={BRASS_L} opacity="0.5" />

      {/* Keyhole — teardrop */}
      <circle cx="36" cy="59" r="7"   fill={CREAM} opacity="0.88" />
      <rect   x="32.5" y="59" width="7" height="13" rx="3.5" fill={CREAM} opacity="0.88" />
    </motion.svg>
  )
}

// ── PIN dots ──────────────────────────────────────────────────────────────────
// shakeControls: framer-motion AnimationControls (useAnimation())
// count: number of filled dots (0–4)
export function PinDots({ count, shakeControls }) {
  return (
    <motion.div
      animate={shakeControls}
      style={{ display: 'flex', gap: 20, marginBottom: 44 }}
    >
      {[0, 1, 2, 3].map(i => (
        <motion.div
          key={i}
          animate={
            i < count
              ? { backgroundColor: BRASS, scale: [1, 1.3, 1] }
              : { backgroundColor: 'transparent', scale: 1 }
          }
          transition={{ duration: 0.14 }}
          style={{
            width:        14,
            height:       14,
            borderRadius: '50%',
            border:       `2px solid ${BRASS}`,
          }}
        />
      ))}
    </motion.div>
  )
}

// ── Single key ────────────────────────────────────────────────────────────────
function Key({ label, onPress, disabled }) {
  const isBack = label === '⌫'
  return (
    <motion.button
      id={`pin-key-${label === '⌫' ? 'back' : label}`}
      whileTap={disabled ? {} : { scale: 0.88, backgroundColor: 'rgba(201,162,39,0.18)' }}
      onClick={() => !disabled && onPress(label)}
      style={{
        width:          68,
        height:         68,
        borderRadius:   14,
        background:     isBack ? 'transparent' : 'rgba(255,255,255,0.55)',
        border:         `1px solid rgba(201,162,39,${isBack ? '0' : '0.28'})`,
        color:          isBack ? MUTED : BROWN,
        fontSize:       isBack ? 22 : 26,
        fontFamily:     isBack ? 'inherit' : "'Playfair Display', Georgia, serif",
        fontWeight:     500,
        cursor:         disabled ? 'default' : 'pointer',
        boxShadow:      isBack
          ? 'none'
          : 'inset 0 1px 0 rgba(255,255,255,0.9), 0 2px 6px rgba(0,0,0,0.07)',
        backdropFilter: 'blur(6px)',
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        opacity:        disabled ? 0.45 : 1,
        transition:     'opacity 0.2s',
        userSelect:     'none',
      }}
    >
      {label}
    </motion.button>
  )
}

// ── Numeric keypad ────────────────────────────────────────────────────────────
// Layout: 1–9 top three rows, then ⌫ / 0 / empty on last row
export function Keypad({ onPress, disabled }) {
  const keys = ['1','2','3','4','5','6','7','8','9','⌫','0','']
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
      {keys.map((k, i) =>
        k === ''
          ? <div key={i} />
          : <Key key={i} label={k} onPress={onPress} disabled={disabled} />
      )}
    </div>
  )
}
