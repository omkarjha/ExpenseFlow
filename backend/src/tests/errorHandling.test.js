import assert from 'node:assert/strict'
import express from 'express'
import test from 'node:test'
import mongoose from 'mongoose'
import request from 'supertest'
import errorHandler from '../middleware/errorHandler.js'
import notFoundHandler from '../middleware/notFoundHandler.js'

function createErrorTestApp() {
  const app = express()
  app.use(express.json())
  app.get('/cast-error', (_request, _response, next) => {
    next(new mongoose.Error.CastError('ObjectId', 'invalid-value', 'id'))
  })
  app.get('/database-error', (_request, _response, next) => {
    const error = new Error('mongodb+srv://user:secret-marker@cluster.invalid/database')
    error.name = 'MongoNetworkError'
    next(error)
  })
  app.get('/internal-error', (_request, _response, next) => {
    next(new Error('internal secret-marker detail'))
  })
  app.get('/duplicate-error', (_request, _response, next) => {
    const error = new Error('duplicate secret-marker detail')
    error.code = 11000
    next(error)
  })
  app.post('/validation-error', (_request, _response, next) => {
    const error = new mongoose.Error.ValidationError()
    error.addError('displayName', new mongoose.Error.ValidatorError({
      path: 'displayName',
      message: 'internal secret-marker validation detail',
    }))
    next(error)
  })
  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}

test('malformed JSON returns a safe 400 response', async () => {
  const response = await request(createErrorTestApp())
    .post('/missing-route')
    .set('Content-Type', 'application/json')
    .send('{"unfinished":')

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, {
    error: { code: 'MALFORMED_JSON', message: 'Request body contains invalid JSON.' },
  })
})

test('unknown routes return a consistent 404 response', async () => {
  const response = await request(createErrorTestApp()).get('/not-found')

  assert.equal(response.status, 404)
  assert.deepEqual(response.body, { error: { code: 'NOT_FOUND', message: 'Route not found.' } })
})

test('Mongoose cast errors return a safe invalid-identifier response', async () => {
  const response = await request(createErrorTestApp()).get('/cast-error')

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, {
    error: { code: 'INVALID_IDENTIFIER', message: 'A request identifier is invalid.' },
  })
})

test('Mongoose validation and duplicate-key errors map to safe client responses', async () => {
  const validationResponse = await request(createErrorTestApp()).post('/validation-error')
  assert.equal(validationResponse.status, 400)
  assert.deepEqual(validationResponse.body, {
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      details: [{ path: 'displayName', message: 'Invalid value.' }],
    },
  })

  const duplicateResponse = await request(createErrorTestApp()).get('/duplicate-error')
  assert.equal(duplicateResponse.status, 409)
  assert.deepEqual(duplicateResponse.body, {
    error: { code: 'DUPLICATE_RESOURCE', message: 'A record with this value already exists.' },
  })
})

test('oversized JSON bodies return 413', async () => {
  const response = await request(createErrorTestApp())
    .post('/missing-route')
    .set('Content-Type', 'application/json')
    .send({ payload: 'x'.repeat(110_000) })

  assert.equal(response.status, 413)
  assert.deepEqual(response.body, {
    error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' },
  })
})

test('database and internal details are omitted from responses and logs', async () => {
  const app = createErrorTestApp()
  const loggedMessages = []
  const originalConsoleError = console.error
  console.error = (...values) => loggedMessages.push(values.join(' '))

  try {
    const databaseResponse = await request(app).get('/database-error')
    assert.equal(databaseResponse.status, 503)
    assert.deepEqual(databaseResponse.body, {
      error: { code: 'SERVICE_UNAVAILABLE', message: 'The service is temporarily unavailable.' },
    })

    const internalResponse = await request(app).get('/internal-error')
    assert.equal(internalResponse.status, 500)
    assert.deepEqual(internalResponse.body, {
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
    })
  } finally {
    console.error = originalConsoleError
  }

  const combinedOutput = `${JSON.stringify(loggedMessages)}`
  assert.equal(combinedOutput.includes('secret-marker'), false)
  assert.equal(combinedOutput.includes('mongodb+srv://'), false)
})
