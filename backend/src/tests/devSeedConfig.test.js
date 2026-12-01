import assert from 'node:assert/strict'
import test from 'node:test'
import { validateDevelopmentSeedConfig } from '../config/devSeed.js'

const validSeedEnvironment = {
  NODE_ENV: 'development',
  DEV_SEED_ENABLED: 'true',
  DEV_SEED_EMPLOYEE_PASSWORD: 'employee-test-password',
  DEV_SEED_MANAGER_PASSWORD: 'manager-test-password',
  DEV_SEED_FINANCE_PASSWORD: 'finance-test-password',
  DEV_SEED_ADMIN_PASSWORD: 'admin-test-password',
}

test('development seed configuration accepts distinct credentials only for the dedicated dev database', () => {
  const passwords = validateDevelopmentSeedConfig(validSeedEnvironment, 'expenseflow_dev')

  assert.equal(passwords.employeePassword, validSeedEnvironment.DEV_SEED_EMPLOYEE_PASSWORD)
  assert.equal(passwords.managerPassword, validSeedEnvironment.DEV_SEED_MANAGER_PASSWORD)
  assert.equal(passwords.financePassword, validSeedEnvironment.DEV_SEED_FINANCE_PASSWORD)
  assert.equal(passwords.adminPassword, validSeedEnvironment.DEV_SEED_ADMIN_PASSWORD)
})

test('development seeding rejects non-development, disabled, wrong-database, and duplicate-password configurations', () => {
  assert.throws(
    () => validateDevelopmentSeedConfig({ ...validSeedEnvironment, NODE_ENV: 'production' }, 'expenseflow_dev'),
    /only when NODE_ENV is development/,
  )
  assert.throws(
    () => validateDevelopmentSeedConfig({ ...validSeedEnvironment, DEV_SEED_ENABLED: 'false' }, 'expenseflow_dev'),
    /DEV_SEED_ENABLED=true/,
  )
  assert.throws(
    () => validateDevelopmentSeedConfig(validSeedEnvironment, 'expenseflow'),
    /expenseflow_dev/,
  )
  assert.throws(
    () => validateDevelopmentSeedConfig({
      ...validSeedEnvironment,
      DEV_SEED_ADMIN_PASSWORD: validSeedEnvironment.DEV_SEED_EMPLOYEE_PASSWORD,
    }, 'expenseflow_dev'),
    /four distinct development seed passwords/,
  )
})
