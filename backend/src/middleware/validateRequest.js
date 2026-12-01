import ApiError from '../utils/ApiError.js'

const requestSources = ['body', 'params', 'query']

export default function validateRequest(schemas) {
  return async function requestValidationMiddleware(request, _response, next) {
    try {
      const validated = {}

      for (const source of requestSources) {
        const schema = schemas[source]
        if (!schema) continue

        const result = await schema.safeParseAsync(request[source])
        if (!result.success) {
          const details = result.error.issues.map((issue) => ({
            path: [source, ...issue.path].join('.'),
            message: issue.message,
          }))
          return next(new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', details))
        }

        validated[source] = result.data
      }

      request.validated = validated
      return next()
    } catch (error) {
      return next(error)
    }
  }
}
