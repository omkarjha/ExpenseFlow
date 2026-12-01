import assert from 'node:assert/strict'
import test from 'node:test'
import { mock } from 'node:test'
import mongoose from 'mongoose'
import { connectToDatabase } from '../config/database.js'

test('concurrent connection requests share one MongoDB connection attempt', async (context) => {
  const previousState = mongoose.connection.readyState
  mongoose.connection.readyState = 0

  let finishConnection
  const connect = mock.method(mongoose, 'connect', () => new Promise((resolve) => {
    finishConnection = () => {
      mongoose.connection.readyState = 1
      resolve(mongoose)
    }
  }))
  context.after(() => {
    connect.mock.restore()
    mongoose.connection.readyState = previousState
  })

  const firstConnection = connectToDatabase('mongodb://test/expenseflow')
  const secondConnection = connectToDatabase('mongodb://test/expenseflow')

  assert.equal(connect.mock.callCount(), 1)
  finishConnection()
  const [first, second] = await Promise.all([firstConnection, secondConnection])
  assert.equal(first, mongoose.connection)
  assert.equal(second, mongoose.connection)
  assert.equal(connect.mock.callCount(), 1)
})

test('a failed connection attempt can be retried safely', async (context) => {
  const previousState = mongoose.connection.readyState
  mongoose.connection.readyState = 0

  let attempts = 0
  const connect = mock.method(mongoose, 'connect', async () => {
    attempts += 1
    if (attempts === 1) throw new Error('private connection detail')
    mongoose.connection.readyState = 1
    return mongoose
  })
  context.after(() => {
    connect.mock.restore()
    mongoose.connection.readyState = previousState
  })

  await assert.rejects(connectToDatabase('mongodb://test/expenseflow'), {
    message: 'MongoDB connection failed.',
  })
  assert.equal(await connectToDatabase('mongodb://test/expenseflow'), mongoose.connection)
  assert.equal(connect.mock.callCount(), 2)
})

test('an already connected Mongoose instance is reused', async (context) => {
  const previousState = mongoose.connection.readyState
  mongoose.connection.readyState = 1
  const connect = mock.method(mongoose, 'connect')
  context.after(() => {
    connect.mock.restore()
    mongoose.connection.readyState = previousState
  })

  assert.equal(await connectToDatabase('mongodb://test/expenseflow'), mongoose.connection)
  assert.equal(connect.mock.callCount(), 0)
})
