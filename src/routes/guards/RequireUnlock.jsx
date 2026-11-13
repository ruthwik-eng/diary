import { Navigate, Outlet } from 'react-router-dom'
import { useUnlock } from '@/contexts/UnlockContext'

export default function RequireUnlock() {
  const { isUnlocked } = useUnlock()

  return isUnlocked ? <Outlet /> : <Navigate to="/unlock" replace />
}
