import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from './config/env.js'
import { connectToDatabase } from './config/database.js'
import { createApp } from './app.js'
import dns from 'node:dns'

// Preserve the existing local resolver behavior without overriding Vercel's resolver.
if (process.env.VERCEL !== '1') {
  dns.setServers(['8.8.8.8', '8.8.4.4'])
}

const app = createApp({
  frontendOrigin: env.frontendOrigin,
  databaseConnector: () => connectToDatabase(env.mongodbUri),
})

export default app

export async function startServer() {
  await connectToDatabase(env.mongodbUri)

  const server = await new Promise((resolveServer, reject) => {
    const httpServer = app.listen(env.port, '127.0.0.1', () => resolveServer(httpServer))
    httpServer.once('error', reject)
  })

  console.info(`ExpenseFlow API listening at http://127.0.0.1:${env.port}`)
  return server
}

const isMainModule = process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  startServer().catch(() => {
    console.error('ExpenseFlow API startup failed. Check MongoDB availability and MONGODB_URI.')
    process.exitCode = 1
  })
}
