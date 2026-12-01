import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import request from 'supertest'
import { createApp } from '../app.js'

test('GET /api/health preserves the existing response', async () => {
  const response = await request(createApp()).get('/api/health')

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { status: 'ok', service: 'expenseflow-api' })
})

test('GET /api/health/db reflects the actual Mongoose connection state', async () => {
  const databaseConnected = mongoose.connection.readyState === 1
  const response = await request(createApp()).get('/api/health/db')

  assert.equal(response.status, databaseConnected ? 200 : 503)
  assert.equal(response.body.database.status, databaseConnected ? 'connected' : 'disconnected')
})
