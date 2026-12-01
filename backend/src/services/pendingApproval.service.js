import mongoose from 'mongoose'
import Expense from '../models/Expense.js'
import ApiError from '../utils/ApiError.js'

const unavailable = () => new ApiError(503, 'SERVICE_UNAVAILABLE', 'Approval data is temporarily unavailable.')

function safeSummary(expense) {
  const reference = (value, fields = []) => value == null ? null : {
    id: String(value._id ?? value.id ?? value),
    ...Object.fromEntries(fields.filter((field) => value[field] !== undefined).map((field) => [field, value[field]])),
  }
  return {
    id: String(expense._id ?? expense.id),
    employee: reference(expense.employee, ['name']),
    category: reference(expense.category, ['name', 'code']),
    title: expense.title,
    merchant: expense.merchant,
    amountMinor: expense.amountMinor,
    currency: expense.currency,
    expenseDate: expense.expenseDate,
    status: expense.status,
    submittedAt: expense.submittedAt,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
  }
}

function dateBounds(query) {
  const range = {}
  if (query.from) range.$gte = new Date(query.from)
  if (query.to) {
    const end = new Date(query.to)
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.to)) end.setUTCHours(23, 59, 59, 999)
    range.$lte = end
  }
  return range
}

export function createPendingApprovalService({ expenseModel = Expense, connection = mongoose.connection } = {}) {
  return {
    async list(query, user) {
      if (user?.role !== 'MANAGER') throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to access this resource.')
      if (connection.readyState !== undefined && connection.readyState !== 1) throw unavailable()

      const filter = {
        assignedManager: user.id,
        status: { $in: ['SUBMITTED', 'UNDER_REVIEW'] },
      }
      if (query.from || query.to) filter.expenseDate = dateBounds(query)

      try {
        const [documents, total] = await Promise.all([
          expenseModel.find(filter)
            .sort({ submittedAt: -1, createdAt: -1, _id: -1 })
            .skip((query.page - 1) * query.limit)
            .limit(query.limit)
            .populate('employee', 'name')
            .populate('category', 'name code')
            .lean()
            .exec(),
          expenseModel.countDocuments(filter).exec(),
        ])
        return {
          data: documents.map(safeSummary),
          pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
        }
      } catch {
        throw unavailable()
      }
    },
  }
}

export default createPendingApprovalService()
