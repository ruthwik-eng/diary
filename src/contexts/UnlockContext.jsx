import { createContext, useContext, useState } from 'react'

const UnlockContext = createContext(null)

export function UnlockProvider({ children }) {
  const [isUnlocked, setIsUnlocked] = useState(false)

  const unlock = () => setIsUnlocked(true)
  const lock = () => setIsUnlocked(false)

  return (
    <UnlockContext.Provider value={{ isUnlocked, unlock, lock }}>
      {children}
    </UnlockContext.Provider>
  )
}

export function useUnlock() {
  const context = useContext(UnlockContext)
  if (!context) {
    throw new Error('useUnlock must be used within an UnlockProvider')
  }
  return context
}
