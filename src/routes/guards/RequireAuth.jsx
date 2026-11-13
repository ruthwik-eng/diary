import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

export default function RequireAuth() {
  const { user, loading } = useAuth()

  if (loading) {
    return <div style={{ background: '#F6EEE0', minHeight: '100vh' }} />
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />
}
