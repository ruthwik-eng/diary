// src/App.jsx
// Root router with route guards and session unlock state management.

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth }                   from '@/contexts/AuthContext'
import { UnlockProvider, useUnlock }               from '@/contexts/UnlockContext'
import RequireAuth                                 from '@/routes/guards/RequireAuth'
import RequireUnlock                               from '@/routes/guards/RequireUnlock'
import Login                                       from '@/pages/Login'
import Unlock                                      from '@/pages/Unlock'
import DiaryPage                                   from '@/pages/DiaryPage'

/** Redirects already authenticated users away from the login page */
function LoginGuard() {
  const { user, loading } = useAuth()
  const { isUnlocked } = useUnlock()

  if (loading) {
    return <div style={{ background: '#F6EEE0', minHeight: '100vh' }} />
  }

  if (user) {
    return <Navigate to={isUnlocked ? '/diary' : '/unlock'} replace />
  }

  return <Login />
}

/** Redirects /diary without date to /diary/:today */
function DiaryRedirect() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  const todayStr = `${year}-${month}-${day}`
  
  return <Navigate to={`/diary/${todayStr}`} replace />
}

/** Smart catch-all router that directs users to the appropriate state page */
function AppCatchAll() {
  const { user, loading } = useAuth()
  const { isUnlocked } = useUnlock()

  if (loading) {
    return <div style={{ background: '#F6EEE0', minHeight: '100vh' }} />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!isUnlocked) {
    return <Navigate to="/unlock" replace />
  }

  return <Navigate to="/diary" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <UnlockProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginGuard />} />

            {/* Authenticated routes */}
            <Route element={<RequireAuth />}>
              <Route path="/unlock" element={<Unlock />} />

              {/* Unlocked routes */}
              <Route element={<RequireUnlock />}>
                <Route path="/diary" element={<DiaryRedirect />} />
                <Route path="/diary/:date" element={<DiaryPage />} />
              </Route>
            </Route>

            {/* Catch-all route redirects based on state */}
            <Route path="*" element={<AppCatchAll />} />
          </Routes>
        </BrowserRouter>
      </UnlockProvider>
    </AuthProvider>
  )
}
