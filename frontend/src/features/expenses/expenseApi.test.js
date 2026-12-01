import { afterEach, describe, expect, it } from 'vitest'
import apiClient from '@/lib/api/apiClient'
import expenseApi from './expenseApi'

const originalAdapter = apiClient.defaults.adapter
const accessToken = 'memory-only-access-token'

function responseFor(config, data = {}) {
  return { config, data, headers: {}, status: 200, statusText: 'OK' }
}

afterEach(() => { apiClient.defaults.adapter = originalAdapter })

describe('expense API', () => {
  it('loads active category resources from the authenticated category endpoint', async () => {
    let requestConfig
    apiClient.defaults.adapter = async (config) => { requestConfig = config; return responseFor(config, { data: [] }) }

    await expect(expenseApi.listCategories(accessToken)).resolves.toEqual({ data: [] })
    expect(requestConfig.method).toBe('get')
    expect(requestConfig.url).toBe('/categories')
    expect(requestConfig.headers.get('Authorization')).toBe(`Bearer ${accessToken}`)
  })

  it('uses documented methods, paths, bodies, filters and Bearer credentials', async () => {
    const requests = []
    apiClient.defaults.adapter = async (config) => {
      requests.push(config)
      return responseFor(config, { data: [], pagination: { page: 2, limit: 10, total: 0, pages: 0 } })
    }

    await expenseApi.createExpense({ title: 'Taxi' }, accessToken)
    await expenseApi.listExpenses({ page: 2, limit: 10, status: 'DRAFT' }, accessToken)
    await expenseApi.getExpense('expense/1', accessToken)
    await expenseApi.updateExpense('e-1', { title: 'Updated' }, accessToken)
    await expenseApi.submitExpense('e-1', accessToken)
    await expenseApi.returnExpenseToDraft('e-1', accessToken)
    await expenseApi.cancelExpense('e-1', { reason: 'Duplicate' }, accessToken)
    await expenseApi.listPendingApprovals({ page: 1, limit: 20 }, accessToken)
    await expenseApi.startExpenseReview('e-1', accessToken)
    await expenseApi.approveExpense('e-1', { comments: 'Reviewed' }, accessToken)
    await expenseApi.rejectExpense('e-1', { comments: 'Please clarify' }, accessToken)
    await expenseApi.processExpense('e-1', { paymentReference: 'ref-1' }, accessToken)
    await expenseApi.markExpensePaid('e-1', accessToken)

    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ['post', '/expenses'], ['get', '/expenses'], ['get', '/expenses/expense%2F1'],
      ['patch', '/expenses/e-1'], ['post', '/expenses/e-1/submit'],
      ['post', '/expenses/e-1/return-to-draft'], ['post', '/expenses/e-1/cancel'],
      ['get', '/approvals/pending'], ['post', '/expenses/e-1/start-review'],
      ['post', '/expenses/e-1/approve'], ['post', '/expenses/e-1/reject'],
      ['post', '/expenses/e-1/process'], ['post', '/expenses/e-1/paid'],
    ])
    expect(requests.every(({ headers }) => headers.get('Authorization') === `Bearer ${accessToken}`)).toBe(true)
    expect(JSON.parse(requests[5].data)).toEqual({})
    expect(JSON.parse(requests[6].data)).toEqual({ reason: 'Duplicate' })
    expect(JSON.parse(requests[11].data)).toEqual({ paymentReference: 'ref-1' })
    expect(requests[1].params).toEqual({ page: 2, limit: 10, status: 'DRAFT' })
  })

  it('does not send protected requests without a token', async () => {
    let requested = false
    apiClient.defaults.adapter = async (config) => { requested = true; return responseFor(config) }

    await expect(expenseApi.listExpenses({}, null)).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    })
    expect(requested).toBe(false)
  })

  it('normalizes backend failures and does not swallow unauthorized responses', async () => {
    apiClient.defaults.adapter = async (config) => {
      throw {
        isAxiosError: true,
        response: { status: 401, data: { error: { code: 'UNAUTHENTICATED', message: 'Sign in required.' } }, config },
      }
    }

    await expect(expenseApi.getExpense('e-1', accessToken)).rejects.toMatchObject({
      status: 401, code: 'UNAUTHENTICATED', message: 'Sign in required.',
    })
  })
})
