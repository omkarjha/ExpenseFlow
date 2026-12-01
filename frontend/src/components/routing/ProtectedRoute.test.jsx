import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppStore } from '@/app/store'
import { initialAuthState, restoreSession } from '@/features/auth/authSlice'
import LoginPage from '@/features/auth/pages/LoginPage'
import authApi from '@/lib/api/authApi'
import ProtectedRoute from './ProtectedRoute'

vi.mock('@/lib/api/authApi', () => ({
  default: {
    login: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
  },
}))

const safeSession = {
  accessToken: 'in-memory-access-token',
  user: { id: 'user-1', name: 'Test User', email: 'test@example.com', role: 'EMPLOYEE' },
}

function createStore(overrides = {}) {
  return createAppStore({ auth: { ...initialAuthState, sessionRestoration: 'complete', ...overrides } })
}

function DestinationPage() {
  const location = useLocation()
  const { role, pageId } = useParams()
  return <main>Protected destination: {location.pathname}{location.search}{location.hash} ({role} {pageId})</main>
}

function renderRoutes({ store, initialEntry = '/app/employee/overview', useLoginPage = false }) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={useLoginPage ? <LoginPage /> : <main>Public login page</main>} />
          <Route path="/app/:role/:pageId" element={<ProtectedRoute><DestinationPage /></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to login and preserves the destination', () => {
    const store = createStore()
    renderRoutes({ store, initialEntry: '/app/manager/overview?tab=pending#table' })

    expect(screen.getByText('Public login page')).toBeInTheDocument()
    expect(screen.queryByText(/Protected destination/)).not.toBeInTheDocument()
  })

  it('renders protected content only for an authenticated user', () => {
    const store = createStore({ status: 'authenticated', user: safeSession.user, accessToken: safeSession.accessToken })
    renderRoutes({ store })

    expect(screen.getByText('Protected destination: /app/employee/overview (employee overview)')).toBeInTheDocument()
  })

  it('shows an accessible loading state while session restoration is unresolved', () => {
    const store = createStore({ sessionRestoration: 'pending', status: 'restoring', isLoading: true })
    renderRoutes({ store })

    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…')
    expect(screen.queryByText(/Protected destination/)).not.toBeInTheDocument()
    expect(screen.queryByText('Public login page')).not.toBeInTheDocument()
  })

  it('does not render protected content in the initial idle state before restoration starts', () => {
    const store = createAppStore()
    renderRoutes({ store })

    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…')
    expect(screen.queryByText(/Protected destination/)).not.toBeInTheDocument()
  })

  it('redirects after failed session restoration', async () => {
    authApi.refreshAccessToken.mockRejectedValue(new Error('internal refresh failure'))
    const store = createAppStore()
    renderRoutes({ store })

    await act(async () => { await store.dispatch(restoreSession()) })

    expect(authApi.refreshAccessToken).toHaveBeenCalledOnce()
    expect(await screen.findByText('Public login page')).toBeInTheDocument()
    expect(screen.queryByText(/Protected destination/)).not.toBeInTheDocument()
    expect(store.getState().auth).toMatchObject({ status: 'unauthenticated', user: null, accessToken: null })
  })

  it('permits protected access after successful session restoration', async () => {
    authApi.refreshAccessToken.mockResolvedValue(safeSession)
    const store = createAppStore()
    renderRoutes({ store })

    await act(async () => { await store.dispatch(restoreSession()) })

    expect(await screen.findByText('Protected destination: /app/employee/overview (employee overview)')).toBeInTheDocument()
    expect(store.getState().auth.status).toBe('authenticated')
  })

  it('never flashes protected content before a pending restoration resolves', async () => {
    let resolveRefresh
    authApi.refreshAccessToken.mockReturnValue(new Promise((resolve) => { resolveRefresh = resolve }))
    const store = createAppStore()
    renderRoutes({ store })

    let restoration
    act(() => { restoration = store.dispatch(restoreSession()) })
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByText(/Protected destination/)).not.toBeInTheDocument()

    await act(async () => { resolveRefresh(safeSession); await restoration })
    expect(screen.getByText('Protected destination: /app/employee/overview (employee overview)')).toBeInTheDocument()
  })

  it('redirects an authenticated visitor from login to the authenticated landing page', () => {
    const store = createStore({ status: 'authenticated', user: { ...safeSession.user, role: 'MANAGER' }, accessToken: safeSession.accessToken })
    renderRoutes({ store, initialEntry: '/login', useLoginPage: true })

    expect(screen.getByText('Protected destination: /app/manager/overview (manager overview)')).toBeInTheDocument()
  })

  it('returns successful login to the saved internal destination', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({ ...safeSession, user: { ...safeSession.user, role: 'MANAGER' } })
    const store = createStore()
    renderRoutes({ store, initialEntry: '/app/manager/overview?tab=pending#table', useLoginPage: true })

    expect(await screen.findByRole('heading', { name: 'Sign in to ExpenseFlow' })).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Work email' }), 'test@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(screen.getByText('Protected destination: /app/manager/overview?tab=pending#table (manager overview)')).toBeInTheDocument())
  })
})
