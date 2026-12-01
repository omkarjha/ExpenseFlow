import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAppStore } from '@/app/store'
import expenseApi from './expenseApi'
import {
  approveExpense,
  createExpense,
  fetchExpenses,
  fetchPendingApprovals,
  rejectExpense,
  updateExpense,
} from './expenseSlice'

vi.mock('./expenseApi', () => ({
  default: {
    createExpense: vi.fn(), listExpenses: vi.fn(), getExpense: vi.fn(), updateExpense: vi.fn(),
    submitExpense: vi.fn(), returnExpenseToDraft: vi.fn(), cancelExpense: vi.fn(),
    listPendingApprovals: vi.fn(), startExpenseReview: vi.fn(), approveExpense: vi.fn(),
    rejectExpense: vi.fn(), processExpense: vi.fn(), markExpensePaid: vi.fn(),
  },
}))

const token = 'test-access-token'
const store = () => createAppStore({ auth: { accessToken: token } })

afterEach(() => vi.clearAllMocks())

describe('expense Redux state', () => {
  it('starts with empty server data and independent loading/error states', () => {
    const state = store().getState().expenses
    expect(state).toMatchObject({
      items: [], currentExpense: null, pendingApprovals: [], pagination: null,
      filters: {}, list: { isLoading: false, error: null },
    })
    expect(JSON.stringify(state)).not.toContain(token)
  })

  it('tracks list loading, applies pagination/filters, and attaches memory auth through the service', async () => {
    let resolveList
    expenseApi.listExpenses.mockReturnValue(new Promise((resolve) => { resolveList = resolve }))
    const appStore = store()
    const pending = appStore.dispatch(fetchExpenses({ page: 3, limit: 25, status: 'DRAFT' }))
    expect(appStore.getState().expenses.list).toEqual({ isLoading: true, error: null })
    resolveList({ data: [{ id: 'expense-1', status: 'DRAFT' }], pagination: { page: 3, limit: 25, total: 1, pages: 1 } })
    await pending

    expect(expenseApi.listExpenses).toHaveBeenCalledWith({ page: 3, limit: 25, status: 'DRAFT' }, token)
    expect(appStore.getState().expenses).toMatchObject({
      items: [{ id: 'expense-1', status: 'DRAFT' }],
      pagination: { page: 3, limit: 25, total: 1, pages: 1 },
      filters: { page: 3, limit: 25, status: 'DRAFT' },
      list: { isLoading: false, error: null },
    })
  })

  it('records a safe failed request state', async () => {
    expenseApi.listExpenses.mockRejectedValue({
      response: { status: 503, data: { error: { code: 'SERVICE_UNAVAILABLE', message: 'Expense service is unavailable.' } } },
    })
    const appStore = store()
    await appStore.dispatch(fetchExpenses({ page: 1 }))

    expect(appStore.getState().expenses.list).toEqual({
      isLoading: false,
      error: { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Expense service is unavailable.' },
    })
  })

  it('loads pending approvals and retains its pagination metadata', async () => {
    expenseApi.listPendingApprovals.mockResolvedValue({ data: [{ id: 'approval-expense' }], pagination: { page: 1, limit: 20, total: 1, pages: 1 } })
    const appStore = store()
    await appStore.dispatch(fetchPendingApprovals({ page: 1, limit: 20 }))

    expect(appStore.getState().expenses.pendingApprovals).toEqual([{ id: 'approval-expense' }])
    expect(appStore.getState().expenses.pendingApprovalsPagination.total).toBe(1)
  })

  it('updates an expense after fulfilled mutations and tracks workflow action state', async () => {
    expenseApi.createExpense.mockResolvedValue({ id: 'expense-1', status: 'DRAFT', title: 'Taxi' })
    expenseApi.updateExpense.mockResolvedValue({ id: 'expense-1', status: 'DRAFT', title: 'Train' })
    expenseApi.approveExpense.mockResolvedValue({ id: 'expense-1', status: 'APPROVED' })
    const appStore = store()

    await appStore.dispatch(createExpense({ title: 'Taxi' }))
    await appStore.dispatch(updateExpense({ id: 'expense-1', data: { title: 'Train' } }))
    await appStore.dispatch(approveExpense({ id: 'expense-1', data: { comments: 'Reviewed' } }))

    expect(expenseApi.createExpense).toHaveBeenCalledWith({ title: 'Taxi' }, token)
    expect(expenseApi.updateExpense).toHaveBeenCalledWith('expense-1', { title: 'Train' }, token)
    expect(expenseApi.approveExpense).toHaveBeenCalledWith('expense-1', { comments: 'Reviewed' }, token)
    expect(appStore.getState().expenses.currentExpense).toEqual({ id: 'expense-1', status: 'APPROVED' })
    expect(appStore.getState().expenses.mutations.approve).toEqual({ isLoading: false, error: null })
  })

  it('tracks workflow failures without losing existing expense data', async () => {
    expenseApi.rejectExpense.mockRejectedValue(new Error('internal details'))
    const appStore = store()
    appStore.dispatch({ type: 'expenses/fetchOne/fulfilled', payload: { id: 'expense-1', status: 'UNDER_REVIEW' } })
    await appStore.dispatch(rejectExpense({ id: 'expense-1', data: { comments: 'Reason' } }))

    expect(appStore.getState().expenses.currentExpense.status).toBe('UNDER_REVIEW')
    expect(appStore.getState().expenses.mutations.reject.error).toMatchObject({ code: 'CLIENT_ERROR' })
    expect(JSON.stringify(appStore.getState().expenses)).not.toContain('internal details')
  })
})
