import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { connectToDatabase } from '../src/config/database.js'
import User from '../src/models/User.js'
import { hashPassword } from '../src/services/password.service.js'

const EXPECTED_DATABASE = 'expenseflow_dev'

export function getDatabaseName(uri) {
  try {
    const path = new URL(uri).pathname.replace(/^\/+/, '')
    return path ? decodeURIComponent(path) : null
  } catch {
    return null
  }
}

export async function createTestEmployeeAccount({
  environment,
  mongoUri,
  email,
  password,
  userModel = User,
  passwordHasher = hashPassword,
  idFactory = randomUUID,
}) {
  if (environment !== 'development') throw new Error('REFUSED_ENVIRONMENT')
  const databaseName = getDatabaseName(mongoUri)
  if (databaseName !== EXPECTED_DATABASE) throw new Error('REFUSED_DATABASE')

  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) {
    throw new Error('INVALID_EMAIL')
  }

  const existingUser = await userModel.findOne({ email: normalizedEmail })
  if (existingUser) throw new Error('EMAIL_EXISTS')

  const passwordHash = await passwordHasher(password)
  const newUser = await userModel.create({
    name: 'ExpenseFlow E2E Test Employee',
    email: normalizedEmail,
    passwordHash,
    employeeId: `E2E-${idFactory()}`,
    role: 'EMPLOYEE',
    accountStatus: 'ACTIVE',
  })

  return {
    databaseName,
    email: newUser.email,
    role: newUser.role,
  }
}

async function readEmail() {
  const interfaceInstance = createInterface({ input: stdin, output: stdout })
  try {
    return (await interfaceInstance.question('Test employee email: ')).trim()
  } finally {
    interfaceInstance.close()
  }
}

export function readHiddenPassword({ input = stdin, output = stdout } = {}) {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(new Error('INTERACTIVE_TERMINAL_REQUIRED'))
  }

  return new Promise((resolve, reject) => {
    output.write('Temporary password (input hidden): ')
    input.setEncoding('utf8')
    input.setRawMode(true)
    input.resume()
    let password = ''

    const finish = (error) => {
      input.off('data', handleInput)
      input.setRawMode(false)
      input.pause()
      output.write('\n')
      if (error) reject(error)
      else resolve(password)
    }

    const handleInput = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') return finish(new Error('INPUT_CANCELLED'))
        if (character === '\r' || character === '\n') return finish()
        if (character === '\u0008' || character === '\u007f') password = password.slice(0, -1)
        else if (character >= ' ') password += character
      }
    }

    input.on('data', handleInput)
  })
}

export async function runOneTimeSetup({
  configuration = env,
  connect = connectToDatabase,
  disconnect = () => mongoose.disconnect(),
  promptEmail = readEmail,
  promptPassword = readHiddenPassword,
  output = stdout,
  userModel = User,
  passwordHasher = hashPassword,
} = {}) {
  if (configuration.nodeEnvironment !== 'development') throw new Error('REFUSED_ENVIRONMENT')
  const databaseName = getDatabaseName(configuration.mongodbUri)
  if (databaseName !== EXPECTED_DATABASE) throw new Error('REFUSED_DATABASE')

  const email = await promptEmail()
  const password = await promptPassword()
  let connectionAttempted = false
  try {
    connectionAttempted = true
    await connect(configuration.mongodbUri)
    const result = await createTestEmployeeAccount({
      environment: configuration.nodeEnvironment,
      mongoUri: configuration.mongodbUri,
      email,
      password,
      userModel,
      passwordHasher,
    })
    output.write(`Test Employee account created successfully.\nDatabase: ${result.databaseName}\nEmail: ${result.email}\nRole: ${result.role}\n`)
    return result
  } finally {
    if (connectionAttempted) await disconnect()
  }
}

const isMainModule = process.argv[1]
  && fileURLToPath(import.meta.url) === process.argv[1]

if (isMainModule) {
  runOneTimeSetup().catch((error) => {
    if (error.message === 'EMAIL_EXISTS') {
      console.error('No account was created: the email already exists.')
    } else if (error.message === 'REFUSED_ENVIRONMENT' || error.message === 'REFUSED_DATABASE') {
      console.error('Setup refused. Only NODE_ENV=development and database expenseflow_dev are permitted.')
    } else if (error.message === 'INTERACTIVE_TERMINAL_REQUIRED') {
      console.error('Setup requires an interactive terminal so the temporary password can remain hidden.')
    } else {
      console.error('Test employee setup failed. No credential or connection details were printed.')
    }
    process.exitCode = 1
  })
}
