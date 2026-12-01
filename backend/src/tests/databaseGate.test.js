import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../app.js'

test('configured database gate completes before application routes run', async () => {
  let connected = false
  const app = createApp({
    databaseConnector: async () => {
      await Promise.resolve()
      connected = true
    },
  })

  const response = await request(app).get('/api/health')

  assert.equal(connected, true)
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { status: 'ok', service: 'expenseflow-api' })
})

test('database gate returns a safe service-unavailable response when connection fails', async () => {
  const app = createApp({
    databaseConnector: async () => {
      throw new Error('private connection detail')
    },
  })

  const response = await request(app).get('/api/health')

  assert.equal(response.status, 503)
  assert.deepEqual(response.body, {
    error: {
      code: 'SERVICE_UNAVAILABLE',
      message: 'The service is temporarily unavailable.',
    },
  })
})
