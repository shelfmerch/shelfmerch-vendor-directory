import { createApp } from './app.js'
import { connectDatabase, disconnectDatabase } from './config/database.js'
import { env } from './config/env.js'

const start = async (): Promise<void> => {
  try {
    await connectDatabase()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'MongoDB connection failed'
    console.error(message)
    process.exit(1)
  }

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`)
  })

  const shutdown = (signal: string): void => {
    console.log(`${signal} received, closing server`)
    server.close(() => {
      void disconnectDatabase()
        .catch(() => {
          console.error('MongoDB disconnection failed')
        })
        .finally(() => {
          process.exit(0)
        })
    })
  }

  process.on('SIGINT', () => {
    shutdown('SIGINT')
  })

  process.on('SIGTERM', () => {
    shutdown('SIGTERM')
  })
}

void start()
