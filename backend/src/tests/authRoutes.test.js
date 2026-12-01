import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'
import { createAuthRouter } from '../routes/auth.routes.js'
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH, refreshCookieOptions, clearedRefreshCookieOptions } from '../controllers/auth.controller.js'
import { login, serializeAuthUser } from '../services/auth.service.js'
import { hashPassword } from '../services/password.service.js'
import ApiError from '../utils/ApiError.js'

const authConfig = Object.freeze({
  accessTokenSecret: 'access-test-secret-which-is-long-enough-001',
  refreshTokenSecret: 'refresh-test-secret-which-is-long-enough-02',
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
})
const testUser = {
  _id: '0123456789abcdef01234567',
  name: 'Expense Tester',
  email: 'employee@expenseflow.test',
  role: 'EMPLOYEE',
  accountStatus: 'ACTIVE',
  passwordHash: '$2b$12$test-hash-is-never-serialized',
}

function fakeUserModel(user, expectedEmail = 'employee@expenseflow.test') {
  return {
    findOne(filter) {
      assert.deepEqual(filter, { email: expectedEmail })
      return { select: async (selection) => {
        assert.equal(selection, '+passwordHash')
        return user
      } }
    },
  }
}

function createTestApp({ user = testUser, nodeEnvironment = 'test', rotateRefresh, revokeRefresh } = {}) {
  const refreshSessionModel = { create: async () => ({}) }
  return createApp({
    authOptions: {
      authConfig,
      getAuthConfig: () => authConfig,
      nodeEnvironment,
      rotateRefresh,
      revokeRefresh,
      authenticate: (credentials, options) => login(credentials, {
        ...options,
        userModel: fakeUserModel(user),
        refreshSessionModel,
        passwordVerifier: async (password, hash) => password === 'Correct Horse Battery' && hash === testUser.passwordHash,
      }),
    },
  })
}

test('login returns access token and safe user while placing refresh token in a protected cookie', async () => {
  const response = await request(createTestApp()).post('/api/auth/login').send({
    email: ' Employee@ExpenseFlow.Test ', password: 'Correct Horse Battery',
  }).set('Origin', 'http://127.0.0.1:5173')

  assert.equal(response.status, 200)
  assert.equal(response.headers['access-control-allow-credentials'], 'true')
  assert.deepEqual(response.body.user, {
    id: testUser._id,
    name: testUser.name,
    email: testUser.email,
    role: testUser.role,
  })
  assert.equal(typeof response.body.accessToken, 'string')
  assert.equal(JSON.stringify(response.body).includes('refreshToken'), false)
  assert.equal(JSON.stringify(response.body).includes('passwordHash'), false)

  const [cookie] = response.headers['set-cookie']
  assert.ok(cookie.startsWith(`${REFRESH_COOKIE_NAME}=`))
  assert.match(cookie, /; Path=\/api\/auth(?:;|$)/i)
  assert.match(cookie, /; HttpOnly(?:;|$)/i)
  assert.match(cookie, /; SameSite=Lax(?:;|$)/i)
  assert.doesNotMatch(cookie, /; Secure(?:;|$)/i, 'test mode cookie should support local HTTP')
  assert.match(cookie, /; Max-Age=60479\d(?:;|$)/i)

  const access = jwt.verify(response.body.accessToken, authConfig.accessTokenSecret, { algorithms: ['HS256'] })
  const refresh = jwt.verify(cookie.slice(cookie.indexOf('=') + 1).split(';')[0], authConfig.refreshTokenSecret, { algorithms: ['HS256'] })
  assert.deepEqual({ sub: access.sub, role: access.role, tokenType: access.tokenType }, {
    sub: testUser._id, role: 'EMPLOYEE', tokenType: 'access',
  })
  assert.deepEqual({ sub: refresh.sub, role: refresh.role, tokenType: refresh.tokenType }, {
    sub: testUser._id, role: 'EMPLOYEE', tokenType: 'refresh',
  })
  for (const claims of [access, refresh]) {
    assert.equal(typeof claims.iat, 'number')
    assert.equal(typeof claims.exp, 'number')
    assert.equal('email' in claims, false)
    assert.equal('passwordHash' in claims, false)
  }
  assert.throws(() => jwt.verify(response.body.accessToken, authConfig.refreshTokenSecret))
  assert.throws(() => jwt.verify(cookie.slice(cookie.indexOf('=') + 1).split(';')[0], authConfig.accessTokenSecret))
})

