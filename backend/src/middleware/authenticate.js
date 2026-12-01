import User from '../models/User.js'
import { getRequiredAuthConfig, serializeAuthUser } from '../services/auth.service.js'
import { verifyAccessToken } from '../services/token.service.js'
import { USER_ROLES } from '../models/constants.js'
import ApiError from '../utils/ApiError.js'

const unauthenticated = () => new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
const bearerPattern = /^Bearer\s+([^\s]+)$/i

export function createAuthenticationMiddleware({
  userModel = User,
  getAuthConfig = getRequiredAuthConfig,
} = {}) {
  return async function authenticateRequest(request, _response, next) {
    const authorization = request.get('authorization')
    const match = typeof authorization === 'string' ? bearerPattern.exec(authorization.trim()) : null
    if (!match) return next(unauthenticated())

    let authConfig
    try {
      authConfig = getAuthConfig()
    } catch (error) {
      return next(error)
    }

    let claims
    try {
      claims = verifyAccessToken(match[1], authConfig)
    } catch {
      return next(unauthenticated())
    }

    try {
      const user = await userModel.findById(claims.sub).select('name email role accountStatus')
      if (!user || user.accountStatus !== 'ACTIVE' || !USER_ROLES.includes(user.role)) {
        return next(unauthenticated())
      }

      request.user = serializeAuthUser(user)
      return next()
    } catch (error) {
      return next(error)
    }
  }
}

export default createAuthenticationMiddleware()
