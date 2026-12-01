import ApiError from '../utils/ApiError.js'

export function getMongoDatabaseName(uri) {
  if (typeof uri !== 'string' || !uri.trim()) return null
  try {
    const parsed = new URL(uri)
    if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol)) return null
    const databasePath = parsed.pathname.replace(/^\/+/, '')
    return databasePath ? decodeURIComponent(databasePath) : null
  } catch {
    return null
  }
}

export function registrationAccess({
  nodeEnvironment = process.env.NODE_ENV ?? 'development',
  mongodbUri = process.env.MONGODB_URI,
  publicEmployeeRegistrationEnabled = process.env.PUBLIC_EMPLOYEE_REGISTRATION_ENABLED === 'true',
} = {}) {
  return (request, _response, next) => {
    const role = request.validated?.body?.role

    if (nodeEnvironment === 'development') {
      if (getMongoDatabaseName(mongodbUri) !== 'expenseflow_dev') {
        return next(new ApiError(404, 'REGISTRATION_UNAVAILABLE', 'Registration is unavailable.'))
      }
      return next()
    }

    if (nodeEnvironment !== 'production' || !publicEmployeeRegistrationEnabled) {
      return next(new ApiError(404, 'REGISTRATION_UNAVAILABLE', 'Registration is unavailable.'))
    }

    if (role !== 'EMPLOYEE') {
      return next(new ApiError(403, 'ROLE_REGISTRATION_RESTRICTED', 'This role cannot be registered publicly.'))
    }

    return next()
  }
}
