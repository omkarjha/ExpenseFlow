import mongoose from 'mongoose'
import AuditLog from '../models/AuditLog.js'
import ApiError from '../utils/ApiError.js'

const unavailable = () => new ApiError(503, 'SERVICE_UNAVAILABLE', 'Audit data is temporarily unavailable.')
const safeChangedFields = new Set([
  'category', 'title', 'description', 'amountMinor', 'currency', 'expenseDate', 'merchant',
  'status', 'assignedManager', 'submittedAt', 'paidAt', 'paidBy', 'paymentReference', 'role', 'accountStatus',
])

function safeMetadata(value = {}) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const metadata = {}
  for (const key of ['status', 'previousStatus', 'newStatus']) {
    if (typeof source[key] === 'string') metadata[key] = source[key]
  }
  if (Array.isArray(source.changedFields)) {
    const fields = source.changedFields.filter((field) => typeof field === 'string' && safeChangedFields.has(field))
    if (fields.length) metadata.changedFields = fields
  }
  return metadata
}

function serializeAuditLog(log) {
  const actor = log.actor && typeof log.actor === 'object'
    ? { id: String(log.actor._id ?? log.actor.id), name: log.actor.name, role: log.actor.role }
    : null
  return {
    id: String(log._id ?? log.id),
    timestamp: log.createdAt,
    actor,
    action: log.action,
    entityType: log.entityType,
    entityId: String(log.entityId),
    metadata: safeMetadata(log.metadata),
  }
}

function buildFilter(query) {
  const filter = {}
  if (query.entityType) filter.entityType = query.entityType
  if (query.action) filter.action = query.action
  if (query.from || query.to) {
    const createdAt = {}
    if (query.from) createdAt.$gte = new Date(query.from)
    if (query.to) {
      const end = new Date(query.to)
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.to)) end.setUTCHours(23, 59, 59, 999)
      createdAt.$lte = end
    }
    filter.createdAt = createdAt
  }
  return filter
}

export function createAuditLogService({ auditLogModel = AuditLog, connection = mongoose.connection } = {}) {
  return {
    async list(query) {
      if (connection.readyState !== undefined && connection.readyState !== 1) throw unavailable()
      const filter = buildFilter(query)
      try {
        const [logs, total] = await Promise.all([
          auditLogModel.find(filter)
            .select('_id actor action entityType entityId metadata createdAt')
            .populate('actor', 'name role')
            .sort({ createdAt: -1, _id: -1 })
            .skip((query.page - 1) * query.limit)
            .limit(query.limit)
            .lean()
            .exec(),
          auditLogModel.countDocuments(filter).exec(),
        ])
        return {
          data: logs.map(serializeAuditLog),
          pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
        }
      } catch {
        throw unavailable()
      }
    },
  }
}

export default createAuditLogService()
