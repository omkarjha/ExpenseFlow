import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'

const config = {
  accessTokenSecret: 'category-test-access-secret-that-is-at-least-32-bytes-long',
  refreshTokenSecret: 'category-test-refresh-secret-that-is-at-least-32-bytes-long',
  accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '7d',
}
const ids = { employee: '0123456789abcdef01234567', manager: '1123456789abcdef01234567' }
const people = Object.fromEntries(Object.entries(ids).map(([role, id]) => [id, {
  _id: id, name: role, email: `${role}@example.test`, role: role.toUpperCase(), accountStatus: 'ACTIVE', passwordHash: 'private',
}]))

function bearer(role = 'employee') {
  const subject = ids[role]
  return `Bearer ${jwt.sign({ sub: subject, role: role.toUpperCase(), tokenType: 'access' }, config.accessTokenSecret, { algorithm: 'HS256', expiresIn: '10m' })}`
}

function createCategoryTestApp(categories) {
  const query = {
    select(fields) { assert.equal(fields, '_id name code description'); return this },
    sort(value) { assert.deepEqual(value, { name: 1, _id: 1 }); return this },
    lean() { return this },
    async exec() { return categories.filter((category) => category.isActive === true) },
  }
  return createApp({
    authOptions: { nodeEnvironment: 'test', authenticationOptions: {
      userModel: { findById(id) { return { select: async () => people[id] ?? null } } },
      getAuthConfig: () => config,
    } },
    categoryOptions: { categoryModel: { find(filter) { assert.deepEqual(filter, { isActive: true }); return query } } },
  })
}

test('lists active categories with safe fields and leaves ordering to the stable model query', async () => {
  const app = createCategoryTestApp([
    { _id: 'category-1', name: 'Air', code: 'AIR', description: 'Flights', isActive: true, createdAt: new Date(), internalNote: 'private' },
    { _id: 'category-2', name: 'Taxi', code: 'TAXI', isActive: true, storageKey: 'private' },
    { _id: 'category-3', name: 'Inactive', code: 'OLD', isActive: false },
  ])
  const response = await request(app).get('/api/categories').set('Authorization', bearer())

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { data: [
    { id: 'category-1', name: 'Air', code: 'AIR', description: 'Flights' },
    { id: 'category-2', name: 'Taxi', code: 'TAXI' },
  ] })
  assert.equal(JSON.stringify(response.body).includes('private'), false)
})

test('requires authentication to read categories', async () => {
  const response = await request(createCategoryTestApp([])).get('/api/categories')
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('rejects unsupported category query parameters', async () => {
  const response = await request(createCategoryTestApp([])).get('/api/categories?isActive=false').set('Authorization', bearer('manager'))
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'VALIDATION_ERROR')
})
