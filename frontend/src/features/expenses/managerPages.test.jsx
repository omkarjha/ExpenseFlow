import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/app/App'
import { createAppStore } from '@/app/store'
import { initialAuthState } from '@/features/auth/authSlice'
import expenseApi from './expenseApi'

vi.mock('./expenseApi', () => ({
  default: {
    listExpenses: vi.fn(), getExpense: vi.fn(), listPendingApprovals: vi.fn(),
    startExpenseReview: vi.fn(), approveExpense: vi.fn(), rejectExpense: vi.fn(),
  },
}))

const item = {
  id: 'expense-1', employee: { id: 'employee-1', name: 'Jordan Employee' },
  category: { id: 'cat-1', name: 'Travel', code: 'TRAVEL' }, title: 'Train ticket',
  description: 'Travel to customer office', amountMinor: 2500, currency: 'USD',
  expenseDate: '2026-11-16', merchant: 'Rail Co', status: 'SUBMITTED',
  submittedAt: '2026-11-17T10:00:00.000Z', updatedAt: '2026-11-17T10:00:00.000Z',
}
const result = (data, total = data.length, page = 1) => ({ data, pagination: { page, limit: 20, total, pages: Math.ceil(total / 20) } })

function renderManager(path, role = 'MANAGER') {
  const store = createAppStore({ auth: { ...initialAuthState, user: { id: 'manager-1', name: 'Morgan Manager', role }, accessToken: 'memory-token', status: 'authenticated', sessionRestoration: 'complete' } })
  return render(<Provider store={store}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></Provider>)
}

beforeEach(() => {
  expenseApi.listExpenses.mockResolvedValue(result([]))
  expenseApi.listPendingApprovals.mockResolvedValue(result([item], 1))
  expenseApi.getExpense.mockResolvedValue(item)
  expenseApi.startExpenseReview.mockResolvedValue({ ...item, status: 'UNDER_REVIEW' })
  expenseApi.approveExpense.mockResolvedValue({ ...item, status: 'APPROVED' })
  expenseApi.rejectExpense.mockResolvedValue({ ...item, status: 'REJECTED' })
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

describe('manager workspace', () => {
  it('derives the overview count and recent rows from pending approval API data', async () => {
    renderManager('/app/manager/overview')
    expect(await screen.findByText('1 assigned expense awaiting review')).toBeInTheDocument()
    expect(screen.getByText('Jordan Employee')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pending approvals/ })).toHaveAttribute('href', '/app/manager/pending-approvals')
    expect(expenseApi.listPendingApprovals).toHaveBeenCalledWith({ page: 1, limit: 5 }, 'memory-token')
  })

  it('shows assigned queue rows, date filters and forwards server pagination filters only', async () => {
    const user = userEvent.setup()
    renderManager('/app/manager/pending-approvals')
    expect(await screen.findByText('Train ticket')).toBeInTheDocument()
    expect(screen.getByText('Jordan Employee')).toBeInTheDocument()
    expect(screen.getByText('Submitted', { selector: '.expense-status' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Expense date from'), '2026-11-01')
    await waitFor(() => expect(expenseApi.listPendingApprovals).toHaveBeenLastCalledWith({ page: 1, limit: 20, from: '2026-11-01' }, 'memory-token'))
    expect(expenseApi.listPendingApprovals.mock.calls.flatMap(([params]) => Object.keys(params))).not.toContain('managerId')
  })

  it('loads manager-scoped team records without sending manager identity', async () => {
    expenseApi.listExpenses.mockResolvedValue(result([item]))
    renderManager('/app/manager/team-expenses')
    expect(await screen.findByText('Train ticket')).toBeInTheDocument()
    expect(expenseApi.listExpenses).toHaveBeenCalledWith({ page: 1, limit: 20 }, 'memory-token')
  })

  it('starts review only for submitted expenses and refetches details', async () => {
    const user = userEvent.setup()
    renderManager('/app/manager/pending-approvals/expense-1')
    expect(await screen.findByRole('heading', { name: 'Train ticket' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start review' }))
    await waitFor(() => expect(expenseApi.startExpenseReview).toHaveBeenCalledWith('expense-1', 'memory-token'))
    expect(expenseApi.getExpense).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/Approval history is not available/)).toBeInTheDocument()
  })

  it('confirms approval and requires a non-empty bounded rejection reason', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    expenseApi.getExpense.mockResolvedValue({ ...item, status: 'UNDER_REVIEW' })
    renderManager('/app/manager/pending-approvals/expense-1')
    await screen.findByRole('heading', { name: 'Train ticket' })
    const reject = screen.getByRole('button', { name: 'Reject expense' })
    expect(reject).toBeDisabled()
    await user.type(screen.getByLabelText(/Rejection reason/), 'Missing receipt')
    await user.click(reject)
    await waitFor(() => expect(expenseApi.rejectExpense).toHaveBeenCalledWith('expense-1', { comments: 'Missing receipt' }, 'memory-token'))
    await user.click(screen.getByRole('button', { name: 'Approve expense' }))
    await waitFor(() => expect(expenseApi.approveExpense).toHaveBeenCalledWith('expense-1', {}, 'memory-token'))
  })

  it('renders API errors and keeps the manager route unavailable to other roles', async () => {
    expenseApi.listPendingApprovals.mockRejectedValueOnce({ response: { status: 503, data: { error: { message: 'Queue unavailable.' } } } })
    renderManager('/app/manager/pending-approvals')
    expect(await screen.findByRole('alert')).toHaveTextContent('Queue unavailable.')
    expenseApi.getExpense.mockClear()
    renderManager('/app/manager/pending-approvals/expense-1', 'EMPLOYEE')
    expect(await screen.findByRole('heading', { name: 'Your expenses' })).toBeInTheDocument()
    expect(expenseApi.getExpense).not.toHaveBeenCalled()
  })

  it('states that decision history is unavailable instead of fabricating records', async () => {
    renderManager('/app/manager/approval-history')
    expect(await screen.findByText('Approval history is not available yet')).toBeInTheDocument()
  })
})
