import assert from 'node:assert/strict'
import test from 'node:test'
import { validatePasswordResetEmailConfig } from '../config/passwordResetEmail.js'

const config = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_SECURE: 'false', SMTP_USER: 'user', SMTP_PASSWORD: 'secret', SMTP_FROM: 'noreply@example.test' }

test('email configuration remains optional until a reset email is requested', () => {
  assert.equal(validatePasswordResetEmailConfig({}), null)
})

test('valid SMTP configuration is parsed without changing credentials', () => {
  const parsed = validatePasswordResetEmailConfig(config)
  assert.equal(parsed.host, config.SMTP_HOST)
  assert.equal(parsed.port, 587)
  assert.equal(parsed.secure, false)
  assert.equal(parsed.auth.pass, config.SMTP_PASSWORD)
  assert.equal(parsed.from, config.SMTP_FROM)
})

test('partial or invalid SMTP configuration is rejected without printing values', () => {
  assert.throws(() => validatePasswordResetEmailConfig({ SMTP_HOST: 'smtp.example.test' }), /Missing required email settings/)
  assert.throws(() => validatePasswordResetEmailConfig({ ...config, SMTP_PORT: '70000' }), /SMTP_PORT/)
  assert.throws(() => validatePasswordResetEmailConfig({ ...config, SMTP_SECURE: 'yes' }), /SMTP_SECURE/)
})
