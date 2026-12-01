import axios from 'axios'
import { ApiError, normalizeApiError } from './apiError.js'

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

export const API_BASE_URL = configuredBaseUrl || '/api'

const apiClient = axios.create({
  baseURL: API_BASE_URL.replace(/\/+$/, ''),
  withCredentials: true,
})

apiClient.defaults.headers.common.Accept = 'application/json'
apiClient.defaults.headers.common['Content-Type'] = 'application/json'

export async function apiRequest(config) {
  const { accessToken, ...requestConfig } = config
  if (requestConfig.requiresAuth && (typeof accessToken !== 'string' || accessToken.length === 0)) {
    throw new ApiError({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Sign in to continue.',
      kind: 'response',
    })
  }

  try {
    const headers = { ...requestConfig.headers }
    if (requestConfig.requiresAuth) headers.Authorization = `Bearer ${accessToken}`
    delete requestConfig.requiresAuth
    const response = await apiClient({ ...requestConfig, headers })
    return response.data
  } catch (error) {
    throw normalizeApiError(error)
  }
}

export default apiClient
