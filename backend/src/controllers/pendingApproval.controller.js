import pendingApprovalService from '../services/pendingApproval.service.js'

export function createPendingApprovalController(service = pendingApprovalService) {
  return {
    async list(request, response, next) {
      try {
        return response.status(200).json(await service.list(request.validated.query, request.user))
      } catch (error) {
        return next(error)
      }
    },
  }
}
