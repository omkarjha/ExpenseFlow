import axios from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import apiClient, { API_BASE_URL, apiRequest } from './apiClient.js'
import { authApi } from './authApi.js'
import { normalizeApiError, apiErrorMessages } from './apiError.js'

const originalAdapter = apiClient.defaults.adapter

function responseFor(config, data = {}) {
  return { config, data, headers: {}, status: 200, statusText: 'OK' }
}

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter
})

describe('API client', () => {
  it('uses the centralized base URL, JSON headers, and cookie credentials', () => {
    expect(API_BASE_URL).toBe(import.meta.env.VITE_API_BASE_URL?.trim() || '/api')
    expect(apiClient.defaults.baseURL).toBe(API_BASE_URL.replace(/\/+$/, ''))
    expect(apiClient.defaults.withCredentials).toBe(true)
    expect(apiClient.defaults.headers.common.Accept).toBe('application/json')
    expect(apiClient.defaults.headers.common['Content-Type']).toBe('application/json')
  })

  it('includes credentials on the actual request configuration', async () => {
    let requestConfig
    apiClient.defaults.adapter = async (config) => {
      requestConfig = config
      return responseFor(config)
    }

    await apiRequest({ method: 'get', url: '/health' })

    expect(requestConfig.withCredentials).toBe(true)
    expect(requestConfig.headers.get('Accept')).toBe('application/json')
    expect(requestConfig.headers.get('Content-Type')).toBe('application/json')
  })
})

describe('authentication API', () => {
  it('calls login with credentials and returns the backend response', async () => {
    const payload = { accessToken: 'access-token', user: { id: 'user-1', role: 'EMPLOYEE' } }
    let requestConfig
    apiClient.defaults.adapter = async (config) => {
      requestConfig = config
      return responseFor(config, payload)
    }

    await expect(authApi.login({ email: 'person@example.com', password: 'example-password' })).resolves.toEqual(payload)
    expect(requestConfig.method).toBe('post')
    expect(requestConfig.url).toBe('/auth/login')
    expect(JSON.parse(requestConfig.data)).toEqual({ email: 'person@example.com', password: 'example-password' })
  })

  it('calls refresh and logout endpoints with browser-managed cookie credentials', async () => {
    const requests = []
    apiClient.defaults.adapter = async (config) => {
      requests.push(config)
      return responseFor(config, { message: 'Logged out successfully.' })
    }

    await authApi.refreshAccessToken()
    await authApi.logout()

    expect(requests.map(({ url }) => url)).toEqual(['/auth/refresh', '/auth/logout'])
    expect(requests.every(({ withCredentials }) => withCredentials)).toBe(true)
    expect(requests[0].data).toBe('{}')
    expect(requests[1].data).toBeUndefined()
  })

  it('calls password recovery endpoints with the expected payloads without authentication data', async () => {
    const requests = []
    apiClient.defaults.adapter = async (config) => {
      requests.push(config)
      return responseFor(config, { message: 'ok' })
    }
    await authApi.requestPasswordReset('person@example.test')
    await authApi.resetPassword({ token: 'reset-token', newPassword: 'new-password' })
    expect(requests.map(({ url }) => url)).toEqual(['/auth/forgot-password', '/auth/reset-password'])
    expect(JSON.parse(requests[0].data)).toEqual({ email: 'person@example.test' })
    expect(JSON.parse(requests[1].data)).toEqual({ token: 'reset-token', newPassword: 'new-password' })
    expect(requests.every((config) => !config.headers.get('Authorization'))).toBe(true)
  })
})

describe('API error normalization', () => {
  it('preserves safe backend message, status, code, and validation details', () => {
    const normalized = normalizeApiError({ response: {
      status: 400,
      data: { error: { code: 'VALIDATION_ERROR', message: 'Request validation failed.', details: [{ path: 'email', message: 'Invalid email.' }] } },
    } })

    expect(normalized).toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      kind: 'response',
      details: [{ path: 'email', message: 'Invalid email.' }],
    })
  })

  it('uses a safe fallback for unexpected response formats without exposing server details', () => {
    const normalized = normalizeApiError({
      message: 'secret internal stack detail',
      response: { status: 500, data: { stack: 'secret stack', message: 'database password' } },
    })

    expect(normalized.status).toBe(500)
    expect(normalized.code).toBe('UNEXPECTED_RESPONSE')
    expect(normalized.message).toBe(apiErrorMessages.fallback)
    expect(normalized.message).not.toContain('secret')
    expect(normalized.message).not.toContain('database')
  })

  it('normalizes network failures without exposing low-level details', () => {
    const normalized = normalizeApiError(new axios.AxiosError('ECONNREFUSED 127.0.0.1:4000', axios.AxiosError.ERR_NETWORK))

    expect(normalized.status).toBeUndefined()
    expect(normalized.code).toBe('NETWORK_ERROR')
    expect(normalized.kind).toBe('network')
    expect(normalized.message).toBe(apiErrorMessages.network)
    expect(normalized.message).not.toContain('ECONNREFUSED')
  })

  it('normalizes request failures through the reusable API request helper', async () => {
    apiClient.defaults.adapter = async () => {
      throw new axios.AxiosError('private network details', axios.AxiosError.ERR_NETWORK)
    }

    await expect(apiRequest({ method: 'get', url: '/test' })).rejects.toMatchObject({
      name: 'ApiError', code: 'NETWORK_ERROR', message: apiErrorMessages.network,
    })
  })

  it('does not classify unrelated caller errors as network failures', () => {
    const original = new Error('local failure')
    expect(normalizeApiError(original)).toMatchObject({ kind: 'client', code: 'CLIENT_ERROR' })
  })
})