test('production refresh cookie has Secure set', async () => {
  const response = await request(createTestApp({ nodeEnvironment: 'production' }))
    .post('/api/auth/login').send({ email: testUser.email, password: 'Correct Horse Battery' })
  assert.equal(response.status, 200)
  assert.match(response.headers['set-cookie'][0], /; Secure(?:;|$)/i)
})

test('incorrect password and unknown email return the same generic error', async () => {
  const wrongPassword = await request(createTestApp()).post('/api/auth/login')
    .send({ email: testUser.email, password: 'Wrong Password' })
  assert.equal(wrongPassword.status, 401)
  assert.deepEqual(wrongPassword.body, { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' } })

  await assert.rejects(login({ email: 'missing@expenseflow.test', password: 'Anything Valid Here' }, {
    authConfig,
    userModel: fakeUserModel(null, 'missing@expenseflow.test'),
    passwordVerifier: async () => assert.fail('unknown email must not be password-verified'),
  }), (error) => error.statusCode === 401
    && error.code === 'INVALID_CREDENTIALS'
    && error.message === wrongPassword.body.error.message)
})

test('inactive account returns generic invalid credentials without password verification', async () => {
  let verified = false
  const inactive = { ...testUser, accountStatus: 'DISABLED' }
  await assert.rejects(login({ email: testUser.email, password: 'pw' }, {
    authConfig,
    userModel: fakeUserModel(inactive),
    passwordVerifier: async () => { verified = true; return true },
  }), (error) => error.statusCode === 401 && error.code === 'INVALID_CREDENTIALS')
  assert.equal(verified, false)
})

test('auth service verifies an actual bcrypt hash and issues its token pair', async () => {
  const password = 'Actual Bcrypt Test Password'
  const passwordHash = await hashPassword(password)
  const user = { ...testUser, passwordHash }
  const result = await login({ email: ' EMPLOYEE@EXPENSEFLOW.TEST ', password }, {
    authConfig,
    userModel: fakeUserModel(user),
    refreshSessionModel: { create: async () => ({}) },
  })
  assert.equal(result.user.id, testUser._id)
  assert.equal(typeof result.accessToken, 'string')
  assert.equal(typeof result.refreshToken, 'string')
  assert.equal('passwordHash' in result.user, false)
})

test('missing and invalid login input are rejected before authentication', async () => {
  const app = createApp({ authOptions: {
    authenticate: async () => { throw new Error('must not run') },
    getAuthConfig: () => authConfig,
  } })
  for (const body of [{ email: 'a@b.test' }, { email: 'not-an-email', password: 'valid' },
    { email: 'a@b.test', password: '' }, { email: 'a@b.test', password: 'valid', extra: true },
    { email: 'a@b.test', password: '💸'.repeat(19) }]) {
    const response = await request(app).post('/api/auth/login').send(body)
    assert.equal(response.status, 400)
    assert.equal(response.body.error.code, 'VALIDATION_ERROR')
  }
})

test('logout clears refresh cookie with matching security attributes and does not claim access revocation', async () => {
  let revokedToken
  const response = await request(createTestApp({
    nodeEnvironment: 'production',
    revokeRefresh: async (token) => { revokedToken = token },
  })).post('/api/auth/logout').set('Cookie', `${REFRESH_COOKIE_NAME}=logout-test-token`)
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { message: 'Logged out successfully.' })
  const cookie = response.headers['set-cookie'][0]
  assert.ok(cookie.startsWith(`${REFRESH_COOKIE_NAME}=`))
  assert.match(cookie, /; Path=\/api\/auth(?:;|$)/i)
  assert.match(cookie, /; HttpOnly(?:;|$)/i)
  assert.match(cookie, /; SameSite=Lax(?:;|$)/i)
  assert.match(cookie, /; Secure(?:;|$)/i)
  assert.match(cookie, /; Expires=/i)
  assert.equal(REFRESH_COOKIE_PATH, '/api/auth')
  assert.equal(revokedToken, 'logout-test-token')
  assert.equal(JSON.stringify(response.body).toLowerCase().includes('revoke'), false)
})

test('refresh rotates the cookie and returns no refresh token in JSON', async () => {
  const replacement = { accessToken: 'test-access-token', refreshToken: 'new-refresh-token', user: serializeAuthUser(testUser) }
  const response = await request(createTestApp({
    rotateRefresh: async (token) => {
      assert.equal(token, 'old-refresh-token')
      return replacement
    },
  })).post('/api/auth/refresh').set('Cookie', `${REFRESH_COOKIE_NAME}=old-refresh-token`).send({})

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { accessToken: 'test-access-token', user: replacement.user })
  assert.equal(JSON.stringify(response.body).includes('new-refresh-token'), false)
  assert.match(response.headers['set-cookie'][0], /expenseflow_refresh=new-refresh-token/)
})

