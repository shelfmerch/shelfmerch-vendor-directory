import express from 'express'
import { errorHandler } from './middleware/errorHandler.js'
import { notFoundHandler } from './middleware/notFound.js'
import { applySecurity } from './middleware/security.js'
import { healthRouter } from './modules/health/health.routes.js'
import { readyRouter } from './modules/health/ready.routes.js'

export const createApp = (): express.Express => {
  const app = express()

  app.disable('x-powered-by')
  applySecurity(app)
  app.use('/api/v1/health', healthRouter)
  app.use('/api/v1/ready', readyRouter)
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
