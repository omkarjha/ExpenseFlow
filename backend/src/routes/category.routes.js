import { Router } from 'express'
import { z } from 'zod'
import Category from '../models/Category.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import validateRequest from '../middleware/validateRequest.js'
import { createCategoryController } from '../controllers/category.controller.js'
import { createCategoryService } from '../services/category.service.js'
import { USER_ROLES } from '../models/constants.js'

const emptyQuerySchema = z.object({}).strict()

export function createCategoryRouter({ authenticationOptions, categoryOptions = {} } = {}) {
  const router = Router()
  const authenticate = createAuthenticationMiddleware(authenticationOptions)
  const service = createCategoryService({ categoryModel: Category, ...categoryOptions })
  const controller = createCategoryController(service)

  router.get('/', authenticate, authorizeRoles(...USER_ROLES), validateRequest({ query: emptyQuerySchema }), controller.list)
  return router
}

export default createCategoryRouter()
