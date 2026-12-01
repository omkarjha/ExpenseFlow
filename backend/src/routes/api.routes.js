import { Router } from 'express'
import healthRouter from './health.routes.js'
import { createExpenseRouter } from './expense.routes.js'
import { createCategoryRouter } from './category.routes.js'
import { createApprovalRouter } from './approval.routes.js'
import { createAuditLogRouter } from './auditLog.routes.js'
import { createUserRouter } from './user.routes.js'

export function createApiRouter({ expenseOptions, categoryOptions, approvalOptions, auditLogOptions, userOptions, authenticationOptions } = {}) {
  const apiRouter = Router()

  apiRouter.use('/health', healthRouter)
  apiRouter.use('/expenses', createExpenseRouter({ expenseOptions, authenticationOptions }))
  apiRouter.use('/categories', createCategoryRouter({ categoryOptions, authenticationOptions }))
  apiRouter.use('/approvals', createApprovalRouter({ approvalOptions, authenticationOptions }))
  apiRouter.use('/audit-logs', createAuditLogRouter({ auditLogOptions, authenticationOptions }))
  apiRouter.use('/users', createUserRouter({ userOptions, authenticationOptions }))

  return apiRouter
}

export default createApiRouter()
