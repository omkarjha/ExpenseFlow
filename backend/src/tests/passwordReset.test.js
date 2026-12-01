import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../app.js'
import { requestPasswordReset, completePasswordReset } from '../services/passwordReset.service.js'

const activeUser = { _id: '0123456789abcdef01234567', email: 'person@example.test', accountStatus: 'ACTIVE' }

test('forgot-password returns an account-neutral response and validates strict input', async () => {
  const app = createApp({ frontendOrigin: 'http://127.0.0.1:5173', authOptions: {
    getPasswordResetEmailConfig: () => ({ host: 'smtp.example.test' }),
    requestReset: async () => {},
  } })
  const unknown = await request(app).post('/api/auth/forgot-password').set('Origin', 'http://127.0.0.1:5173').send({ email: 'nobody@example.test' })
  const extraField = await request(app).post('/api/auth/forgot-password').set('Origin', 'http://127.0.0.1:5173').send({ email: 'a@example.test', role: 'ADMIN' })
  assert.equal(unknown.status, 202)
  assert.match(unknown.body.message, /If the account exists/)
  assert.equal(extraField.status, 400)
})

test('reset-password validates input and returns no token data', async () => {
  const app = createApp({ frontendOrigin: 'http://127.0.0.1:5173', authOptions: {
    completeReset: async () => {},
  } })
  const response = await request(app).post('/api/auth/reset-password').set('Origin', 'http://127.0.0.1:5173')
    .send({ token: 'a'.repeat(64), newPassword: 'new secure password' })
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { message: 'Password has been reset. Sign in with your new password.' })
})

test('password reset email stores only a digest and sends a fragment token link', async () => {
  let stored
  let emailed
  await requestPasswordReset({ email: ' PERSON@EXAMPLE.TEST ' }, {
    userModel: { findOne: async (filter) => { assert.deepEqual(filter, { email: 'person@example.test', accountStatus: 'ACTIVE' }); return activeUser } },
    tokenModel: {
      updateMany: async () => {},
      create: async (record) => { stored = record },
    },
    tokenFactory: () => 'a'.repeat(64),
    now: new Date('2026-12-01T00:00:00Z'),
    frontendOrigin: 'https://expenseflow.example.test',
    emailConfig: { host: 'smtp.example.test' },
    mailer: async (email, token, options) => { emailed = { email, token, options } },
  })
  assert.equal(stored.tokenHash, 'ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb')
  assert.equal('token' in stored, false)
  assert.equal(emailed.token, 'a'.repeat(64))
  assert.equal(emailed.email, activeUser.email)
  assert.equal(emailed.options.frontendOrigin, 'https://expenseflow.example.test')
})

test('password reset atomically consumes token, changes password hash, and revokes sessions', async () => {
  const operations = []
  await completePasswordReset({ token: 'b'.repeat(64), newPassword: 'new-password' }, {
    tokenModel: {
      findOne: async () => ({ _id: 'reset-1', user: activeUser._id }),
      findOneAndUpdate: async (_filter, update, options) => { operations.push(['consume', update, options]); return { _id: 'reset-1' } },
    },
    userModel: { updateOne: async (_filter, update, options) => { operations.push(['password', update, options]); return { modifiedCount: 1 } } },
    refreshSessionModel: { updateMany: async (_filter, update, options) => { operations.push(['revoke', update, options]) } },
    passwordHasher: async () => 'bcrypt-hash',
    transactionRunner: async (work) => work({ id: 'transaction' }),
    now: new Date('2026-12-01T00:00:00Z'),
  })
  assert.equal(operations.length, 3)
  assert.equal(operations[1][1].$set.passwordHash, 'bcrypt-hash')
  assert.equal(operations[2][1].$set.status, 'REVOKED')
  assert.ok(operations.every(([, , options]) => options.session.id === 'transaction'))
})

test('invalid reset tokens are rejected without updating a user', async () => {
  await assert.rejects(completePasswordReset({ token: 'c'.repeat(64), newPassword: 'password' }, {
    tokenModel: { findOne: async () => null },
    passwordHasher: async () => 'hash',
    transactionRunner: async (work) => work({}),
  }), { code: 'INVALID_OR_EXPIRED_RESET_TOKEN' })
})
