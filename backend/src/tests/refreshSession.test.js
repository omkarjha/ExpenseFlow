import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'
import { login, refresh, revokeRefreshToken } from '../services/auth.service.js'
import { hashRefreshToken, issueTokenPair } from '../services/token.service.js'
import RefreshSession from '../models/RefreshSession.js'

const authConfig = {
  accessTokenSecret: 'access-test-secret-which-is-long-enough-001',
  refreshTokenSecret: 'refresh-test-secret-which-is-long-enough-02',
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
}
const user = {
  _id: '0123456789abcdef01234567',
  id: '0123456789abcdef01234567',
  name: 'Session Tester',
  email: 'session@expenseflow.test',
  role: 'EMPLOYEE',
  accountStatus: 'ACTIVE',
}

function createMemorySessionModel(session, { lookupBarrier = false } = {}) {
  let lookupCount = 0
  let releaseLookups
  const lookupsReady = new Promise((resolve) => { releaseLookups = resolve })
  const model = {
    current: session,
    async create(document) {
      this.current = { ...structuredClone(document), _id: 'family-session-id', createdAt: new Date(), updatedAt: new Date() }
      return this.current
    },
    async findOne(filter) {
      if (lookupBarrier) {
        lookupCount += 1
        if (lookupCount === 2) releaseLookups()
        await lookupsReady
      }
      const hashes = (filter.$or ?? []).map((condition) =>
        condition.tokenHash ?? condition['rotatedTokens.tokenHash'])
      if (!hashes.some((hash) => hash === this.current?.tokenHash
        || this.current?.rotatedTokens?.some((rotated) => rotated.tokenHash === hash))) return null
      return structuredClone(this.current)
    },
    async findOneAndUpdate(filter, update) {
      const current = this.current
      if (!current || (filter._id && String(current._id) !== String(filter._id))
        || (filter.status && current.status !== filter.status)) return null
      if (filter.tokenHash && current.tokenHash !== filter.tokenHash) return null
      if (filter.expiresAt?.$gt && current.expiresAt <= filter.expiresAt.$gt) return null
      if (filter['rotatedTokens.tokenHash']
        && !current.rotatedTokens.some((entry) => entry.tokenHash === filter['rotatedTokens.tokenHash'])) return null
      if (filter.$or) {
        const hashes = filter.$or.map((condition) => condition.tokenHash ?? condition['rotatedTokens.tokenHash'])
        if (!hashes.some((hash) => hash === current.tokenHash
          || current.rotatedTokens.some((entry) => entry.tokenHash === hash))) return null
      }
      Object.assign(current, update.$set)
      if (update.$push?.rotatedTokens) current.rotatedTokens.push(structuredClone(update.$push.rotatedTokens))
      return structuredClone(current)
    },
  }
  return model
}

function createValidRefreshToken(overrides = {}) {
  return jwt.sign({
    sub: user._id,
    role: user.role,
    tokenType: 'refresh',
    jti: randomUUID(),
    ...overrides,
  }, authConfig.refreshTokenSecret, { algorithm: 'HS256', expiresIn: '7d' })
}

