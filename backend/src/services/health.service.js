import { isDatabaseConnected } from '../config/database.js'

export function getServiceHealth() {
  return { status: 'ok', service: 'expenseflow-api' }
}

export function getDatabaseHealthStatus() {
  const connected = isDatabaseConnected()

  return {
    status: connected ? 'ok' : 'error',
    service: 'expenseflow-api',
    database: { status: connected ? 'connected' : 'disconnected' },
  }
}
