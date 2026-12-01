import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'

const authConfig = {
  accessTokenSecret: 'user-api-test-access-secret-long-enough-to-be-safe',
  refreshTokenSecret: 'user-api-test-refresh-secret-long-enough-safe',
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
}
const ids = { admin: '0123456789abcdef01234567', employee: '1123456789abcdef01234567', manager: '2123456789abcdef01234567' }
const records = {
  [ids.admin]: { _id: ids.admin, name: 'Admin Actor', email: 'admin@example.test', role: 'ADMIN', accountStatus: 'ACTIVE' },
  [ids.employee]: { _id: ids.employee, name: 'Employee Actor', email: 'employee@example.test', role: 'EMPLOYEE', accountStatus: 'ACTIVE' },
  [ids.manager]: { _id: ids.manager, name: 'Manager', role: 'MANAGER', accountStatus: 'ACTIVE' },
}

function bearer(role = 'admin') {
  return `Bearer ${jwt.sign({ sub: ids[role], role: role.toUpperCase(), tokenType: 'access' }, authConfig.accessTokenSecret, { algorithm: 'HS256', expiresIn: '10m' })}`
}

function createUserTestApp({ existing = [], manager = records[ids.manager] } = {}) {
  const createdUsers = []
  const auditEvents = []
  const hashInputs = []
  const queries = []
  const userModel = {
    findById(id) { return { select: async () => records[id] ?? null } },
    async findOne(filter) {
      queries.push(filter)
      if (filter.role === 'MANAGER') return manager
      return existing.find((user) => user.email === filter.email) ?? null
    },
    async create(documents, options) {
      assert.ok(Array.isArray(documents))
      assert.ok(options.session)
      createdUsers.push(...documents.map((document, index) => ({ _id: `created-${index}`, ...document })))
      return createdUsers.slice(-documents.length)
    },
  }
  const auditLogModel = {
    async create(documents, options) {
      assert.ok(options.session)
      auditEvents.push(...documents)
      return documents
    },
  }
  const app = createApp({
    authOptions: { nodeEnvironment: 'test', authenticationOptions: { userModel, getAuthConfig: () => authConfig } },
    userOptions: {
      userModel,
      auditLogModel,
      passwordHasher: async (password) => { hashInputs.push(password); return '$2b$12$private-hash' },
      transactionRunner: async (work) => work({ transaction: true }),
    },
  })
  return { app, createdUsers, auditEvents, hashInputs, queries }
}

const validBody = {
  name: 'Taylor Employee', email: 'Taylor@Example.Test', employeeId: 'EF-104', role: 'EMPLOYEE',
  password: 'temporary-password', department: 'Operations', designation: 'Associate',
}

test('ADMIN can create a safe active account with a hashed password and actor audit record', async () => {
  const setup = createUserTestApp()
  const response = await request(setup.app).post('/api/users').set('Authorization', bearer()).send(validBody)

  assert.equal(response.status, 201)
  assert.deepEqual(response.body, {
    id: 'created-0', name: 'Taylor Employee', email: 'taylor@example.test', employeeId: 'EF-104',
    role: 'EMPLOYEE', accountStatus: 'ACTIVE', department: 'Operations', designation: 'Associate', manager: null,
  })
  assert.deepEqual(setup.hashInputs, ['temporary-password'])
  assert.equal(setup.createdUsers.length, 1)
  assert.equal(setup.createdUsers[0].passwordHash, '$2b$12$private-hash')
  assert.equal(setup.createdUsers[0].password, undefined)
  assert.deepEqual(setup.auditEvents, [{
    actor: ids.admin, action: 'USER_CREATED', entityType: 'User', entityId: 'created-0', metadata: { role: 'EMPLOYEE' },
  }])
  assert.equal(JSON.stringify(response.body).includes('password'), false)
  assert.equal(JSON.stringify(response.body).includes('private-hash'), false)
})

test('only ADMIN can create accounts and authentication remains required', async () => {
  const setup = createUserTestApp()
  const unauthenticated = await request(setup.app).post('/api/users').send(validBody)
  const employee = await request(setup.app).post('/api/users').set('Authorization', bearer('employee')).send(validBody)
  assert.equal(unauthenticated.status, 401)
  assert.equal(employee.status, 403)
  assert.equal(setup.createdUsers.length, 0)
})

test('strict validation rejects unknown, protected, malformed, and overlong fields', async () => {
  const setup = createUserTestApp()
  const attempts = [
    { ...validBody, accountStatus: 'DISABLED' },
    { ...validBody, passwordHash: 'forged' },
    { ...validBody, role: 'ROOT' },
    { ...validBody, email: 'not-an-email' },
    { ...validBody, password: 'p'.repeat(73) },
    { ...validBody, managerId: 'bad-id' },
  ]
  for (const body of attempts) {
    const response = await request(setup.app).post('/api/users').set('Authorization', bearer()).send(body)
    assert.equal(response.status, 400)
  }
  assert.equal(setup.createdUsers.length, 0)
  assert.equal(setup.hashInputs.length, 0)
})

test('duplicate email returns conflict without hashing or writing', async () => {
  const setup = createUserTestApp({ existing: [{ email: 'taylor@example.test' }] })
  const response = await request(setup.app).post('/api/users').set('Authorization', bearer()).send(validBody)
  assert.equal(response.status, 409)
  assert.equal(response.body.error.code, 'EMAIL_ALREADY_EXISTS')
  assert.equal(setup.hashInputs.length, 0)
  assert.equal(setup.createdUsers.length, 0)
})

test('optional employee manager assignment must reference an active Manager', async () => {
  const setup = createUserTestApp()
  const response = await request(setup.app).post('/api/users').set('Authorization', bearer()).send({ ...validBody, managerId: ids.manager })
  assert.equal(response.status, 201)
  assert.equal(response.body.manager, ids.manager)

  const invalid = createUserTestApp({ manager: null })
  const rejected = await request(invalid.app).post('/api/users').set('Authorization', bearer()).send({ ...validBody, managerId: ids.manager })
  assert.equal(rejected.status, 400)
  assert.equal(rejected.body.error.code, 'INVALID_MANAGER')
})

test('a manager assignment cannot be applied to a non-employee role', async () => {
  const response = await request(createUserTestApp().app).post('/api/users').set('Authorization', bearer())
    .send({ ...validBody, role: 'FINANCE', managerId: ids.manager })
  assert.equal(response.status, 400)
})
