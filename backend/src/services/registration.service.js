import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import User from '../models/User.js'
import AuditLog from '../models/AuditLog.js'
import { hashPassword } from './password.service.js'
import ApiError from '../utils/ApiError.js'

const duplicateEmail = () => new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email address already exists.')
const invalidManager = () => new ApiError(400, 'INVALID_MANAGER', 'The selected manager is not an active Manager account.')
const unavailable = () => new ApiError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.')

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

function safeUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    employeeId: user.employeeId,
    role: user.role,
    accountStatus: user.accountStatus,
    manager: user.manager ? String(user.manager._id ?? user.manager.id ?? user.manager) : null,
  }
}

export function createRegistrationService({
  userModel = User,
  auditLogModel = AuditLog,
  passwordHasher = hashPassword,
  transactionRunner = runInTransaction,
  employeeIdFactory = () => `EF-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`,
} = {}) {
  return {
    async register(input) {
      const email = input.email.trim().toLowerCase()
      if (await userModel.findOne({ email })) throw duplicateEmail()

      let manager = null
      if (input.assignedManager) {
        manager = await userModel.findOne({
          _id: input.assignedManager,
          role: 'MANAGER',
          accountStatus: 'ACTIVE',
        })
        if (!manager) throw invalidManager()
      }

      const passwordHash = await passwordHasher(input.password)
      try {
        const user = await transactionRunner(async (session) => {
          const [createdUser] = await userModel.create([{
            name: input.name.trim(),
            email,
            employeeId: employeeIdFactory(),
            role: input.role,
            passwordHash,
            accountStatus: 'ACTIVE',
            manager: manager?._id ?? manager?.id ?? null,
          }], { session })

          // AuditLog requires a User actor. For unauthenticated registration, the
          // newly created account is recorded as the actor for its creation event.
          await auditLogModel.create([{
            actor: createdUser._id ?? createdUser.id,
            action: 'USER_CREATED',
            entityType: 'User',
            entityId: createdUser._id ?? createdUser.id,
            metadata: { role: createdUser.role, source: 'PUBLIC_REGISTRATION' },
          }], { session })
          return createdUser
        })
        return safeUser(user)
      } catch (error) {
        if (error?.code === 11000) throw duplicateEmail()
        if (error?.name === 'MongooseServerSelectionError' || error?.name === 'MongoNetworkError') throw unavailable()
        throw error
      }
    },
  }
}

export default createRegistrationService()
