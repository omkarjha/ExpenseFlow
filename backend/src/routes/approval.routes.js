import { Router } from 'express'
import Expense from '../models/Expense.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import validateRequest from '../middleware/validateRequest.js'
import { createPendingApprovalController } from '../controllers/pendingApproval.controller.js'
import { createPendingApprovalService } from '../services/pendingApproval.service.js'
import { pendingApprovalsQuerySchema } from '../validators/expense.validators.js'

export function createApprovalRouter({ authenticationOptions, approvalOptions = {} } = {}) {
  const router = Router()
  const service = createPendingApprovalService({ expenseModel: Expense, ...approvalOptions })
  const controller = createPendingApprovalController(service)
  router.get('/pending', createAuthenticationMiddleware(authenticationOptions), authorizeRoles('MANAGER'), validateRequest({ query: pendingApprovalsQuerySchema }), controller.list)
  return router
}

export default createApprovalRouter()
