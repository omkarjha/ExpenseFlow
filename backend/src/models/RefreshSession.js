import mongoose from 'mongoose'

const rotatedTokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  replacedByHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  createdAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  rotatedAt: { type: Date, required: true },
}, { _id: false })

const refreshSessionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  familyId: {
    type: String,
    required: true,
    immutable: true,
    unique: true,
    match: /^[0-9a-f-]{36}$/i,
  },
  tokenHash: {
    type: String,
    required: true,
    match: /^[a-f0-9]{64}$/,
    unique: true,
  },
  currentTokenCreatedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  status: { type: String, enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE', required: true },
  revokedAt: { type: Date, default: null },
  rotatedTokens: { type: [rotatedTokenSchema], default: [] },
}, {
  timestamps: true,
})

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'refresh_session_expiry_ttl' })
refreshSessionSchema.index({ user: 1, status: 1 }, { name: 'refresh_session_user_status' })
refreshSessionSchema.index({ 'rotatedTokens.tokenHash': 1 }, { name: 'refresh_session_rotated_hash_lookup' })

const RefreshSession = mongoose.models.RefreshSession || mongoose.model('RefreshSession', refreshSessionSchema)

export default RefreshSession
