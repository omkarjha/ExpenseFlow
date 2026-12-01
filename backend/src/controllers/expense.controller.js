import expenseService from '../services/expense.service.js'

export function createExpenseController(service = expenseService) {
  return {
    async create(request, response, next) {
      try {
        const expense = await service.createDraft(request.validated.body, request.user)
        return response.status(201).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async list(request, response, next) {
      try {
        const result = await service.listExpenses(request.validated.query, request.user)
        return response.status(200).json(result)
      } catch (error) {
        return next(error)
      }
    },
    async getById(request, response, next) {
      try {
        const expense = await service.getExpenseById(request.validated.params.id, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async update(request, response, next) {
      try {
        const expense = await service.updateDraft(
          request.validated.params.id,
          request.validated.body,
          request.user,
        )
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async submit(request, response, next) {
      try {
        const expense = await service.submit(request.validated.params.id, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async startReview(request, response, next) {
      try {
        const expense = await service.startReview(request.validated.params.id, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async approve(request, response, next) {
      try {
        const expense = await service.approve(request.validated.params.id, request.validated.body.comments, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async reject(request, response, next) {
      try {
        const expense = await service.reject(request.validated.params.id, request.validated.body.comments, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async returnRejectedToDraft(request, response, next) {
      try {
        const expense = await service.returnRejectedToDraft(request.validated.params.id, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async cancel(request, response, next) {
      try {
        const expense = await service.cancel(request.validated.params.id, request.validated.body.reason, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async process(request, response, next) {
      try {
        const expense = await service.processApproved(
          request.validated.params.id,
          request.validated.body.paymentReference,
          request.user,
        )
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
    async markPaid(request, response, next) {
      try {
        const expense = await service.markPaid(request.validated.params.id, request.user)
        return response.status(200).json(expense)
      } catch (error) {
        return next(error)
      }
    },
  }
}

export default createExpenseController()
