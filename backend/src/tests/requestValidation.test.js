import assert from 'node:assert/strict'
import express from 'express'
import test from 'node:test'
import request from 'supertest'
import errorHandler from '../middleware/errorHandler.js'
import notFoundHandler from '../middleware/notFoundHandler.js'
import validateRequest from '../middleware/validateRequest.js'
import { objectIdParamsSchema } from '../validators/common.validators.js'
import { z } from 'zod'

function createValidationTestApp() {
  const app = express()
  app.use(express.json())
  app.post(
    '/records/:id',
    validateRequest({
      params: objectIdParamsSchema,
      body: z.object({ label: z.string().trim().min(1) }),
    }),
    (request, response) => response.status(201).json(request.validated),
  )
  app.get(
    '/search',
    validateRequest({ query: z.object({ term: z.string().trim().min(1) }) }),
    (request, response) => response.json(request.validated),
  )
  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}

test('request validation parses and returns normalized body and params', async () => {
  const response = await request(createValidationTestApp())
    .post('/records/0123456789abcdef01234567')
    .send({ label: '  transport  ' })

  assert.equal(response.status, 201)
  assert.deepEqual(response.body, {
    params: { id: '0123456789abcdef01234567' },
    body: { label: 'transport' },
  })
})

test('invalid ObjectIds return a 400 validation response', async () => {
  const response = await request(createValidationTestApp())
    .post('/records/not-an-object-id')
    .send({ label: 'transport' })

  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'VALIDATION_ERROR')
  assert.equal(response.body.error.details[0].path, 'params.id')
})

test('invalid body data returns a 400 validation response', async () => {
  const response = await request(createValidationTestApp())
    .post('/records/0123456789abcdef01234567')
    .send({ label: '   ' })

  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'VALIDATION_ERROR')
  assert.equal(response.body.error.details[0].path, 'body.label')
})

test('request validation parses query parameters', async () => {
  const response = await request(createValidationTestApp()).get('/search?term=%20travel%20')

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { query: { term: 'travel' } })
})
