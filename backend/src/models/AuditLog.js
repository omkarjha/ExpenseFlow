import mongoose from 'mongoose'
import { AUDIT_ENTITY_TYPES } from './constants.js'

const sensitiveMetadataKey = /password|token|secret|credential|authorization|cookie/i

function metadataContainsSensitiveKey(value) {
  if (value == null || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(metadataContainsSensitiveKey)

  return Object.entries(value).some(([key, nestedValue]) => (
    sensitiveMetadataKey.test(key) || metadataContainsSensitiveKey(nestedValue)
  ))
}

const auditLogSchema = new mongoose.Schema({
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  action: {
    type: String,
    required: true,
    trim: true,
  },
  entityType: {
    type: String,
    required: true,
    enum: AUDIT_ENTITY_TYPES,
  },
  entityId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'entityType',
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: () => ({}),
    validate: {
      validator(value) {
        return value != null && typeof value === 'object' && !Array.isArray(value)
          && !metadataContainsSensitiveKey(value)
      },
      message: 'Audit metadata must be an object and must not contain secret fields.',
    },
  },
}, { timestamps: true })

auditLogSchema.index(
  { entityType: 1, entityId: 1, createdAt: -1 },
  { name: 'audit_entity_history' },
)
auditLogSchema.index({ actor: 1, createdAt: -1 }, { name: 'audit_actor_history' })

const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema)

export default AuditLog
