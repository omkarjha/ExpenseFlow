export function createUserController(service) {
  return {
    async create(request, response, next) {
      try {
        const user = await service.createUser(request.validated.body, request.user)
        return response.status(201).json(user)
      } catch (error) {
        return next(error)
      }
    },
  }
}
