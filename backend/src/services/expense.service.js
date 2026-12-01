import mongoose from 'mongoose'
import Expense from '../models/Expense.js'
import Category from '../models/Category.js'
import AuditLog from '../models/AuditLog.js'
import Approval from '../models/Approval.js'
import User from '../models/User.js'
import ApiError from '../utils/ApiError.js'

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Expense not found.')
const conflict = () => new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Expense is no longer an editable draft.')
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this expense action.')

function requireRole(user, role) {
  if (user.role !== role) throw forbidden()
}

async function runInTransaction(work) {
  const session = await mongoose.connection.startSession()
  try {
    let result
    await session.withTransaction(async () => {
      result = await work(session)
    })
    return result
  } finally {
    await session.endSession()
  }
}

function idOf(value) {
  if (value == null) return value
  return String(value._id ?? value.id ?? value)
}

function serializeReference(value, extraFields = []) {
  if (value == null) return null
  if (typeof value !== 'object' || value instanceof mongoose.Types.ObjectId) return idOf(value)
  const result = { id: idOf(value) }
  for (const field of extraFields) {
    if (value[field] !== undefined) result[field] = value[field]
  }
  return result
}

export function serializeExpense(expense) {
  const source = typeof expense?.toObject === 'function' ? expense.toObject() : expense
  return {
    id: idOf(source._id ?? source.id),
    employee: serializeReference(source.employee, ['name']),
    assignedManager: serializeReference(source.assignedManager, ['name']),
    category: serializeReference(source.category, ['name', 'code']),
    title: source.title,
    ...(source.description !== undefined ? { description: source.description } : {}),
    amountMinor: source.amountMinor,
    currency: source.currency,
    expenseDate: source.expenseDate,
    ...(source.merchant !== undefined ? { merchant: source.merchant } : {}),
    receipts: (source.receipts ?? []).map(({ originalName, mimeType, sizeBytes, uploadedAt }) => ({
      originalName,
      mimeType,
      sizeBytes,
      uploadedAt,
    })),
    status: source.status,
    ...(source.submittedAt ? { submittedAt: source.submittedAt } : {}),
    ...(source.paidAt ? { paidAt: source.paidAt } : {}),
    ...(source.paidBy ? { paidBy: idOf(source.paidBy) } : {}),
    ...(source.paymentReference !== undefined ? { paymentReference: source.paymentReference } : {}),
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
  }
}

const safeReferencePopulation = [
  { path: 'employee', select: 'name' },
  { path: 'assignedManager', select: 'name' },
  { path: 'category', select: 'name code' },
]

function buildScope(role, userId) {
  if (role === 'EMPLOYEE') return { employee: userId }
  if (role === 'MANAGER') return { assignedManager: userId }
  if (role === 'FINANCE' || role === 'ADMIN') return {}
  throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to access expenses.')
}

function combineFilters(scope, filters) {
  const clauses = []
  if (Object.keys(scope).length) clauses.push(scope)
  if (filters.status) clauses.push({ status: filters.status })
  if (filters.categoryId) clauses.push({ category: filters.categoryId })
  if (filters.employeeId) clauses.push({ employee: filters.employeeId })

  if (filters.from || filters.to) {
    const range = {}
    if (filters.from) range.$gte = new Date(filters.from)
    if (filters.to) {
      const end = new Date(filters.to)
      if (/^\d{4}-\d{2}-\d{2}$/.test(filters.to)) end.setUTCHours(23, 59, 59, 999)
      range.$lte = end
    }
    clauses.push({ expenseDate: range })
  }

  if (clauses.length === 0) return {}
  return clauses.length === 1 ? clauses[0] : { $and: clauses }
}

function createQuery(model, method, ...args) {
  return model[method](...args)
}

