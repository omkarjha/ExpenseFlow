import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/app/App'
import { createAppStore } from '@/app/store'
import { initialAuthState } from '@/features/auth/authSlice'
import expenseApi from '@/features/expenses/expenseApi'
import adminApi from './adminApi'

vi.mock('@/features/expenses/expenseApi', () => ({
  default: { listExpenses: vi.fn(), getExpense: vi.fn(), listCategories: vi.fn() },
}))
vi.mock('./adminApi', () => ({
  default: { listAuditLogs: vi.fn(), createUser: vi.fn() },
}))

const expense = {
  id: 'expense-1', employee: { id: 'employee-1', name: 'Avery Employee' },
  category: { id: 'category-1', name: 'Travel', code: 'TRAVEL' },
  title: 'Customer visit rail', description: 'Visit to customer office',
  amountMinor: 2950, currency: 'USD', merchant: 'Rail Co', expenseDate: '2026-11-21',
  status: 'APPROVED', createdAt: '2026-11-22T09:00:00Z', updatedAt: '2026-11-22T10:00:00Z',
}
const paginated = (data, total = data.length, page = 1, pages = Math.ceil(total / 20)) => ({
  data, pagination: { page, limit: 20, total, pages },
})
const audit = {
  id: 'audit-1', timestamp: '2026-11-23T10:15:00Z', actor: { id: 'admin-1', name: 'Morgan Admin', role: 'ADMIN' },
  action: 'expense.created', entityType: 'Expense', entityId: 'expense-1', metadata: { status: 'DRAFT', changedFields: ['title'] },
}

function renderApp(path, role = 'ADMIN') {
  const store = createAppStore({ auth: {
    ...initialAuthState,
    user: { id: `${role.toLowerCase()}-1`, name: 'Workspace User', email: 'private@example.test', role },
    accessToken: 'memory-only-token', status: 'authenticated', sessionRestoration: 'complete',
  } })
  return render(<Provider store={store}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></Provider>)
}

