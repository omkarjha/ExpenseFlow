import { act, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { createAppStore } from '@/app/store'
import { login, logout, restoreSession } from './authSlice'
import { useAuth } from '@/hooks/useAuth'
import authApi from '@/lib/api/authApi'

vi.mock('@/lib/api/authApi', () => ({
  default: {
    login: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
  },
}))

const safeUser = { id: 'user-1', name: 'Expense Tester', email: 'employee@example.com', role: 'EMPLOYEE' }
const sessionResponse = { accessToken: 'in-memory-access-token', user: safeUser }

function wrapperFor(store) {
  return ({ children }) => createElement(Provider, { store }, children)
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('authentication Redux state', () => {
  it('starts unauthenticated with no user or token', () => {
    const store = createAppStore()

    expect(store.getState().auth).toMatchObject({
      user: null,
      accessToken: null,
      status: 'unauthenticated',
      isLoading: false,
      error: null,
      sessionRestoration: 'idle',
    })
  })

  it('transitions through login loading and stores only safe user fields and the access token', async () => {
    let resolveLogin
    authApi.login.mockReturnValue(new Promise((resolve) => { resolveLogin = resolve }))
    const store = createAppStore()
    const pending = store.dispatch(login({ email: safeUser.email, password: 'private-password' }))

    expect(store.getState().auth).toMatchObject({ status: 'authenticating', isLoading: true, error: null })
    resolveLogin({
      ...sessionResponse,
      refreshToken: 'must-not-enter-state',
      user: { ...safeUser, passwordHash: 'must-not-enter-state', taxId: 'private-field' },
    })
    await pending

    const state = store.getState().auth
    expect(state).toMatchObject({ status: 'authenticated', isLoading: false, accessToken: sessionResponse.accessToken })
    expect(state.user).toEqual(safeUser)
    expect(JSON.stringify(state)).not.toContain('private-password')
    expect(JSON.stringify(state)).not.toContain('must-not-enter-state')
    expect(JSON.stringify(state)).not.toContain('private-field')
  })

  it('keeps a failed login unauthenticated and exposes only a safe error', async () => {
    authApi.login.mockRejectedValue({
      response: { status: 401, data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } } },
    })
    const store = createAppStore()

    await store.dispatch(login({ email: safeUser.email, password: 'wrong-password' }))

    expect(store.getState().auth).toMatchObject({
      user: null,
      accessToken: null,
      status: 'unauthenticated',
      isLoading: false,
      error: { status: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
    })
  })

  it('restores the session from the refresh endpoint and only stores the returned access token', async () => {
    authApi.refreshAccessToken.mockResolvedValue(sessionResponse)
    const store = createAppStore()

    await store.dispatch(restoreSession())

    expect(authApi.refreshAccessToken).toHaveBeenCalledOnce()
    expect(store.getState().auth).toMatchObject({
      user: safeUser,
      accessToken: sessionResponse.accessToken,
      status: 'authenticated',
      isLoading: false,
      sessionRestoration: 'complete',
    })
    expect(JSON.stringify(store.getState())).not.toContain('refreshToken')
  })

  it('clears session state after failed restoration and only attempts restoration once', async () => {
    authApi.refreshAccessToken.mockRejectedValue(new Error('private server detail'))
    const store = createAppStore()

    await Promise.all([store.dispatch(restoreSession()), store.dispatch(restoreSession())])

    expect(authApi.refreshAccessToken).toHaveBeenCalledOnce()
    expect(store.getState().auth).toMatchObject({
      user: null,
      accessToken: null,
      status: 'unauthenticated',
      isLoading: false,
      sessionRestoration: 'complete',
      error: { code: 'CLIENT_ERROR', message: expect.not.stringContaining('private server detail') },
    })
  })

  it('clears user and access token immediately on logout and stays clear when the request fails', async () => {
    authApi.logout.mockRejectedValue(new Error('logout failed'))
    const store = createAppStore({ auth: {
      user: safeUser,
      accessToken: sessionResponse.accessToken,
      status: 'authenticated',
      isLoading: false,
      error: null,
      sessionRestoration: 'complete',
      activeRequestId: null,
    } })

    await store.dispatch(logout())

    expect(authApi.logout).toHaveBeenCalledOnce()
    expect(store.getState().auth).toMatchObject({
      user: null, accessToken: null, status: 'unauthenticated', isLoading: false,
      error: { code: 'CLIENT_ERROR' },
    })
  })

  it('ignores a stale login response after logout starts', async () => {
    let resolveLogin
    authApi.login.mockReturnValue(new Promise((resolve) => { resolveLogin = resolve }))
    authApi.logout.mockResolvedValue({ message: 'Logged out successfully.' })
    const store = createAppStore()

    const loginRequest = store.dispatch(login({ email: safeUser.email, password: 'private-password' }))
    await store.dispatch(logout())
    resolveLogin(sessionResponse)
    await loginRequest

    expect(store.getState().auth).toMatchObject({
      user: null, accessToken: null, status: 'unauthenticated', isLoading: false,
    })
  })

  it('exposes authentication state and actions through the reusable hook', async () => {
    authApi.refreshAccessToken.mockResolvedValue(sessionResponse)
    const store = createAppStore()
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperFor(store) })

    await act(async () => { await result.current.restoreSession() })

    expect(result.current.status).toBe('authenticated')
    expect(result.current.user).toEqual(safeUser)
    expect(typeof result.current.logout).toBe('function')
  })

  it('does not persist auth state to browser storage', async () => {
    authApi.login.mockResolvedValue(sessionResponse)
    const store = createAppStore()

    await store.dispatch(login({ email: safeUser.email, password: 'private-password' }))

    expect(window.localStorage.length).toBe(0)
    expect(window.sessionStorage.length).toBe(0)
    expect(store.getState().auth.accessToken).toBe(sessionResponse.accessToken)
  })
})