export function createExpenseService({
  expenseModel = Expense,
  categoryModel = Category,
  auditLogModel = AuditLog,
  approvalModel = Approval,
  userModel = User,
  transactionRunner = runInTransaction,
} = {}) {
  async function ensureCategoryExists(categoryId, session) {
    const query = createQuery(categoryModel, 'findById', categoryId)
    if (session && query.session) query.session(session)
    const category = await query.select('_id').lean().exec()
    if (!category) throw new ApiError(400, 'VALIDATION_ERROR', 'Category does not exist.')
  }

  async function createDraft(input, user) {
    return transactionRunner(async (session) => {
      await ensureCategoryExists(input.category, session)
      const values = {
        ...input,
        employee: user.id,
        status: 'DRAFT',
      }
      const [expense] = await expenseModel.create([values], { session })
      await auditLogModel.create([{
        actor: user.id,
        action: 'expense.created',
        entityType: 'Expense',
        entityId: expense._id,
        metadata: { status: 'DRAFT', changedFields: Object.keys(input) },
      }], { session })
      const populated = expenseModel.populate
        ? await expenseModel.populate(expense, safeReferencePopulation, { session })
        : expense
      return serializeExpense(populated)
    })
  }

  async function listExpenses(query, user) {
    const filter = combineFilters(buildScope(user.role, user.id), query)
    const { page, limit } = query
    const [documents, total] = await Promise.all([
      expenseModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('employee', 'name')
        .populate('assignedManager', 'name')
        .populate('category', 'name code')
        .lean()
        .exec(),
      expenseModel.countDocuments(filter).exec(),
    ])

    return {
      data: documents.map(serializeExpense),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    }
  }

  async function getExpenseById(id, user) {
    const filter = { _id: id, ...buildScope(user.role, user.id) }
    const expense = await expenseModel.findOne(filter)
      .populate('employee', 'name')
      .populate('assignedManager', 'name')
      .populate('category', 'name code')
      .lean()
      .exec()
    if (!expense) throw notFound()
    return serializeExpense(expense)
  }

  async function updateDraft(id, updates, user) {
    return transactionRunner(async (session) => {
      if (updates.category) await ensureCategoryExists(updates.category, session)
      const expense = await expenseModel.findOneAndUpdate(
        { _id: id, employee: user.id, status: 'DRAFT' },
        { $set: updates },
        { new: true, runValidators: true, session },
      )
        .populate('employee', 'name')
        .populate('assignedManager', 'name')
        .populate('category', 'name code')
        .lean()
        .exec()

      if (!expense) {
        const owned = await expenseModel.findOne({ _id: id, employee: user.id })
          .select('status')
          .session(session)
          .lean()
          .exec()
        if (!owned) throw notFound()
        throw conflict()
      }

      await auditLogModel.create([{
        actor: user.id,
        action: 'expense.draft_updated',
        entityType: 'Expense',
        entityId: expense._id,
        metadata: { changedFields: Object.keys(updates) },
      }], { session })
      return serializeExpense(expense)
    })
  }

  async function recordTransition(expense, user, action, previousStatus, newStatus, comments, session) {
    await approvalModel.create([{
      expense: expense._id,
      actor: user.id,
      action,
      previousStatus,
      newStatus,
      ...(comments ? { comments } : {}),
    }], { session })
    await auditLogModel.create([{
      actor: user.id,
      action: `expense.${action.toLowerCase()}`,
      entityType: 'Expense',
      entityId: expense._id,
      metadata: { previousStatus, newStatus },
    }], { session })
  }

  async function transition({ id, user, fromStatus, toStatus, action, comments, scope, extraSet = {} }) {
    return transactionRunner(async (session) => {
      const filter = { _id: id, status: fromStatus, ...scope }
      if (user.role === 'MANAGER') filter.employee = { $ne: user.id }
      const expense = await expenseModel.findOneAndUpdate(
        filter,
        { $set: { status: toStatus, ...extraSet } },
        { new: true, runValidators: true, session },
      ).lean().exec()

      if (!expense) {
        const visible = await expenseModel.findOne({ _id: id, ...scope }).select('employee status').session(session).lean().exec()
        if (!visible) throw notFound()
        if (user.role === 'MANAGER' && idOf(visible.employee) === user.id) {
          throw new ApiError(403, 'FORBIDDEN', 'Managers cannot review their own expenses.')
        }
        throw conflict()
      }

      await recordTransition(expense, user, action, fromStatus, toStatus, comments, session)
      return serializeExpense(expense)
    })
  }

  async function submit(id, user) {
    requireRole(user, 'EMPLOYEE')
    return transactionRunner(async (session) => {
      const employee = await userModel.findById(user.id).select('manager').session(session).lean().exec()
      if (!employee) throw notFound()
      if (!employee.manager) throw new ApiError(409, 'MANAGER_NOT_ASSIGNED', 'An active manager must be assigned before submission.')

      const manager = await userModel.findOne({ _id: employee.manager, role: 'MANAGER', accountStatus: 'ACTIVE' })
        .select('_id')
        .session(session)
        .lean()
        .exec()
      if (!manager) throw new ApiError(409, 'MANAGER_NOT_ASSIGNED', 'An active manager must be assigned before submission.')

      const draft = await expenseModel.findOne({ _id: id, employee: user.id, status: 'DRAFT' })
        .session(session)
        .lean()
        .exec()
      if (!draft) {
        const owned = await expenseModel.findOne({ _id: id, employee: user.id }).select('status').session(session).lean().exec()
        if (!owned) throw notFound()
        throw conflict()
      }

      if (typeof expenseModel.hydrate === 'function') {
        try {
          await expenseModel.hydrate(draft).validate()
        } catch {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Expense is missing required or valid information.')
        }
      }

      const category = await categoryModel.findOne({ _id: draft.category, isActive: true })
        .select('_id')
        .session(session)
        .lean()
        .exec()
      if (!category) throw new ApiError(409, 'CATEGORY_INACTIVE', 'An active expense category is required for submission.')

      const submittedAt = new Date()
      const expense = await expenseModel.findOneAndUpdate(
        { _id: id, employee: user.id, status: 'DRAFT' },
        { $set: { status: 'SUBMITTED', submittedAt, assignedManager: manager._id } },
        { new: true, runValidators: true, session },
      ).lean().exec()
      if (!expense) throw conflict()
      await recordTransition(expense, user, 'SUBMIT', 'DRAFT', 'SUBMITTED', undefined, session)
      return serializeExpense(expense)
    })
  }

  async function startReview(id, user) {
    requireRole(user, 'MANAGER')
    return transition({ id, user, fromStatus: 'SUBMITTED', toStatus: 'UNDER_REVIEW', action: 'START_REVIEW', scope: { assignedManager: user.id } })
  }

  async function approve(id, comments, user) {
    requireRole(user, 'MANAGER')
    if (comments != null && (typeof comments !== 'string' || comments.trim().length > 1000)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Approval comments must be no more than 1000 characters.')
    }
    return transition({ id, user, fromStatus: 'UNDER_REVIEW', toStatus: 'APPROVED', action: 'APPROVE', comments, scope: { assignedManager: user.id } })
  }

  async function reject(id, comments, user) {
    requireRole(user, 'MANAGER')
    if (typeof comments !== 'string' || comments.trim().length === 0 || comments.trim().length > 1000) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'A rejection reason of no more than 1000 characters is required.')
    }
    return transition({ id, user, fromStatus: 'UNDER_REVIEW', toStatus: 'REJECTED', action: 'REJECT', comments: comments.trim(), scope: { assignedManager: user.id } })
  }

  async function returnRejectedToDraft(id, user) {
    requireRole(user, 'EMPLOYEE')
    return transition({
      id,
      user,
      fromStatus: 'REJECTED',
      toStatus: 'DRAFT',
      action: 'RETURN_TO_DRAFT',
      scope: { employee: user.id },
      extraSet: { submittedAt: null, assignedManager: null },
    })
  }

  async function cancel(id, reason, user) {
    requireRole(user, 'EMPLOYEE')
    if (reason != null && (typeof reason !== 'string' || reason.trim().length === 0 || reason.trim().length > 1000)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Cancellation reason must be no more than 1000 characters.')
    }
    return transactionRunner(async (session) => {
      let expense
      let previousStatus
      for (const status of ['DRAFT', 'SUBMITTED']) {
        expense = await expenseModel.findOneAndUpdate(
          { _id: id, employee: user.id, status },
          { $set: { status: 'CANCELLED' } },
          { new: true, runValidators: true, session },
        ).lean().exec()
        if (expense) {
          previousStatus = status
          break
        }
      }
      if (!expense) {
        const owned = await expenseModel.findOne({ _id: id, employee: user.id }).select('status').session(session).lean().exec()
        if (!owned) throw notFound()
        throw conflict()
      }
      await recordTransition(expense, user, 'CANCEL', previousStatus, 'CANCELLED', reason?.trim(), session)
      return serializeExpense(expense)
    })
  }

  async function processApproved(id, paymentReference, user) {
    requireRole(user, 'FINANCE')
    if (paymentReference != null && (typeof paymentReference !== 'string' || paymentReference.trim().length > 100)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Payment reference must be no more than 100 characters.')
    }
    return transition({
      id,
      user,
      fromStatus: 'APPROVED',
      toStatus: 'PROCESSING',
      action: 'PROCESS',
      scope: {},
      extraSet: paymentReference == null ? {} : { paymentReference: paymentReference.trim() },
    })
  }

  async function markPaid(id, user) {
    requireRole(user, 'FINANCE')
    return transition({
      id,
      user,
      fromStatus: 'PROCESSING',
      toStatus: 'PAID',
      action: 'MARK_PAID',
      scope: {},
      extraSet: { paidAt: new Date(), paidBy: user.id },
    })
  }

  return { createDraft, listExpenses, getExpenseById, updateDraft, submit, startReview, approve, reject, returnRejectedToDraft, cancel, processApproved, markPaid }
}

export default createExpenseService()
