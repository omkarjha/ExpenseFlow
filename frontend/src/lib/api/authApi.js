import { apiRequest } from './apiClient.js'

const AUTH_PATH = '/auth'

export const authApi = Object.freeze({
  login(credentials) {
    return apiRequest({ method: 'post', url: `${AUTH_PATH}/login`, data: credentials })
  },
  logout() {
    return apiRequest({ method: 'post', url: `${AUTH_PATH}/logout` })
  },
  refreshAccessToken() {
    return apiRequest({ method: 'post', url: `${AUTH_PATH}/refresh`, data: {} })
  },
  requestPasswordReset(email) {
    return apiRequest({ method: 'post', url: `${AUTH_PATH}/forgot-password`, data: { email } })
  },
  resetPassword({ token, newPassword }) {
    return apiRequest({ method: 'post', url: `${AUTH_PATH}/reset-password`, data: { token, newPassword } })
  },
})

export default authApi
