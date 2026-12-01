export function createCategoryController(service) {
  return {
    async list(_request, response, next) {
      try {
        return response.status(200).json(await service.listActiveCategories())
      } catch (error) {
        return next(error)
      }
    },
  }
}
