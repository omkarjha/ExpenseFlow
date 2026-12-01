import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { connectToDatabase } from '../src/config/database.js'
import { validateDevelopmentSeedConfig } from '../src/config/devSeed.js'
import User from '../src/models/User.js'
import { hashPassword } from '../src/services/password.service.js'

const seedUsers = [
  {
    name: 'ExpenseFlow Development Manager',
    email: 'manager@expenseflow.test',
    employeeId: 'DEV-MANAGER-001',
    department: 'Development',
    designation: 'Manager',
    role: 'MANAGER',
  },
  {
    name: 'ExpenseFlow Development Finance',
    email: 'finance@expenseflow.test',
    employeeId: 'DEV-FINANCE-001',
    department: 'Development',
    designation: 'Finance',
    role: 'FINANCE',
  },
  {
    name: 'ExpenseFlow Development Administrator',
    email: 'admin@expenseflow.test',
    employeeId: 'DEV-ADMIN-001',
    department: 'Development',
    designation: 'Administrator',
    role: 'ADMIN',
  },
  {
    name: 'ExpenseFlow Development Employee',
    email: 'employee@expenseflow.test',
    employeeId: 'DEV-EMPLOYEE-001',
    department: 'Development',
    designation: 'Employee',
    role: 'EMPLOYEE',
    managerEmail: 'manager@expenseflow.test',
  },
]

function getDevelopmentDatabaseName() {
  const uri = new URL(env.mongodbUri)
  return decodeURIComponent(uri.pathname.replace(/^\/+/, '').split('/')[0])
}

async function upsertSeedUser(seedUser, password, managerId) {
  const email = seedUser.email.toLowerCase()
  const existingUser = await User.findOne({ email }).select('role')

  if (existingUser) {
    if (existingUser.role !== seedUser.role) {
      throw new Error('A development seed email already exists with a different role.')
    }
    return existingUser
  }

  const passwordHash = await hashPassword(password)
  const userData = {
    name: seedUser.name,
    email,
    passwordHash,
    employeeId: seedUser.employeeId,
    department: seedUser.department,
    designation: seedUser.designation,
    role: seedUser.role,
    accountStatus: 'ACTIVE',
    ...(managerId ? { manager: managerId } : {}),
  }

  return User.findOneAndUpdate(
    { email },
    { $setOnInsert: userData },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  ).select('role')
}

export async function seedDevelopmentUsers() {
  const passwordsByRole = validateDevelopmentSeedConfig(process.env, getDevelopmentDatabaseName())
  const passwords = seedUsers.map((user) => passwordsByRole[`${user.role.toLowerCase()}Password`])

  try {
    await connectToDatabase(env.mongodbUri)
    const seededByEmail = new Map()

    for (const [index, seedUser] of seedUsers.entries()) {
      const manager = seedUser.managerEmail ? seededByEmail.get(seedUser.managerEmail) : null
      if (seedUser.managerEmail && !manager) {
        throw new Error('Seed manager must be created before the employee account.')
      }

      const user = await upsertSeedUser(seedUser, passwords[index], manager?._id)
      seededByEmail.set(seedUser.email, user)
    }

    console.info('Development role seed completed.')
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect()
  }
}

const isMainModule = process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  seedDevelopmentUsers().catch(() => {
    console.error('Development seeding failed. Review local development configuration.')
    process.exitCode = 1
  })
}