function createSession(token, overrides = {}) {
  return {
    _id: 'family-session-id',
    user: user._id,
    familyId: '63dab10c-a121-4970-9f52-5a6542f7ba2e',
    tokenHash: hashRefreshToken(token),
    currentTokenCreatedAt: new Date(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    status: 'ACTIVE',
    revokedAt: null,
    rotatedTokens: [],
    ...overrides,
  }
}

const userModel = { findById: async (id) => (id === user._id ? user : null) }

test('refresh session schema stores hashed tokens and declares user, expiry, family, and reuse indexes', async () => {
  const session = new RefreshSession({
    user: user._id,
    familyId: '63dab10c-a121-4970-9f52-5a6542f7ba2e',
    tokenHash: 'a'.repeat(64),
    currentTokenCreatedAt: new Date(),
    expiresAt: new Date(Date.now() + 60_000),
  })
  await session.validate()
  const serialized = session.toObject()
  assert.equal('refreshToken' in serialized, false)
  assert.equal(serialized.tokenHash, 'a'.repeat(64))
  assert.ok(RefreshSession.schema.indexes().some(([index, options]) => index.expiresAt === 1 && options.expireAfterSeconds === 0))
  assert.ok(RefreshSession.schema.indexes().some(([index]) => index['rotatedTokens.tokenHash'] === 1))
  assert.ok(RefreshSession.schema.indexes().some(([index]) => index.familyId === 1))
})

test('login persists only a SHA-256 refresh-token hash and a session family', async () => {
  const sessionModel = createMemorySessionModel(null)
  const result = await login({ email: user.email, password: 'valid-password' }, {
    authConfig,
    userModel: { findOne: () => ({ select: async () => ({ ...user, passwordHash: 'hash', accountStatus: 'ACTIVE' }) }) },
    passwordVerifier: async () => true,
    refreshSessionModel: sessionModel,
    familyIdFactory: () => '63dab10c-a121-4970-9f52-5a6542f7ba2e',
  })
  assert.equal(sessionModel.current.tokenHash, hashRefreshToken(result.refreshToken))
  assert.equal(sessionModel.current.tokenHash.includes(result.refreshToken), false)
  assert.equal(sessionModel.current.familyId, '63dab10c-a121-4970-9f52-5a6542f7ba2e')
  assert.equal(sessionModel.current.status, 'ACTIVE')
  assert.ok(sessionModel.current.currentTokenCreatedAt instanceof Date)
})

test('successful refresh atomically replaces the current hash and records old-token replacement', async () => {
  const oldToken = createValidRefreshToken()
  const sessionModel = createMemorySessionModel(createSession(oldToken))
  const result = await refresh(oldToken, { authConfig, userModel, refreshSessionModel: sessionModel })
  assert.equal(typeof result.accessToken, 'string')
  assert.equal(typeof result.refreshToken, 'string')
  assert.equal(sessionModel.current.tokenHash, hashRefreshToken(result.refreshToken))
  assert.notEqual(sessionModel.current.tokenHash, hashRefreshToken(oldToken))
  assert.deepEqual(sessionModel.current.rotatedTokens[0], {
    tokenHash: hashRefreshToken(oldToken),
    replacedByHash: hashRefreshToken(result.refreshToken),
    createdAt: sessionModel.current.rotatedTokens[0].createdAt,
    expiresAt: sessionModel.current.rotatedTokens[0].expiresAt,
    rotatedAt: sessionModel.current.rotatedTokens[0].rotatedAt,
  })
  const claims = jwt.verify(result.refreshToken, authConfig.refreshTokenSecret)
  assert.ok(claims.exp <= Math.floor(sessionModel.current.expiresAt.getTime() / 1000))
})

test('invalid signature and expired refresh JWTs are rejected', async () => {
  const sessionModel = createMemorySessionModel(null)
  await assert.rejects(refresh(createValidRefreshToken(), {
    authConfig: { ...authConfig, refreshTokenSecret: 'different-secret-that-does-not-match-123' },
    userModel, refreshSessionModel: sessionModel,
  }), (error) => error.statusCode === 401 && error.code === 'INVALID_REFRESH_TOKEN')
  const expired = jwt.sign({ sub: user._id, role: user.role, tokenType: 'refresh' }, authConfig.refreshTokenSecret,
    { algorithm: 'HS256', expiresIn: -1 })
  await assert.rejects(refresh(expired, { authConfig, userModel, refreshSessionModel: sessionModel }),
    (error) => error.statusCode === 401)
  const withoutExpiry = jwt.sign({ sub: user._id, role: user.role, tokenType: 'refresh' }, authConfig.refreshTokenSecret,
    { algorithm: 'HS256', noTimestamp: true })
  await assert.rejects(refresh(withoutExpiry, { authConfig, userModel, refreshSessionModel: sessionModel }),
    (error) => error.statusCode === 401)
  for (const claims of [{ sub: 'not-an-object-id' }, { role: 'AUDITOR' }]) {
    await assert.rejects(refresh(createValidRefreshToken(claims), {
      authConfig, userModel, refreshSessionModel: sessionModel,
    }), (error) => error.statusCode === 401 && error.code === 'INVALID_REFRESH_TOKEN')
  }
})

test('revoked session and inactive or missing user cannot refresh', async () => {
  const token = createValidRefreshToken()
  const revokedModel = createMemorySessionModel(createSession(token, { status: 'REVOKED', revokedAt: new Date() }))
  await assert.rejects(refresh(token, { authConfig, userModel, refreshSessionModel: revokedModel }),
    (error) => error.statusCode === 401)

  const inactiveModel = createMemorySessionModel(createSession(token))
  await assert.rejects(refresh(token, {
    authConfig, refreshSessionModel: inactiveModel,
    userModel: { findById: async () => ({ ...user, accountStatus: 'DISABLED' }) },
  }), (error) => error.statusCode === 401)
  assert.equal(inactiveModel.current.status, 'REVOKED')

  const expiredModel = createMemorySessionModel(createSession(token, {
    expiresAt: new Date(Date.now() - 1),
  }))
  await assert.rejects(refresh(token, { authConfig, userModel, refreshSessionModel: expiredModel }),
    (error) => error.statusCode === 401)
  assert.equal(expiredModel.current.status, 'REVOKED')
})

test('reusing a rotated token revokes the full session family', async () => {
  const oldToken = createValidRefreshToken()
  const sessionModel = createMemorySessionModel(createSession(oldToken))
  const first = await refresh(oldToken, { authConfig, userModel, refreshSessionModel: sessionModel })
  assert.equal(sessionModel.current.status, 'ACTIVE')
  await assert.rejects(refresh(oldToken, { authConfig, userModel, refreshSessionModel: sessionModel }),
    (error) => error.statusCode === 401 && error.code === 'INVALID_REFRESH_TOKEN')
  assert.equal(sessionModel.current.status, 'REVOKED')
  await assert.rejects(refresh(first.refreshToken, { authConfig, userModel, refreshSessionModel: sessionModel }),
    (error) => error.statusCode === 401)
})

test('logout revokes a current or rotated token family idempotently', async () => {
  const token = createValidRefreshToken()
  const sessionModel = createMemorySessionModel(createSession(token))
  await revokeRefreshToken(token, { refreshSessionModel: sessionModel })
  assert.equal(sessionModel.current.status, 'REVOKED')
  await revokeRefreshToken(token, { refreshSessionModel: sessionModel })
  assert.equal(sessionModel.current.status, 'REVOKED')
  await revokeRefreshToken(undefined, { refreshSessionModel: sessionModel })
})

test('concurrent refresh attempts cannot both rotate and the losing reuse revokes the family', async () => {
  const token = createValidRefreshToken()
  const sessionModel = createMemorySessionModel(createSession(token), { lookupBarrier: true })
  const results = await Promise.allSettled([
    refresh(token, { authConfig, userModel, refreshSessionModel: sessionModel }),
    refresh(token, { authConfig, userModel, refreshSessionModel: sessionModel }),
  ])
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1)
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1)
  assert.equal(sessionModel.current.rotatedTokens.length, 1)
  assert.equal(sessionModel.current.status, 'REVOKED')
})
