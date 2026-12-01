import assert from 'node:assert/strict'
import test from 'node:test'
import { validateAuthConfig } from '../config/auth.js'

const validConfig = {
  ACCESS_TOKEN_SECRET: 'access-secret-test-value-'.repeat(2),
  REFRESH_TOKEN_SECRET: 'refresh-secret-test-value-'.repeat(2),
  ACCESS_TOKEN_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
}

test('auth token configuration is optional while auth features are disabled', () => {
  assert.equal(validateAuthConfig({}), null)
})

test('valid token configuration returns separate secrets and expiry values', () => {
  const config = validateAuthConfig(validConfig, { required: true })

  assert.equal(config.accessTokenSecret, validConfig.ACCESS_TOKEN_SECRET)
  assert.equal(config.refreshTokenSecret, validConfig.REFRESH_TOKEN_SECRET)
  assert.equal(config.accessTokenExpiresIn, '15m')
  assert.equal(config.refreshTokenExpiresIn, '7d')
})

test('partial or missing required token settings fail validation', () => {
  assert.throws(() => validateAuthConfig({}, { required: true }), /ACCESS_TOKEN_SECRET is required/)
  assert.throws(() => validateAuthConfig({ ...validConfig, REFRESH_TOKEN_SECRET: '' }), /REFRESH_TOKEN_SECRET is required/)
})

test('weak, placeholder, or reused token secrets fail validation without echoing values', () => {
  assert.throws(
    () => validateAuthConfig({ ...validConfig, ACCESS_TOKEN_SECRET: 'short' }, { required: true }),
    /at least 32 bytes/,
  )
  assert.throws(
    () => validateAuthConfig({ ...validConfig, ACCESS_TOKEN_SECRET: 'REPLACE_WITH_A_RANDOM_SECRET_VALUE' }, { required: true }),
    /non-placeholder/,
  )
  assert.throws(
    () => validateAuthConfig({ ...validConfig, REFRESH_TOKEN_SECRET: validConfig.ACCESS_TOKEN_SECRET }, { required: true }),
    /must be different/,
  )
})

test('invalid token expiry values fail validation', () => {
  assert.throws(
    () => validateAuthConfig({ ...validConfig, ACCESS_TOKEN_EXPIRES_IN: '0m' }, { required: true }),
    /positive duration/,
  )
  assert.throws(
    () => validateAuthConfig({ ...validConfig, REFRESH_TOKEN_EXPIRES_IN: 'seven days' }, { required: true }),
    /positive duration/,
  )
})
