import { Router } from 'express'
import User from '../models/User.js'
import AuditLog from '../models/AuditLog.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import validateRequest from '../middleware/validateRequest.js'
import { createUserBodySchema } from '../validators/user.validators.js'
import { createUserController } from '../controllers/user.controller.js'
import { createUserService } from '../services/user.service.js'

export function createUserRouter({ authenticationOptions, userOptions = {} } = {}) {
  const router = Router()
  const authenticate = createAuthenticationMiddleware(authenticationOptions)
  const service = createUserService({ userModel: User, auditLogModel: AuditLog, ...userOptions })
  const controller = createUserController(service)

  router.post('/', authenticate, authorizeRoles('ADMIN'), validateRequest({ body: createUserBodySchema }), controller.create)
  return router
}

export default createUserRouter()
