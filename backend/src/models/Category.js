import mongoose from 'mongoose'

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  code: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
  },
  description: {
    type: String,
    trim: true,
  },
  isActive: {
    type: Boolean,
    required: true,
    default: true,
  },
}, { timestamps: true })

categorySchema.index({ code: 1 }, { unique: true, name: 'category_code_unique' })
categorySchema.index({ isActive: 1 }, { name: 'category_active_lookup' })

const Category = mongoose.models.Category || mongoose.model('Category', categorySchema)

export default Category
