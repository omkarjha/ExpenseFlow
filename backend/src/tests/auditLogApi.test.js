import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'

const secret = 'audit-log-test-access-secret-that-is-at-least-32-bytes'
const ids = {
  employee: '000000000000000000000001', manager: '000000000000000000000002',
  finance: '000000000000000000000003', admin: '000000000000000000000004',
  expense: '100000000000000000000001',
}
const records = [
  { _id: '200000000000000000000001', actor: ids.admin, action: 'expense.created', entityType: 'Expense', entityId: ids.expense, metadata: { status: 'DRAFT', changedFields: ['title', 'passwordHash'], paymentReference: 'private' }, createdAt: new Date('2026-10-01T12:00:00.000Z') },
  { _id: '200000000000000000000002', actor: ids.manager, action: 'expense.approve', entityType: 'Expense', entityId: ids.expense, metadata: { previousStatus: 'UNDER_REVIEW', newStatus: 'APPROVED', token: 'private' }, createdAt: new Date('2026-10-02T12:00:00.000Z') },
  { _id: '200000000000000000000003', actor: ids.finance, action: 'user.updated', entityType: 'User', entityId: ids.employee, metadata: { changedFields: ['role'] }, createdAt: new Date('2026-10-03T12:00:00.000Z') },
]

function isMatch(record, filter) {
  if (filter.entityType && filter.entityType !== record.entityType) return false
  if (filter.action && filter.action !== record.action) return false
  const range = filter.createdAt
  return !range || (!range.$gte || record.createdAt >= range.$gte) && (!range.$lte || record.createdAt <= range.$lte)
}

function makeApp(readyState = 1) {
  const filters = []
  const auditLogModel = {
    find(filter) {
      filters.push(filter)
      let skip = 0; let limit = Infinity
      let sortSpec = null
      return {
        select() { return this }, populate() { return this }, sort(value) { sortSpec = value; return this },
        skip(value) { skip = value; return this }, limit(value) { limit = value; return this }, lean() { return this },
        async exec() {
          const matches = records.filter((record) => isMatch(record, filter))
          if (sortSpec) matches.sort((left, right) => right.createdAt - left.createdAt || String(right._id).localeCompare(String(left._id)))
          return matches.slice(skip, skip + limit).map((record) => ({
            ...record,
            actor: { _id: record.actor, name: `Actor ${record.actor.slice(-1)}`, role: record.actor === ids.admin ? 'ADMIN' : record.actor === ids.manager ? 'MANAGER' : 'FINANCE', email: 'private@example.test', passwordHash: 'private' },
          }))
        },
      }
    },
    countDocuments(filter) { return { exec: async () => records.filter((record) => isMatch(record, filter)).length } },
  }
  const users = Object.fromEntries(Object.entries(ids).filter(([key]) => ['employee', 'manager', 'finance', 'admin'].includes(key)).map(([key, id]) => [id, {
    _id: id, id, name: key, role: key.toUpperCase(), accountStatus: 'ACTIVE', passwordHash: 'private',
  }]))
  const app = createApp({
    authOptions: { nodeEnvironment: 'test', authenticationOptions: {
      userModel: { findById(id) { return { select: async () => users[id] ?? null } } },
      getAuthConfig: () => ({ accessTokenSecret: secret }),
    } },
    auditLogOptions: { auditLogModel, connection: { readyState } },
  })
  return { app, filters }
}

function authorization(role) {
  const sub = ids[role.toLowerCase()]
  const token = jwt.sign({ sub, role, tokenType: 'access' }, secret, { algorithm: 'HS256', expiresIn: '10m' })
  return `Bearer ${token}`
}

test('audit logs are Admin-only, paginated, newest-first, and safely serialized', async () => {
  const { app } = makeApp()
  const response = await request(app).get('/api/audit-logs?page=1&limit=1').set('Authorization', authorization('ADMIN')).expect(200)
  assert.deepEqual(response.body.pagination, { page: 1, limit: 1, total: 3, pages: 3 })
  assert.equal(response.body.data.length, 1)
  assert.deepEqual(response.body.data[0].actor, { id: ids.finance, name: `Actor ${ids.finance.slice(-1)}`, role: 'FINANCE' })
  assert.deepEqual(response.body.data[0].metadata, { changedFields: ['role'] })
  const json = JSON.stringify(response.body)
  for (const sensitive of ['passwordHash', 'private@example.test', 'private', 'token']) assert.equal(json.includes(sensitive), false)
})

test('audit log filters are applied and unknown or invalid filters are rejected', async () => {
  const { app, filters } = makeApp()
  const response = await request(app).get('/api/audit-logs?entityType=Expense&action=expense.created&from=2026-10-01&to=2026-10-02')
    .set('Authorization', authorization('ADMIN')).expect(200)
  assert.equal(response.body.pagination.total, 1)
  assert.deepEqual(filters[0], {
    entityType: 'Expense', action: 'expense.created',
    createdAt: { $gte: new Date('2026-10-01'), $lte: new Date('2026-10-02T23:59:59.999Z') },
  })
  await request(app).get('/api/audit-logs?limit=101').set('Authorization', authorization('ADMIN')).expect(400)
  await request(app).get('/api/audit-logs?role=ADMIN').set('Authorization', authorization('ADMIN')).expect(400)
  await request(app).get('/api/audit-logs?from=2026-10-03&to=2026-10-01').set('Authorization', authorization('ADMIN')).expect(400)
})

test('audit logs require authentication and deny Employee, Manager, and Finance', async () => {
  const { app } = makeApp()
  await request(app).get('/api/audit-logs').expect(401)
  for (const role of ['EMPLOYEE', 'MANAGER', 'FINANCE']) {
    const response = await request(app).get('/api/audit-logs').set('Authorization', authorization(role)).expect(403)
    assert.equal(response.body.error.code, 'FORBIDDEN')
  }
})

test('audit logs return a safe unavailable response while MongoDB is disconnected', async () => {
  const { app } = makeApp(0)
  const response = await request(app).get('/api/audit-logs').set('Authorization', authorization('ADMIN')).expect(503)
  assert.match(response.body.error.message, /temporarily unavailable/i)
  assert.equal(JSON.stringify(response.body).includes('Mongo'), false)
})
