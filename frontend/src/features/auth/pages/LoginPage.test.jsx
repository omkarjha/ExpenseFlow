import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppStore } from '@/app/store'
import authApi from '@/lib/api/authApi'
import LoginPage from './LoginPage'
import { ForgotPasswordPage } from './PasswordRecoveryPages'

vi.mock('@/lib/api/authApi', () => ({
  default: {
    login: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
  },
}))

const signedInResponse = {
  accessToken: 'access-token-in-memory',
  user: { id: 'user-1', name: 'Alex Morgan', email: 'alex@example.com', role: 'EMPLOYEE' },
}

function WorkspaceLanding() {
  const { role, pageId } = useParams()
  return <main>Signed-in workspace: {role} {pageId}</main>
}

function renderLogin({ width = 1440, route = '/login' } = {}) {
  window.innerWidth = width
  const store = createAppStore()
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/app/:role/:pageId" element={<WorkspaceLanding />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
  return { ...view, store }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  window.innerWidth = 1024
})

describe('LoginPage', () => {
  it('submits valid credentials and redirects to the temporary landing page', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue(signedInResponse)
    const { store } = renderLogin()

    await user.type(screen.getByRole('textbox', { name: 'Work email' }), ' Alex@Example.com ')
    await user.type(screen.getByLabelText('Password'), 'correct-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Signed-in workspace: employee overview')).toBeInTheDocument()
    expect(authApi.login).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'correct-password' })
    expect(store.getState().auth.accessToken).toBe('access-token-in-memory')
  })

  it('shows a generic invalid-credentials message', async () => {
    const user = userEvent.setup()
    authApi.login.mockRejectedValue({
      response: { status: 401, data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } } },
    })
    renderLogin()

    await user.type(screen.getByRole('textbox', { name: 'Work email' }), 'alex@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is incorrect. Please try again.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('alex@example.com')
  })

  it('validates email and password accessibly without calling the API', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Enter your work email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Work email' })).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-describedby', 'login-password-error')
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('shows a format validation message for invalid email', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByRole('textbox', { name: 'Work email' }), 'bad-email')
    await user.type(screen.getByLabelText('Password'), 'password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('toggles password visibility with an accessible button label', async () => {
    const user = userEvent.setup()
    renderLogin()
    const password = screen.getByLabelText('Password')

    expect(password).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a disabled loading state and prevents duplicate submissions', async () => {
    const user = userEvent.setup()
    let resolveLogin
    authApi.login.mockReturnValue(new Promise((resolve) => { resolveLogin = resolve }))
    renderLogin()
    await user.type(screen.getByRole('textbox', { name: 'Work email' }), 'alex@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-password')

    const form = screen.getByRole('button', { name: 'Sign in' }).closest('form')
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled()
    expect(authApi.login).toHaveBeenCalledOnce()

    await act(async () => { resolveLogin(signedInResponse) })
    await waitFor(() => expect(screen.getByText('Signed-in workspace: employee overview')).toBeInTheDocument())
  })

  it('supports keyboard access through inputs, password visibility, and submit', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.tab()
    expect(screen.getByRole('link', { name: /ExpenseFlow overview/i })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('textbox', { name: 'Work email' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('link', { name: /Forgot password/i })).toHaveFocus()
    await user.tab()
    expect(screen.getByLabelText('Password')).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Show password' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveFocus()
  })

  it('renders the same usable login form at a 390px viewport', () => {
    renderLogin({ width: 390 })

    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sign in to ExpenseFlow' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Work email' })).toBeVisible()
    expect(screen.getByLabelText('Password')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
  })

  it('opens the functional forgot password page', async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.click(screen.getByRole('link', { name: 'Forgot password?' }))
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument()
  })
})
