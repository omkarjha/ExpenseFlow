import assert from 'node:assert/strict'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../app.js'
import { authorizeRoles } from '../middleware/authorizeRoles.js'
import { ROLE_PERMISSIONS, ROLE_TEST_PERMISSIONS, rolesForPermission } from '../config/rolePermissions.js'

const authConfig = {
  accessTokenSecret: 'role-test-access-secret-at-least-thirty-two-bytes',
  refreshTokenSecret: 'role-test-refresh-secret-at-least-thirty-two-bytes',
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
}
const roles = ['EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN']
const rolePaths = {
  EMPLOYEE: 'employee',
  MANAGER: 'manager',
  FINANCE: 'finance',
  ADMIN: 'admin',
}
const ids = Object.fromEntries(roles.map((role, index) => [role, `00000000000000000000000${index + 1}`]))
const usersById = Object.fromEntries(roles.map((role) => [ids[role], {
  _id: ids[role],
  name: `${role} Test User`,
  email: `${role.toLowerCase()}@expenseflow.test`,
  role,
  accountStatus: 'ACTIVE',
  passwordHash: 'must-not-be-returned',
}]))

function tokenFor(role, { claimedRole = role } = {}) {
  return jwt.sign({ sub: ids[role], role: claimedRole, tokenType: 'access' }, authConfig.accessTokenSecret, {
    algorithm: 'HS256', expiresIn: '10m',
  })
}

function createRoleTestApp(nodeEnvironment = 'test') {
  const userModel = {
    findById(id) {
      return { select: async () => usersById[id] ?? null }
    },
  }
  return createApp({ authOptions: {
    nodeEnvironment,
    authenticationOptions: { userModel, getAuthConfig: () => authConfig },
  } })
}

test('each database-backed role can access its own role-test route and is denied the others', async () => {
  const app = createRoleTestApp()
  for (const role of roles) {
    const token = tokenFor(role)
    for (const targetRole of roles) {
      const response = await request(app).get(`/api/auth/_test/roles/${rolePaths[targetRole]}`)
        .set('Authorization', `Bearer ${token}`)
      if (role === targetRole) {
        assert.equal(response.status, 200, `${role} should access its own route`)
        assert.deepEqual(response.body, { authorized: true })
      } else {
        assert.equal(response.status, 403, `${role} should be denied ${targetRole} route`)
        assert.equal(response.body.error.code, 'FORBIDDEN')
      }
    }
  }
})

test('multi-role permission allows only its explicit configured roles', async () => {
  const app = createRoleTestApp()
  for (const role of roles) {
    const response = await request(app).get('/api/auth/_test/roles/multi')
      .set('Authorization', `Bearer ${tokenFor(role)}`)
    const permitted = role === 'EMPLOYEE' || role === 'MANAGER'
    assert.equal(response.status, permitted ? 200 : 403)
    if (permitted) assert.deepEqual(response.body, { authorized: true })
    else assert.equal(response.body.error.code, 'FORBIDDEN')
  }
})

test('unauthenticated role-test requests return 401 rather than 403', async () => {
  const response = await request(createRoleTestApp()).get('/api/auth/_test/roles/employee')
    .send({ role: 'EMPLOYEE' })
  assert.equal(response.status, 401)
  assert.deepEqual(response.body, {
    error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.' },
  })
})

test('authorization configuration rejects missing, invalid, duplicate roles and unknown permissions', () => {
  assert.throws(() => authorizeRoles(), TypeError)
  assert.throws(() => authorizeRoles('AUDITOR'), TypeError)
  assert.throws(() => authorizeRoles('EMPLOYEE', 'EMPLOYEE'), TypeError)
  assert.throws(() => rolesForPermission('expense:approve'), TypeError)
})

test('spoofed body, query, header, and token role cannot override the database-backed role', async () => {
  const app = createRoleTestApp()
  const response = await request(app).get('/api/auth/_test/roles/admin?role=ADMIN')
    .set('Authorization', `Bearer ${tokenFor('EMPLOYEE', { claimedRole: 'ADMIN' })}`)
    .set('X-Role', 'ADMIN')
    .send({ role: 'ADMIN', userId: ids.ADMIN })

  assert.equal(response.status, 403)
  assert.equal(response.body.error.code, 'FORBIDDEN')
})

test('role-test configuration is explicit and does not grant unrestricted permissions', () => {
  assert.deepEqual(rolesForPermission(ROLE_TEST_PERMISSIONS.EMPLOYEE_ROUTE), ['EMPLOYEE'])
  assert.deepEqual(rolesForPermission(ROLE_TEST_PERMISSIONS.MANAGER_ROUTE), ['MANAGER'])
  assert.deepEqual(rolesForPermission(ROLE_TEST_PERMISSIONS.FINANCE_ROUTE), ['FINANCE'])
  assert.deepEqual(rolesForPermission(ROLE_TEST_PERMISSIONS.ADMIN_ROUTE), ['ADMIN'])
  assert.deepEqual(rolesForPermission(ROLE_TEST_PERMISSIONS.EMPLOYEE_MANAGER_ROUTE), ['EMPLOYEE', 'MANAGER'])
  assert.ok(Object.values(ROLE_PERMISSIONS).every((permissions) => !permissions.includes('*')))
})

test('role-test routes are omitted in production', async () => {
  const response = await request(createRoleTestApp('production')).get('/api/auth/_test/roles/employee')
  assert.equal(response.status, 404)
})
