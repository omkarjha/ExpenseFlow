import mongoose from 'mongoose'

const passwordResetTokenSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, match: /^[a-f0-9]{64}$/ },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
}, { timestamps: true })

passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'password_reset_expiry_ttl' })

export default mongoose.models.PasswordResetToken || mongoose.model('PasswordResetToken', passwordResetTokenSchema)
