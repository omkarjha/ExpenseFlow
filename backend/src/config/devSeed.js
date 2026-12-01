const seedPasswordVariables = Object.freeze([
  'DEV_SEED_EMPLOYEE_PASSWORD',
  'DEV_SEED_MANAGER_PASSWORD',
  'DEV_SEED_FINANCE_PASSWORD',
  'DEV_SEED_ADMIN_PASSWORD',
])

export const DEVELOPMENT_DATABASE_NAME = 'expenseflow_dev'

export function validateDevelopmentSeedConfig(values, databaseName) {
  if (values.NODE_ENV !== 'development') {
    throw new Error('Development seeding is allowed only when NODE_ENV is development.')
  }

  if (values.DEV_SEED_ENABLED?.trim().toLowerCase() !== 'true') {
    throw new Error('Set DEV_SEED_ENABLED=true to explicitly enable development seeding.')
  }

  if (databaseName !== DEVELOPMENT_DATABASE_NAME) {
    throw new Error('Development seeding requires a database named expenseflow_dev.')
  }

  const passwords = seedPasswordVariables.map((key) => values[key])
  const validPasswords = passwords.every((password) => (
    typeof password === 'string'
    && password.length >= 12
    && Buffer.byteLength(password, 'utf8') <= 72
  ))

  if (!validPasswords || new Set(passwords).size !== seedPasswordVariables.length) {
    throw new Error('Set four distinct development seed passwords of 12 to 72 UTF-8 bytes.')
  }

  return Object.freeze({
    employeePassword: passwords[0],
    managerPassword: passwords[1],
    financePassword: passwords[2],
    adminPassword: passwords[3],
  })
}
