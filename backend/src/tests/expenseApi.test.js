import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import { createApp } from '../app.js'

const authConfig = {
  accessTokenSecret: 'expense-api-test-access-secret-at-least-thirty-two-bytes',
  refreshTokenSecret: 'expense-api-test-refresh-secret-at-least-thirty-two-bytes',
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
}
const ids = {
  employee: '000000000000000000000001',
  otherEmployee: '000000000000000000000002',
  manager: '000000000000000000000003',
  finance: '000000000000000000000004',
  admin: '000000000000000000000005',
  category: '100000000000000000000001',
  missingCategory: '100000000000000000000002',
  ownExpense: '200000000000000000000001',
  otherExpense: '200000000000000000000002',
  managerExpense: '200000000000000000000003',
  draftExpense: '200000000000000000000004',
}
const usersById = {
  [ids.employee]: { _id: ids.employee, id: ids.employee, name: 'Employee One', email: 'one@example.test', role: 'EMPLOYEE', accountStatus: 'ACTIVE', passwordHash: 'secret' },
  [ids.otherEmployee]: { _id: ids.otherEmployee, id: ids.otherEmployee, name: 'Employee Two', email: 'two@example.test', role: 'EMPLOYEE', accountStatus: 'ACTIVE', passwordHash: 'secret' },
  [ids.manager]: { _id: ids.manager, id: ids.manager, name: 'Manager', email: 'manager@example.test', role: 'MANAGER', accountStatus: 'ACTIVE', passwordHash: 'secret' },
  [ids.finance]: { _id: ids.finance, id: ids.finance, name: 'Finance', email: 'finance@example.test', role: 'FINANCE', accountStatus: 'ACTIVE', passwordHash: 'secret' },
  [ids.admin]: { _id: ids.admin, id: ids.admin, name: 'Admin', email: 'admin@example.test', role: 'ADMIN', accountStatus: 'ACTIVE', passwordHash: 'secret' },
}

function idFor(role) {
  return {
    EMPLOYEE: ids.employee,
    MANAGER: ids.manager,
    FINANCE: ids.finance,
    ADMIN: ids.admin,
  }[role]
}

function tokenFor(role) {
  return jwt.sign({ sub: idFor(role), role, tokenType: 'access' }, authConfig.accessTokenSecret, {
    algorithm: 'HS256',
    expiresIn: '10m',
  })
}

function compareValue(left, right) {
  if (left instanceof Date || right instanceof Date) return new Date(left).getTime() === new Date(right).getTime()
  return String(left?._id ?? left) === String(right?._id ?? right)
}

function matches(document, filter = {}) {
  if (filter.$and && !filter.$and.every((clause) => matches(document, clause))) return false
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$and') return true
    const actual = document[key]
    if (expected && typeof expected === 'object' && !Array.isArray(expected)
      && Object.keys(expected).some((operator) => operator.startsWith('$'))) {
      if (expected.$gte != null && new Date(actual).getTime() < new Date(expected.$gte).getTime()) return false
      if (expected.$lte != null && new Date(actual).getTime() > new Date(expected.$lte).getTime()) return false
      return true
    }
    return compareValue(actual, expected)
  })
}

function queryFor(resolve) {
  const query = {
    populate() { return this },
    sort(sortSpec) { this.sortSpec = sortSpec; return this },
    skip(value) { this.skipCount = value; return this },
    limit(value) { this.limitCount = value; return this },
    select() { return this },
    session() { return this },
    lean() { return this },
    async exec() { return resolve(this) },
  }
  return query
}

