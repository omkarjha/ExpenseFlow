import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'

const secret = 'pending-approval-test-access-secret-long-enough-32-bytes'
const manager = '000000000000000000000003'
const otherManager = '000000000000000000000006'
const employee = '000000000000000000000001'
const category = '100000000000000000000001'
const rawRecords = [
  { _id: '200000000000000000000001', assignedManager: manager, employee, category, status: 'SUBMITTED', title: 'Travel', amountMinor: 1250, currency: 'USD', expenseDate: new Date('2026-01-10'), submittedAt: new Date('2026-01-11'), createdAt: new Date('2026-01-10'), receipts: [{ storageKey: 'private' }] },
  { _id: '200000000000000000000002', assignedManager: manager, employee, category, status: 'UNDER_REVIEW', title: 'Meal', amountMinor: 2200, currency: 'USD', expenseDate: new Date('2026-01-09'), submittedAt: new Date('2026-01-10'), createdAt: new Date('2026-01-09') },
  { _id: '200000000000000000000003', assignedManager: otherManager, employee, category, status: 'SUBMITTED', title: 'Other team', amountMinor: 3000, currency: 'USD', expenseDate: new Date('2026-01-09'), submittedAt: new Date('2026-01-10'), createdAt: new Date('2026-01-09') },
  { _id: '200000000000000000000004', assignedManager: manager, employee, category, status: 'APPROVED', title: 'Already decided', amountMinor: 500, currency: 'USD', expenseDate: new Date('2026-01-08'), submittedAt: new Date('2026-01-09'), createdAt: new Date('2026-01-08') },
]

function matches(record, filter) {
  return String(record.assignedManager) === String(filter.assignedManager)
    && filter.status.$in.includes(record.status)
    && (!filter.expenseDate || new Date(record.expenseDate) >= filter.expenseDate.$gte && new Date(record.expenseDate) <= filter.expenseDate.$lte)
}

function buildApp(connectionState = 1) {
  const calledFilters = []
  const expenseModel = {
    find(filter) {
      calledFilters.push(filter)
      let skip = 0; let limit = Infinity
      const query = {
        sort() { return this }, skip(value) { skip = value; return this }, limit(value) { limit = value; return this },
        populate() { return this }, lean() { return this },
        async exec() { return rawRecords.filter((record) => matches(record, filter)).slice(skip, skip + limit).map((record) => ({ ...record, employee: { _id: employee, name: 'A Employee', email: 'private' }, category: { _id: category, name: 'Travel', code: 'TRAVEL' } })) },
      }
      return query
    },
    countDocuments(filter) { return { exec: async () => rawRecords.filter((record) => matches(record, filter)).length } },
  }
  const app = createApp({
    authOptions: {
      nodeEnvironment: 'test',
      authenticationOptions: {
        userModel: {
          findById(id) {
            return { select: async () => ({ _id: id, id, name: 'Manager', role: id === manager ? 'MANAGER' : 'EMPLOYEE', accountStatus: 'ACTIVE' }) }
          },
        },
        getAuthConfig: () => ({ accessTokenSecret: secret }),
      },
    },
    approvalOptions: { expenseModel, connection: { readyState: connectionState } },
  })
  return { app, calledFilters }
}

function accessToken(role = 'MANAGER', sub = manager) {
  return jwt.sign({ sub, role, tokenType: 'access' }, secret, { expiresIn: '10m' })
}

test('pending approvals are manager-only, scoped to assigned manager, paginated, and safe', async () => {
  const { app, calledFilters } = buildApp()
  const response = await request(app).get('/api/approvals/pending?page=1&limit=1')
    .set('Authorization', `Bearer ${accessToken()}`).expect(200)
  assert.equal(response.body.data.length, 1)
  assert.equal(response.body.pagination.total, 2)
  assert.deepEqual(response.body.data[0].category, { id: category, name: 'Travel', code: 'TRAVEL' })
  assert.deepEqual(response.body.data[0].employee, { id: employee, name: 'A Employee' })
  assert.equal(JSON.stringify(response.body).includes('private'), false)
  assert.equal(String(calledFilters[0].assignedManager), manager)
  assert.deepEqual(calledFilters[0].status.$in, ['SUBMITTED', 'UNDER_REVIEW'])
})

test('pending approvals supports date filters and rejects invalid or spoofed filters', async () => {
  const { app, calledFilters } = buildApp()
  await request(app).get('/api/approvals/pending?from=2026-01-10&to=2026-01-11').set('Authorization', `Bearer ${accessToken()}`).expect(200)
  assert.ok(calledFilters[0].expenseDate)
  await request(app).get('/api/approvals/pending?limit=101').set('Authorization', `Bearer ${accessToken()}`).expect(400)
  await request(app).get('/api/approvals/pending?managerId=000000000000000000000006').set('Authorization', `Bearer ${accessToken()}`).expect(400)
  await request(app).get('/api/approvals/pending?from=2026-02-01&to=2026-01-01').set('Authorization', `Bearer ${accessToken()}`).expect(400)
})

test('pending approvals rejects missing and non-manager authentication', async () => {
  const { app } = buildApp()
  await request(app).get('/api/approvals/pending').expect(401)
  await request(app).get('/api/approvals/pending').set('Authorization', `Bearer ${accessToken('EMPLOYEE', employee)}`).expect(403)
})

test('pending approvals returns a safe 503 while MongoDB is unavailable', async () => {
  const { app } = buildApp(0)
  const response = await request(app).get('/api/approvals/pending').set('Authorization', `Bearer ${accessToken()}`).expect(503)
  assert.match(response.body.error.message, /temporarily unavailable/i)
  assert.equal(JSON.stringify(response.body).includes('Mongo'), false)
})
