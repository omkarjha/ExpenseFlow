import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'
import { createAuthenticationMiddleware } from '../middleware/authenticate.js'
import errorHandler from '../middleware/errorHandler.js'

const authConfig = {
  accessTokenSecret: 'middleware-access-secret-at-least-thirty-two-bytes',
  refreshTokenSecret: 'middleware-refresh-secret-at-least-thirty-two-bytes',
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
}
const userId = '0123456789abcdef01234567'
const safeUser = {
  _id: userId,
  name: 'Middleware Test User',
  email: 'middleware@expenseflow.test',
  role: 'EMPLOYEE',
  accountStatus: 'ACTIVE',
  passwordHash: 'must-not-be-attached',
}

function signAccessToken(overrides = {}, expiresIn = '10m') {
  return jwt.sign({
    sub: userId,
    role: 'EMPLOYEE',
    tokenType: 'access',
    ...overrides,
  }, authConfig.accessTokenSecret, { algorithm: 'HS256', expiresIn })
}

function createMockUserModel(user) {
  return {
    findById(id) {
      assert.equal(id, userId)
      return {
        select(fields) {
          assert.equal(fields, 'name email role accountStatus')
          return Promise.resolve(user)
        },
      }
    },
  }
}

function createProtectedApp(user = safeUser) {
  const app = express()
  app.use(express.json())
  app.post('/protected', createAuthenticationMiddleware({
    userModel: createMockUserModel(user),
    getAuthConfig: () => authConfig,
  }), (request, response) => response.json({ user: request.user }))
  app.use(errorHandler)
  return app
}

test('missing Authorization header returns a consistent 401 response', async () => {
  const response = await request(createProtectedApp()).post('/protected')
  assert.equal(response.status, 401)
  assert.deepEqual(response.body, {
    error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.' },
  })
})

test('invalid access token returns the same 401 response', async () => {
  const response = await request(createProtectedApp()).post('/protected').set('Authorization', 'Bearer invalid.token.value')
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
  assert.equal(response.body.error.message, 'Authentication is required.')
})

test('invalid access-token values are not written to logs', async () => {
  const logged = []
  const originalConsoleError = console.error
  console.error = (...values) => logged.push(values.join(' '))
  try {
    const response = await request(createProtectedApp()).post('/protected')
      .set('Authorization', 'Bearer access-token-marker-secret-marker')
    assert.equal(response.status, 401)
  } finally {
    console.error = originalConsoleError
  }
  assert.equal(logged.join(' ').includes('access-token-marker'), false)
  assert.equal(logged.join(' ').includes('secret-marker'), false)
})

test('expired access token returns the same 401 response', async () => {
  const response = await request(createProtectedApp()).post('/protected')
    .set('Authorization', `Bearer ${signAccessToken({}, -1)}`)
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('malformed Bearer headers return 401 without loading a user', async () => {
  for (const authorization of ['Basic abc', 'Bearer', 'Bearer abc extra', 'Bearer\t']) {
    const response = await request(createProtectedApp()).post('/protected').set('Authorization', authorization)
    assert.equal(response.status, 401)
    assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
  }
})

test('refresh token cannot be used as an access token', async () => {
  const refreshToken = jwt.sign({ sub: userId, role: 'EMPLOYEE', tokenType: 'refresh' },
    authConfig.refreshTokenSecret, { algorithm: 'HS256', expiresIn: '7d' })
  const response = await request(createProtectedApp()).post('/protected').set('Authorization', `Bearer ${refreshToken}`)
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('valid access token loads and attaches only the safe active user fields', async () => {
  const response = await request(createProtectedApp()).post('/protected')
    .set('Authorization', `Bearer ${signAccessToken()}`)
    .send({ userId: 'ffffffffffffffffffffffff', role: 'ADMIN' })

  assert.equal(response.status, 200)
  assert.deepEqual(response.body.user, {
    id: userId,
    name: safeUser.name,
    email: safeUser.email,
    role: 'EMPLOYEE',
  })
  assert.equal('passwordHash' in response.body.user, false)
  assert.equal(response.body.user.role, safeUser.role)
})

test('valid access token with missing user returns 401', async () => {
  const response = await request(createProtectedApp(null)).post('/protected')
    .set('Authorization', `Bearer ${signAccessToken()}`)
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('inactive user returns 401', async () => {
  const response = await request(createProtectedApp({ ...safeUser, accountStatus: 'DISABLED' })).post('/protected')
    .set('Authorization', `Bearer ${signAccessToken()}`)
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('access tokens in query parameters are not accepted', async () => {
  const response = await request(createProtectedApp()).post(`/protected?access_token=${signAccessToken()}`)
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('development protected verification endpoint is authenticated and returns no user details', async () => {
  const app = createApp({ authOptions: {
    nodeEnvironment: 'test',
    authenticationOptions: {
      userModel: createMockUserModel(safeUser),
      getAuthConfig: () => authConfig,
    },
  } })
  const missing = await request(app).get('/api/auth/_test/protected')
  assert.equal(missing.status, 401)
  const authorized = await request(app).get('/api/auth/_test/protected')
    .set('Authorization', `Bearer ${signAccessToken()}`)
  assert.equal(authorized.status, 200)
  assert.deepEqual(authorized.body, { authenticated: true })
})

test('protected verification endpoint is not mounted in production', async () => {
  const app = createApp({ authOptions: { nodeEnvironment: 'production' } })
  const response = await request(app).get('/api/auth/_test/protected')
  assert.equal(response.status, 404)
})
