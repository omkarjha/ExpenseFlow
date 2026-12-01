import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '@/app/App'
import { createAppStore } from '@/app/store'
import { initialAuthState } from '@/features/auth/authSlice'
import { roleOptions, workspacePath } from '@/app/navigation'
import authApi from '@/lib/api/authApi'

vi.mock('@/lib/api/authApi', () => ({
  default: {
    login: vi.fn(),
    logout: vi.fn(),
    refreshAccessToken: vi.fn(),
  },
}))

vi.mock('@/features/expenses/expenseApi', () => ({
  default: { listExpenses: vi.fn().mockResolvedValue({ data: [], pagination: { page: 1, limit: 5, total: 0, pages: 0 } }) },
}))

vi.mock('@/features/admin/adminApi', () => ({
  default: { listAuditLogs: vi.fn().mockResolvedValue({ data: [], pagination: { page: 1, limit: 5, total: 0, pages: 0 } }) },
}))

function createStore({ role, authenticated = true } = {}) {
  const user = role ? { id: 'user-1', name: 'Taylor Example', email: 'taylor@example.com', role } : null
  return createAppStore({ auth: {
    ...initialAuthState,
    user,
    accessToken: authenticated ? 'in-memory-test-token' : null,
    status: authenticated ? 'authenticated' : 'unauthenticated',
    sessionRestoration: 'complete',
  } })
}

function renderApp({ role, path, authenticated = true, locationState }) {
  const store = createStore({ role, authenticated })
  const entry = locationState ? { pathname: path, state: locationState } : path
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[entry]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
  return { ...view, store }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe.each(roleOptions)('$label workspace routing', (roleConfig) => {
  it('uses the authenticated role for the heading and relevant navigation', () => {
    renderApp({ role: roleConfig.role, path: workspacePath(roleConfig.id) })

    const expectedHeading = roleConfig.id === 'employee' ? 'Your expenses' : roleConfig.id === 'manager' ? 'Team review' : roleConfig.id === 'finance' ? 'Payment operations' : roleConfig.id === 'admin' ? 'Operational overview' : roleConfig.overviewTitle
    expect(screen.getByRole('heading', { name: expectedHeading })).toBeInTheDocument()
    const navigation = screen.getByRole('navigation', { name: `${roleConfig.label} navigation` })
    for (const item of roleConfig.navigation) {
      expect(within(navigation).getByRole('link', { name: item.label })).toHaveAttribute(
        'href', workspacePath(roleConfig.id, item.id),
      )
    }
    expect(navigation.querySelectorAll('a')).toHaveLength(roleConfig.navigation.length)
    if (roleConfig.id === 'employee') expect(screen.getByRole('link', { name: 'New expense' })).toBeInTheDocument()
    else if (roleConfig.id === 'manager') expect(screen.getByRole('link', { name: /Pending approvals/ })).toBeInTheDocument()
    else if (roleConfig.id === 'finance') expect(screen.getByRole('link', { name: /Open reimbursements/ })).toBeInTheDocument()
    else if (roleConfig.id === 'admin') expect(screen.getByRole('link', { name: 'Audit logs' })).toBeInTheDocument()
    else expect(screen.getByText('No live data')).toBeInTheDocument()
  })
})

describe('workspace authorization and login routing', () => {
  it.each([
    ['EMPLOYEE', 'manager', '/app/employee/overview'],
    ['MANAGER', 'finance', '/app/manager/overview'],
    ['FINANCE', 'admin', '/app/finance/overview'],
    ['ADMIN', 'employee', '/app/admin/overview'],
  ])('redirects %s away from the %s URL workspace', (role, requestedRole, ownPath) => {
    renderApp({ role, path: `/app/${requestedRole}/overview` })

    const overviewTitle = role === 'EMPLOYEE' ? 'Your expenses' : role === 'MANAGER' ? 'Team review' : role === 'FINANCE' ? 'Payment operations' : role === 'ADMIN' ? 'Operational overview' : new RegExp(`${role[0]}${role.slice(1).toLowerCase()} overview`, 'i')
    expect(screen.getByRole('heading', { name: overviewTitle })).toBeInTheDocument()
    const navigation = screen.getByRole('navigation', { name: `${role[0]}${role.slice(1).toLowerCase()} navigation` })
    expect(within(navigation).getByRole('link', { name: 'Overview' })).toHaveAttribute('href', ownPath)
  })

  it('sends an authenticated user with an invalid role to a safe unavailable page', () => {
    renderApp({ role: 'UNKNOWN_ROLE', path: '/app/employee/overview' })

    expect(screen.getByRole('heading', { name: 'Workspace unavailable' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('redirects an invalid role URL to the authenticated user workspace', () => {
    renderApp({ role: 'EMPLOYEE', path: '/app/not-a-role/overview' })

    expect(screen.getByRole('heading', { name: 'Your expenses' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Employee navigation' })).toBeInTheDocument()
  })

  it('redirects unauthenticated workspace access to the public login page', () => {
    renderApp({ role: null, authenticated: false, path: '/app/employee/overview' })

    expect(screen.getByRole('heading', { name: 'Sign in to ExpenseFlow' })).toBeInTheDocument()
  })

  it('sends an authenticated visitor from login to their own workspace', () => {
    renderApp({ role: 'MANAGER', path: '/login', authenticated: true })

    expect(screen.getByRole('heading', { name: 'Team review' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Manager navigation' })).toBeInTheDocument()
  })

  it('sends a successful login to the role returned by the API', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({
      accessToken: 'finance-access-token',
      user: { id: 'finance-1', name: 'Finance Person', email: 'finance@example.com', role: 'FINANCE' },
    })
    renderApp({ role: null, authenticated: false, path: '/login' })

    await user.type(screen.getByRole('textbox', { name: 'Work email' }), 'finance@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Payment operations' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Finance navigation' })).toBeInTheDocument()
  })

  it('does not preserve an intended workspace destination for a different role', async () => {
    const user = userEvent.setup()
    authApi.login.mockResolvedValue({
      accessToken: 'finance-access-token',
      user: { id: 'finance-1', name: 'Finance Person', email: 'finance@example.com', role: 'FINANCE' },
    })
    renderApp({
      role: null,
      authenticated: false,
      path: '/login',
      locationState: { from: { pathname: '/app/admin/reports', search: '?period=year', hash: '#totals' } },
    })

    await user.type(screen.getByRole('textbox', { name: 'Work email' }), 'finance@example.com')
    await user.type(screen.getByLabelText('Password'), 'correct-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Payment operations' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Admin overview' })).not.toBeInTheDocument()
  })

  it('renders the employee mobile navigation controls without role switching', async () => {
    const user = userEvent.setup()
    renderApp({ role: 'EMPLOYEE', path: '/app/employee/overview' })

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))

    const mobileNavigation = await screen.findByRole('dialog', { name: 'ExpenseFlow navigation' })
    expect(within(mobileNavigation).getByRole('navigation', { name: 'Employee navigation' })).toBeInTheDocument()
    expect(within(mobileNavigation).getByRole('link', { name: 'My Expenses' })).toBeInTheDocument()
    expect(within(mobileNavigation).queryByRole('link', { name: 'Pending Approvals' })).not.toBeInTheDocument()
    expect(within(mobileNavigation).queryByRole('combobox')).not.toBeInTheDocument()
  })
})
