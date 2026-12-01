import mongoose from 'mongoose'
import { ZodError } from 'zod'
import ApiError from '../utils/ApiError.js'

function getErrorResponse(error) {
  if (error instanceof ApiError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      details: error.details,
    }
  }

  if (error?.type === 'entity.parse.failed') {
    return { statusCode: 400, code: 'MALFORMED_JSON', message: 'Request body contains invalid JSON.' }
  }

  if (error?.type === 'entity.too.large') {
    return { statusCode: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' }
  }

  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    }
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      details: Object.keys(error.errors).map((path) => ({ path, message: 'Invalid value.' })),
    }
  }

  if (error instanceof mongoose.Error.CastError) {
    return { statusCode: 400, code: 'INVALID_IDENTIFIER', message: 'A request identifier is invalid.' }
  }

  if (error?.code === 11000) {
    return { statusCode: 409, code: 'DUPLICATE_RESOURCE', message: 'A record with this value already exists.' }
  }

  if (['MongooseServerSelectionError', 'MongoServerSelectionError', 'MongoNetworkError'].includes(error?.name)) {
    return { statusCode: 503, code: 'SERVICE_UNAVAILABLE', message: 'The service is temporarily unavailable.' }
  }

  return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }
}

export default function errorHandler(error, _request, response, next) {
  if (response.headersSent) return next(error)

  const safeError = getErrorResponse(error)

  if (safeError.statusCode >= 500) {
    console.error('API request failed.')
  }

  const body = {
    error: {
      code: safeError.code,
      message: safeError.message,
      ...(safeError.details ? { details: safeError.details } : {}),
    },
  }

  return response.status(safeError.statusCode).json(body)
}
