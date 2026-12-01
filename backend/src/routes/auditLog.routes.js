import { Router } from 'express'
import AuditLog from '../models/AuditLog.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import validateRequest from '../middleware/validateRequest.js'
import { createAuditLogController } from '../controllers/auditLog.controller.js'
import { createAuditLogService } from '../services/auditLog.service.js'
import { listAuditLogsQuerySchema } from '../validators/auditLog.validators.js'

export function createAuditLogRouter({ authenticationOptions, auditLogOptions = {} } = {}) {
  const router = Router()
  const controller = createAuditLogController(createAuditLogService({ auditLogModel: AuditLog, ...auditLogOptions }))
  router.get('/', createAuthenticationMiddleware(authenticationOptions), authorizeRoles('ADMIN'), validateRequest({ query: listAuditLogsQuerySchema }), controller.list)
  return router
}

export default createAuditLogRouter()
