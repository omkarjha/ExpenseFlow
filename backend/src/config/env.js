import 'dotenv/config'
import { validateAuthConfig } from './auth.js'
import { validatePasswordResetEmailConfig } from './passwordResetEmail.js'

const supportedEnvironments = new Set(['development', 'test', 'production'])

function readEnvironment() {
  const errors = []
  const portValue = process.env.PORT ?? '4000'
  const port = Number(portValue)
  const nodeEnvironment = process.env.NODE_ENV ?? 'development'
  const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:5173'
  const mongodbUri = process.env.MONGODB_URI?.trim() 
  const passwordResetEmailConfig = validatePasswordResetEmailConfig(process.env)

  if (!/^\d+$/.test(portValue) || port < 1 || port > 65535) {
    errors.push('PORT must be an integer between 1 and 65535.')
  }

  if (!supportedEnvironments.has(nodeEnvironment)) {
    errors.push('NODE_ENV must be development, test, or production.')
  }

  try {
    const originUrl = new URL(frontendOrigin)
    const normalizedOrigin = frontendOrigin.endsWith('/')
      ? frontendOrigin.slice(0, -1)
      : frontendOrigin

    if (!['http:', 'https:'].includes(originUrl.protocol) || originUrl.origin !== normalizedOrigin) {
      errors.push('FRONTEND_ORIGIN must be an HTTP or HTTPS origin without a path.')
    }
  } catch {
    errors.push('FRONTEND_ORIGIN must be a valid HTTP or HTTPS origin.')
  }

  if (!mongodbUri) {
    errors.push('MONGODB_URI is required.')
  } else {
    try {
      const uri = new URL(mongodbUri)
      if (!['mongodb:', 'mongodb+srv:'].includes(uri.protocol) || !uri.hostname) {
        errors.push('MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection string.')
      }
    } catch {
      errors.push('MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection string.')
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration: ${errors.join(' ')}`)
  }

  return Object.freeze({
    port,
    nodeEnvironment,
    frontendOrigin,
    mongodbUri,
    auth: validateAuthConfig(process.env),
    passwordResetEmail: passwordResetEmailConfig,
  })
}

export const env = readEnvironment()
