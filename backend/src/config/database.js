
import mongoose from 'mongoose'

const serverSelectionTimeoutMS = 10000
let connectionListenersRegistered = false
let hasConnectedBefore = false
let connectionPromise = null
let connectionPromiseUri = null

function registerConnectionListeners() {
  if (connectionListenersRegistered) return

  mongoose.connection.on('connected', () => {
    hasConnectedBefore = true
    console.info('MongoDB connection established.')
  })

  mongoose.connection.on('disconnected', () => {
    if (hasConnectedBefore) {
      console.warn('MongoDB connection lost.')
    }
  })

  mongoose.connection.on('error', () => {
    console.error('MongoDB connection error.')
  })

  connectionListenersRegistered = true
}

export async function connectToDatabase(uri) {
  registerConnectionListeners()

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection
  }

  if (connectionPromise) {
    if (connectionPromiseUri !== uri) {
      throw new Error('MongoDB connection is already being established.')
    }
    return connectionPromise
  }

  connectionPromiseUri = uri
  connectionPromise = mongoose.connect(uri, {
    serverSelectionTimeoutMS,
  }).then(() => {
    console.info('MongoDB connected successfully.')
    return mongoose.connection
  }).catch(() => {
    console.error('MongoDB connection failed.')
    throw new Error('MongoDB connection failed.')
  }).finally(() => {
    connectionPromise = null
    connectionPromiseUri = null
  })

  return connectionPromise
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1
}
