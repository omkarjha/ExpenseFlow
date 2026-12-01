export const ROLE_TEST_PERMISSIONS = Object.freeze({
  EMPLOYEE_ROUTE: 'test:role:employee',
  MANAGER_ROUTE: 'test:role:manager',
  FINANCE_ROUTE: 'test:role:finance',
  ADMIN_ROUTE: 'test:role:admin',
  EMPLOYEE_MANAGER_ROUTE: 'test:role:employee-manager',
})

export const ROLE_PERMISSIONS = Object.freeze({
  EMPLOYEE: Object.freeze([
    ROLE_TEST_PERMISSIONS.EMPLOYEE_ROUTE,
    ROLE_TEST_PERMISSIONS.EMPLOYEE_MANAGER_ROUTE,
  ]),
  MANAGER: Object.freeze([
    ROLE_TEST_PERMISSIONS.MANAGER_ROUTE,
    ROLE_TEST_PERMISSIONS.EMPLOYEE_MANAGER_ROUTE,
  ]),
  FINANCE: Object.freeze([ROLE_TEST_PERMISSIONS.FINANCE_ROUTE]),
  ADMIN: Object.freeze([ROLE_TEST_PERMISSIONS.ADMIN_ROUTE]),
})

export function rolesForPermission(permission) {
  if (typeof permission !== 'string' || permission.trim().length === 0) {
    throw new TypeError('A permission key is required.')
  }

  const matchingRoles = Object.entries(ROLE_PERMISSIONS)
    .filter(([, permissions]) => permissions.includes(permission))
    .map(([role]) => role)

  if (matchingRoles.length === 0) throw new TypeError('Permission key is not configured.')
  return Object.freeze(matchingRoles)
}