function createTestApp(initialExpenses = []) {
  const expenses = new Map(initialExpenses.map((expense) => [String(expense._id), structuredClone(expense)]))
  const categories = new Set([ids.category])
  const auditEntries = []
  const writeSessions = []
  const transactionSession = { testSession: true }
  const expenseModel = {
    async create(records, options) {
      writeSessions.push(options.session)
      const created = records.map((record) => {
        const document = {
          _id: new mongoose.Types.ObjectId().toHexString(),
          receipts: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          ...record,
        }
        expenses.set(document._id, document)
        return document
      })
      return created
    },
    find(filter) {
      return queryFor(({ sortSpec, skipCount = 0, limitCount = Infinity }) => {
        let result = [...expenses.values()].filter((expense) => matches(expense, filter))
        if (sortSpec) {
          result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)
            || String(b._id).localeCompare(String(a._id)))
        }
        return result.slice(skipCount, skipCount + limitCount)
      })
    },
    countDocuments(filter) {
      return queryFor(() => [...expenses.values()].filter((expense) => matches(expense, filter)).length)
    },
    findOne(filter) {
      return queryFor(() => [...expenses.values()].find((expense) => matches(expense, filter)) ?? null)
    },
    findOneAndUpdate(filter, update, options) {
      return queryFor(() => {
        const expense = [...expenses.values()].find((candidate) => matches(candidate, filter))
        if (!expense) return null
        writeSessions.push(options.session)
        Object.assign(expense, update.$set, { updatedAt: new Date() })
        return expense
      })
    },
  }
  const categoryModel = {
    findById(id) {
      return queryFor(() => categories.has(String(id)) ? { _id: String(id) } : null)
    },
  }
  const auditLogModel = {
    async create(records, options) {
      writeSessions.push(options.session)
      auditEntries.push(...records)
      return records
    },
  }
  const app = createApp({
    authOptions: {
      nodeEnvironment: 'test',
      authenticationOptions: {
        userModel: { findById(id) { return { select: async () => usersById[id] ?? null } } },
        getAuthConfig: () => authConfig,
      },
    },
    expenseOptions: {
      expenseModel,
      categoryModel,
      auditLogModel,
      transactionRunner: (work) => work(transactionSession),
    },
  })
  return { app, expenses, categories, auditEntries, writeSessions, transactionSession }
}

function expenseRecord({ _id = ids.ownExpense, employee = ids.employee, assignedManager = ids.manager, status = 'DRAFT', createdAt = new Date('2026-01-01T00:00:00.000Z'), ...rest } = {}) {
  return {
    _id,
    employee,
    assignedManager,
    category: ids.category,
    title: 'Train ticket',
    description: 'Travel to client site',
    amountMinor: 1234,
    currency: 'USD',
    expenseDate: new Date('2026-01-01T00:00:00.000Z'),
    merchant: 'Rail',
    status,
    receipts: [{ originalName: 'receipt.jpg', mimeType: 'image/jpeg', sizeBytes: 200, storageKey: 'private-key' }],
    createdAt,
    updatedAt: createdAt,
    ...rest,
  }
}

function authorized(role) {
  return { Authorization: `Bearer ${tokenFor(role)}` }
}

const validDraft = {
  category: ids.category,
  title: 'Taxi ride',
  description: 'Airport transfer',
  amountMinor: 2450,
  currency: 'usd',
  expenseDate: '2026-01-15',
  merchant: 'City Cab',
}

test('employee can create a draft with server-derived ownership and safe response', async () => {
  const { app, expenses, auditEntries, writeSessions, transactionSession } = createTestApp()
  const response = await request(app).post('/api/expenses').set(authorized('EMPLOYEE')).send(validDraft)

  assert.equal(response.status, 201)
  assert.equal(response.body.status, 'DRAFT')
  assert.equal(response.body.employee, ids.employee)
  assert.equal(response.body.currency, 'USD')
  assert.equal(response.body.receipts.length, 0)
  assert.equal(JSON.stringify(response.body).includes('storageKey'), false)
  assert.equal(expenses.size, 1)
  assert.equal(auditEntries.length, 1)
  assert.equal(auditEntries[0].actor, ids.employee)
  assert.equal(auditEntries[0].action, 'expense.created')
  assert.deepEqual(auditEntries[0].metadata.changedFields, Object.keys(validDraft))
  assert.deepEqual(writeSessions, [transactionSession, transactionSession])
})

