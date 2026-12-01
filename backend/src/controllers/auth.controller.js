import authService from '../services/auth.service.js'
import { durationToMilliseconds } from '../services/token.service.js'
import ApiError from '../utils/ApiError.js'
import { env } from '../config/env.js'
import passwordResetService from '../services/passwordReset.service.js'
import registrationService from '../services/registration.service.js'

export const REFRESH_COOKIE_NAME = 'expenseflow_refresh'
export const REFRESH_COOKIE_PATH = '/api/auth'

function getCookieValue(request, cookieName) {
  const cookieHeader = request.headers.cookie
  if (typeof cookieHeader !== 'string') return undefined

  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0 || part.slice(0, separator).trim() !== cookieName) continue
    const value = part.slice(separator + 1).trim()
    try {
      return decodeURIComponent(value)
    } catch {
      return undefined
    }
  }
  return undefined
}

export function refreshCookieOptions(authConfig, nodeEnvironment, refreshExpiresAt) {
  return {
    httpOnly: true,
    secure: nodeEnvironment === 'production',
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshExpiresAt instanceof Date
      ? Math.max(0, refreshExpiresAt.getTime() - Date.now())
      : durationToMilliseconds(authConfig.refreshTokenExpiresIn),
  }
}

export function clearedRefreshCookieOptions(nodeEnvironment) {
  return {
    httpOnly: true,
    secure: nodeEnvironment === 'production',
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
  }
}

export function createAuthController({
  authenticate = authService.login,
  rotateRefresh = authService.refresh,
  revokeRefresh = authService.revokeRefreshToken,
  getAuthConfig = authService.getRequiredAuthConfig,
  requestReset = passwordResetService.requestPasswordReset,
  completeReset = passwordResetService.completePasswordReset,
  registerAccount = registrationService.register,
  getPasswordResetEmailConfig = () => env.passwordResetEmail,
  resetEmailSender,
  frontendOrigin = env.frontendOrigin,
  nodeEnvironment = process.env.NODE_ENV ?? 'development',
} = {}) {
  return {
    async register(request, response, next) {
      try {
        const user = await registerAccount(request.validated.body)
        return response.status(201).json(user)
      } catch (error) {
        return next(error)
      }
    },
    async login(request, response, next) {
      try {
        const authConfig = getAuthConfig()
        const result = await authenticate(request.validated.body, { authConfig })
        response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions(authConfig, nodeEnvironment, result.refreshExpiresAt))
        return response.status(200).json({ accessToken: result.accessToken, user: result.user })
      } catch (error) {
        return next(error)
      }
    },
    async refresh(request, response, next) {
      try {
        const token = getCookieValue(request, REFRESH_COOKIE_NAME)
        if (!token) throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.')
        const authConfig = getAuthConfig()
        const result = await rotateRefresh(token, { authConfig })
        response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions(authConfig, nodeEnvironment, result.refreshExpiresAt))
        return response.status(200).json({ accessToken: result.accessToken, user: result.user })
      } catch (error) {
        if (error?.code === 'INVALID_REFRESH_TOKEN') {
          response.clearCookie(REFRESH_COOKIE_NAME, clearedRefreshCookieOptions(nodeEnvironment))
        }
        return next(error)
      }
    },
    async logout(request, response, next) {
      try {
        const token = getCookieValue(request, REFRESH_COOKIE_NAME)
        if (token) await revokeRefresh(token)
      } catch (error) {
        response.clearCookie(REFRESH_COOKIE_NAME, clearedRefreshCookieOptions(nodeEnvironment))
        return next(error)
      }
      response.clearCookie(REFRESH_COOKIE_NAME, clearedRefreshCookieOptions(nodeEnvironment))
      return response.status(200).json({ message: 'Logged out successfully.' })
    },
    async forgotPassword(request, response, next) {
      try {
        const emailConfig = getPasswordResetEmailConfig()
        await requestReset(request.validated.body, {
          emailConfig,
          frontendOrigin,
          ...(resetEmailSender ? { mailer: resetEmailSender } : {}),
        })
        return response.status(202).json({ message: 'If the account exists, password reset instructions will be sent shortly.' })
      } catch (error) {
        return next(error)
      }
    },
    async resetPassword(request, response, next) {
      try {
        await completeReset(request.validated.body)
        return response.status(200).json({ message: 'Password has been reset. Sign in with your new password.' })
      } catch (error) {
        return next(error)
      }
    },
  }
}
