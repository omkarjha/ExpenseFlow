import { apiRequest } from '@/lib/api/apiClient'

export const adminApi = Object.freeze({
  createUser(user, accessToken) {
    return apiRequest({ method: 'post', url: '/users', data: user, accessToken, requiresAuth: true })
  },
  listAuditLogs(params, accessToken) {
    return apiRequest({ method: 'get', url: '/audit-logs', params, accessToken, requiresAuth: true })
  },
})

export default adminApi
