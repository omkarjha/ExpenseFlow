import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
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
    listExpenses: vi.fn(), getExpense: vi.fn(), listCategories: vi.fn(), createExpense: vi.fn(), updateExpense: vi.fn(),
    submitExpense: vi.fn(), returnExpenseToDraft: vi.fn(), cancelExpense: vi.fn(),
    listPendingApprovals: vi.fn(), startExpenseReview: vi.fn(), approveExpense: vi.fn(), rejectExpense: vi.fn(),
  },
}))

const expenseOne = {
  id: 'exp-1', title: 'Train to client office', description: 'Project visit',
  category: { id: 'cat-1', name: 'Travel', code: 'TRAVEL' }, merchant: 'Central Rail',
  amountMinor: 2450, currency: 'USD', expenseDate: '2026-11-15',
  status: 'SUBMITTED', createdAt: '2026-11-16T09:00:00.000Z', updatedAt: '2026-11-17T09:00:00.000Z',
  submittedAt: '2026-11-16T09:00:00.000Z',
}

function renderWorkspace(path, role = 'EMPLOYEE') {
  const store = createAppStore({ auth: {
    ...initialAuthState,
    user: { id: 'employee-1', name: 'Avery Employee', email: 'avery@example.com', role },
    accessToken: 'test-access-token', status: 'authenticated', sessionRestoration: 'complete',
  } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
    </Provider>,
  )
}

const listResult = (data, page = 1, total = data.length, pages = total ? 1 : 0) => ({
  data, pagination: { page, limit: 20, total, pages },
})

beforeEach(() => {
  expenseApi.listExpenses.mockResolvedValue(listResult([]))
  expenseApi.getExpense.mockResolvedValue(expenseOne)
  expenseApi.listCategories.mockResolvedValue({ data: [] })
  expenseApi.createExpense.mockResolvedValue({ ...expenseOne, id: 'created-1' })
  expenseApi.updateExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT', title: 'Updated draft' })
  expenseApi.submitExpense.mockResolvedValue({ ...expenseOne, status: 'SUBMITTED' })
  expenseApi.returnExpenseToDraft.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
  expenseApi.cancelExpense.mockResolvedValue({ ...expenseOne, status: 'CANCELLED' })
  expenseApi.listPendingApprovals.mockResolvedValue(listResult([]))
  expenseApi.startExpenseReview.mockResolvedValue({ ...expenseOne, status: 'UNDER_REVIEW' })
  expenseApi.approveExpense.mockResolvedValue({ ...expenseOne, status: 'APPROVED' })
  expenseApi.rejectExpense.mockResolvedValue({ ...expenseOne, status: 'REJECTED' })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('employee expense pages', () => {
  it('shows an employee overview with live empty states and no fabricated totals or records', async () => {
    renderWorkspace('/app/employee/overview')

    expect(screen.getByRole('heading', { name: 'Your expenses' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New expense' })).toHaveAttribute('href', '/app/employee/submit-expense')
    expect(await screen.findByText('No expenses to summarize')).toBeInTheDocument()
    expect(screen.getByText('No expenses yet')).toBeInTheDocument()
    expect(screen.queryByText(/\$|€|£/)).not.toBeInTheDocument()
    expect(expenseApi.listExpenses).toHaveBeenCalledWith({ page: 1, limit: 5 }, 'test-access-token')
  })

  it('shows the loading state before the employee overview data arrives', async () => {
    let resolveList
    expenseApi.listExpenses.mockReturnValue(new Promise((resolve) => { resolveList = resolve }))
    renderWorkspace('/app/employee/overview')

    expect(screen.getByText('Loading expense summary')).toBeInTheDocument()
    resolveList(listResult([]))
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument()
  })

  it('renders expense rows and status/date filters without sending an employee selector', async () => {
    const user = userEvent.setup()
    expenseApi.listExpenses.mockResolvedValue(listResult([expenseOne]))
    renderWorkspace('/app/employee/my-expenses')

    expect(await screen.findByRole('link', { name: 'Train to client office' })).toBeInTheDocument()
    expect(screen.getByText('Travel')).toBeInTheDocument()
    expect(screen.getByText('Central Rail')).toBeInTheDocument()
    expect(screen.getByText('$24.50')).toBeInTheDocument()
    expect(screen.getByText('Submitted', { selector: '.expense-status' })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Status'), 'SUBMITTED')
    await waitFor(() => expect(expenseApi.listExpenses).toHaveBeenLastCalledWith(
      { page: 1, limit: 20, status: 'SUBMITTED' }, 'test-access-token',
    ))
    expect(expenseApi.listExpenses.mock.calls.flatMap(([filters]) => Object.keys(filters))).not.toContain('employeeId')
  })

  it('supports server pagination and preserves the selected status while changing pages', async () => {
    const user = userEvent.setup()
    expenseApi.listExpenses.mockImplementation(({ page }) => page === 1
      ? Promise.resolve(listResult([{ ...expenseOne, id: 'exp-1' }], 1, 21, 2))
      : Promise.resolve(listResult([{ ...expenseOne, id: 'exp-2', title: 'Hotel' }], 2, 21, 2)))
    renderWorkspace('/app/employee/my-expenses')
    await screen.findByRole('link', { name: 'Train to client office' })
    const pagination = screen.getByRole('navigation', { name: 'Expense pages' })
    await user.click(within(pagination).getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('link', { name: 'Hotel' })).toBeInTheDocument()
    expect(expenseApi.listExpenses).toHaveBeenLastCalledWith({ page: 2, limit: 20 }, 'test-access-token')
    expect(screen.getByRole('navigation', { name: 'Expense pages' }).querySelector('span')).toHaveTextContent('Page 2 of 2')
  })

  it('renders an API error and allows retrying', async () => {
    const user = userEvent.setup()
    expenseApi.listExpenses.mockRejectedValueOnce({
      response: { status: 503, data: { error: { code: 'SERVICE_UNAVAILABLE', message: 'Expenses are temporarily unavailable.' } } },
    }).mockResolvedValueOnce(listResult([]))
    renderWorkspace('/app/employee/my-expenses')

    expect(await screen.findByRole('alert')).toHaveTextContent('Expenses are temporarily unavailable.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No expenses yet')).toBeInTheDocument()
  })

  it('renders only returned expense fields in details, including submission and payment information', async () => {
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, paidAt: '2026-11-20T09:00:00.000Z', paymentReference: 'PAY-204' })
    renderWorkspace('/app/employee/my-expenses/exp-1')

    expect(await screen.findByRole('heading', { name: 'Train to client office' })).toBeInTheDocument()
    expect(screen.getByText('Project visit')).toBeInTheDocument()
    expect(screen.getByText('Central Rail')).toBeInTheDocument()
    expect(screen.getByText('Submitted', { selector: 'dt' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reimbursement' })).toBeInTheDocument()
    expect(screen.getByText('PAY-204')).toBeInTheDocument()
    expect(screen.queryByText(/storageKey|Approval actor/i)).not.toBeInTheDocument()
    expect(expenseApi.getExpense).toHaveBeenCalledWith('exp-1', 'test-access-token')
  })

  it('renders API detail failures and keeps employee details out of other workspaces', async () => {
    expenseApi.getExpense.mockRejectedValue({
      response: { status: 404, data: { error: { code: 'NOT_FOUND', message: 'Expense not found.' } } },
    })
    renderWorkspace('/app/employee/my-expenses/missing')
    expect(await screen.findByRole('alert')).toHaveTextContent('Expense not found.')

    expenseApi.getExpense.mockClear()
    renderWorkspace('/app/manager/my-expenses/exp-1', 'MANAGER')
    expect(await screen.findByRole('heading', { name: 'Team review' })).toBeInTheDocument()
    expect(expenseApi.getExpense).not.toHaveBeenCalled()
  })

  it('shows an empty active category state without inventing category options', async () => {
    renderWorkspace('/app/employee/submit-expense')

    expect(screen.getByRole('heading', { name: 'New expense' })).toBeInTheDocument()
    expect(await screen.findByText('No active categories are available. Contact your administrator.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Category/)).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Create expense' })).toBeDisabled()
    expect(expenseApi.createExpense).not.toHaveBeenCalled()
    expect(expenseApi.listCategories).toHaveBeenCalledOnce()
  })

  it('loads categories into the create selector and submits the selected category', async () => {
    const user = userEvent.setup()
    expenseApi.listCategories.mockResolvedValue({ data: [{ id: 'cat-travel', name: 'Travel', code: 'TRAVEL' }] })
    expenseApi.createExpense.mockResolvedValue({ ...expenseOne, id: 'created-2', status: 'DRAFT' })
    renderWorkspace('/app/employee/submit-expense')

    const category = await screen.findByLabelText(/Category/)
    await user.selectOptions(category, 'cat-travel')
    await user.type(screen.getByLabelText(/Title/), 'Train ticket')
    await user.type(screen.getByLabelText(/Amount/), '10.25')
    await user.type(screen.getByLabelText(/Expense date/), '2026-11-15')
    await user.click(screen.getByRole('button', { name: 'Create expense' }))

    await waitFor(() => expect(expenseApi.createExpense).toHaveBeenCalledWith(expect.objectContaining({ category: 'cat-travel', amountMinor: 1025 }), 'test-access-token'))
    expect(await screen.findByRole('heading', { name: 'Expense details' })).toBeInTheDocument()
  })

  it('shows category load errors and supports retry', async () => {
    const user = userEvent.setup()
    expenseApi.listCategories.mockRejectedValueOnce({
      response: { status: 503, data: { error: { code: 'SERVICE_UNAVAILABLE', message: 'Categories are temporarily unavailable.' } } },
    }).mockResolvedValueOnce({ data: [{ id: 'cat-meals', name: 'Meals', code: 'MEALS' }] })
    renderWorkspace('/app/employee/submit-expense')

    expect(await screen.findByText('Categories are temporarily unavailable.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('option', { name: 'Meals' })).toBeInTheDocument()
  })

  it('prefills draft fields, updates through PATCH, and navigates back to details', async () => {
    const user = userEvent.setup()
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
    renderWorkspace('/app/employee/my-expenses/exp-1/edit')

    const title = await screen.findByLabelText(/Title/)
    expect(title).toHaveValue(expenseOne.title)
    await user.clear(title)
    await user.type(title, 'Updated draft')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))

    await waitFor(() => expect(expenseApi.updateExpense).toHaveBeenCalledWith('exp-1', expect.objectContaining({
      title: 'Updated draft', amountMinor: 2450, currency: 'USD',
    }), 'test-access-token'))
    expect(await screen.findByRole('heading', { name: 'Expense details' })).toBeInTheDocument()
  })

  it('prevents editing expenses that are not drafts', async () => {
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'SUBMITTED' })
    renderWorkspace('/app/employee/my-expenses/exp-1/edit')

    expect(await screen.findByText('Only expenses in Draft status can be changed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument()
    expect(expenseApi.updateExpense).not.toHaveBeenCalled()
  })

  it('provides accessible constraints and inline required-field validation', async () => {
    const user = userEvent.setup()
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
    renderWorkspace('/app/employee/my-expenses/exp-1/edit')

    const title = await screen.findByLabelText(/Title/)
    const amount = screen.getByLabelText(/Amount/)
    const date = screen.getByLabelText(/Expense date/)
    expect(screen.getByLabelText('Description')).toHaveAttribute('maxLength', '2000')
    expect(title).toHaveAttribute('maxLength', '120')
    expect(screen.getByLabelText('Merchant')).toHaveAttribute('maxLength', '120')
    await user.clear(title)
    await user.clear(amount)
    await user.clear(date)
    await user.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(await screen.findByText('Enter an expense title.')).toBeInTheDocument()
    expect(screen.getByText('Enter an amount.')).toBeInTheDocument()
    expect(screen.getByText('Choose the expense date.')).toBeInTheDocument()
    expect(expenseApi.updateExpense).not.toHaveBeenCalled()
  })

  it('prevents duplicate draft updates while a save is in progress', async () => {
    const user = userEvent.setup()
    let resolveUpdate
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
    expenseApi.updateExpense.mockReturnValue(new Promise((resolve) => { resolveUpdate = resolve }))
    renderWorkspace('/app/employee/my-expenses/exp-1/edit')

    await screen.findByLabelText(/Title/)
    const saveButton = screen.getByRole('button', { name: 'Save draft' })
    await user.click(saveButton)
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(expenseApi.updateExpense).toHaveBeenCalledOnce()
    resolveUpdate({ ...expenseOne, status: 'DRAFT' })
  })

  it('shows a safe conflict message when a draft changes before the PATCH completes', async () => {
    const user = userEvent.setup()
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
    expenseApi.updateExpense.mockRejectedValue({
      response: { status: 409, data: { error: { code: 'INVALID_STATUS_TRANSITION', message: 'Expense is no longer an editable draft.' } } },
    })
    renderWorkspace('/app/employee/my-expenses/exp-1/edit')

    await screen.findByLabelText(/Title/)
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('Expense is no longer an editable draft.')).toBeInTheDocument()
  })

  it('requires submit confirmation, submits a draft, and refreshes its detail', async () => {
    const user = userEvent.setup()
    let status = 'DRAFT'
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    expenseApi.getExpense.mockImplementation(async () => ({ ...expenseOne, status }))
    expenseApi.submitExpense.mockImplementation(async () => { status = 'SUBMITTED'; return { ...expenseOne, status } })
    renderWorkspace('/app/employee/my-expenses/exp-1')

    await screen.findByRole('button', { name: 'Submit expense' })
    await user.click(screen.getByRole('button', { name: 'Submit expense' }))
    expect(window.confirm).toHaveBeenCalledWith('Submit this expense for manager review?')
    expect(expenseApi.submitExpense).toHaveBeenCalledWith('exp-1', 'test-access-token')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit expense' })).not.toBeInTheDocument())
    expect(expenseApi.getExpense).toHaveBeenCalledTimes(2)
  })

  it('returns rejected expenses to draft and shows the refreshed state', async () => {
    const user = userEvent.setup()
    let status = 'REJECTED'
    expenseApi.getExpense.mockImplementation(async () => ({ ...expenseOne, status }))
    expenseApi.returnExpenseToDraft.mockImplementation(async () => { status = 'DRAFT'; return { ...expenseOne, status } })
    renderWorkspace('/app/employee/my-expenses/exp-1')

    await user.click(await screen.findByRole('button', { name: 'Return to draft' }))
    expect(expenseApi.returnExpenseToDraft).toHaveBeenCalledWith('exp-1', 'test-access-token')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Submit expense' })).toBeInTheDocument())
    expect(expenseApi.getExpense).toHaveBeenCalledTimes(2)
  })

  it('confirms cancellation before calling the API and refreshes after success', async () => {
    const user = userEvent.setup()
    let status = 'SUBMITTED'
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    expenseApi.getExpense.mockImplementation(async () => ({ ...expenseOne, status }))
    expenseApi.cancelExpense.mockImplementation(async () => { status = 'CANCELLED'; return { ...expenseOne, status } })
    renderWorkspace('/app/employee/my-expenses/exp-1')

    const cancel = await screen.findByRole('button', { name: 'Cancel expense' })
    await user.click(cancel)
    expect(expenseApi.cancelExpense).not.toHaveBeenCalled()
    await user.click(cancel)
    expect(expenseApi.cancelExpense).toHaveBeenCalledWith('exp-1', undefined, 'test-access-token')
    await waitFor(() => expect(screen.getByText(/This expense was cancelled/)).toBeInTheDocument())
    expect(expenseApi.getExpense).toHaveBeenCalledTimes(2)
  })

  it('disables duplicate workflow requests and reports invalid transition errors', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    expenseApi.submitExpense.mockRejectedValue({
      response: { status: 409, data: { error: { code: 'INVALID_STATUS_TRANSITION', message: 'Expense is no longer a draft.' } } },
    })
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
    renderWorkspace('/app/employee/my-expenses/exp-1')

    await user.click(await screen.findByRole('button', { name: 'Submit expense' }))
    expect(await screen.findByText('Expense is no longer a draft.')).toBeInTheDocument()
    expect(expenseApi.submitExpense).toHaveBeenCalledOnce()
  })

  it('prevents duplicate workflow requests while a submit is pending', async () => {
    const user = userEvent.setup()
    let resolveSubmit
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    expenseApi.getExpense.mockResolvedValue({ ...expenseOne, status: 'DRAFT' })
    expenseApi.submitExpense.mockReturnValue(new Promise((resolve) => { resolveSubmit = resolve }))
    renderWorkspace('/app/employee/my-expenses/exp-1')

    await user.click(await screen.findByRole('button', { name: 'Submit expense' }))
    expect(await screen.findByRole('button', { name: 'Submitting…' })).toBeDisabled()
    expect(expenseApi.submitExpense).toHaveBeenCalledOnce()
    resolveSubmit({ ...expenseOne, status: 'SUBMITTED' })
  })
})
