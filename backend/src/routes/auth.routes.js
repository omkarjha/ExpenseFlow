import { Router } from 'express'
import validateRequest from '../middleware/validateRequest.js'
import { loginBodySchema, refreshBodySchema, forgotPasswordBodySchema, resetPasswordBodySchema, registerBodySchema } from '../validators/auth.validators.js'
import { createAuthController } from '../controllers/auth.controller.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import { rolesForPermission, ROLE_TEST_PERMISSIONS } from '../config/rolePermissions.js'
import ApiError from '../utils/ApiError.js'
import { registrationAccess } from '../config/registration.js'
import { createRateLimit } from '../middleware/rateLimit.js'
import { createRegistrationService } from '../services/registration.service.js'

function validateRequestOrigin(frontendOrigin) {
  return (request, _response, next) => {
    const origin = request.get('origin')
    if (origin && origin !== frontendOrigin) {
      return next(new ApiError(403, 'ORIGIN_NOT_ALLOWED', 'Request origin is not allowed.'))
    }
    return next()
  }
}

export function createAuthRouter({
  frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:5173',
  nodeEnvironment = process.env.NODE_ENV ?? 'development',
  authenticationOptions,
  registrationOptions = {},
  ...controllerOptions
} = {}) {
  const router = Router()
  const { userModel, auditLogModel, passwordHasher, transactionRunner, employeeIdFactory, ...registrationPolicy } = registrationOptions
  const registration = createRegistrationService({ userModel, auditLogModel, passwordHasher, transactionRunner, employeeIdFactory })
  const controller = createAuthController({ nodeEnvironment, frontendOrigin, registerAccount: registration.register, ...controllerOptions })
  router.post('/register', createRateLimit(), validateRequest({ body: registerBodySchema }), registrationAccess({
    nodeEnvironment,
    mongodbUri: registrationPolicy.mongodbUri,
    publicEmployeeRegistrationEnabled: registrationPolicy.publicEmployeeRegistrationEnabled,
  }), controller.register)
  router.post('/login', validateRequest({ body: loginBodySchema }), controller.login)
  const originGuard = validateRequestOrigin(frontendOrigin)
  router.post('/refresh', originGuard, validateRequest({ body: refreshBodySchema }), controller.refresh)
  router.post('/logout', originGuard, controller.logout)
  router.post('/forgot-password', originGuard, validateRequest({ body: forgotPasswordBodySchema }), controller.forgotPassword)
  router.post('/reset-password', originGuard, validateRequest({ body: resetPasswordBodySchema }), controller.resetPassword)

  if (nodeEnvironment !== 'production') {
    const authenticate = createAuthenticationMiddleware(authenticationOptions)
    router.get('/_test/protected', authenticate, (_request, response) => {
      response.status(200).json({ authenticated: true })
    })

    const roleTestRoutes = [
      ['employee', ROLE_TEST_PERMISSIONS.EMPLOYEE_ROUTE],
      ['manager', ROLE_TEST_PERMISSIONS.MANAGER_ROUTE],
      ['finance', ROLE_TEST_PERMISSIONS.FINANCE_ROUTE],
      ['admin', ROLE_TEST_PERMISSIONS.ADMIN_ROUTE],
      ['multi', ROLE_TEST_PERMISSIONS.EMPLOYEE_MANAGER_ROUTE],
    ]

    for (const [path, permission] of roleTestRoutes) {
      router.get(`/_test/roles/${path}`, authenticate, authorizeRoles(...rolesForPermission(permission)), (_request, response) => {
        response.status(200).json({ authorized: true })
      })
    }
  }

  return router
}

export default createAuthRouter()
