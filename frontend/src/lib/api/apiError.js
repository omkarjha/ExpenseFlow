const FALLBACK_ERROR_MESSAGE = 'The request could not be completed. Please try again.'
const NETWORK_ERROR_MESSAGE = 'Unable to reach ExpenseFlow. Check your connection and try again.'

export class ApiError extends Error {
  constructor({ message, status, code, details, kind = 'response' }) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.kind = kind
  }
}

export function normalizeApiError(error) {
  if (error instanceof ApiError) return error

  const response = error?.response
  if (response) {
    const backendError = response.data?.error
    return new ApiError({
      message: typeof backendError?.message === 'string' ? backendError.message : FALLBACK_ERROR_MESSAGE,
      status: response.status,
      code: typeof backendError?.code === 'string' ? backendError.code : 'UNEXPECTED_RESPONSE',
      details: Array.isArray(backendError?.details) ? backendError.details : undefined,
      kind: 'response',
    })
  }

  if (!error?.isAxiosError) {
    return new ApiError({
      message: FALLBACK_ERROR_MESSAGE,
      code: 'CLIENT_ERROR',
      kind: 'client',
    })
  }

  return new ApiError({
    message: NETWORK_ERROR_MESSAGE,
    code: 'NETWORK_ERROR',
    kind: 'network',
  })
}

export const apiErrorMessages = Object.freeze({
  fallback: FALLBACK_ERROR_MESSAGE,
  network: NETWORK_ERROR_MESSAGE,
})
