import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../app.js'
import { getMongoDatabaseName } from '../config/registration.js'

const managerId = '0123456789abcdef01234567'
const userId = '1123456789abcdef01234567'
const roles = ['EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN']
const body = { name: 'Test Account', email: 'Test@Example.test', password: 'test-password', role: 'EMPLOYEE' }

function setup({ nodeEnvironment = 'development', mongodbUri = 'mongodb+srv://host/expenseflow_dev', publicEmployeeRegistrationEnabled = false, manager = { _id: managerId }, existing = [] } = {}) {
  const createdUsers = []
  const auditEntries = []
  const hashed = []
  const userModel = {
    async findOne(filter) {
      if (filter.email) return existing.find((entry) => entry.email === filter.email) ?? null
      if (filter.role === 'MANAGER') return manager
      return null
    },
    async create(documents, { session }) {
      assert.ok(session)
      const result = documents.map((document, index) => ({ _id: index ? `${userId}${index}` : userId, ...document }))
      createdUsers.push(...result)
      return result
    },
  }
  const auditLogModel = {
    async create(documents, { session }) {
      assert.ok(session)
      auditEntries.push(...documents)
      return documents
    },
  }
  const app = createApp({
    authOptions: { nodeEnvironment },
    registrationOptions: {
      mongodbUri,
      publicEmployeeRegistrationEnabled,
      userModel,
      auditLogModel,
      passwordHasher: async (password) => { hashed.push(password); return '$2b$12$test-hash-never-returned' },
      transactionRunner: async (work) => work({ transaction: true }),
      employeeIdFactory: () => 'EF-TEST-GENERATED',
    },
  })
  return { app, createdUsers, auditEntries, hashed }
}

test('database name parsing supports SRV and standard MongoDB URIs without exposing URI data', () => {
  assert.equal(getMongoDatabaseName('mongodb+srv://user:secret@cluster.example/expenseflow_dev?retryWrites=true'), 'expenseflow_dev')
  assert.equal(getMongoDatabaseName('mongodb://localhost:27017/expenseflow_dev'), 'expenseflow_dev')
  assert.equal(getMongoDatabaseName('not-a-uri'), null)
})

test('development registration creates all four supported roles without authentication', async () => {
  const setupResult = setup()
  for (const role of roles) {
    const response = await request(setupResult.app).post('/api/auth/register').send({ ...body, email: `${role}@example.test`, role })
    assert.equal(response.status, 201)
    assert.equal(response.body.role, role)
    assert.equal(response.body.accountStatus, 'ACTIVE')
    assert.equal(response.body.email, `${role.toLowerCase()}@example.test`)
    assert.equal('passwordHash' in response.body, false)
  }
  assert.equal(setupResult.createdUsers.length, 4)
  assert.equal(setupResult.hashed.length, 4)
  assert.equal(setupResult.auditEntries.length, 4)
  assert.ok(setupResult.createdUsers.every((user) => user.passwordHash === '$2b$12$test-hash-never-returned' && user.password === undefined))
})

test('development registration refuses a non-development environment or any other database', async () => {
  for (const config of [
    { nodeEnvironment: 'test' },
    { mongodbUri: 'mongodb+srv://host/expenseflow_test' },
    { mongodbUri: null },
  ]) {
    const setupResult = setup(config)
    const response = await request(setupResult.app).post('/api/auth/register').send(body)
    assert.equal(response.status, 404, JSON.stringify({ environment: config.nodeEnvironment, databaseName: config.mongodbUri ? new URL(config.mongodbUri).pathname : null }))
    assert.equal(response.body.error.code, 'REGISTRATION_UNAVAILABLE')
    assert.equal(setupResult.createdUsers.length, 0)
  }
})

test('production registration is disabled by default and, when enabled, allows only employees', async () => {
  const disabled = await request(setup({ nodeEnvironment: 'production' }).app).post('/api/auth/register').send(body)
  assert.equal(disabled.status, 404)

  const enabled = setup({ nodeEnvironment: 'production', publicEmployeeRegistrationEnabled: true })
  const privileged = await request(enabled.app).post('/api/auth/register').send({ ...body, role: 'ADMIN' })
  assert.equal(privileged.status, 403)
  assert.equal(enabled.createdUsers.length, 0)

  const employee = await request(enabled.app).post('/api/auth/register').send(body)
  assert.equal(employee.status, 201)
  assert.equal(employee.body.role, 'EMPLOYEE')
})

test('registration rejects duplicate emails without hashing or writes', async () => {
  const result = setup({ existing: [{ email: 'test@example.test' }] })
  const response = await request(result.app).post('/api/auth/register').send(body)
  assert.equal(response.status, 409)
  assert.equal(response.body.error.code, 'EMAIL_ALREADY_EXISTS')
  assert.equal(result.hashed.length, 0)
  assert.equal(result.createdUsers.length, 0)
})

test('registration validates role, password, unknown fields, and strict body shape', async () => {
  const result = setup()
  for (const invalid of [
    { ...body, role: 'ROOT' },
    { ...body, password: '' },
    { ...body, password: 'é'.repeat(37) },
    { ...body, accountStatus: 'DISABLED' },
    { ...body, passwordHash: 'forged' },
    { ...body, employeeId: 'client-controlled' },
    { ...body, assignedManager: 'invalid' },
    { ...body, role: 'FINANCE', assignedManager: managerId },
  ]) {
    const response = await request(result.app).post('/api/auth/register').send(invalid)
    assert.equal(response.status, 400)
  }
  assert.equal(result.createdUsers.length, 0)
  assert.equal(result.hashed.length, 0)
})

test('assigned manager must be an active Manager and is accepted only for Employee', async () => {
  const invalid = setup({ manager: null })
  const rejected = await request(invalid.app).post('/api/auth/register').send({ ...body, assignedManager: managerId })
  assert.equal(rejected.status, 400)
  assert.equal(rejected.body.error.code, 'INVALID_MANAGER')

  const valid = setup()
  const response = await request(valid.app).post('/api/auth/register').send({ ...body, assignedManager: managerId })
  assert.equal(response.status, 201)
  assert.equal(valid.createdUsers[0].manager, managerId)
})

test('rate limiting rejects repeated registration attempts with a safe response', async () => {
  const app = setup().app
  let last
  for (let attempt = 0; attempt < 11; attempt += 1) {
    last = await request(app).post('/api/auth/register').send({})
  }
  assert.equal(last.status, 429)
  assert.equal(last.body.error.code, 'RATE_LIMITED')
})

test('registration audit write participates in the same transaction and failure is not reported as success', async () => {
  const created = []
  const result = setup()
  const app = createApp({
    authOptions: { nodeEnvironment: 'development' },
    registrationOptions: {
      mongodbUri: 'mongodb://localhost/expenseflow_dev',
      userModel: {
        async findOne() { return null },
        async create(docs, { session }) { assert.ok(session); created.push(...docs); return [{ _id: userId, ...docs[0] }] },
      },
      auditLogModel: { async create(_docs, { session }) { assert.ok(session); throw new Error('private database detail') } },
      passwordHasher: async () => 'private-hash',
      transactionRunner: async (work) => work({ transaction: true }),
    },
  })
  const response = await request(app).post('/api/auth/register').send(body)
  assert.equal(response.status, 500)
  assert.equal(JSON.stringify(response.body).includes('private database detail'), false)
  assert.equal(created.length, 1)
  assert.equal(result.auditEntries.length, 0)
})