test('create rejects invalid amount, currency, future date, category ID, missing category, and unknown/protected fields', async () => {
  const { app, categories } = createTestApp()
  const cases = [
    [{ ...validDraft, amountMinor: 1.5 }],
    [{ ...validDraft, amountMinor: Number.MAX_SAFE_INTEGER + 1 }],
    [{ ...validDraft, currency: 'ZZZ' }],
    [{ ...validDraft, expenseDate: '2999-01-01' }],
    [{ ...validDraft, category: 'not-an-object-id' }],
    [{ ...validDraft, status: 'APPROVED' }],
    [{ ...validDraft, employee: ids.otherEmployee }],
    [{ ...validDraft, assignedManager: ids.manager }],
    [{ ...validDraft, receipts: [{ storageKey: 'private' }] }],
    [{ ...validDraft, paidBy: ids.finance }],
  ]
  categories.delete(ids.category)
  const missingCategory = [validDraft]

  for (const [body] of cases) {
    const response = await request(app).post('/api/expenses').set(authorized('EMPLOYEE')).send(body)
    assert.equal(response.status, 400)
  }
  const response = await request(app).post('/api/expenses').set(authorized('EMPLOYEE')).send(missingCategory[0])
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'VALIDATION_ERROR')
})

test('only employees can create expense drafts', async () => {
  const { app } = createTestApp()
  const unauthenticatedResponse = await request(app).post('/api/expenses').send(validDraft)
  for (const role of ['MANAGER', 'FINANCE', 'ADMIN']) {
    const response = await request(app).post('/api/expenses').set(authorized(role)).send(validDraft)
    assert.equal(response.status, 403)
  }
  assert.equal(unauthenticatedResponse.status, 401)
})

test('list scope is enforced for employees and managers and finance/admin can read all', async () => {
  const { app } = createTestApp([
    expenseRecord({ _id: ids.ownExpense, employee: ids.employee, assignedManager: ids.otherEmployee }),
    expenseRecord({ _id: ids.otherExpense, employee: ids.otherEmployee, assignedManager: ids.otherEmployee, createdAt: new Date('2026-02-01') }),
    expenseRecord({ _id: ids.managerExpense, employee: ids.otherEmployee, assignedManager: ids.manager, status: 'SUBMITTED', createdAt: new Date('2026-03-01') }),
  ])

  const employeeList = await request(app).get('/api/expenses').set(authorized('EMPLOYEE'))
  assert.equal(employeeList.status, 200)
  assert.deepEqual(employeeList.body.data.map((expense) => expense.id), [ids.ownExpense])

  const spoofedEmployeeFilter = await request(app).get(`/api/expenses?employeeId=${ids.otherEmployee}`).set(authorized('EMPLOYEE'))
  assert.deepEqual(spoofedEmployeeFilter.body.data, [])

  const managerList = await request(app).get('/api/expenses').set(authorized('MANAGER'))
  assert.deepEqual(managerList.body.data.map((expense) => expense.id), [ids.managerExpense])
  const managerSpoof = await request(app).get(`/api/expenses?employeeId=${ids.employee}`).set(authorized('MANAGER'))
  assert.deepEqual(managerSpoof.body.data, [])

  for (const role of ['FINANCE', 'ADMIN']) {
    const list = await request(app).get('/api/expenses').set(authorized(role))
    assert.equal(list.status, 200)
    assert.equal(list.body.pagination.total, 3)
    const detail = await request(app).get(`/api/expenses/${ids.otherExpense}`).set(authorized(role))
    assert.equal(detail.status, 200)
  }
})

test('list pagination and filters apply within role scope and use stable newest-first ordering', async () => {
  const { app } = createTestApp([
    expenseRecord({ _id: ids.ownExpense, createdAt: new Date('2026-01-01'), status: 'DRAFT' }),
    expenseRecord({ _id: ids.otherExpense, createdAt: new Date('2026-02-01'), expenseDate: new Date('2026-02-15'), status: 'DRAFT', employee: ids.employee }),
    expenseRecord({ _id: ids.managerExpense, createdAt: new Date('2026-03-01'), status: 'SUBMITTED', employee: ids.employee }),
  ])
  const response = await request(app)
    .get('/api/expenses?page=1&limit=1&status=DRAFT&categoryId=' + ids.category)
    .set(authorized('EMPLOYEE'))

  assert.equal(response.status, 200)
  assert.deepEqual(response.body.data.map((item) => item.id), [ids.otherExpense])
  assert.deepEqual(response.body.pagination, { page: 1, limit: 1, total: 2, pages: 2 })

  const dateFiltered = await request(app).get('/api/expenses?from=2026-02-01&to=2026-02-28').set(authorized('EMPLOYEE'))
  assert.deepEqual(dateFiltered.body.data.map((item) => item.id), [ids.otherExpense])

  const invalidLimit = await request(app).get('/api/expenses?limit=101').set(authorized('EMPLOYEE'))
  assert.equal(invalidLimit.status, 400)
})

