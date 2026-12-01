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
    listExpenses: vi.fn(), getExpense: vi.fn(), processExpense: vi.fn(), markExpensePaid: vi.fn(),
  },
}))

const approved = {
  id: 'expense-11', employee: { id: 'employee-11', name: 'Casey Employee' },
  category: { id: 'category-1', name: 'Travel', code: 'TRAVEL' },
  title: 'Client visit train', description: 'Travel for a client meeting', merchant: 'Rail Co',
  amountMinor: 4825, currency: 'USD', expenseDate: '2026-11-22', status: 'APPROVED',
  submittedAt: '2026-11-23T12:00:00.000Z', updatedAt: '2026-11-24T12:00:00.000Z',
}
const listResult = (data, page = 1, total = data.length) => ({ data, pagination: { page, limit: 20, total, pages: Math.ceil(total / 20) } })

function renderFinance(path, role = 'FINANCE') {
  const store = createAppStore({ auth: {
    ...initialAuthState, user: { id: 'finance-1', name: 'Finley Finance', role },
    accessToken: 'memory-only-access', status: 'authenticated', sessionRestoration: 'complete',
  } })
  return render(<Provider store={store}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></Provider>)
}

beforeEach(() => {
  expenseApi.listExpenses.mockResolvedValue(listResult([]))
  expenseApi.getExpense.mockResolvedValue(approved)
  expenseApi.processExpense.mockResolvedValue({ ...approved, status: 'PROCESSING', paymentReference: 'PAY-001' })
  expenseApi.markExpensePaid.mockResolvedValue({ ...approved, status: 'PAID', paidAt: '2026-11-25T12:00:00.000Z' })
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

describe('Finance workspace', () => {
  it('loads approved, processing, and paid overview data from the expense API', async () => {
    expenseApi.listExpenses.mockImplementation(({ status }) => Promise.resolve(listResult(
      status === 'APPROVED' ? [approved] : [], 1, status === 'APPROVED' ? 4 : 0,
    )))
    renderFinance('/app/finance/overview')
    expect(await screen.findByRole('heading', { name: 'Payment operations' })).toBeInTheDocument()
    expect(await screen.findByText('4')).toBeInTheDocument()
    expect(screen.getByText('Client visit train')).toBeInTheDocument()
    expect(expenseApi.listExpenses).toHaveBeenCalledTimes(3)
    expect(expenseApi.listExpenses.mock.calls.map(([filters]) => filters.status).sort()).toEqual(['APPROVED', 'PAID', 'PROCESSING'])
  })

  it('loads paginated approved/processing queues and supported filters', async () => {
    const user = userEvent.setup()
    expenseApi.listExpenses.mockResolvedValue(listResult([approved], 1, 21))
    renderFinance('/app/finance/reimbursements')
    expect(await screen.findByText('Client visit train')).toBeInTheDocument()
    expect(screen.getByText('Casey Employee')).toBeInTheDocument()
    expect(expenseApi.listExpenses).toHaveBeenCalledWith({ page: 1, limit: 20, status: 'APPROVED' }, 'memory-only-access')
    await user.selectOptions(screen.getByLabelText('Payment stage'), 'PROCESSING')
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'PROCESSING' }, 'memory-only-access'))
    await user.type(screen.getByLabelText('Expense date from'), '2026-11-01')
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'PROCESSING', from: '2026-11-01' }, 'memory-only-access'))
  })

  it('confirms processing and sends only the optional payment reference', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderFinance('/app/finance/reimbursements/expense-11')
    expect(await screen.findByRole('heading', { name: 'Client visit train' })).toBeInTheDocument()
    expect(screen.getByText('Casey Employee')).toBeInTheDocument()
    expect(screen.getByText('Travel')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Payment reference/), 'PAY-001')
    await user.click(screen.getByRole('button', { name: 'Start processing' }))
    await waitFor(() => expect(expenseApi.processExpense).toHaveBeenCalledWith('expense-11', { paymentReference: 'PAY-001' }, 'memory-only-access'))
    expect(window.confirm).toHaveBeenCalledWith('Start processing this approved expense?')
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenCalledWith({ page: 1, limit: 20, status: 'PROCESSING' }, 'memory-only-access'))
  })

  it('allows an empty optional reference and prevents duplicate processing requests while pending', async () => {
    const user = userEvent.setup()
    let resolveProcess
    expenseApi.processExpense.mockReturnValue(new Promise((resolve) => { resolveProcess = resolve }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderFinance('/app/finance/reimbursements/expense-11')
    await screen.findByRole('heading', { name: 'Client visit train' })
    const button = screen.getByRole('button', { name: 'Start processing' })
    await user.click(button)
    expect(await screen.findByRole('button', { name: 'Starting processing…' })).toBeDisabled()
    expect(expenseApi.processExpense).toHaveBeenCalledTimes(1)
    resolveProcess({ ...approved, status: 'PROCESSING' })
    await waitFor(() => expect(expenseApi.getExpense).toHaveBeenCalledTimes(2))
  })

  it('confirms payment and does not send client-controlled paidAt or paidBy fields', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    expenseApi.getExpense.mockResolvedValue({ ...approved, status: 'PROCESSING', paymentReference: 'PAY-001' })
    renderFinance('/app/finance/reimbursements/expense-11')
    await screen.findByRole('heading', { name: 'Client visit train' })
    await user.click(screen.getByRole('button', { name: 'Mark as paid' }))
    await waitFor(() => expect(expenseApi.markExpensePaid).toHaveBeenCalledWith('expense-11', 'memory-only-access'))
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Mark this expense as paid?'))
  })

  it('shows completed state for paid records and renders safe payment metadata', async () => {
    expenseApi.getExpense.mockResolvedValue({ ...approved, status: 'PAID', paymentReference: 'PAY-321', paidAt: '2026-11-25T12:00:00.000Z', paidBy: 'finance-user-id' })
    renderFinance('/app/finance/reimbursements/expense-11')
    expect(await screen.findByText('Payment is complete. No further payment action is available.')).toBeInTheDocument()
    expect(screen.getByText('PAY-321')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark as paid' })).not.toBeInTheDocument()
    expect(screen.getByText('Finance user recorded')).toBeInTheDocument()
  })

  it('shows API errors and does not expose finance actions to Admin or other roles', async () => {
    expenseApi.listExpenses.mockRejectedValueOnce({ response: { status: 503, data: { error: { message: 'Expense service unavailable.' } } } })
    renderFinance('/app/finance/reimbursements')
    expect(await screen.findByRole('alert')).toHaveTextContent('Expense service unavailable.')
    expenseApi.processExpense.mockClear()
    renderFinance('/app/finance/reimbursements/expense-11', 'ADMIN')
    expect(await screen.findByRole('heading', { name: 'Operational overview' })).toBeInTheDocument()
    expect(expenseApi.getExpense).not.toHaveBeenCalled()
    expect(expenseApi.processExpense).not.toHaveBeenCalled()
  })
})
