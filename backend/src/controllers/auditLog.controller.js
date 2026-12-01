import auditLogService from '../services/auditLog.service.js'

export function createAuditLogController(service = auditLogService) {
  return {
    async list(request, response, next) {
      try {
        return response.status(200).json(await service.list(request.validated.query))
      } catch (error) {
        return next(error)
      }
    },
  }
}