test('get-by-ID scopes records and strips receipt storage keys and sensitive user fields', async () => {
  const { app } = createTestApp([
    expenseRecord({ _id: ids.ownExpense, employee: ids.employee }),
    expenseRecord({ _id: ids.otherExpense, employee: ids.otherEmployee }),
  ])
  const own = await request(app).get(`/api/expenses/${ids.ownExpense}`).set(authorized('EMPLOYEE'))
  const outOfScope = await request(app).get(`/api/expenses/${ids.otherExpense}`).set(authorized('EMPLOYEE'))
  const missing = await request(app).get('/api/expenses/300000000000000000000001').set(authorized('EMPLOYEE'))

  assert.equal(own.status, 200)
  assert.equal(outOfScope.status, 404)
  assert.equal(missing.status, 404)
  assert.equal(JSON.stringify(own.body).includes('private-key'), false)
  assert.equal(JSON.stringify(own.body).includes('passwordHash'), false)
  assert.deepEqual(own.body.receipts, [{ originalName: 'receipt.jpg', mimeType: 'image/jpeg', sizeBytes: 200 }])
})

test('draft owner can update; another employee receives 404 and non-draft update conflicts', async () => {
  const { app, auditEntries, writeSessions, transactionSession } = createTestApp([
    expenseRecord({ _id: ids.ownExpense, employee: ids.employee }),
    expenseRecord({ _id: ids.otherExpense, employee: ids.otherEmployee }),
    expenseRecord({ _id: ids.draftExpense, employee: ids.employee, status: 'SUBMITTED' }),
  ])
  const update = await request(app).patch(`/api/expenses/${ids.ownExpense}`).set(authorized('EMPLOYEE')).send({ title: '  Updated title  ' })
  const otherOwner = await request(app).patch(`/api/expenses/${ids.otherExpense}`).set(authorized('EMPLOYEE')).send({ title: 'No access' })
  const nonDraft = await request(app).patch(`/api/expenses/${ids.draftExpense}`).set(authorized('EMPLOYEE')).send({ title: 'Cannot change' })
  const protectedField = await request(app).patch(`/api/expenses/${ids.ownExpense}`).set(authorized('EMPLOYEE')).send({ status: 'PAID' })

  assert.equal(update.status, 200)
  assert.equal(update.body.title, 'Updated title')
  assert.equal(otherOwner.status, 404)
  assert.equal(nonDraft.status, 409)
  assert.equal(nonDraft.body.error.code, 'INVALID_STATUS_TRANSITION')
  assert.equal(protectedField.status, 400)
  assert.equal(auditEntries.length, 1)
  assert.equal(auditEntries[0].actor, ids.employee)
  assert.equal(auditEntries[0].action, 'expense.draft_updated')
  assert.deepEqual(auditEntries[0].metadata, { changedFields: ['title'] })
  assert.deepEqual(writeSessions, [transactionSession, transactionSession])
})

test('pagination query and ID validators reject unknown or malformed values', async () => {
  const { app } = createTestApp()
  const badQuery = await request(app).get('/api/expenses?role=ADMIN').set(authorized('EMPLOYEE'))
  const badId = await request(app).get('/api/expenses/nope').set(authorized('EMPLOYEE'))
  const badRange = await request(app).get('/api/expenses?from=2026-03-01&to=2026-02-01').set(authorized('EMPLOYEE'))

  assert.equal(badQuery.status, 400)
  assert.equal(badId.status, 400)
  assert.equal(badRange.status, 400)
})
