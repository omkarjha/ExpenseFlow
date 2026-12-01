import assert from 'node:assert/strict'
import test from 'node:test'
import app, { startServer } from '../server.js'

test('server.js exports the Express application for serverless use', () => {
  assert.equal(typeof app, 'function')
  assert.equal(typeof app.listen, 'function')
})

test('server.js keeps the local startServer entry point available', () => {
  assert.equal(typeof startServer, 'function')
})
