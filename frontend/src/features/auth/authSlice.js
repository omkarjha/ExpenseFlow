import { createSlice, nanoid } from '@reduxjs/toolkit'
import authApi from '@/lib/api/authApi'
import { ApiError, normalizeApiError } from '@/lib/api/apiError'

const allowedRoles = new Set(['EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN'])

const initialState = {
  user: null,
  accessToken: null,
  status: 'unauthenticated',
  isLoading: false,
  error: null,
  sessionRestoration: 'idle',
  activeRequestId: null,
}

function invalidSessionResponse() {
  return new ApiError({
    code: 'INVALID_AUTH_RESPONSE',
    message: 'The authentication service returned an invalid response.',
    kind: 'response',
  })
}

function readSessionResponse(response) {
  const user = response?.user
  if (
    typeof response?.accessToken !== 'string'
    || response.accessToken.length === 0
    || !user
    || typeof user.id !== 'string'
    || typeof user.name !== 'string'
    || typeof user.email !== 'string'
    || !allowedRoles.has(user.role)
  ) {
    throw invalidSessionResponse()
  }

  return {
    accessToken: response.accessToken,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }
}

function safeError(error) {
  const normalized = normalizeApiError(error)
  return {
    code: typeof normalized.code === 'string' ? normalized.code : 'AUTHENTICATION_ERROR',
    message: normalized.message,
    ...(Number.isInteger(normalized.status) ? { status: normalized.status } : {}),
  }
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginStarted(state, action) {
      state.activeRequestId = action.payload.requestId
      state.status = 'authenticating'
      state.isLoading = true
      state.error = null
      state.sessionRestoration = 'complete'
    },
    loginSucceeded(state, action) {
      if (state.activeRequestId !== action.payload.requestId) return
      state.user = action.payload.session.user
      state.accessToken = action.payload.session.accessToken
      state.status = 'authenticated'
      state.isLoading = false
      state.error = null
      state.activeRequestId = null
    },
    loginFailed(state, action) {
      if (state.activeRequestId !== action.payload.requestId) return
      state.user = null
      state.accessToken = null
      state.status = 'unauthenticated'
      state.isLoading = false
      state.error = action.payload.error
      state.activeRequestId = null
    },
    sessionRestorationStarted(state, action) {
      state.activeRequestId = action.payload.requestId
      state.sessionRestoration = 'pending'
      state.status = 'restoring'
      state.isLoading = true
      state.error = null
    },
    sessionRestorationSucceeded(state, action) {
      if (state.activeRequestId !== action.payload.requestId) return
      state.user = action.payload.session.user
      state.accessToken = action.payload.session.accessToken
      state.status = 'authenticated'
      state.isLoading = false
      state.error = null
      state.sessionRestoration = 'complete'
      state.activeRequestId = null
    },
    sessionRestorationFailed(state, action) {
      if (state.activeRequestId !== action.payload.requestId) return
      state.user = null
      state.accessToken = null
      state.status = 'unauthenticated'
      state.isLoading = false
      state.error = action.payload.error
      state.sessionRestoration = 'complete'
      state.activeRequestId = null
    },
    logoutStarted(state, action) {
      state.user = null
      state.accessToken = null
      state.status = 'unauthenticated'
      state.isLoading = true
      state.error = null
      state.sessionRestoration = 'complete'
      state.activeRequestId = action.payload.requestId
    },
    logoutSucceeded(state, action) {
      if (state.activeRequestId !== action.payload.requestId) return
      state.user = null
      state.accessToken = null
      state.status = 'unauthenticated'
      state.isLoading = false
      state.error = null
      state.activeRequestId = null
    },
    logoutFailed(state, action) {
      if (state.activeRequestId !== action.payload.requestId) return
      state.user = null
      state.accessToken = null
      state.status = 'unauthenticated'
      state.isLoading = false
      state.error = action.payload.error
      state.activeRequestId = null
    },
  },
})

const actions = authSlice.actions

export const login = (credentials) => async (dispatch) => {
  const requestId = nanoid()
  dispatch(actions.loginStarted({ requestId }))
  try {
    const response = await authApi.login(credentials)
    const session = readSessionResponse(response)
    dispatch(actions.loginSucceeded({ requestId, session }))
    return session
  } catch (error) {
    const normalizedError = safeError(error)
    dispatch(actions.loginFailed({ requestId, error: normalizedError }))
    return undefined
  }
}

export const restoreSession = () => async (dispatch, getState) => {
  if (getState().auth.sessionRestoration !== 'idle') return undefined

  const requestId = nanoid()
  dispatch(actions.sessionRestorationStarted({ requestId }))
  try {
    const response = await authApi.refreshAccessToken()
    const session = readSessionResponse(response)
    dispatch(actions.sessionRestorationSucceeded({ requestId, session }))
    return session
  } catch (error) {
    const normalizedError = safeError(error)
    dispatch(actions.sessionRestorationFailed({ requestId, error: normalizedError }))
    return undefined
  }
}

export const logout = () => async (dispatch) => {
  const requestId = nanoid()
  dispatch(actions.logoutStarted({ requestId }))
  try {
    await authApi.logout()
    dispatch(actions.logoutSucceeded({ requestId }))
  } catch (error) {
    dispatch(actions.logoutFailed({ requestId, error: safeError(error) }))
  }
}

export const authReducer = authSlice.reducer
export { initialState as initialAuthState }
