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

function serializeCreatedUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    employeeId: user.employeeId,
    role: user.role,
    accountStatus: user.accountStatus,
    ...(user.department ? { department: user.department } : {}),
    ...(user.designation ? { designation: user.designation } : {}),
    manager: user.manager ? String(user.manager._id ?? user.manager.id ?? user.manager) : null,
  }
}

export function createUserService({
  userModel = User,
  auditLogModel = AuditLog,
  passwordHasher = hashPassword,
  transactionRunner = runInTransaction,
} = {}) {
  async function createUser(input, actor) {
    const email = input.email.trim().toLowerCase()
    if (await userModel.findOne({ email })) throw duplicateEmail()

    let manager = null
    if (input.managerId) {
      manager = await userModel.findOne({ _id: input.managerId, role: 'MANAGER', accountStatus: 'ACTIVE' })
      if (!manager) throw invalidManager()
    }

    const passwordHash = await passwordHasher(input.password)
    try {
      const created = await transactionRunner(async (session) => {
        const [user] = await userModel.create([{
          name: input.name.trim(),
          email,
          employeeId: input.employeeId.trim(),
          role: input.role,
          passwordHash,
          accountStatus: 'ACTIVE',
          ...(input.department ? { department: input.department.trim() } : {}),
          ...(input.designation ? { designation: input.designation.trim() } : {}),
          manager: manager?._id ?? manager?.id ?? null,
        }], { session })

        await auditLogModel.create([{
          actor: actor.id,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: user._id ?? user.id,
          metadata: { role: user.role },
        }], { session })
        return user
      })
      return serializeCreatedUser(created)
    } catch (error) {
      if (error?.code === 11000) throw duplicateEmail()
      if (error?.name === 'MongooseServerSelectionError' || error?.name === 'MongoNetworkError') throw unavailable()
      throw error
    }
  }

  return { createUser }
}

export default createUserService()
