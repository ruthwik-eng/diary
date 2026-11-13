// src/pages/Unlock.jsx
// Handles the unlock gate transition using the existing LockScreen and PinSetup components.

import { useState, useEffect }        from 'react'
import { motion, AnimatePresence }    from 'framer-motion'
import { useNavigate }                from 'react-router-dom'
import { supabase }                   from '@/lib/supabase'
import { useUnlock }                  from '@/contexts/UnlockContext'
import LockScreen                     from '@/pages/LockScreen'
import PinSetup                       from '@/pages/PinSetup'
import { CREAM }                      from '@/components/PinAtoms'

export default function Unlock() {
  const [status, setStatus] = useState('loading')
  const { unlock } = useUnlock()
  const navigate = useNavigate()

  useEffect(() => {
    supabase
      .rpc('has_pin')
      .then(({ data, error }) => {
        if (error) {
          console.error('[Unlock] has_pin RPC failed:', error)
          setStatus('locked')
          return
        }
        setStatus(data ? 'locked' : 'setup')
      })
      .catch((err) => {
        console.error('[Unlock] has_pin error:', err)
        setStatus('locked')
      })
  }, [])

  const handleUnlock = () => {
    setStatus('unlocked')
  }

  const handleExitComplete = () => {
    if (status === 'unlocked') {
      unlock()
      // Redirect to /diary which will resolve to /diary/:today
      navigate('/diary', { replace: true })
    }
  }

  return (
    <div style={{ perspective: '1100px', minHeight: '100vh', position: 'relative', overflow: 'hidden', backgroundColor: CREAM }}>
      <AnimatePresence onExitComplete={handleExitComplete}>
        {status !== 'unlocked' && (
          <motion.div
            key="pin-gate"
            style={{
              position:       'absolute',
              inset:          0,
              zIndex:         10,
              transformOrigin: '0% 50%',       // hinge on left edge
              transformStyle: 'preserve-3d',
            }}
            exit={{
              rotateY:    -105,
              transition: { duration: 0.88, ease: [0.4, 0, 0.2, 1] },
            }}
          >
            {status === 'loading' && (
              <div style={{ backgroundColor: CREAM, width: '100%', height: '100%' }} />
            )}

            {status === 'setup' && (
              <PinSetup onComplete={handleUnlock} />
            )}

            {status === 'locked' && (
              <LockScreen onUnlock={handleUnlock} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