test('refresh rejects missing cookie and disallowed request origin', async () => {
  const app = createTestApp()
  const missing = await request(app).post('/api/auth/refresh').send({})
  assert.equal(missing.status, 401)
  assert.equal(missing.body.error.code, 'INVALID_REFRESH_TOKEN')

  const originDenied = await request(app).post('/api/auth/refresh')
    .set('Origin', 'https://untrusted.example').set('Cookie', `${REFRESH_COOKIE_NAME}=opaque`)
  assert.equal(originDenied.status, 403)
  assert.equal(originDenied.body.error.code, 'ORIGIN_NOT_ALLOWED')
})

test('CORS preflight allows the configured origin and withholds permission from other origins', async () => {
  const app = createApp()
  const allowed = await request(app).options('/api/auth/refresh')
    .set('Origin', 'http://127.0.0.1:5173')
    .set('Access-Control-Request-Method', 'POST')
  assert.equal(allowed.status, 204)
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://127.0.0.1:5173')
  assert.equal(allowed.headers['access-control-allow-credentials'], 'true')

  const denied = await request(app).options('/api/auth/refresh')
    .set('Origin', 'https://untrusted.example')
    .set('Access-Control-Request-Method', 'POST')
  assert.equal(denied.headers['access-control-allow-origin'], undefined)
})

test('logout clears cookie even when session revocation fails without exposing error details', async () => {
  const logged = []
  const originalConsoleError = console.error
  console.error = (...values) => logged.push(values.join(' '))
  let response
  try {
    response = await request(createTestApp({
      revokeRefresh: async () => { throw new Error('secret-marker and token-marker') },
    })).post('/api/auth/logout').set('Cookie', `${REFRESH_COOKIE_NAME}=token-marker`)
  } finally {
    console.error = originalConsoleError
  }

  assert.equal(response.status, 500)
  assert.deepEqual(response.body, { error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } })
  assert.match(response.headers['set-cookie'][0], /; Path=\/api\/auth(?:;|$)/i)
  assert.match(response.headers['set-cookie'][0], /; HttpOnly(?:;|$)/i)
  assert.match(response.headers['set-cookie'][0], /; SameSite=Lax(?:;|$)/i)
  const output = logged.join(' ')
  assert.equal(output.includes('secret-marker'), false)
  assert.equal(output.includes('token-marker'), false)
})

test('refresh reuse rejection clears the refresh cookie', async () => {
  const response = await request(createTestApp({
    rotateRefresh: async () => { throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.') },
  })).post('/api/auth/refresh').set('Cookie', `${REFRESH_COOKIE_NAME}=replayed-token`).send({})
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'INVALID_REFRESH_TOKEN')
  assert.match(response.headers['set-cookie'][0], /; Path=\/api\/auth(?:;|$)/i)
  assert.match(response.headers['set-cookie'][0], /; HttpOnly(?:;|$)/i)
  assert.match(response.headers['set-cookie'][0], /; Expires=/i)
})

test('auth user serializer never exposes password hash', () => {
  const serialized = serializeAuthUser(testUser)
  assert.deepEqual(serialized, { id: testUser._id, name: testUser.name, email: testUser.email, role: testUser.role })
  assert.equal('passwordHash' in serialized, false)
})

test('refresh cookie expiry and clear options use matching security settings', () => {
  assert.deepEqual(refreshCookieOptions(authConfig, 'development'), {
    httpOnly: true, secure: false, sameSite: 'lax', path: '/api/auth', maxAge: 604_800_000,
  })
  assert.deepEqual(clearedRefreshCookieOptions('production'), {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/api/auth',
  })
})

test('auth router is mounted independently from existing health endpoints', async () => {
  const health = await request(createTestApp()).get('/api/health')
  assert.equal(health.status, 200)
  assert.deepEqual(health.body, { status: 'ok', service: 'expenseflow-api' })
  assert.equal(typeof createAuthRouter, 'function')
})