beforeEach(() => {
  expenseApi.listExpenses.mockResolvedValue(paginated([expense], 103, 1, 6))
  expenseApi.getExpense.mockResolvedValue({ ...expense, receipts: [{ originalName: 'receipt.jpg', mimeType: 'image/jpeg', sizeBytes: 4200, storageKey: 'private-key' }] })
  expenseApi.listCategories.mockResolvedValue({ data: [{ id: 'category-1', name: 'Travel', code: 'TRAVEL', description: 'Travel costs' }] })
  adminApi.listAuditLogs.mockResolvedValue(paginated([audit], 21, 1, 2))
  adminApi.createUser.mockResolvedValue({ id: 'new-user-1', name: 'Taylor Employee', email: 'taylor@example.test', role: 'EMPLOYEE', employeeId: 'EF-104' })
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

describe('Admin workspace', () => {
  it('allows Admin to create a user through the authenticated API and shows a safe confirmation', async () => {
    const user = userEvent.setup()
    renderApp('/app/admin/employees')
    expect(await screen.findByRole('heading', { name: 'Employees' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Full name'), 'Taylor Employee')
    await user.type(screen.getByLabelText('Work email'), 'Taylor@Example.Test')
    await user.type(screen.getByLabelText('Employee ID'), 'EF-104')
    await user.type(screen.getByLabelText('Initial password'), 'a-temporary-password')
    await user.type(screen.getByLabelText('Manager account ID (optional)'), '0123456789abcdef01234567')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Created EMPLOYEE account for taylor@example.test.')
    expect(adminApi.createUser).toHaveBeenCalledWith({
      name: 'Taylor Employee', email: 'taylor@example.test', employeeId: 'EF-104', role: 'EMPLOYEE',
      password: 'a-temporary-password', managerId: '0123456789abcdef01234567',
    }, 'memory-only-token')
    expect(screen.queryByDisplayValue('a-temporary-password')).not.toBeInTheDocument()
  })

  it('shows safe duplicate account errors without clearing the entered details', async () => {
    const user = userEvent.setup()
    adminApi.createUser.mockRejectedValueOnce({ code: 'EMAIL_ALREADY_EXISTS', status: 409 })
    renderApp('/app/admin/employees')
    await user.type(screen.getByLabelText('Full name'), 'Taylor Employee')
    await user.type(screen.getByLabelText('Work email'), 'taylor@example.test')
    await user.type(screen.getByLabelText('Employee ID'), 'EF-104')
    await user.type(screen.getByLabelText('Initial password'), 'a-temporary-password')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That email address is already registered.')
    expect(screen.getByLabelText('Work email')).toHaveValue('taylor@example.test')
  })

  it('shows API-derived global expense and audit totals with recent records', async () => {
    renderApp('/app/admin/overview')
    expect(await screen.findByRole('heading', { name: 'Operational overview' })).toBeInTheDocument()
    expect(await screen.findByText('103')).toBeInTheDocument()
    expect(screen.getByText('Customer visit rail')).toBeInTheDocument()
    expect(screen.getByText('21 audit records available in total.')).toBeInTheDocument()
    expect(screen.getByText('Morgan Admin · ADMIN')).toBeInTheDocument()
    expect(expenseApi.listExpenses).toHaveBeenCalledWith({ page: 1, limit: 5 }, 'memory-only-token')
    expect(adminApi.listAuditLogs).toHaveBeenCalledWith({ page: 1, limit: 5 }, 'memory-only-token')
  })

  it('lists all expenses with server-side status/date filters and pagination', async () => {
    const user = userEvent.setup()
    expenseApi.listExpenses.mockImplementation(({ page }) => Promise.resolve(paginated([expense], 103, page, 6)))
    renderApp('/app/admin/all-expenses')
    expect(await screen.findByText('Customer visit rail')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Status'), 'APPROVED')
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'APPROVED' }, 'memory-only-token'))
    expect(screen.getByRole('navigation', { name: 'Expense pages' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('navigation', { name: 'Expense pages' })).getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenLastCalledWith({ page: 2, limit: 20, status: 'APPROVED' }, 'memory-only-token'))
    await user.type(screen.getByLabelText('Expense date from'), '2026-11-01')
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'APPROVED', from: '2026-11-01' }, 'memory-only-token'))
    expect(screen.getByRole('link', { name: 'View details' })).toHaveAttribute('href', '/app/admin/all-expenses/expense-1')
  })

  it('renders a safe read-only expense detail without Finance or Manager mutation controls', async () => {
    renderApp('/app/admin/all-expenses/expense-1')
    expect(await screen.findByRole('heading', { name: 'Customer visit rail' })).toBeInTheDocument()
    expect(screen.getByText('Avery Employee')).toBeInTheDocument()
    expect(screen.getByText('Travel')).toBeInTheDocument()
    expect(screen.getByText('receipt.jpg · image/jpeg · 4200 bytes')).toBeInTheDocument()
    expect(screen.queryByText('private-key')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /approve|reject|process|mark as paid|start review/i })).not.toBeInTheDocument()
    expect(screen.getByText('Administrative expense access is read-only. Review, approval, and payment actions are not available.')).toBeInTheDocument()
  })

  it('lists active categories from the existing read-only endpoint', async () => {
    renderApp('/app/admin/expense-categories')
    expect(await screen.findByText('Travel')).toBeInTheDocument()
    expect(screen.getByText('TRAVEL')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText(/creation, editing, deactivation, and inactive-category listing are not supported/i)).toBeInTheDocument()
    expect(expenseApi.listCategories).toHaveBeenCalledWith('memory-only-token')
  })

  it('filters audit logs and renders safe actor, action, entity, metadata, and pagination', async () => {
    const user = userEvent.setup()
    renderApp('/app/admin/audit-logs')
    expect(await screen.findByText('Morgan Admin · ADMIN')).toBeInTheDocument()
    expect(screen.getByText('expense.created')).toBeInTheDocument()
    expect(screen.getByText('status: DRAFT · changedFields: title')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Entity type'), 'Expense')
    await waitFor(() => expect(adminApi.listAuditLogs).toHaveBeenLastCalledWith({ page: 1, limit: 20, entityType: 'Expense' }, 'memory-only-token'))
    expect(screen.getByRole('navigation', { name: 'Audit log pages' })).toBeInTheDocument()
    expect(screen.queryByText('private@example.test')).not.toBeInTheDocument()
  })

  it('shows honest unavailable reports and the account profile settings page', async () => {
    renderApp('/app/admin/reports')
    expect(await screen.findByText('No server-side reporting or aggregation API is available. Page-level expense records are not presented as global reports.')).toBeInTheDocument()
    renderApp('/app/admin/settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeDisabled()
  })

  it.each(['EMPLOYEE', 'MANAGER', 'FINANCE'])('%s cannot access Admin routes or see Admin expense details', async (role) => {
    renderApp('/app/admin/all-expenses/expense-1', role)
    await screen.findByRole('heading', { name: role === 'EMPLOYEE' ? 'Your expenses' : role === 'MANAGER' ? 'Team review' : 'Payment operations' })
    expect(expenseApi.getExpense).not.toHaveBeenCalled()
    expect(adminApi.listAuditLogs).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { name: 'All expenses' })).not.toBeInTheDocument()
  })

  it('does not show Finance reimbursement navigation to Admin', async () => {
    renderApp('/app/admin/overview')
    const navigation = screen.getByRole('navigation', { name: 'Admin navigation' })
    expect(within(navigation).queryByRole('link', { name: 'Reimbursements' })).not.toBeInTheDocument()
    expect(within(navigation).getByRole('link', { name: 'Audit Logs' })).toHaveAttribute('href', '/app/admin/audit-logs')
  })
})
