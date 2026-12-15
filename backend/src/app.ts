import cookieParser from 'cookie-parser'
import express from 'express'
import { requireCsrf } from './middleware/csrf.js'
import { errorHandler } from './middleware/errorHandler.js'
import { notFoundHandler } from './middleware/notFound.js'
import { applySecurity } from './middleware/security.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { categoriesRouter } from './modules/categories/category.routes.js'
import { documentsRouter, vendorDocumentsRouter } from './modules/documents/document.routes.js'
import { healthRouter } from './modules/health/health.routes.js'
import { readyRouter } from './modules/health/ready.routes.js'
import { usersRouter } from './modules/users/users.routes.js'
import { vendorsRouter } from './modules/vendors/vendor.routes.js'

export const createApp = (): express.Express => {
  const app = express()

  app.disable('x-powered-by')
  applySecurity(app)
  app.use(cookieParser())
  app.use('/api', requireCsrf)
  app.use('/api/v1/auth', authRouter)
  app.use('/api/v1/users', usersRouter)
  app.use('/api/v1/vendors', vendorDocumentsRouter)
  app.use('/api/v1/vendors', vendorsRouter)
  app.use('/api/v1/documents', documentsRouter)
  app.use('/api/v1/categories', categoriesRouter)
  app.use('/api/v1/health', healthRouter)
  app.use('/api/v1/ready', readyRouter)
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
