import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthState } from '@/hooks/useAuth'

export default function ProtectedRoute({ children }) {
  const { status, sessionRestoration } = useAuthState()
  const location = useLocation()

  if (status === 'authenticated') {
    return children ?? <Outlet />
  }

  if (sessionRestoration !== 'complete' || status === 'restoring' || status === 'authenticating') {
    return (
      <main className="auth-route-loading" aria-busy="true" aria-live="polite">
        <p role="status">Checking your session…</p>
      </main>
    )
  }

  return (
    <Navigate
      to="/login"
      replace
      state={{ from: {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      } }}
    />
  )
}
