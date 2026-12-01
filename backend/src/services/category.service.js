export function createCategoryService({ categoryModel }) {
  async function listActiveCategories() {
    const categories = await categoryModel.find({ isActive: true })
      .select('_id name code description')
      .sort({ name: 1, _id: 1 })
      .lean()
      .exec()

    return {
      data: categories.map((category) => ({
        id: String(category._id ?? category.id),
        name: category.name,
        code: category.code,
        ...(category.description ? { description: category.description } : {}),
      })),
    }
  }

  return { listActiveCategories }
}
