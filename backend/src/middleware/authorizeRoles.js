import { USER_ROLES } from '../models/constants.js'
import ApiError from '../utils/ApiError.js'

const unauthenticated = () => new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'You do not have permission to access this resource.')

export function authorizeRoles(...roleArguments) {
  const allowedRoles = roleArguments.flat()
  if (allowedRoles.length === 0
    || allowedRoles.some((role) => typeof role !== 'string' || !USER_ROLES.includes(role))
    || new Set(allowedRoles).size !== allowedRoles.length) {
    throw new TypeError('authorizeRoles requires one or more distinct configured roles.')
  }

  return function roleAuthorizationMiddleware(request, _response, next) {
    if (!request.user) return next(unauthenticated())
    if (!allowedRoles.includes(request.user.role)) return next(forbidden())
    return next()
  }
}

export default authorizeRoles
