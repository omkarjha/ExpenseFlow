import { createHash, randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import User from '../models/User.js'
import RefreshSession from '../models/RefreshSession.js'
import PasswordResetToken from '../models/PasswordResetToken.js'
import { hashPassword } from './password.service.js'
import { sendPasswordResetEmail } from './passwordResetEmail.service.js'
import ApiError from '../utils/ApiError.js'

const TOKEN_LIFETIME_MS = 15 * 60 * 1000
const invalidReset = () => new ApiError(400, 'INVALID_OR_EXPIRED_RESET_TOKEN', 'This password reset link is invalid or expired.')
const unavailable = () => new ApiError(503, 'PASSWORD_RESET_UNAVAILABLE', 'Password reset is temporarily unavailable.')
const digest = (token) => createHash('sha256').update(token).digest('hex')

async function runInTransaction(work) {
  const session = await mongoose.connection.startSession()
  try {
    let result
    await session.withTransaction(async () => { result = await work(session) })
    return result
  } finally {
    await session.endSession()
  }
}

export async function requestPasswordReset({ email }, {
  userModel = User,
  tokenModel = PasswordResetToken,
  now = new Date(),
  tokenFactory = () => randomBytes(32).toString('hex'),
  mailer = sendPasswordResetEmail,
  frontendOrigin,
  emailConfig,
} = {}) {
  if (!emailConfig || !frontendOrigin) throw unavailable()
  const user = await userModel.findOne({ email: email.trim().toLowerCase(), accountStatus: 'ACTIVE' })
  if (!user) return

  const token = tokenFactory()
  await tokenModel.updateMany({ user: user._id, usedAt: null }, { $set: { usedAt: now } })
  await tokenModel.create({ user: user._id, tokenHash: digest(token), expiresAt: new Date(now.getTime() + TOKEN_LIFETIME_MS) })
  try {
    await mailer(user.email, token, { frontendOrigin, emailConfig })
  } catch {
    console.error('Password reset email delivery failed.')
  }
}

export async function completePasswordReset({ token, newPassword }, {
  userModel = User,
  tokenModel = PasswordResetToken,
  refreshSessionModel = RefreshSession,
  passwordHasher = hashPassword,
  transactionRunner = runInTransaction,
  now = new Date(),
} = {}) {
  const passwordHash = await passwordHasher(newPassword)
  const tokenRecord = await tokenModel.findOne({ tokenHash: digest(token), usedAt: null, expiresAt: { $gt: now } })
  if (!tokenRecord) throw invalidReset()

  return transactionRunner(async (session) => {
    const claimed = await tokenModel.findOneAndUpdate(
      { _id: tokenRecord._id, usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { new: true, session },
    )
    if (!claimed) throw invalidReset()

    const userResult = await userModel.updateOne(
      { _id: tokenRecord.user, accountStatus: 'ACTIVE' },
      { $set: { passwordHash } },
      { session },
    )
    if (userResult.modifiedCount !== 1) throw invalidReset()

    await refreshSessionModel.updateMany(
      { user: tokenRecord.user, status: 'ACTIVE' },
      { $set: { status: 'REVOKED', revokedAt: now } },
      { session },
    )
  })
}

export default { requestPasswordReset, completePasswordReset }
