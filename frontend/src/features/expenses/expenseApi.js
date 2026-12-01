import { apiRequest } from '@/lib/api/apiClient'

const EXPENSES_PATH = '/expenses'

function protectedRequest(config, accessToken) {
  return apiRequest({ ...config, accessToken, requiresAuth: true })
}

function expensePath(id, action) {
  return `${EXPENSES_PATH}/${encodeURIComponent(id)}${action ? `/${action}` : ''}`
}

export const expenseApi = Object.freeze({
  listCategories(accessToken) {
    return protectedRequest({ method: 'get', url: '/categories' }, accessToken)
  },
  createExpense(data, accessToken) {
    return protectedRequest({ method: 'post', url: EXPENSES_PATH, data }, accessToken)
  },
  listExpenses(params, accessToken) {
    return protectedRequest({ method: 'get', url: EXPENSES_PATH, params }, accessToken)
  },
  getExpense(id, accessToken) {
    return protectedRequest({ method: 'get', url: expensePath(id) }, accessToken)
  },
  updateExpense(id, data, accessToken) {
    return protectedRequest({ method: 'patch', url: expensePath(id), data }, accessToken)
  },
  submitExpense(id, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'submit'), data: {} }, accessToken)
  },
  returnExpenseToDraft(id, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'return-to-draft'), data: {} }, accessToken)
  },
  cancelExpense(id, data, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'cancel'), data: data ?? {} }, accessToken)
  },
  listPendingApprovals(params, accessToken) {
    return protectedRequest({ method: 'get', url: '/approvals/pending', params }, accessToken)
  },
  startExpenseReview(id, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'start-review'), data: {} }, accessToken)
  },
  approveExpense(id, data, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'approve'), data: data ?? {} }, accessToken)
  },
  rejectExpense(id, data, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'reject'), data }, accessToken)
  },
  processExpense(id, data, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'process'), data: data ?? {} }, accessToken)
  },
  markExpensePaid(id, accessToken) {
    return protectedRequest({ method: 'post', url: expensePath(id, 'paid'), data: {} }, accessToken)
  },
})

export default expenseApi
