
import mongoose from 'mongoose'

const serverSelectionTimeoutMS = 10000
let connectionListenersRegistered = false
let hasConnectedBefore = false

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

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS,
    })

    console.info('MongoDB connected successfully.')

  } catch {
    console.error('MongoDB connection failed.')
    throw new Error('MongoDB connection failed.')
  }

  return mongoose.connection
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1
}
