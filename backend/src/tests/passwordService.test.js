import assert from 'node:assert/strict'
import test from 'node:test'
import { hashPassword, verifyPassword } from '../services/password.service.js'

test('password hashing uses bcrypt and verifies the original password', async () => {
  const password = 'test-only-password-for-hashing'
  const passwordHash = await hashPassword(password)

  assert.match(passwordHash, /^\$2[aby]\$/)
  assert.notEqual(passwordHash, password)
  assert.equal(await verifyPassword(password, passwordHash), true)
  assert.equal(await verifyPassword('different-test-password', passwordHash), false)
})

test('password helpers reject empty, overlong, and malformed inputs safely', async () => {
  await assert.rejects(hashPassword(''), /must not be empty/)
  await assert.rejects(hashPassword('x'.repeat(73)), /72-byte input limit/)
  await assert.rejects(hashPassword(null), /must be a string/)
  assert.equal(await verifyPassword('password', 'not-a-bcrypt-hash'), false)
  assert.equal(await verifyPassword('x'.repeat(73), '$2b$12$invalid'), false)
})
