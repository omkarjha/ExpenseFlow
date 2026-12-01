import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { createApiRouter } from './routes/api.routes.js'
import errorHandler from './middleware/errorHandler.js'
import notFoundHandler from './middleware/notFoundHandler.js'
import { createAuthRouter } from './routes/auth.routes.js'
import ApiError from './utils/ApiError.js'

export function createApp({ frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:5173', databaseConnector, authOptions, registrationOptions, expenseOptions, categoryOptions, approvalOptions, auditLogOptions, userOptions } = {}) {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({
    credentials: true,
    origin(origin, callback) {
      callback(null, origin === frontendOrigin)
    },
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }))

  if (databaseConnector) {
    app.use(async (_request, _response, next) => {
      try {
        await databaseConnector()
        return next()
      } catch {
        return next(new ApiError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.'))
      }
    })
  }

  app.use(express.json({ limit: '1mb' }))

  app.use('/api/auth', createAuthRouter({ frontendOrigin, registrationOptions, ...authOptions }))
  app.use('/api', createApiRouter({ expenseOptions, categoryOptions, approvalOptions, auditLogOptions, userOptions, authenticationOptions: authOptions?.authenticationOptions }))
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

export default createApp()
