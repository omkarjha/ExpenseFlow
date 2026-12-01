import { getDatabaseHealthStatus, getServiceHealth } from '../services/health.service.js'

export function getHealth(_request, response) {
  response.status(200).json(getServiceHealth())
}

export function getDatabaseHealth(_request, response) {
  const health = getDatabaseHealthStatus()
  const statusCode = health.database.status === 'connected' ? 200 : 503

  response.status(statusCode).json(health)
}
