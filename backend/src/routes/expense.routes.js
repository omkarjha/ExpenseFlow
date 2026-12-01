import { Router } from 'express'
import Expense from '../models/Expense.js'
import Category from '../models/Category.js'
import AuditLog from '../models/AuditLog.js'
import Approval from '../models/Approval.js'
import User from '../models/User.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import validateRequest from '../middleware/validateRequest.js'
import { createExpenseController } from '../controllers/expense.controller.js'
import { createExpenseService } from '../services/expense.service.js'
import {
  createExpenseBodySchema,
  expenseIdParamsSchema,
  listExpensesQuerySchema,
  updateExpenseBodySchema,
  workflowEmptyBodySchema,
  decisionBodySchema,
  rejectionBodySchema,
  cancellationBodySchema,
  processBodySchema,
} from '../validators/expense.validators.js'

export function createExpenseRouter({
  authenticationOptions,
  expenseOptions = {},
} = {}) {
  const router = Router()
  const authenticate = createAuthenticationMiddleware(authenticationOptions)
  const service = createExpenseService({
    expenseModel: Expense,
    categoryModel: Category,
    auditLogModel: AuditLog,
    approvalModel: Approval,
    userModel: User,
    ...expenseOptions,
  })
  const controller = createExpenseController(service)

  router.use(authenticate)
  router.post('/', authorizeRoles('EMPLOYEE'), validateRequest({ body: createExpenseBodySchema }), controller.create)
  router.get('/', authorizeRoles('EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN'), validateRequest({ query: listExpensesQuerySchema }), controller.list)
  router.get('/:id', authorizeRoles('EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN'), validateRequest({ params: expenseIdParamsSchema }), controller.getById)
  router.patch('/:id', authorizeRoles('EMPLOYEE'), validateRequest({
    params: expenseIdParamsSchema,
    body: updateExpenseBodySchema,
  }), controller.update)
  router.post('/:id/submit', authorizeRoles('EMPLOYEE'), validateRequest({ params: expenseIdParamsSchema, body: workflowEmptyBodySchema }), controller.submit)
  router.post('/:id/return-to-draft', authorizeRoles('EMPLOYEE'), validateRequest({ params: expenseIdParamsSchema, body: workflowEmptyBodySchema }), controller.returnRejectedToDraft)
  router.post('/:id/start-review', authorizeRoles('MANAGER'), validateRequest({ params: expenseIdParamsSchema, body: workflowEmptyBodySchema }), controller.startReview)
  router.post('/:id/approve', authorizeRoles('MANAGER'), validateRequest({ params: expenseIdParamsSchema, body: decisionBodySchema }), controller.approve)
  router.post('/:id/reject', authorizeRoles('MANAGER'), validateRequest({ params: expenseIdParamsSchema, body: rejectionBodySchema }), controller.reject)
  router.post('/:id/cancel', authorizeRoles('EMPLOYEE'), validateRequest({ params: expenseIdParamsSchema, body: cancellationBodySchema }), controller.cancel)
  router.post('/:id/process', authorizeRoles('FINANCE'), validateRequest({ params: expenseIdParamsSchema, body: processBodySchema }), controller.process)
  router.post('/:id/paid', authorizeRoles('FINANCE'), validateRequest({ params: expenseIdParamsSchema, body: workflowEmptyBodySchema }), controller.markPaid)

  return router
}

export default createExpenseRouter()
