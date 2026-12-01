import { useDispatch, useSelector } from 'react-redux'
import { login, logout, restoreSession } from '@/features/auth/authSlice'

export function useAuthState() {
  return useSelector((state) => state.auth)
}

export function useAuthDispatch() {
  return useDispatch()
}

export function useAuth() {
  const dispatch = useAuthDispatch()
  const auth = useAuthState()

  return {
    ...auth,
    login: (credentials) => dispatch(login(credentials)),
    logout: () => dispatch(logout()),
    restoreSession: () => dispatch(restoreSession()),
  }
}
